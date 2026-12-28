/**
 * Draws the Cat corner: its scratching post at the turned camera and the cat's things, as shapes, into
 * public/art and its manifest. Needs @napi-rs/canvas on NODE_PATH. Run: node scripts/cat-corner.cjs
 * The cat itself is drawn live by src/render/Cat.ts. Then run `npm run shapes` for the outlines.
 */
const fs = require('fs');
const path = require('path');
const { createCanvas, Path2D } = require('@napi-rs/canvas');

const ART = path.join(__dirname, '../public/art');
const LINE = '#9a6a6e';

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

/** Each thing around (0, 0): its box, its size in the room (the longest side), and how it's drawn. */
const THINGS = {
  toy_mouse: { name: 'Toy mouse', w: 44, h: 26, px: 40, color: 'blue', draw({ P, C, lg, shine }) {
    P('M13 5C19 9 21 2 17 -2C14 -5 18 -9 21 -7', null, LINE, 3.6);
    P('M13 5C19 9 21 2 17 -2C14 -5 18 -9 21 -7', null, '#ff9fb8', 1.7);
    P('M-20 6C-19 -2 -8 -11 3 -10C12 -9 16 -2 15 7C14 11 -14 11 -19 9C-21 8 -21 7 -20 6Z', lg(-10, 11, '#c9d8f4', '#9db4e3'));
    C(-4, -7, 5.2, '#b4c6ee'); C(-4, -6.6, 3, '#ffb9c9', null);
    C(-12.500, 1, 1.35, '#4a2a34', null, 0, 1.7); C(-12.1, 0.4, 0.45, '#fff', null);
    C(-20, 5.6, 1.9, '#ff8fab', LINE, 1); shine(4, -5.500, 4.6, 1.8);
    P('M2 2H9M5.500 -1.500V5.500', null, '#7f97cc', 1.5);
  } },
  bell_ball: { name: 'Bell ball', w: 28, h: 28, px: 29, color: 'yellow', draw({ c, P, C, lg, shine }) {
    C(0, 0, 12, lg(-12, 12, '#a8e6da', '#6cc6b8'));
    c.save(); const p = new Path2D(); p.arc(0, 0, 11.3, 0, 7); c.clip(p);
    for (const [x, y] of [[-6.500, -5.500], [6.500, -5.500], [0, 7.500], [-10.500, 5], [10.500, 5], [0, -12]]) { C(x, y, 3.7, '#4f8f8a', null); }
    c.restore();
    C(0, 0.4, 5.4, lg(-5, 6, '#ffe48c', '#f5b94a')); P('M0 1.2V5M-3.400 1H3.400', null, LINE, 1.2); C(0, 1.5, 1.1, LINE, null); shine(-1.8, -2, 1.5, 1.1, 0.7); shine(-5.5, -8.3, 2.6, 1.2);
  } },
  cat_fish: { name: 'Fish for the cat', w: 46, h: 28, px: 44, color: 'orange', draw({ P, C, lg, shine }) {
    P('M9 0L20 -10C22 -4 20 -2 18.500 0C20 2 22 5 20 11Z', lg(-10, 11, '#ffc58c', '#f79a5e'));
    P('M-21 1C-17 -9 -7 -12 0 -11C8 -10 13 -4 14 1C11 8 4 12 -3 11.500C-11 11 -18 8 -21 1Z', lg(-11, 12, '#ffd0a0', '#f9a264'));
    P('M-7 -9.500C-3 -4 -3 5 -7 10', null, 'rgba(190,100,60,.7)', 1.3);
    P('M1 -5L4.500 -1.500M4.500 -5L1 -1.500M2 3L5.500 6.500M5.500 3L2 6.500', null, '#fff3e2', 1.5);
    C(-13, -1.5, 1.6, '#4a2a34', null, 0, 1.9); C(-12.5, -2.200, 0.55, '#fff', null); shine(-1, -8, 4, 1.5);
    P('M-3 -11C-1 -16 6 -15 7 -9Z', '#ff8fab');
  } },
  feather_wand: { name: 'Feather wand', w: 20, h: 64, px: 66, color: 'purple', draw({ P, C, lg }) {
    P('M0 -4V29', null, LINE, 4.4); P('M0 -4V29', null, '#f3c998', 2.2); P('M0 18V29', null, LINE, 6.2); P('M0 18V29', null, '#ff9fb8', 4);
    P('M-1 -5C-10 -9 -10 -20 -7 -26C-2 -21 1 -13 1 -5Z', lg(-26, -5, '#c6b5f2', '#a48fe0')); P('M1 -5C10 -9 10 -20 7 -26C2 -21 -1 -13 -1 -5Z', lg(-26, -5, '#a8e6da', '#74cbbd'));
    P('M0 -4C-5.500 -12 -5 -23 0 -30C5 -23 5.500 -12 0 -4Z', lg(-30, -4, '#ffc3d1', '#ff91ad')); P('M0 -7V-22', null, 'rgba(154,80,110,.55)', 1.1); C(0, -3, 3.3, '#ffd56b');
  } },
  cat_collar: { name: 'Cat collar', w: 38, h: 30, px: 37, color: 'red', draw({ P, C, lg, shine }) {
    const ring = 'M-15.500 -3C-15.500 -15 15.500 -15 15.500 -3C15.500 8 -15.500 8 -15.500 -3Z';
    P(ring, null, LINE, 7.4); P(ring, null, '#f2707d', 4.8); P('M-14 -7C-9 -12.500 5 -13 11 -9.500', null, 'rgba(255,255,255,.4)', 1.4);
    for (const x of [-9.5, 9.5]) C(x, 4.300, 1.200, '#ffe9b0', null);
    C(0, 8.6, 5.3, lg(3, 14, '#ffe48c', '#f5b94a')); P('M-3.500 9.200H3.500M0 9.500V13', null, LINE, 1.2); shine(-1.800, 6.300, 1.400, 1, 0.7);
  } },
  cat_brush: { name: 'Cat brush', w: 24, h: 46, px: 45, color: 'teal', draw({ P, C, R, lg, paw, shine }) {
    R(-3.6, 2, 7.2, 19, 3.6, lg(2, 21, '#ffc3d1', '#ff91ad')); R(-10, -21, 20, 26, 9, lg(-21, 5, '#ffd3dd', '#ff9fb8')); paw(0, -7.5, 1.55, '#fff7f0'); C(0, 17, 1.2, '#fff7f0', null); shine(-4.5, -17.5, 3.4, 1.3);
    for (let y = -16; y <= 1; y += 4.2) { P(`M10 ${y}h2.200`, null, LINE, 1.6); P(`M-10 ${y}h-2.200`, null, LINE, 1.6); }
  } },
  cat_treats: { name: 'Cat treats', w: 32, h: 40, px: 43, color: 'green', draw({ P, C, lg, paw, shine }) {
    P('M-12 -15C-14 -4 -15 8 -13 17C-7 19 7 19 13 17C15 8 14 -4 12 -15Z', lg(-15, 18, '#b6e3a6', '#82c98a')); P('M-13 -18.500H13V-13H-13Z', '#8fd39a'); P('M-9 -15.700H9', null, 'rgba(255,255,255,.6)', 1.2);
    C(0, 3, 9, '#fffaf0', LINE, 1); paw(0, 3.4, 1.5, '#f2958c'); shine(-9, -4, 1.4, 6, 0.4);
    P('M-3.500 14.600C-1.500 12.700 1.500 12.700 3 14.600C1.500 16.500 -1.500 16.500 -3.500 14.600ZM3 14.600L5.400 13V16.200Z', '#ffb36b', LINE, 0.7);
  } },
};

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

// ------------------------------------------------------------------ the scratching post, at the turned camera
const CAM = { theta: (32 * Math.PI) / 180, e: 0.62, k: 0.86 };
const [COS, SIN] = [Math.cos(CAM.theta), Math.sin(CAM.theta)];
const S = (x, y, z = 0) => [COS * x + SIN * y, CAM.e * SIN * x - CAM.e * COS * y - CAM.k * z];
/** `h` leaves room above the bed for the cat, which is drawn live but hides what's behind it like the rest. */
const POST = { size: { w: 78, d: 60, h: 128 }, pad: 16, perch: [40, 74, 8, 52, 50], bed: [27, 30, 86] };
const { w: W, d: D, h: H } = POST.size;
const LAYER = { w: Math.ceil(COS * W + SIN * D + 32), base: +(CAM.e * COS * D + CAM.k * H + 16).toFixed(2), h: Math.ceil(CAM.e * COS * D + CAM.k * H + CAM.e * SIN * W + 32) };

function drawPost(c) {
  const { P, C } = kit(c);
  const EDGE = '#b08a88';
  const flat = (x, y, z, f) => { c.save(); const [a, b] = S(x, y, z); c.transform(COS, CAM.e * SIN, SIN, -CAM.e * COS, a, b); f(); c.restore(); };
  /** A round-cornered slab lying flat: its side below, its top above. */
  const slab = (x0, x1, y0, y1, z0, z1, r, top, side) => {
    const shape = () => { const p = new Path2D(); p.roundRect(x0, y0, x1 - x0, y1 - y0, r); return p; };
    const lay = (z, f, line) => flat(0, 0, z, () => { const p = shape(); if (line) { c.strokeStyle = EDGE; c.lineWidth = line; c.stroke(p); } if (f) { c.fillStyle = f; c.fill(p); } });
    for (let z = z0; z <= z1; z += 0.5) lay(z, null, 2.6);
    for (let z = z0; z < z1; z += 0.5) lay(z, side);
    lay(z1, EDGE); lay(z1, top);
    flat(0, 0, z1, () => { const p = new Path2D(); p.roundRect(x0 + 3, y0 + 3, x1 - x0 - 6, y1 - y0 - 6, Math.max(1, r - 3)); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 1.2; c.stroke(p); });
  };
  /** A post wound with rope. */
  const pole = (x, y, z0, z1, r) => {
    const [ax, ay] = S(x, y, z0); const [, by] = S(x, y, z1);
    const ry = r * 0.6;
    const g = c.createLinearGradient(ax - r, 0, ax + r, 0); g.addColorStop(0, '#f7e6cb'); g.addColorStop(0.45, '#f3dcb8'); g.addColorStop(1, '#ddbb93');
    const p = new Path2D(); p.moveTo(ax - r, by); p.lineTo(ax - r, ay); p.ellipse(ax, ay, r, ry, 0, Math.PI, 0, true); p.lineTo(ax + r, by); p.closePath();
    c.fillStyle = g; c.fill(p); c.strokeStyle = EDGE; c.lineWidth = 1.2; c.stroke(p);
    c.save(); c.clip(p); c.strokeStyle = 'rgba(176,130,96,.5)'; c.lineWidth = 0.9;
    for (let yy = by - 4; yy < ay + ry; yy += 3.3) { c.beginPath(); c.ellipse(ax, yy, r, ry, 0, 0, Math.PI); c.stroke(); }
    c.restore();
  };
  // Its shadow on the floor.
  flat(0, 0, 0, () => { c.fillStyle = 'rgba(120,80,80,.13)'; c.beginPath(); c.roundRect(-3, -5, 86, 66, 16); c.fill(); });
  slab(0, 78, 0, 60, 0, 7, 14, '#e9dcf4', '#cdbbe2');
  pole(57, 30, 7, 44, 6.4);
  pole(27, 30, 7, 84, 7.6);
  slab(38, 78, 6, 54, 44, 50, 12, '#e9dcf4', '#cdbbe2');
  // The bed on top: a plump ring round a soft middle; the back of the ring first.
  const [bx, by] = S(27, 30, 86);
  const ring = (y, rx, ry, f, line = EDGE) => C(bx, y, rx, f, line, 1.2, ry);
  ring(by + 5, 31, 17, '#f2b3bf'); ring(by - 1, 31.5, 17, '#ffd0d6'); ring(by - 2.5, 22, 10.5, '#ffeef0', 'rgba(190,120,130,.6)');
  c.save(); c.globalAlpha = 0.5; const s = new Path2D(); s.ellipse(bx, by - 1, 27, 14, 0, Math.PI * 1.08, Math.PI * 1.5); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(s); c.restore();
  // A pompom hangs from the perch.
  const [px, py] = S(76, 10, 46);
  P(`M${px - 3} ${py + 3}V${py + 17}`, null, EDGE, 1.1); C(px - 3, py + 20, 4.4, '#ffd98a', EDGE, 1);
}
function postAt(s) {
  const cv = createCanvas(LAYER.w * s, LAYER.h * s);
  const c = cv.getContext('2d');
  c.setTransform(s, 0, 0, s, POST.pad * s, LAYER.base * s);
  drawPost(c);
  return cv;
}

/** Where the cat lies, as src/render/Cat.ts draws it, from the middle of its bed: solid, like the post. */
const CAT = [[2, -7, 24, 13], [-10, -19, 15, 15]];
/** The post's solid pixels, one bit per room px, as scripts/angled.ts has them for the art side's pieces. */
function maskOf(cv, s) {
  const { data } = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height);
  const bits = new Uint8Array(Math.ceil((LAYER.w * LAYER.h) / 8));
  const [bx, by] = S(...POST.bed);
  for (let y = 0; y < LAYER.h; y++)
    for (let x = 0; x < LAYER.w; x++) {
      let on = CAT.some(([cx, cy, rx, ry]) => ((x + 0.5 - POST.pad - bx - cx) / rx) ** 2 + ((y + 0.5 - LAYER.base - by - cy) / ry) ** 2 < 1);
      for (let j = 0; j < s && !on; j++) for (let i = 0; i < s; i++) if (data[((y * s + j) * cv.width + x * s + i) * 4 + 3] > 96) { on = true; break; }
      if (on) bits[(y * LAYER.w + x) >> 3] |= 1 << ((y * LAYER.w + x) & 7);
    }
  return Buffer.from(bits).toString('base64');
}

/** The Cat corner on the upgrade tree. */
function icon({ P, C, lg }) {
  P('M5.500 5Q6 3.500 7.500 4.500L12 8Q16 7 20 8L24.500 4.500Q26 3.500 26.500 5L27.500 14Q30 26.500 16 27.500Q2 26.500 4.500 14Z', lg(4, 28, '#ffe0b0', '#fbc07c'), LINE, 1.15);
  P('M8 8L7.600 11.500L10.600 9.500ZM24 8L24.400 11.500L21.400 9.500Z', '#ffb9c9', null);
  for (const x of [11, 21]) { C(x, 16.5, 1.7, '#4a2a34', null, 0, 2.2); C(x + 0.5, 15.7, 0.6, '#fff', null); }
  for (const x of [8, 24]) C(x, 20, 2, 'rgba(255,138,160,.55)', null, 0, 1.4);
  P('M14.600 19.500H17.400L16 21Z', '#ff8fab', null); P('M16 21Q14.500 23.500 12.500 22.500M16 21Q17.500 23.500 19.500 22.500', null, LINE, 1.2);
}
function iconAt(px) {
  const cv = createCanvas(px, px);
  const c = cv.getContext('2d');
  c.scale(px / 32, px / 32);
  icon(kit(c));
  return cv;
}

module.exports = { THINGS, drawThing, boxOf, postAt, POST, LAYER, SCALE, S };

if (require.main === module) {
  const file = path.join(ART, 'manifest.json');
  const text = fs.readFileSync(file, 'utf8');
  const m = JSON.parse(text);
  for (const [id, t] of Object.entries(THINGS)) {
    const hd = drawThing(t, SCALE);
    fs.writeFileSync(path.join(ART, `items/${id}.png`), drawThing(t, 1).toBuffer('image/png'));
    fs.writeFileSync(path.join(ART, `items/${id}@${SCALE}x.png`), hd.toBuffer('image/png'));
    const b = boxOf(hd, SCALE);
    const [w, h] = [t.w + 2, t.h + 2];
    m.items[id] = { file: `items/${id}.png`, fileHD: `items/${id}@${SCALE}x.png`, hdScale: SCALE, name: t.name, w, h, anchor: [w / 2, h / 2], bbox: [Math.floor(b[0]), Math.floor(b[1]), Math.ceil(b[2]), Math.ceil(b[3])], footprintRadius: +(Math.hypot(b[2] - b[0], b[3] - b[1]) / 2 * 0.84).toFixed(2), sizeClass: t.px > 50 ? 'M' : 'S', color: t.color, screenPx: t.px, room: 'kitchen', category: 'cat', style: 'kawaii-b', made: 'cat-corner' };
  }
  const id = 'trn4_kitchen_set_cattree_body';
  fs.writeFileSync(path.join(ART, 'turned4/kitchen_set_cattree_body.png'), postAt(4).toBuffer('image/png'));
  fs.writeFileSync(path.join(ART, 'turned4/zoom/kitchen_set_cattree_body_z0_0.png'), postAt(8).toBuffer('image/png'));
  m.ui[id] = { file: 'turned4/kitchen_set_cattree_body.png', fileHD: 'turned4/kitchen_set_cattree_body.png', set: 4, hdScale: 4, name: 'cattree body', w: LAYER.w, h: LAYER.h, anchor: [0, 0], view: 'turned', room: 'kitchen', zoom: { scale: 8, tile: 1024, cols: 1, rows: 1, dir: 'turned4/zoom/' }, made: 'cat-corner' };
  fs.writeFileSync(path.join(ART, 'ui/tree_cat.png'), iconAt(32).toBuffer('image/png'));
  fs.writeFileSync(path.join(ART, 'ui/tree_cat@8x.png'), iconAt(256).toBuffer('image/png'));
  m.ui.tree_cat = { file: 'ui/tree_cat.png', fileHD: 'ui/tree_cat@8x.png', hdScale: 8, name: 'Cat corner', w: 32, h: 32, anchor: [16, 16], bbox: [4, 3, 28, 28], local: true };
  const piece = { size: POST.size, pad: POST.pad, base: LAYER.base, container: false, surfaces: { perch: POST.perch }, layers: [{ layer: 'body', id, w: LAYER.w, h: LAYER.h, mask: maskOf(postAt(4), 4) }] };
  fs.writeFileSync(path.join(__dirname, '../src/data/scenes/cat-corner.json'), JSON.stringify(piece));
  fs.writeFileSync(file, JSON.stringify(m, null, /\n( +)/.exec(text)?.[1].length) + (text.endsWith('\n') ? '\n' : ''));
}
