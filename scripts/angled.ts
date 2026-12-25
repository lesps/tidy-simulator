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

