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
import { Rng } from './Rng';
import { CAMERA, floorSurface, Piece, project, ROOM_DEPTH, standInLayers, Surface, surfacesOf, thingKey } from './Angled';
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
  opts: { playouts?: number; sizes?: Record<string, number>; poseOf?: (kind: string) => string | undefined } = {},
): SceneStop & { composition: Composition } {
  const c = compose(area, Rng.fromString(`angled:${seed}`));
  const stop = buildSceneStop({ area: area.area, furniture: [], scenes: [{ scene: c.story, host: 'mixed', story: [c.story], slots: c.slots }] }, catalog, profile, artOf, seed, {
    ...opts,
    angled: c.furniture,
    width: area.width,
  });
  return { ...stop, composition: c };
}
