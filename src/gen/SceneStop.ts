import { hiddenByFurniture, shownShare } from '../core/Occlusion';
import { CATEGORY } from '../core/Basket';
import { Item, ItemData } from '../core/Item';
import { ItemCatalog } from '../core/ItemCatalog';
import { FurnitureData, Level, ROOM_W } from '../core/Level';
import { LIMITS } from '../run/Modifier';
import { LayeredPile } from '../core/Pile';
import { DifficultyProfile } from './DifficultyCurve';
import { Grade, Grader } from './Grader';
import { GENERATOR_VERSION, LevelSpec } from './LevelGenerator';
import type { Recent } from './deal/Recent';
import { Rng } from './Rng';
import { replay } from './RoomRules';

/**
 * Builds a stop from hand-composed scenes: the art side lays out each scene as slots (where a thing
 * sits, which layer it's on, how it lies, which kinds may fill it), and a stop fills those slots with
 * things and works out its baskets from what covers what. Nothing is searched for: the composition is
 * the artist's, and the variety is in which kinds fill each slot and which spare slots are kept.
 */

/** One slot, in room px of the 640-tall frame: x across the whole area, y the base (standing) or centre (flat). */
export interface ComposedSlot {
  fill: string;
  x: number;
  y: number;
  layer: number;
  pose: string;
  /** Lean in degrees. */
  lean: number;
  /** Kind ids, or variety groups by name, that may fill it. */
  kinds: string[];
  /** Longest side in room px. */
  size: number;
  flip?: boolean;
  anchor: 'base' | 'centre';
  /** Draw order where the artist set it; otherwise by layer, then front over back. */
  z?: number | null;
  required?: boolean;
  /** In a bag or crate: drawn before its front, so it sits inside, and turned less. */
  inside?: boolean;
  /** On a shelf board: the room up to the board above, so nothing taller goes there. */
  maxPx?: number;
  /** The slot's own id in its scene, which another slot's `twin` names. */
  slot?: string;
  /** Another slot's id that takes the same kind. */
  twin?: string;
  /** Lying flat at the angled camera: drawn this tall after its lean. */
  squash?: number;
  /** The slot it rests on, where the artist set it: it stays only while that one does. */
  on?: string;
  /** The piece it sits on or in, where the art says. */
  piece?: string;
  /** How far back in the room it stands, in room px, at the angled camera: it covers only what it is heaped with. */
  depth?: number;
  /** A bundle: picked up as one thing that fills this many slots. */
  count?: number;
  /** The sprite drawn for a bundle, or for a thing drawn again for its camera. */
  look?: string;
  /** Drawn as it is: no lean of its own or flip (a drawing made for the camera, like a turned item). */
  still?: boolean;
}

export interface ComposedScene {
  scene: string;
  host: string;
  story: string[];
  slots: ComposedSlot[];
}

/** An area as the art side composed it: its furniture (sprite, x, y in room px) and its scenes. */
export interface ComposedArea {
  area: string;
  furniture: [string, number, number, number | null][];
  scenes: ComposedScene[];
}

/** What the builder needs of an item's art: its drawn box and the radius its footprint is drawn at. */
export interface SpriteArt {
  bbox?: number[];
  footprintRadius?: number;
  w?: number;
  h?: number;
}

export interface SceneStop {
  spec: LevelSpec;
  witness: number[];
  grade: Grade;
  inBand: boolean;
  /** The slot each item fills, by item id. */
  slotOf: ComposedSlot[];
  /** What to deal the next room with, when this one was dealt. */
  dealt?: Recent;
  /** How many fillings were tried before this one. */
  attempts?: number;
}

/** Room px to pile units: view x = 30 + x * 300, view y = 150 + y * 300. */
const PILE_X = 30;
const PILE_Y = 150;
const PILE_W = 300;
/** How many tries a stop gets to land in its difficulty band. */
const ATTEMPTS = 24;
/** Baskets on show in a room for searching: as many as fit across the screen. */
const SEARCH_WINDOW = 4;
/** Sorting baskets on show at most, each wanting a whole category. */
export const SORTING_WINDOW = 3;
/** Tray slots a room for searching may add, in all, when grading says it is still too hard. */
const SEARCH_TRAY_EXTRA = 2;
/** Tries before a long stop settles for one just outside its band. */
const SEARCH_ATTEMPTS = 6;
/** Tries a stop by the eye's rule gets before it settles for the closest to its grade. */
export const EYE_ATTEMPTS = 4;
/** What is left of `buried` after a try with no perfect run. */
const EASE_BURIED = 0.85;
/** How far outside the band counts as within grading noise for a long stop. */
const NEAR_BAND = 0.08;
/** Share of the spare slots kept at the gentlest stop; the hardest keeps them all. */
const KEEP_LOW = 0.8;
/** How often a filled slot keeps the kind the artist drew in it. */
const KEEP_DRAWN = 0.4;

const norm = (s: string) => s.toLowerCase().replace(/[\s_]+/g, ' ').trim();

/** Every kind a slot accepts: kind ids as they are, and a group name for all of its kinds. */
export function kindsFor(accepts: readonly string[], catalog: ItemCatalog): string[] {
  const out = new Set<string>();
  for (const a of accepts) {
    if (catalog.has(a)) out.add(a);
    else for (const k of catalog.all()) if (k.group && norm(k.group) === norm(a)) out.add(k.id);
  }
  return [...out];
}

/** The pile radius at which a kind's longest drawn side is `px` room px. */
export function pxToRadius(art: SpriteArt, px: number): number {
  const b = art.bbox ?? [0, 0, (art.w ?? 32) - 1, (art.h ?? 32) - 1];
  const longest = Math.max(b[2]! - b[0]!, b[3]! - b[1]!);
  const fp = art.footprintRadius ?? longest / 2;
  return (px * fp) / (longest * PILE_W);
}

/** Half the drawn height, in pile units, at radius r: the distance from a standing thing's base to its middle. */
function halfHeight(art: SpriteArt, r: number): number {
  const b = art.bbox;
  return b && art.footprintRadius ? (r * (b[3]! - b[1]!)) / 2 / art.footprintRadius : r * 0.75;
}

export function buildSceneStop(
  area: ComposedArea,
  catalog: ItemCatalog,
  profile: DifficultyProfile,
  artOf: (kind: string) => SpriteArt,
  seed: string,
  opts: {
    playouts?: number;
    furniture?: (sprite: string) => { w: number; h: number };
    /** Each kind's real longest side in room px: one size everywhere, whatever slot it fills. */
    sizes?: Record<string, number>;
    /** Each kind's natural pose, so a slot only takes things that lie the way its drawing does. */
    poseOf?: (kind: string) => string | undefined;
    /** The angled camera's furniture, its layers' z in the slots' draw keys: drawn in among the things. */
    angled?: FurnitureData[];
    /** How wide the room is, in room px. */
    width?: number;
    /** How far the room may run on below the tray, for the player to drag up. */
    below?: number;
    /** A room bigger than the screen: each basket's things are spread around it, to be looked for. */
    search?: boolean;
    /** How high up the frame things may be drawn, when not `ROOM_BOX.top`: just under the shelf, for a room drawn for it. */
    top?: number;
    /** The least of itself a thing must show past the things drawn in front of it, or it is left out. */
    leastShown?: number;
    /** Baskets that ask for a category and a number, not three kinds. */
    categories?: CategoryBaskets;
    /** The share of things turned into lookalikes (sorting stops only). */
    lookalikes?: number;
    /** Kinds that nothing may be turned into: they'd fit another basket of this room as well. */
    sitsOut?: readonly string[];
    /** 'eye': covered is what the eye sees (new runs from 0.38). */
    cover?: 'eye';
  } = {},
): SceneStop {
  const rng = Rng.fromString(`v${GENERATOR_VERSION}:${seed}`);
  const grader = new Grader(opts.playouts ?? 160);
  const slots = area.scenes.flatMap((s) => s.slots).filter((s) => kindsFor(s.kinds, catalog).length > 0);
  const [lo, hi] = profile.targetBand;
  let outOfOrder = profile.outOfOrder;
  // A room bigger than the screen shows a basket more from the start (as many as fit across): more to look for at once.
  // Sorting baskets each take a whole category, so fewer are on show.
  // Narrow counter and the hardest stops take one away, and grading never gives it back.
  const maxWindow = opts.categories ? Math.min(SORTING_WINDOW, profile.window) : opts.search ? SEARCH_WINDOW : profile.window + (opts.angled ? 1 : 0);
  let window = Math.min(maxWindow, opts.search ? profile.window + 1 : profile.window);
  let traySlack = profile.traySlack;
  // Still too hard with everything else eased, in a room that long: one more tray slot.
  let trayExtra = 0;
  // A long gentle stop starts where its easing always ends up, which saves building it several times,
  // and its perfect run digs out of turn less: in a room this big a casual player rarely has the next basket's thing to hand.
  if (opts.search && profile.t < 0.3) trayExtra = 1;
  if (opts.search && profile.t < 0.5) outOfOrder *= 0.5;
  // Still too hard with everything eased: a shorter stop, a tenth fewer things at a time.
  let thin = 1;
  // Where no perfect run is found, baskets ask for buried things a little less often.
  let buried = profile.buried ?? 0;
  let best: SceneStop | null = null;
  const miss = (g: Grade) => Math.max(lo - g.threeStarRate, g.threeStarRate - hi, 0);
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const r = rng.fork(`attempt${attempt}`);
    // A miss keeps the same harder or easier settings and tries other fillings.
    // At the angled camera every stop is as full as the picture; gentler stops get friendlier baskets instead.
    const filled = fill(opts.angled ? slots : keepSlots(slots, profile.t, r, thin), catalog, artOf, opts, r);
    const { kept } = filled;
    const items = opts.lookalikes ? toLookalikes(filled.items, opts.lookalikes, catalog, artOf, r.fork('lookalikes'), opts.sitsOut) : filled.items;
    if (items.length < 6) continue;
    const k = { ...profile, trayCapacity: profile.trayCapacity + trayExtra, outOfOrder, window, traySlack, ...(buried ? { buried } : {}) };
    const opener = opts.search ? { opener: profile.t < 0.3 ? 6 : 0 } : undefined;
    const furniture = opts.angled ? layersAmong(opts.angled, kept) : furnish(area, items, kept, opts.furniture);
    const cover = opts.cover ? { rule: opts.cover, furniture } : undefined;
    const built = opts.categories ? categoryBasketsFor(items, k, r, opts.categories, opener, cover) : basketsFor(items, k, r, opener, cover);
    if (!built) {
      buried *= EASE_BURIED;
      continue;
    }
    const spec: LevelSpec = {
      version: GENERATOR_VERSION,
      seed,
      trayCapacity: profile.trayCapacity + trayExtra,
      window,
      items: items.map((it) => it.toData()),
      baskets: built.baskets,
      stacks: [],
      ...('categories' in built ? { categories: built.categories as Record<string, string> } : {}),
      ...(opts.categories?.also && Object.keys(opts.categories.also).length ? { also: { ...opts.categories.also } } : {}),
      furniture,
      width: opts.width ?? 640,
      // A long stop for searching breaks into thirds, with the shop open between them.
      ...(opts.cover ? { cover: opts.cover } : {}),
      ...(opts.search ? { search: true, parts: [Math.round(built.baskets.length / 3), Math.round((2 * built.baskets.length) / 3)] } : {}),
    };
    // The room runs on under the tray only as far as something lies there.
    if (opts.below) {
      const low = Math.max(...items.map((it) => drawnBox(it, artOf(it.look ?? it.kind)).bottom));
      // Just far enough to bring the lowest thing clear of the tray, and no further onto bare floor.
      if (low > ROOM_BOX.bottom) spec.below = Math.min(opts.below, Math.ceil(low - ROOM_BOX.bottom + 4));
    }
    // Graded as if each thing had one basket, so the room's difficulty is the same as before; a second basket only helps the player.
    const { also: _also, ...plain } = spec;
    const grade = grader.grade(Level.fromSpec(plain), r.fork('grade'), [lo, hi]);
    const inBand = grade.threeStarRate >= lo && grade.threeStarRate <= hi;
    const stop: SceneStop = { spec, witness: built.witness, grade, inBand, slotOf: kept, attempts: attempt + 1 };
    if (!best || miss(grade) < miss(best.grade)) best = stop;
    if (inBand) return stop;
    // A long stop is slow to build: after a few tries, one within grading noise of the band will do.
    if (opts.search && attempt + 1 >= SEARCH_ATTEMPTS && miss(best.grade) <= NEAR_BAND) return best;
    // A new-rule room is dearer to grade, and tries past these barely move it: the closest so far will do.
    if (opts.cover && attempt + 1 >= EYE_ATTEMPTS) return best;
    // Too easy: more things wanted out of turn, then the perfect run allowed the whole tray, then fewer
    // baskets on show. Too hard: back the other way.
    if (grade.threeStarRate > hi) {
      if (outOfOrder < 0.9) outOfOrder = Math.min(0.9, outOfOrder + 0.1);
      else if (traySlack > 0) traySlack--;
      else if (window > 2) window--;
    } else if (window < maxWindow) window++;
    else if (traySlack < profile.traySlack + (opts.angled ? 2 : 0)) traySlack++;
    // Runs by the eye's rule keep the tray they start with (4 slots in an ordinary run): they ease in other ways.
    else if (opts.search && !opts.cover && trayExtra < SEARCH_TRAY_EXTRA && profile.trayCapacity + trayExtra < LIMITS.trayMax) trayExtra++;
    else if (outOfOrder > 0) outOfOrder = Math.max(0, outOfOrder - 0.1);
    else if (!opts.angled && thin > 0.6) thin -= 0.1;
  }
  if (!best) throw new Error(`could not build a stop from scenes for ${seed}`);
  return best;
}

/**
 * The area's furniture. A bag or crate (one the art gives a front for) has its front drawn again over
 * the things inside it: those from `inside` slots within its width, all drawn before `frontZ`.
 */
/** Angled layers with their draw keys turned into the items' draw order: each just after what it's drawn over. */
function layersAmong(furniture: readonly FurnitureData[], kept: readonly ComposedSlot[]): FurnitureData[] {
  const keys = kept.map((s) => s.z ?? 0).sort((a, b) => a - b);
  const rank = (k: number) => {
    let n = 0;
    while (n < keys.length && keys[n]! < k) n++;
    return n - 0.5;
  };
  return furniture.map((f) => ({ ...f, layers: f.layers?.map((l) => ({ ...l, z: l.under ? -1 : rank(l.z) })) }));
}

function furnish(area: ComposedArea, items: readonly Item[], slots: readonly ComposedSlot[], size?: (sprite: string) => { w: number; h: number }): FurnitureData[] {
  return area.furniture.map(([sprite, x, y, front]) => {
    const f: FurnitureData = { sprite, x, y, ...(size?.(sprite) ?? { w: 0, h: 0 }), top: true };
    if (front === null || front === undefined) return f;
    const inside = items.filter((it, i) => slots[i]!.inside && PILE_X + it.x * PILE_W >= x && PILE_X + it.x * PILE_W <= x + f.w);
    return { ...f, front, frontZ: inside.length ? Math.max(...inside.map((it) => it.z)) + 0.5 : -1 };
  });
}

/** The slots a stop fills: all the required ones and most of the rest. */
function keepSlots(slots: readonly ComposedSlot[], t: number, rng: Rng, thin = 1): ComposedSlot[] {
  const share = (KEEP_LOW + (1 - KEEP_LOW) * t) * thin;
  return slots.filter((s) => s.required || rng.chance(share));
}

/** What may hold something resting on it. */
export const HOLDERS = ['plate', 'saucer', 'dish_towel', 'cutting_board', 'mixing_bowl', 'bowl', 'frying_pan', 'saucepan', 'cake_stand', 'oven_mitt'];

/** Plates and cookies both lie flat; standing and round things stand; long things lie along. */
export function poseClass(pose: string | undefined): string | undefined {
  return pose === 'disc' ? 'flat' : pose;
}

/**
 * The reachable room, in frame px: the whole width the view scrolls over, from a little below the
 * baskets (which end at about 140) to just above the tray (which starts at about 582).
 */
/** The most of a thing's drawing that furniture in front of it may hide. */
export const MAX_HIDDEN = 0.5;
/** In a room for searching, things may be tucked further behind a chair or a table's front: finding them is the game. */
export const SEARCH_HIDDEN = 0.7;
/** For a thing packed in a bag or crate: only its top needs to show over the front. */
export const INSIDE_HIDDEN = 0.8;
/** Half a thing's depth on the floor or a top, as a share of its longest side: a little under half, so things set side by side don't count as heaped. */
export const REST_DEPTH = 0.3;

export const ROOM_BOX = { left: 0, right: 640, top: 145, bottom: 580 };

/** An item's picture as drawn, in frame px: its art's box turned by its lean. */
export function drawnBox(it: Item, art: SpriteArt): { left: number; right: number; top: number; bottom: number } {
  const b = art.bbox ?? [0, 0, (art.w ?? 32) - 1, (art.h ?? 32) - 1];
  const fp = art.footprintRadius ?? Math.max(b[2]! - b[0]!, b[3]! - b[1]!) / 2;
  const k = (it.r * PILE_W) / fp;
  const [ax, ay] = (art as { anchor?: number[] }).anchor ?? [((art.w ?? 32) / 2), ((art.h ?? 32) / 2)];
  const t = it.tilt ?? 0;
  const pts = [[b[0]!, b[1]!], [b[2]!, b[1]!], [b[0]!, b[3]!], [b[2]!, b[3]!]].map(([x, y]) => {
    const dx = (x! - ax!) * k * (it.flip ? -1 : 1);
    const dy = (y! - ay!) * k;
    return [PILE_X + it.x * PILE_W + dx * Math.cos(t) - dy * Math.sin(t), PILE_Y + it.y * PILE_W + (dx * Math.sin(t) + dy * Math.cos(t)) * (it.squash ?? 1)];
  });
  const xs = pts.map((p) => p[0]!);
  const ys = pts.map((p) => p[1]!);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

/**
 * Fills each slot with a kind it accepts that lies the way the slot does and is about its size, at that
 * kind's one real size, posed as drawn. Then it drops what doesn't belong: anything resting on a thing
 * that can't hold it, and anything outside the reachable room or under the baskets, tray or buttons,
 * and enough spare things on top to make whole baskets. Higher layers are drawn over lower ones.
 */
function fill(
  slots: readonly ComposedSlot[],
  catalog: ItemCatalog,
  artOf: (kind: string) => SpriteArt,
  opts: { sizes?: Record<string, number>; poseOf?: (kind: string) => string | undefined; angled?: FurnitureData[]; below?: number; width?: number; search?: unknown; top?: number; leastShown?: number },
  rng: Rng,
): { items: Item[]; kept: ComposedSlot[] } {
  // One size per kind, whatever slot it fills; the kind drawn in a slot keeps the size it was drawn at.
  // A bundle is drawn as its stack, at the size the stack was drawn.
  const sizeOf = (kind: string, s: ComposedSlot) => (s.look || kind === s.fill ? s.size : opts.sizes?.[kind] ?? s.size);
  const twinOf = new Map<string, string>();
  const placed: { s: ComposedSlot; it: Item }[] = [];
  for (const s of slots) {
    // A swap keeps the drawing's look: the same pose as the kind drawn there (or as the slot, where the
    // drawing isn't a kind, with a jar on its side counted as lying), and about the same size.
    const drawnPose = catalog.has(s.fill) ? opts.poseOf?.(s.fill) : undefined;
    const fits = (k: string) => {
      const pose = opts.poseOf?.(k);
      const ratio = sizeOf(k, s) / s.size;
      const same =
        pose === undefined || (drawnPose !== undefined ? poseClass(pose) === poseClass(drawnPose) : poseClass(pose) === poseClass(s.pose) || (Math.abs(s.lean) >= 60 && pose === 'stand'));
      // On a shelf, nothing taller than the room up to the board above.
      const art = artOf(k);
      const b = art.bbox;
      const tall = b ? (sizeOf(k, s) * (b[3]! - b[1]!)) / Math.max(b[2]! - b[0]!, b[3]! - b[1]!) : sizeOf(k, s);
      return same && ratio > 0.6 && ratio < 1.5 && (s.maxPx === undefined || tall <= s.maxPx);
    };
    const kinds = s.look ? kindsFor(s.kinds, catalog) : kindsFor(s.kinds, catalog).filter(fits);
    if (!kinds.length) continue;
    const twin = s.slot ? twinOf.get(s.slot) : undefined;
    const kind = twin && kinds.includes(twin) ? twin : kinds.includes(s.fill) && rng.chance(KEEP_DRAWN) ? s.fill : rng.pick(kinds);
    if (s.twin) twinOf.set(s.twin, kind);
    const art = artOf(s.look ?? kind);
    const r = pxToRadius(art, sizeOf(kind, s));
    const base = (s.y - PILE_Y) / PILE_W;
    const hh = halfHeight(art, r);
    const y = s.anchor === 'base' ? base - hh : base;
    const it = new Item(0, kind, (s.x - PILE_X) / PILE_W, y, 0, r);
    // Things in a bag or crate barely turn; anything else a little either way.
    const lean = s.still ? s.lean : s.lean + (rng.next() - 0.5) * (s.inside ? 4 : 6);
    if (Math.abs(lean) > 0.5) it.tilt = (lean * Math.PI) / 180;
    if (s.flip && !s.still) it.flip = true;
    if (s.squash) it.squash = s.squash;
    if (s.depth !== undefined) it.rest = [Math.round(s.depth), Math.round(REST_DEPTH * sizeOf(kind, s))];
    if (s.count && s.count > 1) it.count = s.count;
    if (s.look) it.look = s.look;
    // Its shadow sits where it meets what's under it: under a standing thing's base, under the middle of one lying down.
    it.ground = s.anchor === 'base' ? base : Math.min(drawnBox(it, art).bottom - 2, (PILE_Y + y * PILE_W) + hh * PILE_W * 0.3) / PILE_W - PILE_Y / PILE_W;
    placed.push({ s, it });
  }
  const boxes = new Map(placed.map((p) => [p, drawnBox(p.it, artOf(p.it.look ?? p.it.kind))]));
  const inRoom = (p: (typeof placed)[number]) => {
    const d = boxes.get(p)!;
    return d.left >= ROOM_BOX.left && d.right <= (opts.width ?? ROOM_BOX.right) && d.top >= (opts.top ?? ROOM_BOX.top) && d.bottom <= ROOM_BOX.bottom + (opts.below ?? 0);
  };
  // What a thing on an upper layer rests on: lower things its base lands on.
  const restCache = new Map<(typeof placed)[number], (typeof placed)[number][]>();
  const restsOn = (p: (typeof placed)[number]) => {
    const hit = restCache.get(p);
    if (hit) return hit;
    const base = boxes.get(p)!.bottom;
    const x = PILE_X + p.it.x * PILE_W;
    const out = placed.filter((o) => o.s.layer < p.s.layer && Math.abs(PILE_X + o.it.x * PILE_W - x) < boxes.get(o)!.right - boxes.get(o)!.left && base > boxes.get(o)!.top && base < boxes.get(o)!.bottom + 4);
    restCache.set(p, out);
    return out;
  };
  // Nothing the player needs mostly hidden behind a table's front or a shelf board.
  // Things packed in a bag or crate show only their tops over its front, and a bag never starts empty.
  const seen = (p: (typeof placed)[number]) => !opts.angled || hiddenByFurniture(p.it, p.s.z ?? 0, opts.angled) <= (p.s.inside ? INSIDE_HIDDEN : opts.search ? SEARCH_HIDDEN : MAX_HIDDEN);
  let keep = placed.filter((p) => inRoom(p) && seen(p));
  // A thing on another stays with what it rests on: as the artist set it, or else only on a holder.
  const bySlot = new Map(placed.filter((p) => p.s.slot).map((p) => [p.s.slot!, p]));
  for (let pass = 0; pass < 4; pass++) {
    const kept = new Set(keep);
    keep = keep.filter((p) =>
      p.s.on !== undefined ? kept.has(bySlot.get(p.s.on)!) : p.s.layer < 2 || restsOn(p).filter((o) => kept.has(o)).every((o) => HOLDERS.includes(o.it.kind)),
    );
  }
  // Nothing free to take that the things standing in front of it hide almost wholly: a finger couldn't reach
  // it. A thing in front isn't heaped on it, so it wouldn't count as covering it: tuck the hidden thing into a
  // heap with the one hiding most of it, so it is found by taking that one first.
  if (opts.leastShown) {
    const zs = new Map(keep.map((p) => [p, p.s.z ?? p.s.layer * 1000 + p.s.y]));
    const drawn = new Map(keep.map((o) => [o, Object.assign(Object.create(o.it), { z: zs.get(o)! })]));
    const all = [...drawn.values()];
    for (const p of keep) {
      const me = drawn.get(p)!;
      if (!p.it.rest || shownShare(me, all, []) >= opts.leastShown) continue;
      let worst: (typeof keep)[number] | undefined;
      let hid = 0;
      for (const o of keep) {
        if (zs.get(o)! <= zs.get(p)! || !o.it.rest) continue;
        const h = 1 - shownShare(me, [me, drawn.get(o)!], []);
        if (h > hid) (hid = h), (worst = o);
      }
      if (worst) p.it.rest = [worst.it.rest![0], Math.max(p.it.rest[1], worst.it.rest![1])];
    }
  }
  // Whole baskets: drop spare things from the top layers first.
  const holding = new Set<(typeof placed)[number]>();
  for (const o of keep) {
    if (o.s.on !== undefined) {
      const h = bySlot.get(o.s.on);
      if (h) holding.add(h);
    } else for (const h of restsOn(o)) if (o.s.layer > h.s.layer) holding.add(h);
  }
  const spare = rng.shuffle(keep.filter((p) => !p.s.required && !holding.has(p)));
  spare.sort((a, b) => b.s.layer - a.s.layer);
  const units = () => keep.reduce((a, p) => a + (p.it.count ?? 1), 0);
  while (units() % 3 !== 0 && spare.length) keep.splice(keep.indexOf(spare.shift()!), 1);
  while (units() % 3 !== 0) keep.pop();
  const order = keep.map((p, i) => ({ i, key: p.s.z ?? p.s.layer * 1000 + p.s.y })).sort((a, b) => a.key - b.key);
  const zOf = new Map(order.map((o, rank) => [o.i, rank]));
  const items = keep.map((p, i) => {
    const d = p.it.toData();
    return Item.from({ ...d, id: i, z: zOf.get(i)! });
  });
  return { items, kept: keep.map((p) => p.s) };
}

/**
 * Baskets from what covers what. A tap order that only ever takes uncovered things always exists,
 * because a higher layer is always drawn over a lower one. The baskets are written along that order:
 * most things go to a basket on show, and now and then one goes to a basket further back, so the
 * perfect run parks it in the tray until that basket slides in. That run is the witness, and it's
 * played through once more to be sure.
 */
/** A room bigger than the screen, where finding things is the game. */
export interface SearchRoom {
  /** How many things at the start come from the opening screen, so the first baskets are easy to fill. */
  opener: number;
}

const toPx = (it: Item): [number, number] => [PILE_X + it.x * PILE_W, PILE_Y + it.y * PILE_W];

/**
 * The perfect run in a room bigger than the screen: each thing it takes is far from the last two, so a
 * basket's three are spread around the room and have to be looked for. The first few come from the
 * opening screen, so a gentle stop eases in.
 */
function searchPick(free: Item[], order: Item[], search: SearchRoom, rng: Rng): Item {
  if (order.length < search.opener) {
    const near = free.filter((it) => {
      const [x, y] = toPx(it);
      return x < ROOM_W - 10 && y < ROOM_BOX.bottom - 10;
    });
    if (near.length) return rng.pick(near);
  }
  const last = order.slice(-2).map(toPx);
  const sample = Array.from({ length: Math.min(SEARCH_SAMPLE, free.length) }, () => rng.pick(free));
  if (!last.length) return sample[0]!;
  const far = (it: Item) => {
    const [x, y] = toPx(it);
    return Math.min(...last.map(([lx, ly]) => Math.hypot(x - lx, y - ly)));
  };
  return sample.reduce((a, b) => (far(b) > far(a) ? b : a));
}

/** How many free things the search run weighs for each pick: more spreads a basket's three further apart. */
const SEARCH_SAMPLE = 4;

/** A pile to plan a run on, by the stop's covering rule. */
type Cover = { rule: 'eye'; furniture: FurnitureData[] };
const planPile = (items: readonly Item[], cover?: Cover) => (cover ? Level.seen(items.map((it) => it.clone()), cover.furniture) : new LayeredPile(items.map((it) => it.clone())));

function basketsFor(items: readonly Item[], k: DifficultyProfile, rng: Rng, search?: SearchRoom, cover?: Cover): { baskets: string[][]; witness: number[] } | null {
  const pile = planPile(items, cover);
  const order: Item[] = [];
  while (pile.size) {
    const free = pile.freeItems();
    // Mostly what's in front first, as a person tidying would.
    const it = search ? searchPick(free, order, search, rng) : rng.chance(0.6) ? free.reduce((a, b) => (b.y > a.y ? b : a)) : rng.pick(free);
    order.push(it);
    pile.remove(it.id);
  }
  const baskets: { kinds: string[]; parked: number }[] = [];
  const budget = k.trayCapacity - k.traySlack;
  let tray = 0;
  // A bundle fills as many slots as it holds, all in one basket.
  const n = (it: Item) => it.count ?? 1;
  const open = () => baskets.filter((b) => b.kinds.length < 3);
  const shown = () => open().slice(0, k.window);
  const roomFor = (b: { kinds: string[] }, it: Item) => 3 - b.kinds.length >= n(it);
  // Room still to fill in the open baskets: never more than the things still to come.
  const short = () => open().reduce((a, b) => a + 3 - b.kinds.length, 0);
  const units = order.map(n);
  order.forEach((it, at) => {
    const left = units.slice(at).reduce((a, b) => a + b, 0);
    // Baskets on show to take things, as long as the things still to come can fill them.
    while (shown().length < k.window && short() + 3 <= left) baskets.push({ kinds: [], parked: 0 });
    const behind = open().slice(k.window).filter((b) => roomFor(b, it));
    const dig = tray < budget && rng.chance(Math.min(0.95, k.outOfOrder)) && (behind.length > 0 || short() + 3 <= left);
    let target = dig ? behind.find(() => rng.chance(0.6)) ?? (short() + 3 <= left ? undefined : behind[0]) : undefined;
    if (dig) {
      // Wanted by a basket that isn't on show yet: into the tray until it is.
      if (!target) baskets.push((target = { kinds: [], parked: 0 }));
      for (let c = 0; c < n(it); c++) target.kinds.push(it.kind);
      target.parked++;
      tray++;
    } else {
      target = shown().find((x) => roomFor(x, it)) ?? open().find((x) => roomFor(x, it));
      if (!target) baskets.push((target = { kinds: [], parked: 0 }));
      for (let c = 0; c < n(it); c++) target.kinds.push(it.kind);
    }
    // Baskets that fill slide out; what was parked for the ones sliding in leaves the tray.
    for (const b of shown()) {
      tray -= b.parked;
      b.parked = 0;
    }
  });
  if (baskets.some((b) => b.kinds.length !== 3)) return null;
  const spec = { trayCapacity: k.trayCapacity, window: k.window, items: items.map((it) => it.toData()), baskets: baskets.map((b) => b.kinds), stacks: [], ...(cover ? { cover: cover.rule, furniture: cover.furniture } : {}) };
  const witness = order.map((it) => it.id);
  return replay(spec as unknown as LevelSpec, witness) ? { baskets: spec.baskets, witness } : null;
}

export type { ItemData };

/** About this share of a room's things are in categories kept for its last part, for bigger baskets there. */
const LATE_SHARE = 0.35;
/** The lookalikes' own baskets open once this share of the room is asked for. */
const HELD_FROM = 0.08;
/** How much less likely a basket is to open while a basket it shouldn't share the shelf with is up. */
const APART = 0.12;
/** How much more likely a lookalike's own basket is to open just after its twin's basket fills. */
const FOLLOW = 6;
/** The lookalikes' own baskets ask for this many at a time. */
const HELD_SIZE = 2;
/** From this share of a room on, a category's basket takes all of the category that's left, where it can. */
const LATE_WHOLE = 0.6;
/** From this share on, with the tray empty, a basket takes all that's left of its category even if some must be dug for. */
const LAST_DIG = 0.85;

/** Basket sizes for a room asked for by category: small at the start, up to `most` by the end. */
export interface CategoryBaskets {
  /** The category a kind counts for. */
  of: (kind: string) => string;
  /** The lookalikes' own categories: none opens before `HELD_FROM` of the room is asked for, then they come through the rest. */
  late?: readonly string[];
  /** A lookalike's twin kind: its own basket is kept off the shelf while its twin's is up, so a guess by looks goes to the tray. */
  twinOf?: (kind: string) => string | undefined;
  /** The smallest and largest baskets at the start, and the largest by the end (the smallest by then is two less). */
  least: number;
  mid: number;
  most: number;
  /** Kinds that also fit a second category (new runs from 0.42): baskets are planned with their own, and the level keeps the room finishable whichever is used. */
  also?: Readonly<Record<string, string>>;
}

/**
 * Baskets that each ask for one category and a number, written along a perfect run, as `basketsFor`
 * does for kinds. A basket opens whenever there is room on the shelf, for a category with things still
 * unclaimed and no basket open; so no two open baskets ever share a category, and a tap always has one
 * place to go. The run mostly takes things the open baskets want, spread around the room; now and then,
 * or when nothing wanted is free, it lifts something no open basket wants into the tray, and that
 * category's basket opens before any other. Each category's baskets add up to all of its things.
 */
export function categoryBasketsFor(
  items: readonly Item[],
  k: DifficultyProfile,
  rng: Rng,
  cats: CategoryBaskets,
  search?: SearchRoom,
  cover?: Cover,
): { baskets: string[][]; witness: number[]; categories: Record<string, string> } | null {
  // A stack counts as one thing in a sorting basket.
  const n = (_: Item) => 1;
  const catOf = (it: Item) => cats.of(it.kind);
  const unclaimed = new Map<string, number>();
  for (const it of items) unclaimed.set(catOf(it), (unclaimed.get(catOf(it)) ?? 0) + n(it));
  const total = [...unclaimed.values()].reduce((a, b) => a + b, 0);
  // Some categories are kept for the last part of the room, so its baskets can be big ones.
  const late = new Set<string>();
  let kept = 0;
  // The lookalikes' own categories wait a little whatever else unlocks early; then each avoids the shelf
  // while its lookalikes' twins' categories are up (and they while it is), so a guess by looks is wrong.
  const apart = new Map<string, Set<string>>();
  for (const it of items) {
    const twin = cats.twinOf?.(it.kind);
    if (!twin) continue;
    const [own, looks] = [catOf(it), cats.of(twin)];
    if (own === looks) continue;
    (apart.get(own) ?? apart.set(own, new Set()).get(own)!).add(looks);
    (apart.get(looks) ?? apart.set(looks, new Set()).get(looks)!).add(own);
  }
  const held = new Set((cats.late ?? []).filter((c) => unclaimed.has(c)));
  const heldOpen = () => claimed >= total * HELD_FROM || [...unclaimed].every(([c, left]) => held.has(c) || left === 0);
  for (const [c, count] of rng.shuffle([...unclaimed])) if (kept + count <= total * LATE_SHARE) (late.add(c), (kept += count));
  let early = false;
  const unlocked = () => early || claimed >= total * (1 - LATE_SHARE) - 1 || [...unclaimed].every(([c, left]) => late.has(c) || left === 0);
  const pile = planPile(items, cover);
  const baskets: { cat: string; size: number; got: number }[] = [];
  const open = () => baskets.filter((b) => b.got < b.size);
  const parked = new Map<string, number>();
  // Tray slots in use, by category: a bundle takes one slot for all it holds.
  const slotsUsed = new Map<string, number>();
  let tray = 0;
  const budget = k.trayCapacity - k.traySlack;
  let claimed = 0;

  const reach = new Map<string, number>();
  // The things each open basket is made of: all free when it opened, so it can always be filled.
  const members = new Map<number, Set<number>>();
  const reserved = new Set<number>();
  const choose = (cat: string): number[] => {
    const left = unclaimed.get(cat)!;
    const p = claimed / total;
    const least = Math.round(cats.least + (cats.most - 2 - cats.least) * p);
    const most = Math.round(cats.mid + (cats.most - cats.mid) * p);
    // The lookalikes' own categories come as small baskets, often, so one taken for its twin soon has a home.
    const want = Math.min(left, held.has(cat) ? HELD_SIZE : least + Math.floor(rng.next() * (most - least + 1)));
    const mine = pile.items().filter((it) => catOf(it) === cat && !reserved.has(it.id));
    const chosen = new Set<number>();
    let size = parked.get(cat) ?? 0;
    // What's free now first; then things only under what open baskets (or this one) are made of, which come
    // free as those fill: so a basket that opens can always be filled, with no digging.
    const clear = (it: Item) => pile.blockersOf(it.id).every((b) => reserved.has(b.id) || chosen.has(b.id));
    for (const it of rng.shuffle(mine.filter((x) => pile.isFree(x.id)))) if (size < want) (chosen.add(it.id), size++);
    for (const it of [...mine].sort((x, y) => y.z - x.z)) if (size < want && !chosen.has(it.id) && clear(it)) (chosen.add(it.id), size++);
    // The last few of a category all to hand: one basket for them, not a small leftover; late in the room,
    // a whole category's rest at once, so the room ends on bigger baskets.
    if (left - size > 0 && ((left - size < cats.least && !held.has(cat)) || (left - size < 2 && held.has(cat)) || (p > LATE_WHOLE && left <= most + 2))) {
      const rest = new Set(chosen);
      for (const it of [...mine].sort((x, y) => y.z - x.z)) if (!rest.has(it.id) && pile.blockersOf(it.id).every((b) => reserved.has(b.id) || rest.has(b.id))) rest.add(it.id);
      if (rest.size + (parked.get(cat) ?? 0) >= left) return [...rest];
      // At the very end, the rest of it even where some must be dug out.
      if (p > LAST_DIG && tray === 0) return mine.map((it) => it.id);
    }
    if (size === 0) {
      // Nothing of it to hand: things of it still to be dug for.
      for (const it of rng.shuffle(mine)) if (chosen.size < Math.min(left, cats.least)) chosen.add(it.id);
    }
    return [...chosen];
  };
  const seenFull = new Set<number>();
  const openBasket = () => {
    const shut = new Set(open().map((b) => b.cat));
    reach.clear();
    for (const it of pile.freeItems()) reach.set(catOf(it), (reach.get(catOf(it)) ?? 0) + n(it));
    const ready = [...unclaimed].filter(([c, left]) => left > 0 && !shut.has(c) && (!late.has(c) || unlocked()) && (!held.has(c) || heldOpen()));
    for (const id of reserved) {
      const it = pile.get(id);
      if (it) reach.set(catOf(it), Math.max(0, (reach.get(catOf(it)) ?? 0) - n(it)));
    }
    if (!ready.length) return false;
    // Whatever waits in the tray first; otherwise mostly what can be reached now, so a run seldom waits
    // on a buried basket with the tray full; and the bigger categories more often.
    const waiting = ready.filter(([c]) => (parked.get(c) ?? 0) > 0);
    const at = ([c]: [string, number]) => (reach.get(c) ?? 0) + (parked.get(c) ?? 0);
    const small = Math.round(cats.least + (cats.most - 2 - cats.least) * (claimed / total));
    const reachable = ready.filter((p) => at(p) > 0);
    // Nothing kept for now can make a proper basket: open the kept categories early rather than ask for scraps.
    if (!early && !unlocked() && !ready.some((p) => at(p) >= Math.min(small, p[1]))) {
      early = true;
      return openBasket();
    }
    // Only when nothing left to open can be reached does a basket open that must be dug for.
    const pool = waiting.length ? waiting : !k.buried && reachable.length ? reachable : ready;
    // A category that can only make a small basket now waits, where there's another to open.
    const clash = (c: string) => [...(apart.get(c) ?? [])].some((o) => shut.has(o));
    // Baskets filled since the last one opened: a lookalike's own basket likes to come right after its twin's,
    // so one taken for its twin waits in the tray only a little.
    const justFilled = new Set<string>();
    baskets.forEach((b, i) => {
      if (b.got === b.size && !seenFull.has(i)) (seenFull.add(i), justFilled.add(b.cat));
    });
    // And a lookalike out in the open soon has its own basket, once its twin's is down.
    const due = new Set<string>();
    if (cats.twinOf) for (const it of pile.freeItems()) if (cats.twinOf(it.kind) && !reserved.has(it.id)) due.add(catOf(it));
    const follows = (c: string) => due.has(c) || [...(apart.get(c) ?? [])].some((o) => justFilled.has(o));
    // Once the shelf has been full, a basket may ask for what there is least of to hand, so it has to be dug for.
    const deep = !!k.buried && baskets.length >= k.window && rng.chance(k.buried);
    const weight = (p: [string, number]) => (deep ? (1 / (0.15 + at(p) / Math.max(1, p[1]))) ** 2 * Math.sqrt(p[1]) : (at(p) >= Math.min(small, p[1]) ? at(p) + 0.25 * p[1] : 0.05) + 0.01) * (clash(p[0]) ? APART : follows(p[0]) ? FOLLOW : 1);
    let roll = rng.next() * pool.reduce((a, p) => a + weight(p), 0);
    const [cat] = pool.find((p) => (roll -= weight(p)) <= 0) ?? pool[pool.length - 1]!;
    const ids = choose(cat);
    const size = ids.reduce((a, id) => a + n(pile.get(id)!), parked.get(cat) ?? 0);
    for (const id of ids) reserved.add(id);
    members.set(baskets.length, new Set(ids));
    unclaimed.set(cat, unclaimed.get(cat)! - size);
    claimed += size;
    const got = parked.get(cat) ?? 0;
    tray -= slotsUsed.get(cat) ?? 0;
    parked.delete(cat);
    slotsUsed.delete(cat);
    baskets.push({ cat, size, got });
    return true;
  };
  const roomIn = (it: Item) => {
    const at = baskets.findIndex((b) => b.got < b.size && members.get(baskets.indexOf(b))?.has(it.id));
    return at >= 0 ? baskets[at] : undefined;
  };
  // Lifting it out of turn is fine only if a basket still to open will take it.
  const canPark = (it: Item) => !reserved.has(it.id) && !it.fragile && (!late.has(catOf(it)) || unlocked()) && (!held.has(catOf(it)) || heldOpen()) && tray < budget && !open().some((b) => b.cat === catOf(it)) && (unclaimed.get(catOf(it)) ?? 0) >= (parked.get(catOf(it)) ?? 0) + n(it);

  const order: Item[] = [];
  const pick = (from: Item[]) => (search ? searchPick(from, order, search, rng) : rng.pick(from));
  while (pile.size) {
    // A basket whose things all waited in the tray fills as it opens, and the next one opens after it.
    while (open().length < k.window && openBasket());
    const free = pile.freeItems();
    const wanted = free.filter((it) => roomIn(it));
    let parkable = free.filter(canPark);
    // Everything to hand is kept for later: open those categories now rather than wait with nothing to do.
    if (!wanted.length && !parkable.length && !early) {
      early = true;
      if (open().length < k.window) continue;
      parkable = free.filter(canPark);
    }
    // Out of turn by choice only with a tray slot to spare, so a run never has to dig with the tray full.
    const dig = parkable.length > 0 && (wanted.length === 0 || (tray < budget - 1 && rng.chance(Math.min(0.95, k.outOfOrder) * 0.5)));
    if (dig && !wanted.length) {
      // Nothing wanted is free: lift what lies on wanted things.
      const onWanted = new Set<number>();
      for (const under of pile.items()) if (open().some((b) => b.cat === catOf(under))) for (const b of pile.blockersOf(under.id)) onWanted.add(b.id);
      const lifting = parkable.filter((it) => onWanted.has(it.id));
      if (lifting.length) parkable = lifting;
    }
    if (!dig && !wanted.length) return null;
    const it = pick(dig ? parkable : wanted);
    order.push(it);
    pile.remove(it.id);
    if (dig) {
      parked.set(catOf(it), (parked.get(catOf(it)) ?? 0) + n(it));
      slotsUsed.set(catOf(it), (slotsUsed.get(catOf(it)) ?? 0) + 1);
      tray++;
    } else roomIn(it)!.got += n(it);
  }
  if (tray !== 0 || baskets.some((b) => b.got !== b.size) || [...unclaimed.values()].some((v) => v !== 0)) return null;
  const categories: Record<string, string> = {};
  for (const it of items) categories[it.kind] = catOf(it);
  const spec = {
    trayCapacity: k.trayCapacity,
    window: k.window,
    items: items.map((it) => it.toData()),
    baskets: baskets.map((b) => Array.from({ length: b.size }, () => `${CATEGORY}${b.cat}`)),
    stacks: [],
    categories,
    ...(cover ? { cover: cover.rule, furniture: cover.furniture } : {}),
  };
  const witness = order.map((it) => it.id);
  return replay(spec as unknown as LevelSpec, witness) ? { baskets: spec.baskets, witness, categories } : null;
}

/**
 * Turns about `share` of the things into lookalikes: each takes the place of a thing of its twin's kind,
 * with its size and pose, and is drawn as the twin until its own art is in. Deeper things are picked
 * more often, so few turn up early in the room.
 */
export function toLookalikes(items: readonly Item[], share: number, catalog: ItemCatalog, artOf: (kind: string) => SpriteArt, rng: Rng, sitsOut: readonly string[] = []): Item[] {
  const fakesOf = new Map<string, string[]>();
  for (const k of catalog.all()) if (k.imitates && !sitsOut.includes(k.id)) (fakesOf.get(k.imitates) ?? fakesOf.set(k.imitates, []).get(k.imitates)!).push(k.id);
  // Those the plans place themselves (the pencil, the party blowers) count toward the share.
  const placed = items.filter((it) => catalog.has(it.kind) && catalog.get(it.kind).imitates).length;
  const want = Math.max(0, Math.round(share * items.length) - placed);
  const zs = items.map((it) => it.z).sort((a, b) => a - b);
  const depth = (it: Item) => 1 - zs.indexOf(it.z) / Math.max(1, zs.length - 1);
  // A deeper thing (lower in draw order) is about three times as likely as one on top.
  const pool = rng.shuffle(items.filter((it) => fakesOf.has(it.kind) && !(it.count && it.count > 1))).sort((a, b) => depth(b) * (0.5 + rng.next()) - depth(a) * (0.5 + rng.next()));
  const pick = new Set(pool.slice(0, want).map((it) => it.id));
  return items.map((it) => {
    if (!pick.has(it.id)) return it;
    const fake = rng.pick(fakesOf.get(it.kind)!);
    const d = it.toData();
    // Its own picture once the art has one; until then, its twin's.
    const own = Object.keys(artOf(fake)).length > 0;
    return Item.from({ ...d, kind: fake, ...(own ? (d.look ? { look: undefined } : {}) : { look: d.look ?? it.kind }) });
  });
}
