/**
 * Draws the Fridge: a small round-cornered one at the turned camera with its freezer flap down, and the
 * frozen things, as shapes, into public/art and its manifest. Needs @napi-rs/canvas on NODE_PATH.
 * Run: node scripts/fridge.cjs, then `npm run shapes` for the outlines.
 */
const { LINE, EDGE, kit, solid, S, drawThing, publish, Path2D } = require('./furnishing-art.cjs');

const HEART = (x, y, s) => `M${x} ${y + 3.4 * s}C${x - 5.2 * s} ${y - 0.4 * s} ${x - 3.4 * s} ${y - 4.2 * s} ${x} ${y - 1.5 * s}C${x + 3.4 * s} ${y - 4.2 * s} ${x + 5.2 * s} ${y - 0.4 * s} ${x} ${y + 3.4 * s}Z`;
const face = ({ P, C }, x, y, s = 1) => {
  for (const d of [-4 * s, 4 * s]) { C(x + d, y, 1.15, '#4a2a34', null, 0, 1.45); C(x + d + 0.35, y - 0.55, 0.4, '#fff', null); C(x + d * 1.75, y + 2.3, 1.4, 'rgba(255,120,130,.45)', null, 0, 0.9); }
  P(`M${x - 1.7} ${y + 1.6}Q${x} ${y + 3.2} ${x + 1.7} ${y + 1.6}`, null, '#4a2a34', 0.95);
};
const flake = ({ P }, x, y, r, col = '#fff', w = 1.3) => {
  let d = '';
  for (let i = 0; i < 6; i++) { const [a, b] = [Math.cos((i * Math.PI) / 3 + Math.PI / 6), Math.sin((i * Math.PI) / 3 + Math.PI / 6)]; d += `M${x} ${y}L${x + a * r} ${y + b * r}`; for (const s of [-1, 1]) d += `M${x + a * r * 0.6} ${y + b * r * 0.6}L${x + a * r * 0.86 - b * r * 0.26 * s} ${y + b * r * 0.86 + a * r * 0.26 * s}`; }
  P(d, null, col, w);
};
/** A flat wooden stick under an ice pop. */
const stick = ({ R }, x, y, h = 13) => R(x - 2.3, y, 4.6, h, 2.2, '#f0cf9c', LINE, 1.1);
const cube = ({ P }, x, y, s, a = 0) => {
  const [c, n] = [Math.cos(a) * s, Math.sin(a) * s];
  const q = (u, v) => `${(x + u * c - v * n).toFixed(2)} ${(y + u * n + v * c).toFixed(2)}`;
  P(`M${q(-0.7, -1)}L${q(0.7, -1)}Q${q(1, -1)} ${q(1, -0.7)}L${q(1, 0.7)}Q${q(1, 1)} ${q(0.7, 1)}L${q(-0.7, 1)}Q${q(-1, 1)} ${q(-1, 0.7)}L${q(-1, -0.7)}Q${q(-1, -1)} ${q(-0.7, -1)}Z`, '#d8f1fd', '#84a9c6', 1.1);
  P(`M${q(-0.55, 0.1)}L${q(-0.55, -0.55)}L${q(0.1, -0.55)}`, null, '#fff', 1.3);
};
/** Each thing around (0, 0): its box, its size in the room (the longest side), and how it's drawn. */
const THINGS = {
  berry_pop: { name: 'Berry ice pop', w: 26, h: 48, px: 46, color: 'pink', draw(k) {
    const { P, lg, shine } = k;
    stick(k, 0, 9);
    P('M-10 -11Q-10 -22 0 -22T10 -11V8Q10 11.500 6.500 11.500H-6.500Q-10 11.500 -10 8Z', lg(-22, 11, '#ff9ab8', '#f0668e'));
    P('M-10 -9V-11Q-10 -22 0 -22T10 -11V-7Q7.500 -3 5 -7T0 -7.500T-5 -6.500T-10 -9Z', '#fff4f7', LINE, 1); face(k, 0, 1.4, 0.9); shine(-6, -15, 1.4, 3, 0.9);
  } },
  twin_pop: { name: 'Twin ice pop', w: 34, h: 46, px: 44, color: 'blue', draw(k) {
    const { P, lg, shine } = k;
    stick(k, -6.500, 8); stick(k, 6.500, 8);
    P('M-14 -13Q-14 -21 -6.800 -21Q-2 -21 0 -17.500Q2 -21 6.800 -21Q14 -21 14 -13V7Q14 10.500 10.500 10.500H-10.500Q-14 10.500 -14 7Z', lg(-21, 11, '#b5e3fb', '#6db9ea'));
    P('M0 -16.500V10', null, 'rgba(80,120,165,.55)', 1.5); P('M-10 -10V4M10 -10V4', null, 'rgba(255,255,255,.55)', 2); shine(-9.800, -14.500, 1.3, 2.4, 0.9); shine(4, -15, 1.1, 1.8, 0.8);
  } },
  rocket_pop: { name: 'Rocket ice pop', w: 26, h: 50, px: 48, color: 'red', draw(k) {
    const { c, P, R, shine } = k;
    stick(k, 0, 10);
    const d = 'M0 -23C7 -18 9 -10 9 -2V9Q9 12.500 6 12.500H-6Q-9 12.500 -9 9V-2C-9 -10 -7 -18 0 -23Z'; c.save(); c.clip(new Path2D(d));
    R(-12, -24, 24, 14, 0, '#f5808c', null); R(-12, -10.500, 24, 12, 0, '#fffaf0', null); R(-12, 1, 24, 14, 0, '#7fb2ec', null); c.restore();
    P('M-8 -10.500Q0 -8 8 -10.500M-9 1Q0 3.500 9 1', null, 'rgba(154,106,110,.5)', 1); P(d, null, LINE, 1.3); P('M-3.300 -5V9M3.300 -5V9', null, 'rgba(154,106,110,.22)', 1.4); shine(-3.800, -15, 1.1, 3, 0.8);
  } },
  snow_cone: { name: 'Snow cone', w: 32, h: 46, px: 46, color: 'multi', draw({ P, C, lg, shine }) {
    P('M-11 -3L-1.500 20.500Q0 22 1.500 20.500L11 -3Z', lg(-3, 21, '#fffdf6', '#f6e6d6')); P('M-7 -2L-0.800 18M7 -2L0.800 18M0 -2V18', null, '#f7a9b8', 1.6);
    P('M-13.500 -4C-15.500 -14 -8 -21.500 0 -21.500S15.500 -14 13.500 -4Q10 -0.500 6.800 -2.500Q3.500 0.500 0 -1.800Q-3.500 0.500 -6.800 -2.500Q-10 -0.500 -13.500 -4Z', '#fff'); const p = 'M-13 -5C-14.800 -14 -8 -21 0 -21C-5 -15 -6 -8 -5 -2.500L-6.800 -2.800Q-10 -1 -13 -5Z';
    P(p, '#ff9fb6', null); P('M13 -5C14.800 -14 8 -21 0 -21C5 -15 6 -8 5 -2.500L6.800 -2.800Q10 -1 13 -5Z', '#8fc8f3', null); P('M0 -21C-5 -15 -6 -8 -5 -2.300L-3 -1.200Q-1 -1.200 0 -1.800Q1 -1.200 3 -1.200L5 -2.300C6 -8 5 -15 0 -21Z', '#ffe08a', null);
    for (const [x, y] of [[-8, -11], [-3, -16], [4, -14], [9, -9], [0, -8], [-9, -5.5], [5, -5.500], [-1.500, -12]]) C(x, y, 1, 'rgba(255,255,255,.85)', null);
    P('M-13.500 -4C-15.500 -14 -8 -21.500 0 -21.500S15.500 -14 13.500 -4Q10 -0.500 6.800 -2.500Q3.500 0.500 0 -1.800Q-3.500 0.500 -6.800 -2.500Q-10 -0.500 -13.500 -4Z', null, LINE, 1.3); shine(-6.500, -16, 2.2, 1.3, 0.8);
  } },
  sorbet_tub: { name: 'Lemon sorbet', w: 38, h: 36, px: 38, color: 'yellow', draw(k) {
    const { P, C, lg, shine } = k;
    C(0, -8.500, 11, lg(-20, 2, '#fff3a6', '#ffdf6a'), LINE, 1.2, 8.500); C(-4.500, -12.500, 2.6, 'rgba(255,255,255,.7)', null, 0, 1.4); P('M-7 -8Q-3 -5.500 0 -8T7 -8.500', null, 'rgba(214,160,50,.5)', 1.2);
    P('M-15 -5H15L12.500 12.500Q12 15.500 9 15.500H-9Q-12 15.500 -12.500 12.500Z', lg(-5, 15, '#dff2fd', '#b4d9f3')); P('M-16.500 -7.500H16.500Q17 -7.500 17 -6.500V-4Q17 -3 16 -3H-16Q-17 -3 -17 -4V-6.500Q-17 -7.500 -16.500 -7.500Z', '#fffaf0', LINE, 1.1);
    flake(k, -8.500, 9.500, 2.700, '#fff', 0.9); flake(k, 8.500, 9.500, 2.700, '#fff', 0.9); face(k, 0, 4, 0.9); shine(-11.500, 2, 1, 2.6, 0.7);
  } },
  ice_bag: { name: 'Bag of ice', w: 40, h: 46, px: 48, color: 'blue', draw(k) {
    const { P, R, shine } = k;
    P('M-7 -14C-12 -17 -11 -21 -7 -20.500Q-3.500 -19 0 -20.500T7 -20.500C11 -21 12 -17 7 -14Z', '#e6f5fd', LINE, 1.1);
    P('M-7 -14C-15 -11 -17.500 -4 -17.500 5C-17.500 16 -14 20 0 20S17.500 16 17.500 5C17.500 -4 15 -11 7 -14Z', '#eef9ff'); for (const [x, y, a] of [[-10, 0, 0.3], [0, -5, -0.4], [10, 0, 0.2], [-11, 11, -0.2], [11, 11.500, 0.5], [0, 14, 0.1]]) cube(k, x, y, 4.6, a);
    R(-8.500, -9 + 9.500, 17, 11.500, 3, '#7fb8ec', LINE, 1); flake(k, 0, 6.300, 4.300, '#fff', 1.2); R(-7.800, -15.800, 15.6, 3.8, 1.9, '#f79ab0', LINE, 1); shine(-13.500, -4, 1.1, 3.4, 0.9);
  } },
  ice_pack: { name: 'Ice pack', w: 40, h: 32, px: 41, color: 'blue', draw(k) {
    const { P, R, lg, shine } = k;
    R(-18, -13, 36, 26, 7, lg(-13, 13, '#8ecdf5', '#5a9fe0')); R(-14.800, -9.800, 29.6, 19.6, 4.500, null, 'rgba(255,255,255,.6)', 1.2);
    flake(k, -8, 0, 4.300); face(k, 4.800, -1, 0.9); P('M15 -13V-9', null, 'rgba(255,255,255,0)', 0.1); shine(-12, -9.800, 2.6, 1.1, 0.75);
  } },
};

// ------------------------------------------------------------------ the fridge, at the turned camera
const [W, D, SHELF, H] = [88, 50, 68, 128];
const FLAP = 32;
const FRIDGE = { name: 'fridge', size: { w: W, d: D, h: H }, pad: 22, surfaces: { freezer: [10, W - 10, -FLAP + 6, D - 12, SHELF], fridgetop: [6, W - 6, 6, D - 6, H] }, draw: drawFridge };

function drawFridge(c) {
  const k = kit(c);
  const { flat, wall, slab } = solid(c);
  const poly = (pts) => { const p = new Path2D(); pts.forEach(([x, y, z], i) => { const q = S(x, y, z); if (i) p.lineTo(...q); else p.moveTo(...q); }); p.closePath(); return p; };
  const quad = (pts, f, line = EDGE, lw = 1.2) => { const p = poly(pts); if (f) { c.fillStyle = f; c.fill(p); } if (line) { c.strokeStyle = line; c.lineWidth = lw; c.stroke(p); } };
  const front = (x, z, w, h, r, f, line = EDGE, lw = 1.3) => wall(0, 0, 0, () => { const p = new Path2D(); p.roundRect(x, z, w, h, r); if (f) { c.fillStyle = f; c.fill(p); } if (line) { c.strokeStyle = line; c.lineWidth = lw; c.stroke(p); } });
  flat(0, 0, 0, () => { c.fillStyle = 'rgba(120,80,80,.14)'; c.beginPath(); c.roundRect(-4, -7, W + 9, D + 9, 12); c.fill(); });
  for (const x of [8, W - 14]) quad([[x, 2, 0], [x + 7, 2, 0], [x + 7, 2, 8], [x, 2, 8]], '#c9a0a4');
  slab(0, W, 0, D, 7, H, 9, '#ffe3e8', '#f3aebb');
  // The front, a lighter pink than the side the light misses.
  front(4.5, 9, W - 9, H - 12, 8, '#ffd0d8', null);
  // Its freezer: frosted inside, with the flap down as a little shelf.
  const hole = [[7, 0, SHELF], [W - 10, 0, SHELF], [W - 10, 0, H - 8], [7, 0, H - 8]];
  c.save(); c.clip(poly(hole));
  quad(hole, '#c4e2f5', null); const back = D - 9;
  quad([[7, back, SHELF], [W - 10, back, SHELF], [W - 10, back, H], [7, back, H]], '#d8eefb', '#9dbfd8', 1);
  quad([[7, 0, SHELF], [7, back, SHELF], [7, back, H], [7, 0, H]], '#c0dff3', '#9dbfd8', 1);
  quad([[7, 0, SHELF], [W - 10, 0, SHELF], [W - 10, back, SHELF], [7, back, SHELF]], '#eff9ff', '#9dbfd8', 1);
  c.restore();
  wall(0, 0, 0, () => { // Frost along the top edge.
    const p = new Path2D(); const [x0, x1, z] = [7, W - 10, H - 8]; p.moveTo(x0, z); p.lineTo(x0, z - 7);
    const n = 7, s = (x1 - x0) / n; for (let i = 0; i < n; i++) p.quadraticCurveTo(x0 + s * (i + 0.5), z - (i % 2 ? 15 : 10), x0 + s * (i + 1), z - 5); p.lineTo(x1, z); p.closePath(); c.fillStyle = '#fff'; c.fill(p); c.strokeStyle = '#9dbfd8'; c.lineWidth = 1; c.stroke(p);
  });
  quad(hole, null, EDGE, 1.5);
  // The big door, with a sleepy face and a chrome handle.
  front(7, 11, W - 15, SHELF - 18, 8, '#ffdbe1');
  wall(0, 0, 0, () => {
    c.lineCap = 'round'; c.strokeStyle = '#6d4650'; c.lineWidth = 2; const [x, z] = [W / 2 + 2, 27];
    for (const d of [-13, 13]) { c.beginPath(); c.arc(x + d, z + 2, 3.6, Math.PI * 1.05, Math.PI * 1.95); c.stroke(); c.fillStyle = 'rgba(247,130,150,.5)'; c.beginPath(); c.ellipse(x + d * 1.55, z - 5, 4, 2.6, 0, 0, 7); c.fill(); }
    c.beginPath(); c.arc(x, z - 1, 3, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
    c.beginPath(); c.roundRect(12, 20, 5, 24, 2.5); c.fillStyle = '#f4f6fb'; c.fill(); c.strokeStyle = EDGE; c.lineWidth = 1.2; c.stroke();
  });
  slab(8, W - 11, -FLAP, 1, SHELF - 5, SHELF, 5, '#eaf6fe', '#f3aebb');
}

/** The Fridge on the upgrade tree. */
function icon(k) {
  const { R, P } = k;
  R(8, 4, 16, 24, 4, '#ffd0d8', LINE, 1.2); P('M8.300 12.500H23.700', null, LINE, 1.1); R(10.300, 6.800, 1.8, 3.6, 0.9, '#fff', LINE, 0.7); R(10.300, 15, 1.8, 6, 0.9, '#fff', LINE, 0.7);
  flake(k, 18, 8.300, 2.500, '#7fb8ec', 1); for (const d of [-2.800, 2.800]) k.C(17.500 + d, 19, 0.85, '#4a2a34', null, 0, 1.1); P('M16.400 20.600Q17.500 21.700 18.600 20.600', null, '#4a2a34', 0.8);
}

module.exports = { THINGS, drawThing, FRIDGE };

if (require.main === module) publish({ id: 'fridge', name: 'Fridge', made: 'fridge', category: 'frozen', piece: FRIDGE, things: THINGS, icon });
