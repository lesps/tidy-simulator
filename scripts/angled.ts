// Brings the art side's angled areas into the game: copies each area's room and furniture layers (the
// manifest's "angled" section) into public/art/angled with manifest entries, writes the pieces with
// one-bit solid masks (alpha > 0) to src/data/scenes, and copies the area's target slots.
// sync-art runs this too, so an art sync keeps them; scripts/sync-angled.ts runs it alone.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { decodePng } from './png';

interface Layer { file: string; hdScale: number; w: number; h: number; topLeft: [number, number] }
interface Piece {
  id: string;
  world: { x: number; y: number; w: number; d: number; h: number };
  container: boolean;
  layers: Record<string, Layer>;
  surfaces: Record<string, { u0: number; u1: number; v0: number; v1: number; z: number }>;
}

/** Native-size solid mask from an HD layer: a room px is solid when any of its HD pixels shows. */
function mask(path: string, w: number, h: number, k: number): string {
  const png = decodePng(readFileSync(path));
  const bits = new Uint8Array(Math.ceil((w * h) / 8));
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      let solid = false;
      for (let b = 0; b < k && !solid; b++)
        for (let a = 0; a < k && !solid; a++) {
          const x = i * k + a;
          const y = j * k + b;
          if (x < png.w && y < png.h && png.px[(y * png.w + x) * 4 + 3]! > 0) solid = true;
        }
      if (solid) bits[(j * w + i) >> 3]! |= 1 << ((j * w + i) & 7);
    }
  return Buffer.from(bits).toString('base64');
}

/**
 * Whether an outline still fits a picture: nothing outlined where the picture shows nothing, and every pixel
 * at least half solid inside the outline or on its edge. A sharper re-export moves edges by under a pixel and
 * adds a faint glow; an outline that still fits is kept, since the outlines are the room's rules and saved
 * runs depend on them (test/furnitureMasks.test.ts checks the same).
 */
export function maskFits(old: string, path: string, w: number, h: number, k: number): boolean {
  const png = decodePng(readFileSync(path));
  const bits = Buffer.from(old, 'base64');
  const on = (i: number, j: number) => i >= 0 && j >= 0 && i < w && j < h && ((bits[(j * w + i) >> 3]! >> ((j * w + i) & 7)) & 1) === 1;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      let most = 0;
      for (let b = 0; b < k; b++)
        for (let a = 0; a < k; a++) {
          const x = i * k + a;
          const y = j * k + b;
          if (x < png.w && y < png.h) most = Math.max(most, png.px[(y * png.w + x) * 4 + 3]!);
        }
      if (on(i, j) && most === 0) return false;
      if (!on(i, j) && most >= 128 && ![-1, 0, 1].some((di) => [-1, 0, 1].some((dj) => on(i + di, j + dj)))) return false;
    }
  return true;
}

export function syncAngled(src: string, dest = resolve('public/art')): number {
  const art = JSON.parse(readFileSync(join(src, 'manifest.json'), 'utf8'));
  const manifest = JSON.parse(readFileSync(join(dest, 'manifest.json'), 'utf8'));
  const area = art.angled?.['kitchen-counter'];
  if (!area) return 0;
  const copy = (file: string) => {
    mkdirSync(dirname(join(dest, file)), { recursive: true });
    copyFileSync(join(src, file), join(dest, file));
  };
  // Angled entries from an earlier sync go; this area's come back below.
  for (const [id, info] of Object.entries(manifest.ui as Record<string, { view?: string }>)) if (info.view === 'angled') delete manifest.ui[id];
  const room = area.room;
  copy(room.file);
  manifest.ui.ang_bg_kitchen = { file: room.file, fileHD: room.file, hdScale: room.hdScale, name: 'Kitchen (angled)', w: room.w, h: room.h, anchor: [0, 0], view: 'angled', room: 'kitchen' };
  const pieces = Object.entries(area.pieces as Record<string, Piece>).map(([name, p]) => {
    const layers = Object.entries(p.layers).map(([layer, l]) => {
      copy(l.file);
      const id = `ang_kitchen_counter_${name}_${layer}`;
      manifest.ui[id] = { file: l.file, fileHD: l.file, hdScale: l.hdScale, name: `${name} ${layer}`, w: l.w, h: l.h, anchor: [0, 0], view: 'angled', room: 'kitchen' };
      return { layer, id, mask: mask(join(src, l.file), l.w, l.h, l.hdScale) };
    });
    const body = p.layers.body!;
    return {
      name,
      X: p.world.x,
      Y: p.world.y,
      d: p.world.d,
      split: p.container,
      x: body.topLeft[0],
      y: body.topLeft[1],
      w: body.w,
      hpx: body.h,
      layers,
      surfaces: Object.fromEntries(Object.entries(p.surfaces).map(([k, s]) => [k, [s.u0, s.u1, s.v0, s.v1, s.z]])),
    };
  });
  writeFileSync(join(dest, 'manifest.json'), JSON.stringify(manifest));
  writeFileSync('src/data/scenes/kitchen-angled-art.json', JSON.stringify({ background: { id: 'ang_bg_kitchen', bleed: [-room.topLeft[0], -room.topLeft[1]] }, pieces }) + '\n');
  writeFileSync('src/data/scenes/kitchen-angled-target.json', readFileSync(join(src, 'angled-kitchen-target.json'), 'utf8'));
  return pieces.length;
}


interface SetPiece {
  id: string;
  size: { w: number; d: number; h: number };
  pad: number;
  base: number;
  container: boolean;
  layers: Record<string, { file: string; hdScale: number; w: number; h: number }>;
  surfaces: Record<string, { u0: number; u1: number; v0: number; v1: number; z: number }>;
}

/**
 * The art side's furniture set and room plans for an angled room: each piece unplaced with its layers
 * (masks from alpha), each plan's backdrop and piece positions, and the plans' slots.
 */
export function syncAngledSet(src: string, dest = resolve('public/art')): number {
  const art = JSON.parse(readFileSync(join(src, 'manifest.json'), 'utf8'));
  const room = art.angled?.kitchen;
  if (!room) return 0;
  const manifest = JSON.parse(readFileSync(join(dest, 'manifest.json'), 'utf8'));
  const copy = (file: string) => {
    mkdirSync(dirname(join(dest, file)), { recursive: true });
    copyFileSync(join(src, file), join(dest, file));
  };
  const set = Object.fromEntries(
    Object.entries(room.set as Record<string, SetPiece>).map(([name, p]) => [
      name,
      {
        size: p.size,
        pad: p.pad,
        base: p.base,
        container: p.container,
        surfaces: Object.fromEntries(Object.entries(p.surfaces).map(([k, s]) => [k, [s.u0, s.u1, s.v0, s.v1, s.z]])),
        layers: Object.entries(p.layers).map(([layer, l]) => {
          copy(l.file);
          const id = `ang_kitchen_set_${name}_${layer}`;
          manifest.ui[id] = { file: l.file, fileHD: l.file, hdScale: l.hdScale, name: `${name} ${layer}`, w: l.w, h: l.h, anchor: [0, 0], view: 'angled', room: 'kitchen' };
          return { layer, id, w: l.w, h: l.h, mask: mask(join(src, l.file), l.w, l.h, l.hdScale) };
        }),
      },
    ]),
  );
  const plans = Object.fromEntries(
    Object.entries(room.plans as Record<string, { name: string; backWall: number; room: { file: string; hdScale: number; w: number; h: number; topLeft: [number, number] }; pieces: Record<string, { x: number; y: number }> }>).map(([key, p]) => {
      copy(p.room.file);
      const id = `ang_kitchen_plan_${key}_room`;
      manifest.ui[id] = { file: p.room.file, fileHD: p.room.file, hdScale: p.room.hdScale, name: `Kitchen plan ${key}`, w: p.room.w, h: p.room.h, anchor: [0, 0], view: 'angled', room: 'kitchen' };
      return [key, { name: p.name, backWall: p.backWall, room: { id, topLeft: p.room.topLeft }, pieces: p.pieces }];
    }),
  );
  writeFileSync(join(dest, 'manifest.json'), JSON.stringify(manifest));
  // The plans' slots, with only what the builder reads.
  const keep = ['piece', 'surface', 'id', 'pose', 'lean', 'px', 'accepts', 'world', 'screen', 'n', 'required', 'filler', 'host', 'scene', 'rank'];
  const slotFile = JSON.parse(readFileSync(join(src, 'angled-kitchen-plans.json'), 'utf8'));
  const slots = Object.fromEntries(
    (slotFile.plans as { key: string; slots: Record<string, unknown>[] }[]).map((p) => [
      p.key,
      capRepeats(p.slots.map((s) => Object.fromEntries(keep.filter((k) => s[k] !== undefined).map((k) => [k, s[k]])))),
    ]),
  );
  // Bundles: a stack drawn as one sprite, counted as so many of its base kind.
  const bundles = Object.fromEntries(
    Object.entries(art.items as Record<string, { bundle?: { base: string; count: number } }>)
      .filter(([, e]) => e.bundle)
      .map(([id, e]) => [id, e.bundle]),
  );
  writeFileSync('src/data/scenes/kitchen-angled-set.json', JSON.stringify({ camera: room.camera, set, plans, slots, bundles }) + '\n');
  return Object.keys(plans).length;
}

/** No kind fills more than this many slots in a plan as drawn: past it, loose filler slots take a look-alike. */
export const REPEAT_CAP = 10;

/** What a filler slot of an over-used kind takes instead: kinds of the same pose and about its size. */
const SWAP_FOR: Record<string, string[]> = { egg: ['tomato', 'lemon', 'plum', 'orange', 'apple'] };

/**
 * Keeps a plan from repeating one kind too often: past `REPEAT_CAP`, the kind's loose filler slots (on
 * nothing, holding nothing) are redrawn as its look-alikes in turn, later slots first.
 */
export function capRepeats<T extends Record<string, unknown>>(slots: T[]): T[] {
  const held = new Set(slots.map((s) => s.host).filter((h) => h !== undefined));
  const count = new Map<string, number>();
  for (const s of slots) count.set(s.id as string, (count.get(s.id as string) ?? 0) + 1);
  const out = slots.map((s) => ({ ...s }));
  for (const [kind, swaps] of Object.entries(SWAP_FOR)) {
    let over = (count.get(kind) ?? 0) - REPEAT_CAP;
    let turn = 0;
    for (let i = out.length - 1; i >= 0 && over > 0; i--) {
      const s = out[i]!;
      if (s.id !== kind || s.scene !== 'filler' || s.host !== undefined || held.has(s.n as never)) continue;
      const to = swaps[turn++ % swaps.length]!;
      Object.assign(s, { id: to, accepts: [to] });
      over--;
    }
  }
  return out;
}

/** Where a sprite's drawing is, in its native px: its alpha's box, from the HD file. */
function drawnBox(path: string, k: number): [number, number, number, number] {
  const png = decodePng(readFileSync(path));
  let x0 = png.w, y0 = png.h, x1 = -1, y1 = -1;
  for (let y = 0; y < png.h; y++)
    for (let x = 0; x < png.w; x++)
      if (png.px[(y * png.w + x) * 4 + 3]! > 0) (x0 = Math.min(x0, x), y0 = Math.min(y0, y), x1 = Math.max(x1, x), y1 = Math.max(y1, y));
  return [Math.floor(x0 / k), Math.floor(y0 / k), Math.ceil((x1 + 1) / k) - 1, Math.ceil((y1 + 1) / k) - 1];
}

/** Which set of turned plans the art folder holds now: the first (0.27) is kept beside it, as local art. */
export const TURNED_SET_SYNCED = 4;

/** The id a turned item's drawing goes by: `turned_` and its kind. */
export const turnedLook = (kind: string) => `turned_${kind}`;

/**
 * The art side's turned Kitchen (the manifest's "turned" section): its furniture set and plans as for
 * syncAngledSet, the camera in the lens's terms, each piece's draw ranks, and the items drawn again
 * at the turned camera as their own sprites (`turned_<kind>`), with each slot of one saying which
 * sprite it shows and at what size, so it is drawn at the plain sprite's scale.
 */
export function syncTurnedSet(src: string, dest = resolve('public/art'), version = TURNED_SET_SYNCED, plansFile?: string): number {
  const art = JSON.parse(readFileSync(join(src, 'manifest.json'), 'utf8'));
  const room = art.turned?.kitchen;
  if (!room) return 0;
  const manifest = JSON.parse(readFileSync(join(dest, 'manifest.json'), 'utf8'));
  // Each set of turned plans keeps its own pictures, so a run started on an earlier set keeps its room:
  // this set's files go in their own folder, under ids of their own; earlier sets' are kept as local art.
  const dir = `turned${version}`;
  const to = (file: string) => file.replace(/^turned\//, `${dir}/`);
  const pre = `trn${version}`;
  const copy = (file: string) => {
    mkdirSync(dirname(join(dest, to(file))), { recursive: true });
    copyFileSync(join(src, file), join(dest, to(file)));
  };
  // A sharper copy for zooming in, where the art cut one: its tiles copied beside the picture's, and the
  // manifest told where they are (build/ZOOM-ART.md).
  type Zoom = { scale: number; tile: number; cols: number; rows: number; dir: string };
  const zoomOf = (file: string, z?: Zoom) => {
    if (!z) return {};
    const stem = file.replace(/^.*\//, '').replace(/(@\d+x)?\.png$/, '');
    for (let r = 0; r < z.rows; r++) for (let c = 0; c < z.cols; c++) copy(`${z.dir}${stem}_z${c}_${r}.png`);
    return { zoom: { ...z, dir: to(z.dir) } };
  };
  for (const section of [manifest.ui, manifest.items] as Record<string, { view?: string; set?: number }>[])
    for (const [id, info] of Object.entries(section)) if (info.view === 'turned' && (info.set === version || section === manifest.items)) delete section[id];
  // Today's outlines, kept where they still fit the new pictures.
  const was = new Map<string, string>();
  try {
    const old = JSON.parse(readFileSync('src/data/scenes/kitchen-turned-set.json', 'utf8'));
    for (const p of Object.values(old.set) as { layers: { id: string; mask: string }[] }[]) for (const l of p.layers) was.set(l.id, l.mask);
  } catch {
    // No room file yet: every outline is new.
  }
  const outline = (id: string, path: string, w: number, h: number, k: number) => {
    const old = was.get(id);
    return old && maskFits(old, path, w, h, k) ? old : mask(path, w, h, k);
  };
  const set = Object.fromEntries(
    Object.entries(room.set as Record<string, SetPiece>).map(([name, p]) => [
      name,
      {
        size: p.size,
        pad: p.pad,
        base: p.base,
        container: p.container,
        surfaces: Object.fromEntries(Object.entries(p.surfaces).map(([k, s]) => [k, [s.u0, s.u1, s.v0, s.v1, s.z]])),
        layers: Object.entries(p.layers).map(([layer, l]) => {
          copy(l.file);
          const id = `${pre}_kitchen_set_${name}_${layer}`;
          manifest.ui[id] = { file: to(l.file), fileHD: to(l.file), set: version, hdScale: l.hdScale, name: `${name} ${layer}`, w: l.w, h: l.h, anchor: [0, 0], view: 'turned', room: 'kitchen', ...zoomOf(l.file, (l as { zoom?: Zoom }).zoom) };
          return { layer, id, w: l.w, h: l.h, mask: outline(id, join(src, l.file), l.w, l.h, l.hdScale) };
        }),
      },
    ]),
  );
  type PlanIn = { name: string; room: { file: string; hdScale: number; w: number; h: number; topLeft: [number, number] }; pieces: Record<string, { set?: string; x: number; y: number; rank?: Record<string, number> }> };
  // The lookalike release takes the art's copy of the plans with party things and the pencil in (`TURNED_PLANS`).
  const slotFile = JSON.parse(readFileSync(join(src, plansFile ?? room.plansFile), 'utf8'));
  const backWall = new Map((slotFile.plans as { key: string; backWall: number }[]).map((p) => [p.key, p.backWall]));
  const plans = Object.fromEntries(
    Object.entries(room.plans as Record<string, PlanIn>).map(([key, p]) => {
      copy(p.room.file);
      const id = `${pre}_kitchen_plan_${key}_room`;
      manifest.ui[id] = { file: to(p.room.file), fileHD: to(p.room.file), set: version, hdScale: p.room.hdScale, name: `Kitchen plan ${key} (turned)`, w: p.room.w, h: p.room.h, anchor: [0, 0], view: 'turned', room: 'kitchen', ...zoomOf(p.room.file, (p.room as { zoom?: Zoom }).zoom) };
      const pieces = Object.fromEntries(Object.entries(p.pieces).map(([name, at]) => [name, { x: at.x, y: at.y, ...(at.rank ? { ranks: at.rank } : {}) }]));
      return [key, { name: p.name, backWall: backWall.get(key) ?? 0, room: { id, topLeft: p.room.topLeft }, pieces }];
    }),
  );
  // Turned items: their drawing's box, and how much bigger it is than the plain sprite's, so a slot's size
  // (the plain sprite's longest side) scales the turned one by the same factor.
  const grow: Record<string, number> = {};
  for (const [kind, e] of Object.entries(room.items as Record<string, { fileHD: string; hdScale: number; w: number; h: number; face?: unknown }>)) {
    copy(e.fileHD);
    const b = drawnBox(join(src, e.fileHD), e.hdScale);
    const plain = art.items[kind] as { bbox?: number[]; w: number; h: number } | undefined;
    const pb = plain?.bbox ?? [0, 0, (plain?.w ?? 32) - 1, (plain?.h ?? 32) - 1];
    const longest = Math.max(b[2] - b[0], b[3] - b[1]);
    grow[kind] = longest / Math.max(1, Math.max(pb[2]! - pb[0]!, pb[3]! - pb[1]!));
    manifest.items[turnedLook(kind)] = {
      file: to(e.fileHD), fileHD: to(e.fileHD), hdScale: e.hdScale, name: `${kind} (turned)`, w: e.w, h: e.h,
      anchor: [(b[0] + b[2] + 1) / 2, (b[1] + b[3] + 1) / 2], bbox: b, footprintRadius: longest / 2, view: 'turned', room: 'kitchen',
      ...(e.face ? { face: e.face } : {}),
    };
  }
  writeFileSync(join(dest, 'manifest.json'), JSON.stringify(manifest));
  const keep = ['piece', 'surface', 'id', 'pose', 'lean', 'px', 'accepts', 'world', 'screen', 'n', 'required', 'filler', 'host', 'scene', 'rank'];
  const slots = Object.fromEntries(
    (slotFile.plans as { key: string; slots: Record<string, unknown>[] }[]).map((p) => [
      p.key,
      capRepeats(p.slots.map((s) => Object.fromEntries(keep.filter((k) => s[k] !== undefined).map((k) => [k, s[k]])))).map((s, i) => {
        const raw = p.slots[i]!;
        if (!raw.turnedSprite || grow[s.id as string] === undefined) return s;
        return { ...s, look: turnedLook(s.id as string), lookPx: Math.round((s.px as number) * grow[s.id as string]! * 10) / 10 };
      }),
    ]),
  );
  const bundles = Object.fromEntries(
    Object.entries(art.items as Record<string, { bundle?: { base: string; count: number } }>)
      .filter(([, e]) => e.bundle)
      .map(([id, e]) => [id, e.bundle]),
  );
  const c = room.camera as { turnDeg: number; elevation: number; height: number; scale: number; X0: number; F: number };
  const camera = { theta: c.turnDeg, elevation: c.elevation, height: c.height, scale: c.scale, x0: c.X0, F: c.F };
  writeFileSync('src/data/scenes/kitchen-turned-set.json', JSON.stringify({ camera, set, plans, slots, bundles }) + '\n');
  return Object.keys(plans).length;
}
