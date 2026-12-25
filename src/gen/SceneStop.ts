import { Item, ItemData } from '../core/Item';
import { ItemCatalog } from '../core/ItemCatalog';
import { FurnitureData, Level } from '../core/Level';
import { LayeredPile } from '../core/Pile';
import { DifficultyProfile } from './DifficultyCurve';
import { Grade, Grader } from './Grader';
import { GENERATOR_VERSION, LevelSpec } from './LevelGenerator';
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
}

/** Room px to pile units: view x = 30 + x * 300, view y = 150 + y * 300. */
const PILE_X = 30;
const PILE_Y = 150;
const PILE_W = 300;
/** How many tries a stop gets to land in its difficulty band. */
const ATTEMPTS = 24;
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
  opts: { playouts?: number; furniture?: (sprite: string) => { w: number; h: number } } = {},
): SceneStop {
  const rng = Rng.fromString(`v${GENERATOR_VERSION}:${seed}`);
  const grader = new Grader(opts.playouts ?? 160);
  const slots = area.scenes.flatMap((s) => s.slots).filter((s) => kindsFor(s.kinds, catalog).length > 0);
  const [lo, hi] = profile.targetBand;
  let outOfOrder = profile.outOfOrder;
  let window = profile.window;
  let traySlack = profile.traySlack;
  let best: SceneStop | null = null;
  const miss = (g: Grade) => Math.max(lo - g.threeStarRate, g.threeStarRate - hi, 0);
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const r = rng.fork(`attempt${attempt}`);
    // A miss keeps the same harder or easier settings and tries other fillings.
    const kept = keepSlots(slots, profile.t, r);
    const items = fill(kept, catalog, artOf, r);
    const built = basketsFor(items, { ...profile, outOfOrder, window, traySlack }, r);
    if (!built) continue;
    const spec: LevelSpec = {
      version: GENERATOR_VERSION,
      seed,
      trayCapacity: profile.trayCapacity,
      window,
      items: items.map((it) => it.toData()),
      baskets: built.baskets,
      stacks: [],
      furniture: area.furniture.map(([sprite, x, y]) => ({ sprite, x, y, ...(opts.furniture?.(sprite) ?? { w: 0, h: 0 }), top: true }) as FurnitureData),
      width: 640,
    };
    const grade = grader.grade(Level.fromSpec(spec), r.fork('grade'));
    const inBand = grade.threeStarRate >= lo && grade.threeStarRate <= hi;
    const stop: SceneStop = { spec, witness: built.witness, grade, inBand, slotOf: kept };
    if (!best || miss(grade) < miss(best.grade)) best = stop;
    if (inBand) return stop;
    // Too easy: more things wanted out of turn, then the perfect run allowed the whole tray, then fewer
    // baskets on show. Too hard: back the other way.
    if (grade.threeStarRate > hi) {
      if (outOfOrder < 0.9) outOfOrder = Math.min(0.9, outOfOrder + 0.1);
      else if (traySlack > 0) traySlack--;
      else if (window > 2) window--;
    } else if (window < profile.window) window++;
    else if (traySlack < profile.traySlack) traySlack++;
    else if (outOfOrder > 0) outOfOrder = Math.max(0, outOfOrder - 0.1);
  }
  if (!best) throw new Error(`could not build a stop from scenes for ${seed}`);
  return best;
}

/** The slots a stop fills: all the required ones, most of the rest, and a count that makes whole baskets. */
function keepSlots(slots: readonly ComposedSlot[], t: number, rng: Rng): ComposedSlot[] {
  const share = KEEP_LOW + (1 - KEEP_LOW) * t;
  const kept = slots.filter((s) => s.required || rng.chance(share));
  const spare = rng.shuffle(kept.filter((s) => !s.required && s.layer > 0));
  while (kept.length % 3 !== 0 && spare.length) kept.splice(kept.indexOf(spare.pop()!), 1);
  while (kept.length % 3 !== 0) kept.pop();
  return kept;
}

/** Fills each slot with a kind it accepts, sized and posed as drawn, and draws higher layers over lower ones. */
function fill(slots: readonly ComposedSlot[], catalog: ItemCatalog, artOf: (kind: string) => SpriteArt, rng: Rng): Item[] {
  const order = slots.map((s, i) => ({ s, i, key: s.z ?? s.layer * 1000 + s.y })).sort((a, b) => a.key - b.key);
  const zOf = new Map(order.map((o, rank) => [o.i, rank]));
  return slots.map((s, i) => {
    const kinds = kindsFor(s.kinds, catalog);
    const kind = catalog.has(s.fill) && kinds.includes(s.fill) && rng.chance(KEEP_DRAWN) ? s.fill : rng.pick(kinds);
    const art = artOf(kind);
    const r = pxToRadius(art, s.size);
    const base = (s.y - PILE_Y) / PILE_W;
    const y = s.anchor === 'base' ? base - halfHeight(art, r) : base;
    const it = new Item(i, kind, (s.x - PILE_X) / PILE_W, y, zOf.get(i)!, r);
    const lean = s.lean + (rng.next() - 0.5) * 6;
    if (Math.abs(lean) > 0.5) it.tilt = (lean * Math.PI) / 180;
    if (s.flip) it.flip = true;
    it.ground = s.anchor === 'base' ? base : y + halfHeight(art, r) * 0.5;
    return it;
  });
}

/**
 * Baskets from what covers what. A tap order that only ever takes uncovered things always exists,
 * because a higher layer is always drawn over a lower one. The baskets are written along that order:
 * most things go to a basket on show, and now and then one goes to a basket further back, so the
 * perfect run parks it in the tray until that basket slides in. That run is the witness, and it's
 * played through once more to be sure.
 */
function basketsFor(items: readonly Item[], k: DifficultyProfile, rng: Rng): { baskets: string[][]; witness: number[] } | null {
  const pile = new LayeredPile(items.map((it) => it.clone()));
  const order: Item[] = [];
  while (pile.size) {
    const free = pile.freeItems();
    // Mostly what's in front first, as a person tidying would.
    const it = rng.chance(0.6) ? free.reduce((a, b) => (b.y > a.y ? b : a)) : rng.pick(free);
    order.push(it);
    pile.remove(it.id);
  }
  const baskets: { kinds: string[]; parked: number }[] = [];
  const budget = k.trayCapacity - k.traySlack;
  let tray = 0;
  const open = () => baskets.filter((b) => b.kinds.length < 3);
  const shown = () => open().slice(0, k.window);
  // Room still to fill in the open baskets: never more than the things still to come.
  const short = () => open().reduce((a, b) => a + 3 - b.kinds.length, 0);
  order.forEach((it, at) => {
    const left = order.length - at;
    // Baskets on show to take things, as long as the things still to come can fill them.
    while (shown().length < k.window && short() + 3 <= left) baskets.push({ kinds: [], parked: 0 });
    const behind = open().slice(k.window).filter((b) => b.kinds.length < 3);
    const dig = tray < budget && rng.chance(Math.min(0.95, k.outOfOrder)) && (behind.length > 0 || short() + 3 <= left);
    let target = dig ? behind.find(() => rng.chance(0.6)) ?? (short() + 3 <= left ? undefined : behind[0]) : undefined;
    if (dig) {
      // Wanted by a basket that isn't on show yet: into the tray until it is.
      if (!target) baskets.push((target = { kinds: [], parked: 0 }));
      target.kinds.push(it.kind);
      target.parked++;
      tray++;
    } else {
      target = shown().find((x) => x.kinds.length < 3) ?? open().find((x) => x.kinds.length < 3);
      if (!target) baskets.push((target = { kinds: [], parked: 0 }));
      target.kinds.push(it.kind);
    }
    // Baskets that fill slide out; what was parked for the ones sliding in leaves the tray.
    for (const b of shown()) {
      tray -= b.parked;
      b.parked = 0;
    }
  });
  if (baskets.some((b) => b.kinds.length !== 3)) return null;
  const spec = { trayCapacity: k.trayCapacity, window: k.window, items: items.map((it) => it.toData()), baskets: baskets.map((b) => b.kinds), stacks: [] };
  const witness = order.map((it) => it.id);
  return replay(spec as unknown as LevelSpec, witness) ? { baskets: spec.baskets, witness } : null;
}

export type { ItemData };
