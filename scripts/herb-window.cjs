/**
 * Draws the Herb window: a planter window on the back wall at the turned camera, with herbs drying from its
 * rail, and the gardening things, as shapes, into public/art and its manifest. Needs @napi-rs/canvas on
 * NODE_PATH. Run: node scripts/herb-window.cjs, then `npm run shapes` for the outlines.
 */
const { LINE, EDGE, kit, solid, S, pieceAt, drawThing, publish, Path2D } = require('./furnishing-art.cjs');

/** A terracotta pot standing on y 18, `w` half as wide at its rim, `top` where the rim starts. */
const pot = ({ P, R, lg, shine }, w, top, a = '#f0a582', b = '#d9805f', rim = '#f7b896') => {
  P(`M${-w + 2} ${top + 4}L${-w + 5} 16Q${-w + 5.5} 18 ${-w + 8} 18H${w - 8}Q${w - 5.5} 18 ${w - 5} 16L${w - 2} ${top + 4}Z`, lg(top, 18, a, b));
  R(-w, top, 2 * w, 6.5, 2.6, lg(top, top + 7, rim, a)); shine(-w + 6, top + 11, 1.4, 3.4, 0.35);
};
const face = ({ P, C }, y, s = 1) => {
  for (const x of [-4 * s, 4 * s]) { C(x, y, 1.15, '#4a2a34', null, 0, 1.45); C(x + 0.35, y - 0.55, 0.4, '#fff', null); C(x * 1.75, y + 2.3, 1.4, 'rgba(255,120,130,.45)', null, 0, 0.9); }
  P(`M-1.7 ${y + 1.6}Q0 ${y + 3.2} 1.7 ${y + 1.6}`, null, '#4a2a34', 0.95);
};
/** Each thing around (0, 0): its box, its size in the room (the longest side), and how it's drawn. */
const THINGS = {
  basil_pot: { name: 'Pot of basil', w: 36, h: 42, px: 46, color: 'green', draw(k) {
    const { P, C, at, lg } = k;
    const leaf = (x, y, a, s) => at(x, y, a, () => { P(`M0 0C${-6 * s} ${-3 * s} ${-6.5 * s} ${-11 * s} 0 ${-15 * s}C${6.5 * s} ${-11 * s} ${6 * s} ${-3 * s} 0 0Z`, lg(-15 * s, 0, '#a5dd8a', '#69b970')); P(`M0 ${-2 * s}V${-11 * s}`, null, 'rgba(60,120,70,.45)', 0.9); });
    leaf(-3, 3, -1.15, 0.9); leaf(3, 3, 1.15, 0.9); leaf(-4, 1, -0.62, 1.05); leaf(4, 1, 0.62, 1.05); leaf(0, 1, 0, 1.25); leaf(-2.5, 4, -0.35, 0.72); leaf(3, 4, 0.4, 0.72);
    pot(k, 13, 2); face(k, 11.6, 0.85);
  } },
  cactus_pot: { name: 'Pot with a cactus', w: 32, h: 46, px: 45, color: 'green', draw(k) {
    const { P, C, R, lg, shine } = k;
    P('M6 -4H9.500Q11 -4 11 -6V-9.500', null, LINE, 7.4); P('M6 -4H9.500Q11 -4 11 -6V-9.500', null, '#86cba0', 4.9);
    R(-8, -17, 16, 24, 8, lg(-17, 6, '#a7e0b6', '#74bf93'));
    for (const [x, y] of [[-4.5, -9], [0, -12.5], [4.5, -9], [-4.5, -2], [0, -5.5], [4.5, -2]]) P(`M${x - 0.9} ${y - 0.9}L${x + 0.9} ${y + 0.9}M${x + 0.9} ${y - 0.9}L${x - 0.9} ${y + 0.9}`, null, '#fff9e8', 0.85);
    for (const a of [0, 1, 2, 3, 4]) C(Math.sin(a * 1.257) * 2.7, -17 - Math.cos(a * 1.257) * 2.7, 2.3, '#ff9fb8', LINE, 0.8);
    C(0, -17, 1.7, '#ffd56b', null); pot(k, 12, 3, '#f5d6a8', '#e0b27c', '#fbe6c4'); face(k, 12, 0.8);
  } },
  daisy_pot: { name: 'Pot of daisies', w: 34, h: 46, px: 50, color: 'white', draw(k) {
    const { P, C, at, lg } = k;
    P('M-1 4C-3 -4 -8 -5 -8 -11M1 4C1 -4 1 -9 1 -15M2 4C4 -2 9 -3 9.500 -8', null, LINE, 3); P('M-1 4C-3 -4 -8 -5 -8 -11M1 4C1 -4 1 -9 1 -15M2 4C4 -2 9 -3 9.500 -8', null, '#7cc383', 1.7);
    for (const [x, y, a] of [[-5, 1, -1], [6, 1, 1]]) at(x, y, a, () => P('M0 2C-4 0 -4 -6 0 -8C4 -6 4 0 0 2Z', '#8fd08f', LINE, 1));
    for (const [x, y, r] of [[-8.500, -10, 1], [9.500, -7.500, 0.9], [1, -15.500, 1.15]]) { for (let i = 0; i < 7; i++) at(x, y, i * 0.898, () => C(0, -4 * r, 1.9 * r, '#fffdf8', LINE, 0.8, 2.7 * r)); C(x, y, 2.5 * r, '#ffd063', LINE, 0.8); }
    pot(k, 12.500, 4, '#b9cdf3', '#93acdf', '#d3e0fa'); face(k, 12.8, 0.8);
  } },
  seedling_pot: { name: 'Seedling', w: 26, h: 38, px: 35, color: 'orange', draw(k) {
    const { P, C, lg } = k;
    P('M0 4V-5', null, LINE, 3.4); P('M0 4V-5', null, '#8fd08f', 1.9);
    P('M0 -4C-2 -11 -8 -12 -11 -10C-10 -5 -5 -2 0 -4Z', lg(-12, -3, '#c0eba0', '#83c986')); P('M0 -4C2 -12 8 -14 11 -12C10.500 -6 5 -2 0 -4Z', lg(-13, -3, '#c0eba0', '#83c986'));
    C(0, 4.4, 8, '#8f6a55', LINE, 1, 2.4); pot(k, 10, 4); face(k, 12.6, 0.62);
  } },
  sunflower_seeds: { name: 'Seed packet', w: 28, h: 38, px: 40, color: 'yellow', draw({ P, C, R, at, lg, shine }) {
    R(-12, -17, 24, 34, 2.4, lg(-17, 17, '#fff3cf', '#ffe2a0')); R(-12, -17, 24, 6.5, 2.4, '#8fcfa0'); P('M-9 -13.800H9', null, 'rgba(255,255,255,.75)', 1.2);
    P('M0 12V3', null, '#6fb977', 1.9); P('M0 9.500C-3 9.500 -5 8 -5.500 6C-3 5.500 -.500 7 0 9.500ZM0 8C3 8 5 6.500 5.500 4.500C3 4 .500 5.500 0 8Z', '#8fd08f', LINE, 0.7);
    for (let i = 0; i < 9; i++) at(0, -1.5, i * 0.698, () => C(0, -5, 1.6, '#ffc94f', LINE, 0.7, 2.7)); C(0, -1.5, 3.4, '#a8705a', LINE, 0.8);
    P('M-8.500 14.500H8.500', null, 'rgba(190,140,90,.45)', 1.2); shine(-9, -4, 1.1, 4.5, 0.5);
  } },
  pink_watering_can: { name: 'Watering can', w: 52, h: 40, px: 54, color: 'pink', draw(k) {
    const { P, C, R, lg, shine } = k;
    P('M9 -6C22 -10 24 10 9 11', null, LINE, 5.2); P('M9 -6C22 -10 24 10 9 11', null, '#ffb3c4', 2.8);
    P('M-7 11L-21 -8L-17.500 -10.500L-6 1Z', lg(-10, 11, '#ffc3d1', '#ff9ab3')); P('M-24.500 -8.500L-17 -14L-14.500 -10.500L-22 -5Z', '#ffd9e1');
    P('M-6 -9C-5 -19 8 -19 9 -9', null, LINE, 4.4); P('M-6 -9C-5 -19 8 -19 9 -9', null, '#ffb3c4', 2.2);
    P('M-9 -7L-10.500 13Q-10.500 16 -7 16H9Q12.500 16 12.500 13L11 -7Z', lg(-7, 16, '#ffc9d5', '#ff96b0')); C(1, -7.500, 10, '#ffe3e9', LINE, 1.2, 3); C(1, -7.300, 7.4, '#c98aa0', null, 0, 1.8);
    k.at(1, 0, 0, () => face(k, 4.6, 0.9)); shine(-6, 1, 1.3, 3.6, 0.5);
  } },
  plant_mister: { name: 'Plant mister', w: 30, h: 46, px: 48, color: 'blue', draw(k) {
    const { P, C, R, lg, paw, shine } = k;
    R(-3.5, -12, 8, 9, 1.5, '#fff7ea'); P('M-10 -20H6Q10 -20 10 -16V-12H-3L-5 -14.500H-10Z', lg(-20, -12, '#ffe08e', '#f7bd5c')); R(-13, -19.5, 4, 5, 1.2, '#f7bd5c');
    P('M-3 -12C-3 -8 -6 -7 -7 -4.500', null, LINE, 3.6); P('M-3 -12C-3 -8 -6 -7 -7 -4.500', null, '#f7bd5c', 1.8);
    P('M-3 -4.500H4Q12 -2 12 6V16Q12 19.500 8.500 19.500H-7.500Q-11 19.500 -11 16V6Q-11 -2 -3 -4.500Z', lg(-5, 19, '#cfeaf6', '#a3cfe8')); P('M-10.200 7Q-5 5 0.500 7T11.200 7V16Q11.200 18.700 8.500 18.700H-7.500Q-10.200 18.700 -10.200 16Z', 'rgba(110,175,220,.55)', null);
    P('M0.500 15.500C-4 14 -4 7.500 0.500 5C5 7.500 5 14 0.500 15.500Z', '#9bd79a', LINE, 0.9); P('M0.500 14V8', null, 'rgba(60,120,70,.5)', 0.8); shine(-7.5, 5, 1.3, 4, 0.55);
  } },
};

// ------------------------------------------------------------------ the window, at the turned camera
const [W, D, SILL, TOP] = [132, 24, 136, 258];
/** Drawn against the wall, where the plain window of the first room plan was painted: it covers that one. */
const WINDOW = { name: 'herbwindow', size: { w: W, d: D, h: TOP + 4 }, pad: 16, hung: true, surfaces: { sill: [6, W - 6, 4, D - 2, SILL] }, draw: drawWindow };

function drawWindow(c) {
  const { P, C, R, lg, at } = kit(c);
  const { wall, slab } = solid(c);
  const box = (x, y, w, h, r, f, line = EDGE, lw = 1.3) => { const p = new Path2D(); p.roundRect(x, y, w, h, r); if (f) { c.fillStyle = f; c.fill(p); } if (line) { c.strokeStyle = line; c.lineWidth = lw; c.stroke(p); } };
  // The frame, a hand deep, then the sky and hills behind its panes. Everything on the wall is drawn with z up.
  for (const [f, line] of [[null, EDGE], ['#eadfd6', null]]) for (let y = D; y > D - 5; y -= 0.5) wall(0, y, 0, () => box(3, SILL - 8, W - 6, TOP - SILL + 8, 9, f, line, 2.4));
  wall(0, D - 5, 0, () => {
    box(3, SILL - 8, W - 6, TOP - SILL + 8, 9, '#fffaf3');
    const [x0, x1, z0, z1] = [11, W - 11, SILL - 2, TOP - 8];
    c.save(); const glass = new Path2D(); glass.roundRect(x0, z0, x1 - x0, z1 - z0, 5); c.clip(glass);
    const sky = c.createLinearGradient(0, z1, 0, z0); sky.addColorStop(0, '#d3e8fa'); sky.addColorStop(1, '#f3f9ff'); c.fillStyle = sky; c.fillRect(x0, z0, x1 - x0, z1 - z0);
    c.fillStyle = '#cfe5c8'; c.beginPath(); c.ellipse(34, z0 - 2, 52, 30, 0, 0, 7); c.fill(); c.fillStyle = '#bfdcba'; c.beginPath(); c.ellipse(104, z0 - 6, 46, 28, 0, 0, 7); c.fill();
    c.fillStyle = 'rgba(255,255,255,.9)'; for (const [x, z, r] of [[34, 218, 7], [43, 221, 9], [53, 218, 7]]) { c.beginPath(); c.ellipse(x, z, r, r * 0.7, 0, 0, 7); c.fill(); }
    c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.moveTo(76, z0); c.lineTo(92, z0); c.lineTo(116, z1); c.lineTo(100, z1); c.fill();
    c.restore();
    box(x0, z0, x1 - x0, z1 - z0, 5, null);
    for (const f of [1 / 3, 2 / 3]) box(x0 + (x1 - x0) * f - 2, z0, 4, z1 - z0, 0, '#fffaf3', EDGE, 0.9);
    box(x0, z0 + (z1 - z0) * 0.56, x1 - x0, 4, 0, '#fffaf3', EDGE, 0.9);
  });
  // A rail along the top with herbs drying from it, up where nothing is put down.
  const rail = (x) => S(x, D - 9, TOP - 12);
  const [[ax, ay], [bx, by]] = [rail(8), rail(W - 8)];
  P(`M${ax} ${ay}L${bx} ${by}`, null, EDGE, 4.4); P(`M${ax} ${ay}L${bx} ${by}`, null, '#e6bd8c', 2.4);
  const bunch = (x, leaf, dark, bloom) => {
    const [px, py] = rail(x);
    P(`M${px} ${py}v5`, null, EDGE, 1);
    for (const a of [0.34, -0.34, 0.17, -0.17, 0]) at(px, py + 5, a, () => {
      const long = 27 - Math.abs(a) * 12;
      P(`M0 0V${long}`, null, dark, 1.2);
      for (let i = 0; i < 5; i++) for (const s of [-1, 1]) at(0, long - 14 + i * 3, s * 0.75, () => P('M0 0C-1.500 2 -1.300 4.300 0 5.600C1.300 4.300 1.500 2 0 0Z', bloom && i > 1 ? bloom : leaf, dark, 0.55));
      P(`M0 ${long - 2}C-1.500 ${long} -1.300 ${long + 2.4} 0 ${long + 3.6}C1.300 ${long + 2.4} 1.500 ${long} 0 ${long - 2}Z`, bloom ?? leaf, dark, 0.55);
    });
    R(px - 3, py + 4.500, 6, 3.4, 1.5, '#f4c98f', EDGE, 0.9);
  };
  bunch(28, '#b5d9ab', '#86ad86'); bunch(66, '#bcd9b4', '#8f9ab0', '#cbbcee'); bunch(104, '#cddda6', '#98ad7c');
  // The planter's sill: a deep honey board on two brackets.
  for (const x of [22, W - 22]) wall(x, D, 0, () => { c.fillStyle = '#d9a873'; c.strokeStyle = EDGE; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-4, SILL - 10); c.lineTo(4, SILL - 10); c.lineTo(3, SILL - 24); c.lineTo(-3, SILL - 24); c.closePath(); c.fill(); c.stroke(); });
  slab(-3, W + 3, 0, D, SILL - 9, SILL, 4, '#f3d3a3', '#dcae7c');
}

/** The Herb window on the upgrade tree. */
function icon({ P, C, at, lg, R }) {
  const leaf = (x, y, a, s) => at(x, y, a, () => P(`M0 0C${-6 * s} ${-3 * s} ${-6.5 * s} ${-11 * s} 0 ${-15 * s}C${6.5 * s} ${-11 * s} ${6 * s} ${-3 * s} 0 0Z`, lg(-15 * s, 0, '#a5dd8a', '#69b970'), LINE, 1.1));
  leaf(14, 18, -0.85, 0.85); leaf(18, 18, 0.85, 0.85); leaf(16, 18, 0, 1.02);
  P('M8.500 20L10.300 27Q10.700 28.300 12 28.300H20Q21.300 28.300 21.700 27L23.500 20Z', lg(18, 28, '#f0a582', '#d9805f'), LINE, 1.15); R(7, 16.8, 18, 4.6, 1.8, '#f7b896', LINE, 1.15);
}

module.exports = { THINGS, drawThing, WINDOW };

if (require.main === module) publish({ id: 'herbs', name: 'Herb window', made: 'herb-window', category: 'garden', piece: WINDOW, things: THINGS, icon });
