/**
 * Builds src/data/shapes.json: each item sprite's drawn outline as a small grid, so covering
 * follows what's really drawn instead of a circle. Run after new item art lands: npm run shapes
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { GRID, type ShapeData } from '../src/core/Shapes';

/** Alpha above this counts as drawn: soft edges and faint shadows don't cover anything. */
const SOLID = 96;

/** Decodes an 8-bit RGBA, non-interlaced PNG (all the item art) into its pixels. */
function decodePng(buf: Buffer): { w: number; h: number; px: Uint8Array } {
  let w = 0;
  let h = 0;
  const idat: Buffer[] = [];
  for (let at = 8; at < buf.length; ) {
    const len = buf.readUInt32BE(at);
    const type = buf.toString('ascii', at + 4, at + 8);
    const data = buf.subarray(at + 8, at + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      if (data[8] !== 8 || data[9] !== 6 || data[12] !== 0) throw new Error('only 8-bit RGBA, non-interlaced PNGs');
    } else if (type === 'IDAT') idat.push(data);
    at += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * 4;
  const px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)]!;
    for (let x = 0; x < stride; x++) {
      const v = raw[y * (stride + 1) + 1 + x]!;
      const a = x >= 4 ? px[y * stride + x - 4]! : 0;
      const b = y > 0 ? px[(y - 1) * stride + x]! : 0;
      const c = x >= 4 && y > 0 ? px[(y - 1) * stride + x - 4]! : 0;
      const p = a + b - c;
      const pa = Math.abs(p - a);
      const pb = Math.abs(p - b);
      const pc = Math.abs(p - c);
      const pred = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      px[y * stride + x] = (v + pred) & 255;
    }
  }
  return { w, h, px };
}

const manifest = JSON.parse(readFileSync('public/art/manifest.json', 'utf8')) as {
  items: Record<string, { file: string; w: number; h: number; anchor: [number, number]; footprintRadius?: number }>;
};
const out: Record<string, ShapeData> = {};
for (const [kind, info] of Object.entries(manifest.items)) {
  const { w, h, px } = decodePng(readFileSync(`public/art/${info.file}`));
  const foot = info.footprintRadius ?? Math.hypot(info.w, info.h) / 2;
  const cw = w / GRID;
  const ch = h / GRID;
  const rows: string[] = [];
  for (let j = 0; j < GRID; j++) {
    let bits = 0;
    for (let i = 0; i < GRID; i++) {
      // A cell is drawn when most of its sample points are solid.
      let solid = 0;
      for (let sy = 0; sy < 3; sy++)
        for (let sx = 0; sx < 3; sx++) {
          const x = Math.min(w - 1, Math.floor((i + (sx + 0.5) / 3) * cw));
          const y = Math.min(h - 1, Math.floor((j + (sy + 0.5) / 3) * ch));
          if (px[(y * w + x) * 4 + 3]! > SOLID) solid++;
        }
      if (solid >= 5) bits |= 1 << i;
    }
    rows.push(bits.toString(16).padStart(GRID / 4, '0'));
  }
  // Grid geometry in item radii: the drawn sprite spans `foot` native pixels per radius.
  out[kind] = { x0: -info.anchor[0] / foot, y0: -info.anchor[1] / foot, cw: cw / foot, ch: ch / foot, rows: rows.join('') };
}
writeFileSync('src/data/shapes.json', JSON.stringify(out));
console.log(`wrote ${Object.keys(out).length} shapes`);
