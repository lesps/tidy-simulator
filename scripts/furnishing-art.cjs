/**
 * What every piece of furniture bought on the upgrade tree shares when it's drawn: the brushes, the
 * turned camera, slabs of wood, and putting its art, its things and its icon into public/art, the
 * manifest and src/data/scenes. A piece is one script that hands `publish` its drawings.
 */
const fs = require('fs');
const path = require('path');
const { createCanvas, Path2D } = require('@napi-rs/canvas');

const ART = path.join(__dirname, '../public/art');
const LINE = '#9a6a6e';
const EDGE = '#b08a88';

function kit(c) {
  c.lineJoin = 'round';
  c.lineCap = 'round';
  const ink = (path2d, f, st = LINE, w = 1.3) => {
    if (f) { c.fillStyle = f; c.fill(path2d); }
    if (st) { c.strokeStyle = st; c.lineWidth = w; c.stroke(path2d); }
  };
  const P = (d, f, st, w) => ink(new Path2D(d), f, st, w);
  const C = (x, y, r, f, st, w, ry = r) => { const p = new Path2D(); p.ellipse(x, y, r, ry, 0, 0, 7); ink(p, f, st, w); };
  const R = (x, y, w, h, r, f, st, lw) => { const p = new Path2D(); p.roundRect(x, y, w, h, r); ink(p, f, st, lw); };
  const lg = (y0, y1, ...s) => { const g = c.createLinearGradient(0, y0, 0, y1); s.forEach((q, i) => g.addColorStop(i / (s.length - 1), q)); return g; };
  const at = (x, y, a, f) => { c.save(); c.translate(x, y); c.rotate(a); f(); c.restore(); };
  const paw = (x, y, s, f) => { C(x, y + 1.2 * s, 2.5 * s, f, null, 0, 2.1 * s); for (const [dx, dy] of [[-2.9, -1.2], [-1.05, -2.9], [1.05, -2.9], [2.9, -1.2]]) C(x + dx * s, y + dy * s, 1.05 * s, f, null, 0, 1.3 * s); };
  const shine = (x, y, r, ry = r, a = 0.45) => C(x, y, r, `rgba(255,255,255,${a})`, null, 0, ry);
  return { c, P, C, R, lg, at, paw, shine };
}

const SCALE = 10;
function drawThing(t, s) {
  const [w, h] = [t.w + 2, t.h + 2];
  const cv = createCanvas(Math.round(w * s), Math.round(h * s));
  const c = cv.getContext('2d');
  c.setTransform(s, 0, 0, s, (w / 2) * s, (h / 2) * s);
  t.draw(kit(c));
  return cv;
}
/** The drawn box in the thing's own px. */
function boxOf(cv, s) {
  const { data, width, height } = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height);
  let [x0, y0, x1, y1] = [width, height, 0, 0];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3] > 96) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return [x0 / s, y0 / s, x1 / s, y1 / s];
}

const CAM = { theta: (32 * Math.PI) / 180, e: 0.62, k: 0.86 };
const [COS, SIN] = [Math.cos(CAM.theta), Math.sin(CAM.theta)];
/** The room to the screen, from the piece's near left corner on the floor. */
const S = (x, y, z = 0) => [COS * x + SIN * y, CAM.e * SIN * x - CAM.e * COS * y - CAM.k * z];
/** The picture a piece needs: its box as the camera sees it, and `pad` px round it. */
const layerOf = ({ w, d, h }, pad) => ({ w: Math.ceil(COS * w + SIN * d + 2 * pad), base: +(CAM.e * COS * d + CAM.k * h + pad).toFixed(2), h: Math.ceil(CAM.e * COS * d + CAM.k * h + CAM.e * SIN * w + 2 * pad) });

/** Brushes that follow the camera: `flat` draws lying down, `wall` standing against the back wall, `slab` a round-cornered board. */
function solid(c) {
  const on = (m, at, f) => { c.save(); c.transform(...m, ...at); f(); c.restore(); };
  const flat = (x, y, z, f) => on([COS, CAM.e * SIN, SIN, -CAM.e * COS], S(x, y, z), f);
  const wall = (x, y, z, f) => on([COS, CAM.e * SIN, 0, -CAM.k], S(x, y, z), f);
  const slab = (x0, x1, y0, y1, z0, z1, r, top, side) => {
    const shape = () => { const p = new Path2D(); p.roundRect(x0, y0, x1 - x0, y1 - y0, r); return p; };
    const lay = (z, f, line) => flat(0, 0, z, () => { const p = shape(); if (line) { c.strokeStyle = EDGE; c.lineWidth = line; c.stroke(p); } if (f) { c.fillStyle = f; c.fill(p); } });
    for (let z = z0; z <= z1; z += 0.5) lay(z, null, 2.6);
    for (let z = z0; z < z1; z += 0.5) lay(z, side);
    lay(z1, EDGE); lay(z1, top);
    flat(0, 0, z1, () => { const p = new Path2D(); p.roundRect(x0 + 3, y0 + 3, x1 - x0 - 6, y1 - y0 - 6, Math.max(1, r - 3)); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 1.2; c.stroke(p); });
  };
  return { flat, wall, slab };
}

/** The piece at `s` px to one room px. */
function pieceAt(piece, s) {
  const l = layerOf(piece.size, piece.pad);
  const cv = createCanvas(l.w * s, l.h * s);
  const c = cv.getContext('2d');
  c.setTransform(s, 0, 0, s, piece.pad * s, l.base * s);
  piece.draw(c);
  return cv;
}

/** Its solid pixels, one bit per room px, as scripts/angled.ts has them for the art side's pieces. `also` are ellipses drawn live. */
function maskOf(piece, s = 4) {
  const cv = pieceAt(piece, s);
  const l = layerOf(piece.size, piece.pad);
  const { data } = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height);
  const bits = new Uint8Array(Math.ceil((l.w * l.h) / 8));
  for (let y = 0; y < l.h; y++)
    for (let x = 0; x < l.w; x++) {
      let on = (piece.also ?? []).some(([cx, cy, rx, ry]) => ((x + 0.5 - piece.pad - cx) / rx) ** 2 + ((y + 0.5 - l.base - cy) / ry) ** 2 < 1);
      for (let j = 0; j < s && !on; j++) for (let i = 0; i < s; i++) if (data[((y * s + j) * cv.width + x * s + i) * 4 + 3] > 96) { on = true; break; }
      if (on) bits[(y * l.w + x) >> 3] |= 1 << ((y * l.w + x) & 7);
    }
  return Buffer.from(bits).toString('base64');
}

function iconAt(icon, px) {
  const cv = createCanvas(px, px);
  const c = cv.getContext('2d');
  c.scale(px / 32, px / 32);
  icon(kit(c));
  return cv;
}

/** Writes it all: `id` on the tree, `category` of its things, the piece, the things and the icon. */
function publish({ id, name, made, category, piece, things, icon }) {
  const file = path.join(ART, 'manifest.json');
  const text = fs.readFileSync(file, 'utf8');
  const m = JSON.parse(text);
  for (const [kind, t] of Object.entries(things)) {
    if (m.items[kind] && m.items[kind].made !== made) throw new Error(`${kind} is another room's: pick another id`);
    const hd = drawThing(t, SCALE);
    fs.writeFileSync(path.join(ART, `items/${kind}.png`), drawThing(t, 1).toBuffer('image/png'));
    fs.writeFileSync(path.join(ART, `items/${kind}@${SCALE}x.png`), hd.toBuffer('image/png'));
    const b = boxOf(hd, SCALE);
    const [w, h] = [t.w + 2, t.h + 2];
    m.items[kind] = { file: `items/${kind}.png`, fileHD: `items/${kind}@${SCALE}x.png`, hdScale: SCALE, name: t.name, w, h, anchor: [w / 2, h / 2], bbox: [Math.floor(b[0]), Math.floor(b[1]), Math.ceil(b[2]), Math.ceil(b[3])], footprintRadius: +(Math.hypot(b[2] - b[0], b[3] - b[1]) / 2 * 0.84).toFixed(2), sizeClass: t.px > 50 ? 'M' : 'S', color: t.color, screenPx: t.px, room: 'kitchen', category, style: 'kawaii-b', made };
  }
  const l = layerOf(piece.size, piece.pad);
  const sprite = `trn4_kitchen_set_${piece.name}_body`;
  const base = `kitchen_set_${piece.name}_body`;
  fs.writeFileSync(path.join(ART, `turned4/${base}.png`), pieceAt(piece, 4).toBuffer('image/png'));
  fs.writeFileSync(path.join(ART, `turned4/zoom/${base}_z0_0.png`), pieceAt(piece, 8).toBuffer('image/png'));
  m.ui[sprite] = { file: `turned4/${base}.png`, fileHD: `turned4/${base}.png`, set: 4, hdScale: 4, name: `${piece.name} body`, w: l.w, h: l.h, anchor: [0, 0], view: 'turned', room: 'kitchen', zoom: { scale: 8, tile: 1024, cols: 1, rows: 1, dir: 'turned4/zoom/' }, made };
  fs.writeFileSync(path.join(ART, `ui/tree_${id}.png`), iconAt(icon, 32).toBuffer('image/png'));
  fs.writeFileSync(path.join(ART, `ui/tree_${id}@8x.png`), iconAt(icon, 256).toBuffer('image/png'));
  m.ui[`tree_${id}`] = { file: `ui/tree_${id}.png`, fileHD: `ui/tree_${id}@8x.png`, hdScale: 8, name, w: 32, h: 32, anchor: [16, 16], bbox: [4, 3, 28, 28], local: true };
  const out = { size: piece.size, pad: piece.pad, base: l.base, container: false, ...(piece.hung ? { hung: true } : {}), surfaces: piece.surfaces, layers: [{ layer: 'body', id: sprite, w: l.w, h: l.h, mask: maskOf(piece) }] };
  fs.writeFileSync(path.join(__dirname, `../src/data/scenes/${made}.json`), JSON.stringify(out));
  fs.writeFileSync(file, JSON.stringify(m, null, /\n( +)/.exec(text)?.[1].length) + (text.endsWith('\n') ? '\n' : ''));
}

module.exports = { ART, LINE, EDGE, kit, solid, S, drawThing, boxOf, pieceAt, iconAt, publish, Path2D };
