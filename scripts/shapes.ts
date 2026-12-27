/**
 * Builds src/data/shapes.json: each item sprite's drawn outline as a small grid, so covering
 * follows what's really drawn instead of a circle. Run after new item art lands: npm run shapes
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { GRID, type ShapeData } from '../src/core/Shapes';
import { decodePng } from './png';

/** Alpha above this counts as drawn: soft edges and faint shadows don't cover anything. */
const SOLID = 96;
const G = Number(process.env.GRID ?? GRID);
const OUT = G === GRID ? "src/data/shapes.json" : `src/data/shapes${G}.json`;


const manifest = JSON.parse(readFileSync('public/art/manifest.json', 'utf8')) as {
  items: Record<string, { file: string; w: number; h: number; anchor: [number, number]; footprintRadius?: number }>;
};
const out: Record<string, ShapeData> = {};
for (const [kind, info] of Object.entries(manifest.items)) {
  const { w, h, px } = decodePng(readFileSync(`public/art/${info.file}`));
  const foot = info.footprintRadius ?? Math.hypot(info.w, info.h) / 2;
  // A drawing kept only at HD is sampled in its own pixels and measured in native ones.
  const cw = info.w / G;
  const ch = info.h / G;
  const sx0 = w / info.w;
  const sy0 = h / info.h;
  const rows: string[] = [];
  for (let j = 0; j < G; j++) {
    let bits = 0;
    for (let i = 0; i < G; i++) {
      // A cell is drawn when most of its sample points are solid.
      let solid = 0;
      for (let sy = 0; sy < 3; sy++)
        for (let sx = 0; sx < 3; sx++) {
          const x = Math.min(w - 1, Math.floor((i + (sx + 0.5) / 3) * cw * sx0));
          const y = Math.min(h - 1, Math.floor((j + (sy + 0.5) / 3) * ch * sy0));
          if (px[(y * w + x) * 4 + 3]! > SOLID) solid++;
        }
      if (solid >= 5) bits |= 1 << i;
    }
    rows.push((bits >>> 0).toString(16).padStart(G / 4, '0'));
  }
  // Grid geometry in item radii: the drawn sprite spans `foot` native pixels per radius.
  out[kind] = { x0: -info.anchor[0] / foot, y0: -info.anchor[1] / foot, cw: cw / foot, ch: ch / foot, rows: rows.join(''), ...(G === GRID ? {} : { foot }) };
}
writeFileSync(OUT, JSON.stringify(out));
console.log(`wrote ${Object.keys(out).length} shapes`);
