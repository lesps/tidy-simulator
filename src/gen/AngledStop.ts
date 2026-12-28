/**
 * Builds a stop at the angled camera from stories: a room plan (one of the area's layouts, maybe
 * mirrored), a main story with a second one to borrow from, and scenes moved onto whichever surfaces
 * fit them, so two stops of the same area differ at a glance. The scenes are written relative to their
 * surface (u along it, v into it) and only placed here; filling, baskets and the difficulty band are
 * the scene builder's.
 */
import type { FurnitureData } from '../core/Level';
import type { ItemCatalog } from '../core/ItemCatalog';
import type { DifficultyProfile } from './DifficultyCurve';
import type { CategoryBaskets } from './SceneStop';
import { Rng } from './Rng';
import { CAMERA, drawKey, floorSurface, lensDepth, lensFrom, lensProject, type Lens, Piece, project, ROOM_DEPTH, SQUARE_ON, standInLayers, Surface, surfacesOf, thingKey } from './Angled';
import { buildSceneStop, ComposedSlot, SceneStop, SpriteArt } from './SceneStop';

/** One slot of a scene file, relative to the front-left of the scene's footprint, in room px. */
export interface SceneSlot {
  id: string;
  x: number;
  y: number;
  layer?: number;
  pose: string;
  tilt?: [number, number];
  px: number;
  accepts: string[];
  required?: boolean;
  inside?: boolean;
  maxPx?: number;
  twin?: string;
}

/** A scene as the art side writes it: what it's on, its stories and its footprint. */
export interface SceneFile {
  id: string;
  host: 'top' | 'shelf' | 'floor';
  pieces: string[];
  story: string[];
  size: [number, number];
  mirror?: boolean;
  slots: SceneSlot[];
  /** Things that rolled off onto the floor in front of the piece: y negative is in front of its front edge. */
  spill?: { slots: SceneSlot[] };
}

/** An area at the angled camera: its pieces, the room plans they can stand in, and its scenes. */
export interface AngledArea {
  area: string;
  width: number;
  pieces: (Omit<Piece, 'x0' | 'x1' | 'd0' | 'd1'> & { w: number; depth: number; holds: string[] })[];
  /** Each plan's front-left corner per piece, by id; a piece left out isn't in that plan. */
  layouts: { name: string; at: Record<string, [number, number]> }[];
  scenes: SceneFile[];
}

export interface Composition {
  layout: string;
  mirrored: boolean;
  story: string;
  second: string;
  scenes: string[];
  slots: ComposedSlot[];
  furniture: FurnitureData[];
}

/** A scene's footprint is squeezed this far at most to fit a surface. */
const SQUEEZE = 0.8;
/** How much more likely the main story's scenes are than the second's, and the second's than any other. */
const WEIGHT = { main: 6, second: 2, other: 1 };

/** The surface kinds a scene can go on, from what it was written for. */
function fitsSurface(scene: SceneFile, s: Surface, piece: AngledArea['pieces'][number] | undefined): boolean {
  if (scene.host === 'floor') return s.kind === 'floor';
  if (scene.host === 'shelf') return s.kind === 'shelf';
  if (!piece) return false;
  // Bags and crates hold their own scenes; seats and small tops hold scenes written for one.
  return scene.pieces.some((p) => piece.holds.includes(p)) && s.kind !== 'shelf' && s.kind !== 'floor';
}

export function compose(area: AngledArea, rng: Rng): Composition {
  const plan = rng.pick(area.layouts);
  const mirrored = rng.chance(0.5);
  const pieces: Piece[] = [];
  for (const p of area.pieces) {
    const at = plan.at[p.id];
    if (!at) continue;
    // Mirrored on screen, not in the world: deeper things are drawn further right.
    const x0 = mirrored ? Math.max(8, area.width - at[0] - p.w - 0.2 * (2 * at[1] + p.depth)) : at[0];
    pieces.push({ ...p, x0, x1: x0 + p.w, d0: at[1], d1: at[1] + p.depth });
  }
  const stories = [...new Set(area.scenes.flatMap((s) => s.story))].filter((s) => s !== 'everyday');
  const story = rng.pick(stories);
  const second = rng.pick(stories.filter((s) => s !== story).concat('everyday'));
  const weight = (s: SceneFile) => (s.story.includes(story) ? WEIGHT.main : s.story.includes(second) ? WEIGHT.second : WEIGHT.other);
  const used = new Set<string>();
  const slots: ComposedSlot[] = [];
  const names: string[] = [];
  let instance = 0;
  const pieceOf = (s: Surface) => area.pieces.find((p) => p.id === s.piece);
  const solid = pieces.filter((p) => p.shape !== 'table' && p.shape !== 'stool' && p.shape !== 'rug');
  // A spot on the floor that isn't inside a cupboard, crate or counter: under a table is fine.
  const open = (x: number, d: number) => !solid.some((p) => x > p.x0 - 6 && x < p.x1 + 6 && d > p.d0 - 6 && d < p.d1 + 6);

  const place = (scene: SceneFile, s: Surface, left: number, width: number, extra?: { piece: Piece }) => {
    const [sw, sh] = scene.size;
    const k = Math.min(1, width / sw);
    const flip = scene.mirror !== false && rng.chance(0.5);
    const depth = s.d1 - s.d0;
    const tag = `${instance++}:`;
    const lay = (sl: SceneSlot, d: number, x: number, h: number, surf: Surface, hostD?: number) => {
      const q = project(x, d, h);
      const [lo, hi] = sl.tilt ?? [0, 0];
      slots.push({
        fill: sl.id.replace(/_\d+$/, ''),
        x: q.x,
        y: q.y,
        layer: sl.layer ?? 1,
        pose: sl.pose,
        lean: (lo + rng.next() * (hi - lo)) * (flip ? -1 : 1),
        kinds: sl.accepts,
        size: sl.px,
        flip: flip || undefined,
        anchor: 'base',
        z: thingKey(surf, d, sl.layer ?? 1, hostD),
        required: sl.required,
        inside: sl.inside,
        maxPx: sl.maxPx,
        slot: tag + sl.id,
        twin: sl.twin ? tag + sl.twin : undefined,
      });
    };
    const where = scene.slots.map((sl) => {
      const u = (flip ? sw - sl.x : sl.x) * k;
      // On a shelf things stand near the front, where the board above doesn't hide them.
      const v = (sl.y / Math.max(1, sh)) * depth * (s.kind === 'shelf' ? 0.35 : 0.85) + 4;
      return { sl, x: left + u, d: s.d0 + v };
    });
    for (const w of where) {
      if (s.kind === 'floor' && !open(w.x, w.d)) continue;
      // A thing on another is drawn just after the nearest lower thing it rests on.
      const layer = w.sl.layer ?? 1;
      const host = layer > 1 ? where.filter((o) => (o.sl.layer ?? 1) < layer).sort((a, b) => Math.hypot(a.x - w.x, a.d - w.d) - Math.hypot(b.x - w.x, b.d - w.d))[0] : undefined;
      lay(w.sl, w.d, w.x, s.h, s, host?.d);
    }
    // What rolled out of a bag or crate lies on the floor in front of it.
    if (extra && scene.spill) {
      const floor = floorSurface(area.width);
      for (const sl of scene.spill.slots) {
        const x = extra.piece.x0 + (flip ? sw - sl.x : sl.x) * k;
        const d = Math.max(floor.d0, extra.piece.d0 + sl.y / CAMERA.dy);
        if (open(x, d)) lay(sl, d, x, 0, floor);
      }
    }
    used.add(scene.id);
    names.push(scene.id);
  };

  const pickFor = (s: Surface, room: number) => {
    const fits = area.scenes.filter((sc) => fitsSurface(sc, s, pieceOf(s)) && sc.size[0] * SQUEEZE <= room);
    const fresh = fits.filter((sc) => !used.has(sc.id));
    const pool = fresh.length ? fresh : fits;
    if (!pool.length) return null;
    let roll = rng.next() * pool.reduce((a, sc) => a + weight(sc), 0);
    for (const sc of pool) if ((roll -= weight(sc)) <= 0) return sc;
    return pool[pool.length - 1]!;
  };

  const surfaces = rng.shuffle(pieces.flatMap(surfacesOf));
  surfaces.sort((a, b) => b.x1 - b.x0 - (a.x1 - a.x0));
  for (const s of surfaces) {
    // Scenes side by side along the surface while they fit.
    let left = s.x0;
    for (let tries = 0; tries < 4 && s.x1 - left > 30; tries++) {
      const sc = pickFor(s, s.x1 - left);
      if (!sc) break;
      const width = Math.min(sc.size[0], s.x1 - left);
      const piece = pieces.find((p) => p.id === s.piece);
      place(sc, s, left, width, s.kind === 'inside' && piece ? { piece } : undefined);
      left += width + 8;
    }
  }
  // A few floor scenes where the floor is open, under tables included.
  const floor = floorSurface(area.width);
  const floorScenes = area.scenes.filter((sc) => sc.host === 'floor');
  for (let n = 0; n < 2 && floorScenes.length; n++) {
    const sc = rng.pick(floorScenes);
    const left = floor.x0 + rng.next() * Math.max(0, floor.x1 - floor.x0 - sc.size[0]);
    const d0 = floor.d0 + rng.next() * (ROOM_DEPTH * 0.45);
    place(sc, { ...floor, d0, d1: d0 + sc.size[1] / CAMERA.dy, frontD: d0 }, left, sc.size[0]);
  }

  const furniture: FurnitureData[] = pieces.map((p) => {
    const layers = standInLayers(p);
    const pts = layers.flatMap((l) => (l.faces ?? []).flatMap((f) => f.poly));
    const xs = pts.map((q) => q[0]);
    const ys = pts.map((q) => q[1]);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { sprite: `angled_${area.area}_${p.id}`, x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, layers };
  });
  return { layout: plan.name, mirrored, story, second, scenes: names, slots, furniture };
}

/** A whole stop at the angled camera: its composition, then the scene builder's filling, baskets and band. */
export function buildAngledStop(
  area: AngledArea,
  catalog: ItemCatalog,
  profile: DifficultyProfile,
  artOf: (kind: string) => SpriteArt,
  seed: string,
  opts: { playouts?: number; sizes?: Record<string, number>; poseOf?: (kind: string) => string | undefined; categories?: CategoryBaskets; lookalikes?: number } = {},
): SceneStop & { composition: Composition } {
  const c = compose(area, Rng.fromString(`angled:${seed}`));
  const stop = buildSceneStop({ area: area.area, furniture: [], scenes: [{ scene: c.story, host: 'mixed', story: [c.story], slots: c.slots }] }, catalog, profile, artOf, seed, {
    ...opts,
    angled: c.furniture,
    width: area.width,
  });
  return { ...stop, composition: c };
}

/** The art side's finished area: its pieces as rendered layers and its slots in world and screen px. */
export interface AngledTarget {
  slots: {
    piece: string;
    surface: string;
    id: string;
    pose: string;
    lean: number;
    px: number;
    accepts: string[];
    world: [number, number, number];
    screen: [number, number];
    n: number;
    scene: string;
    /** The slot it rests on, where the artist set it. */
    host?: number;
    /** Its place in the art's own draw order, where the art gives one (a turned camera's footprint order). */
    rank?: number;
    /** A drawing of its own at this camera (a turned item), shown at `lookPx` as drawn: not leaned, flipped or squashed. */
    look?: string;
    lookPx?: number;
  }[];
}

/** A stack drawn as one sprite, picked up as one thing that counts as `count` of its base kind. */
export type Bundles = Record<string, { base: string; count: number }>;

/**
 * The area with each drawn stack's place holding one ordinary thing of its base kind: posed, sized and
 * drawn as the plan's own slots of that kind are (one on the same surface if there is one), where the
 * stack stood. The art keeps no bundles, so nothing is counted as more than one.
 */
export function singlesOf(target: AngledTarget, art: AngledArt): { target: AngledTarget; art: AngledArt } {
  const bundles = art.bundles;
  if (!bundles) return { target, art };
  const slots = target.slots.map((s) => {
    const b = bundles[s.id];
    if (!b) return s;
    const like = target.slots.filter((o) => o.id === b.base);
    const t = like.find((o) => o.surface === s.surface) ?? like[0];
    const { look: _look, lookPx: _lookPx, ...rest } = s;
    return {
      ...rest,
      id: b.base,
      accepts: [b.base],
      ...(t ? { pose: t.pose, lean: 0, px: t.px, ...(t.look ? { look: t.look, lookPx: t.lookPx } : {}) } : {}),
    };
  });
  const { bundles: _b, ...plain } = art;
  return { target: { ...target, slots }, art: plain };
}

export interface AngledArt {
  /** The room's backdrop: a file wider and taller than the room by its bleed (left, top). */
  background?: { id: string; bleed: [number, number]; scale?: number; floor?: number };
  /** How wide the room is, when it isn't 640. */
  width?: number;
  /** Drawn this much larger than the art: things and furniture alike, so their sizes keep to each other. */
  zoom?: number;
  /** How far the room runs on below the tray, for the player to drag up into reach, when it isn't `STRIP`. */
  below?: number;
  /** A room bigger than the screen, where finding things is the game: baskets' things are spread around it. */
  search?: boolean;
  /** How high up the frame things may be drawn, when the room is drawn for the shelf (else `ROOM_BOX.top`). */
  top?: number;
  /** The least of itself a thing must show past the things in front of it, where the room asks for it. */
  leastShown?: number;
  /** Stacks drawn as one sprite, by the slot's drawn id. */
  bundles?: Bundles;
  /** The camera it was drawn with, when it isn't today's square-on one. */
  lens?: Lens;
  pieces: {
    name: string;
    X: number;
    Y: number;
    d: number;
    split: boolean;
    x: number;
    y: number;
    w: number;
    hpx: number;
    layers: { layer: 'body' | 'front'; id: string }[];
    surfaces: Record<string, [number, number, number, number, number]>;
    /** Each layer's place in the art's draw order, where the art gives one. */
    ranks?: Partial<Record<'body' | 'front', number>>;
  }[];
}

/** Lying flat, drawn from the front: squashed to the floor's 0.72 after turning. Discs are drawn as they are. */
export const SQUASHED = new Set(['cutter_star', 'cutter_heart', 'cutter_gingerbread', 'cutter_fluted', 'oven_mitt', 'rolling_pin', 'wooden_spoon', 'whisk', 'spoon', 'fork', 'knife', 'spatula', 'ladle', 'bread_baguette', 'banana']);

/** How far an angled room may run on below the tray, for the player to drag up into reach. */
export const STRIP = 130;

/** What sits in a bag, a crate or on a piece's lower shelf goes before the piece's front. */
const LOW = new Set(['inside', 'shelf', 'lower', 'under']);

/**
 * The slots and furniture layers of the art side's finished area, with draw keys: the floor holds a thing
 * at its own depth; a piece holds it at its front, its body drawn first, then what's inside it or low on
 * it, then its front, then what stands on top; a thing resting on another goes just after it.
 */
export function targetComposition(target: AngledTarget, art: AngledArt): { slots: ComposedSlot[]; furniture: FurnitureData[] } {
  const pieces = new Map(art.pieces.map((p) => [p.name, p]));
  const lens = art.lens ?? SQUARE_ON;
  // Where the art gives its own draw order for every thing and piece, it is used as is: a turned camera
  // sorts by footprints, which depth alone can't. Ranks become keys far below today's depth keys' scale.
  const ranked = target.slots.length > 0 && target.slots.every((s) => s.rank !== undefined) && art.pieces.every((p) => p.layers.every((l) => p.ranks?.[l.layer] !== undefined));
  const rankKey = (r: number | undefined) => (r ?? 0) * 10;
  // Without the art's order, a piece sorts by the depth of its front corner along the view (square-on, its front).
  const front = (p: AngledArt['pieces'][number]) => lensDepth(lens, p.X, p.Y);
  const frontH = (p: AngledArt['pieces'][number]) => {
    const low = Object.entries(p.surfaces).filter(([k]) => LOW.has(k)).map(([, s]) => s[4]);
    const top = Object.entries(p.surfaces).filter(([k]) => !LOW.has(k)).map(([, s]) => s[4]);
    return top.length ? (Math.max(0, ...low) + Math.min(...top)) / 2 : 999;
  };
  const furniture: FurnitureData[] = art.pieces.map((p) => {
    const under = p.name === 'rug';
    return {
      sprite: p.layers[0]!.id,
      x: p.x,
      y: p.y,
      w: p.w,
      h: p.hpx,
      layers: p.layers.map((l) => ({ sprite: l.id, under, z: ranked ? rankKey(p.ranks?.[l.layer]) : l.layer === 'body' ? drawKey(front(p), 0, 0) : drawKey(front(p), frontH(p), 0) })),
    };
  });
  const bundles = art.bundles ?? {};
  const byN = new Map(target.slots.map((s) => [s.n, s]));
  // A drawn stack with no kind under it (a row of spice jars) is scenery the builder can't count: it and
  // what rests on it stay out.
  const unbundled = (s: AngledTarget['slots'][number]) => s.id.endsWith('_row') && !bundles[s.id];
  const dropped = new Set(target.slots.filter(unbundled).map((s) => s.n));
  for (let grew = true; grew; ) {
    grew = false;
    for (const s of target.slots) if (s.host !== undefined && dropped.has(s.host) && !dropped.has(s.n)) (dropped.add(s.n), (grew = true));
  }
  const sorted = target.slots.filter((s) => !dropped.has(s.n)).sort((a, b) => a.world[2] - b.world[2]);
  const keyOf = new Map<number, number>();
  const slots: ComposedSlot[] = [];
  for (const s of sorted) {
    const [x, y, z] = s.world;
    const p = pieces.get(s.piece);
    const sz = p?.surfaces[s.surface]?.[4] ?? 0;
    const named = s.host !== undefined ? byN.get(s.host) : undefined;
    // A thing packed in a bag or crate sits in it, however high the art set it; only one the art set on another is stacked.
    const stacked = !!named || (z > sz + 0.5 && s.surface !== 'inside');
    // What it rests on: the slot the artist set it on, or else the nearest slot under it on the same surface.
    const host =
      named ??
      (stacked
        ? sorted
            .filter((o) => o.piece === s.piece && o.surface === s.surface && o.world[2] < z - 0.25 && Math.hypot(o.world[0] - x, o.world[1] - y) < 26)
            .sort((a, b) => Math.hypot(a.world[0] - x, a.world[1] - y) - Math.hypot(b.world[0] - x, b.world[1] - y))[0]
        : undefined);
    const bundle = bundles[s.id];
    const own = s.look !== undefined;
    const at = lensDepth(lens, x, y);
    const base = p ? drawKey(front(p), sz, 500 - (at - front(p))) : drawKey(at, 0, 500);
    const key = ranked ? rankKey(s.rank) : host && keyOf.has(host.n) ? keyOf.get(host.n)! + 0.01 + (z - host.world[2]) * 0.001 : base;
    keyOf.set(s.n, key);
    const flat = s.pose === 'flat' || s.pose === 'disc' || (s.pose === 'long' && SQUASHED.has(s.id));
    const squashed = !own && (s.pose === 'flat' || s.pose === 'long') && SQUASHED.has(s.id);
    // Art lying flat turns with the camera: squashed things by its turn, things drawn from above by its tilt.
    // The turned plans' angles turn counter-clockwise, as the art side's tools turn them; the canvas turns clockwise.
    const spin = art.lens ? -1 : 1;
    const lean = own ? 0 : spin * (s.lean - (squashed ? lens.turn : s.pose === 'flat' ? lens.tilt : 0));
    slots.push({
      fill: s.id,
      x: s.screen[0],
      y: s.screen[1],
      layer: stacked ? 2 : 1,
      pose: s.pose,
      lean,
      kinds: bundle ? [bundle.base] : s.accepts,
      size: own ? s.lookPx ?? s.px : s.px,
      anchor: flat ? 'centre' : 'base',
      z: key,
      ...(bundle ? { count: bundle.count, look: s.id } : {}),
      ...(own ? { look: s.look, still: true } : {}),
      inside: !!p && p.split && LOW.has(s.surface),
      // A bag or crate is never left empty: what's packed in it stays.
      required: !!p && p.split && s.surface === 'inside' ? true : undefined,
      slot: `n${s.n}`,
      piece: s.piece,
      depth: lensDepth(lens, x, y) * (art.zoom ?? 1),
      squash: squashed ? lens.squash : undefined,
      on: host ? `n${host.n}` : undefined,
    });
  }
  return { slots, furniture };
}

/** A stop from the art side's finished area: its own room, with the scene builder's filling, baskets and band. */
export function buildTargetStop(
  target: AngledTarget,
  art: AngledArt,
  catalog: ItemCatalog,
  profile: DifficultyProfile,
  artOf: (kind: string) => SpriteArt,
  seed: string,
  opts: { playouts?: number; sizes?: Record<string, number>; poseOf?: (kind: string) => string | undefined; categories?: CategoryBaskets; lookalikes?: number; cover?: 'eye' } = {},
): SceneStop {
  const c = targetComposition(target, art);
  // At a zoom, every kind's one size grows with the room.
  const k = art.zoom ?? 1;
  if (k !== 1 && opts.sizes) opts = { ...opts, sizes: Object.fromEntries(Object.entries(opts.sizes).map(([kind, px]) => [kind, px * k])) };
  const stop = buildSceneStop({ area: 'kitchen', furniture: [], scenes: [{ scene: 'target', host: 'mixed', story: [], slots: c.slots }] }, catalog, profile, artOf, seed, { ...opts, angled: c.furniture, width: art.width ?? 640, below: art.below ?? STRIP, search: art.search, ...(art.top !== undefined ? { top: art.top } : {}), ...(art.leastShown ? { leastShown: art.leastShown } : {}) });
  // A bag, crate or basket with nothing in it is left out of the room, so none shows empty. At the turned
  // camera the art sets heaps spilling from them, so they stay: one left bare is only one whose things
  // fell past the room's edge.
  const used = new Set(art.lens ? art.pieces.map((p) => p.name) : stop.slotOf.map((s) => s.piece));
  const holds = (p: AngledArt['pieces'][number]) => p.split || 'inside' in p.surfaces;
  const empty = new Set(art.pieces.filter((p) => holds(p) && !used.has(p.name)).map((p) => p.layers[0]!.id));
  if (empty.size) stop.spec.furniture = (stop.spec.furniture ?? []).filter((f) => !empty.has(f.sprite));
  if (art.background) stop.spec.backdrop = { sprite: art.background.id, x: -art.background.bleed[0], y: -art.background.bleed[1], ...(art.background.scale ? { scale: art.background.scale } : {}), ...(art.background.floor ? { floor: art.background.floor } : {}) };
  return stop;
}

/** One piece of a furniture set: its size, its art's box around it, where things rest on it, and its layers. */
export interface SetPiece {
  size: { w: number; d: number; h: number };
  pad: number;
  base: number;
  container: boolean;
  /** On the wall, with the floor free under it. */
  hung?: boolean;
  surfaces: Record<string, [number, number, number, number, number]>;
  layers: { layer: 'body' | 'front'; id: string; w: number; h: number }[];
}

/** The art side's furniture set, room plans and their slots, as synced. */
export interface AngledSet {
  /** The art side's camera notes for these plans: square-on (dx, dy, F) or turned (theta, elevation, ...). */
  camera?: Parameters<typeof lensFrom>[0];
  set: Record<string, SetPiece>;
  plans: Record<string, { name: string; backWall: number; room: { id: string; topLeft: [number, number] }; pieces: Record<string, { x: number; y: number; ranks?: Partial<Record<'body' | 'front', number>> }> }>;
  slots: Record<string, AngledTarget['slots']>;
  bundles?: Bundles;
}

/**
 * One room plan as an area to build from, cut to a window of the plan `width` wide from `x0`: its pieces
 * placed from the set, its backdrop, and the slots whose things lie in the window and in reach.
 */
export function planArea(
  data: AngledSet,
  key: string,
  x0 = 0,
  width = 640,
  lowest = CAMERA.floorY + 20,
  /** Shown this much larger, with the art's y 580 (the tray's top) drawn at `bottom`: things then reach down behind the tray. */
  frame: { zoom?: number; bottom?: number; below?: number; search?: boolean; top?: number; leastShown?: number; floor?: number } = {},
): { target: AngledTarget; art: AngledArt } {
  const plan = data.plans[key]!;
  const lens = data.camera ? lensFrom(data.camera) : SQUARE_ON;
  const k = frame.zoom ?? 1;
  const bottom = frame.bottom ?? 580;
  const below = frame.below ?? STRIP;
  const tx = (x: number) => (x - x0) * k;
  const ty = (y: number) => bottom - (580 - y) * k;
  const pieces = Object.entries(plan.pieces).map(([name, at]) => {
    const p = data.set[name]!;
    const body = p.layers[0]!;
    const at0 = lensProject(lens, at.x, at.y, 0);
    return {
      name,
      X: at.x,
      Y: at.y,
      d: p.size.d,
      split: p.container,
      x: tx(at0.x - p.pad),
      y: ty(at0.y - p.base),
      w: body.w * k,
      hpx: body.h * k,
      layers: p.layers.map((l) => ({ layer: l.layer, id: l.id })),
      surfaces: p.surfaces,
      ...(at.ranks ? { ranks: at.ranks } : {}),
    };
  });
  const slots = [...data.slots[key]!, ...openHolderSlots(data, key, lens)]
    .filter((s) => s.screen[0] >= x0 + 6 && s.screen[0] <= x0 + width - 6 && s.screen[1] <= lowest && ty(s.screen[1]) <= 580 + below - 10)
    .map((s) => ({ ...s, px: s.px * k, ...(s.lookPx ? { lookPx: s.lookPx * k } : {}), screen: [tx(s.screen[0]), ty(s.screen[1])] as [number, number] }));
  const [bx, by] = plan.room.topLeft;
  return {
    target: { slots },
    art: { pieces, width: Math.round(width * k), zoom: k, ...(below !== STRIP ? { below } : {}), ...(frame.search ? { search: true } : {}), ...(frame.top !== undefined ? { top: frame.top } : {}), ...(frame.leastShown ? { leastShown: frame.leastShown } : {}), ...(data.bundles ? { bundles: data.bundles } : {}), ...(data.camera?.theta !== undefined ? { lens } : {}), background: { id: plan.room.id, bleed: [-tx(bx), -ty(by)], ...(k !== 1 ? { scale: k } : {}), ...(frame.floor ? { floor: frame.floor } : {}) } },
  };
}

/** What a crate, box, bag or basket the art left empty holds, by its name: so that none stands open and bare. */
const PACKED: [RegExp, [string, string, number][]][] = [
  [/^box/, [['plate', 'stand', 66], ['bowl', 'stand', 48], ['glass', 'stand', 38]]],
  [/^(bag|tote)/, [['bread_boule', 'stand', 60], ['croissant', 'stand', 38], ['apple', 'round', 33]]],
  [/./, [['apple', 'round', 33], ['pear', 'round', 37], ['orange', 'round', 33], ['lemon', 'round', 33], ['peach', 'round', 33], ['plum', 'round', 33]]],
];

/**
 * Slots for the open crates, boxes, bags and baskets a plan's art leaves empty: three things set along the
 * middle of each one's inside, drawn after its body and before its front.
 */
export function openHolderSlots(data: AngledSet, key: string, lens: Lens): AngledTarget['slots'] {
  const plan = data.plans[key]!;
  const used = new Set(data.slots[key]!.map((s) => s.piece));
  const out: AngledTarget['slots'] = [];
  let n = 900000;
  for (const [name, at] of Object.entries(plan.pieces)) {
    const inside = data.set[name]?.surfaces.inside;
    if (!inside || used.has(name)) continue;
    const [u0, u1, v0, v1, z] = inside;
    const kinds = PACKED.find(([re]) => re.test(name))![1];
    const first = Rng.fromString(`packed:${key}:${name}`).int(kinds.length);
    const body = at.ranks?.body ?? 0;
    const front = at.ranks?.front ?? body + 1;
    for (let i = 0; i < 3; i++) {
      const [id, pose, px] = kinds[(first + i) % kinds.length]!;
      const x = at.x + u0 + ((u1 - u0) * (i + 1)) / 4;
      const y = at.y + (v0 + v1) / 2 + (i === 1 ? 4 : -2);
      const q = lensProject(lens, x, y, z + 4);
      out.push({ piece: name, surface: 'inside', id, pose, lean: 0, px, accepts: [id], world: [x, y, z + 4], screen: [q.x, q.y], n: n++, scene: 'packed', rank: body + ((front - body) * (i + 1)) / 4 });
    }
  }
  return out;
}

/** Which of the room's plans a stop uses: one of them by its seed, so stops rotate through them. */
export function planFor(data: AngledSet, seed: string): string {
  const keys = Object.keys(data.plans).sort();
  return Rng.fromString(`plan:${seed}`).pick(keys);
}

/**
 * The smaller room being tried: a window of a plan 480 wide from x 40, things to just above the tray's
 * reach, shown 1.25 times larger with the art's tray line drawn at 680, so the room fills the screen top
 * to bottom and what lies behind the tray comes up with a drag.
 */
export const SMALL_ROOM = [40, 480, 640, { zoom: 1.25, bottom: 680 }] as const;

/**
 * The big room: a whole plan as one room to move around in, shown 1.25 times larger, the art's tray line
 * drawn at 680 and the room running on far below it. Finding things is the game: each basket's things are
 * spread around it.
 */
export const BIG_ROOM = [0, 640, 900, { zoom: 1.25, bottom: 680, below: 420, search: true }] as const;

/** The smaller big room (Quick tidy): the middle 480 of a plan, as tall and as much for searching. */
export const QUICK_ROOM = [80, 480, 900, { zoom: 1.25, bottom: 680, below: 420, search: true }] as const;

/** At the turned camera, a free thing shows at least this much of itself past what stands in front of it. */
export const LEAST_SHOWN = 0.2;

/**
 * The big room at the turned camera: a whole plan, shown 1.12 times larger so its things are no smaller on
 * screen than the square-on room's (they're drawn 15% bigger, but that room is shown 1.25 times larger).
 * The art's y 150, where its first things are, is drawn just under the shelf (which ends at 102), and the
 * room runs on under the tray as far as its lowest things need to come clear of it (at 590). Its floor
 * runs on below the art with the boards lined up: they rise one to one, about 35.4 px apart across, so
 * three boards down (106 px) they line up again.
 */
export const TURNED_ROOM = [0, 640, 900, { zoom: 1.12, bottom: 592, below: 250, search: true, top: 106, leastShown: LEAST_SHOWN, floor: 106 }] as const;

/** The smaller turned room (Quick tidy): the right-hand 506 of a plan, where the fuller plans' heaps make it no harder than its catch. */
export const TURNED_QUICK = [134, 506, 900, { zoom: 1.12, bottom: 592, below: 250, search: true, top: 106, leastShown: LEAST_SHOWN, floor: 106 }] as const;
