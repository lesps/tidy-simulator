/**
 * Draws the Letter rack: a little post stand at the turned camera, and the mail, as shapes, into public/art
 * and its manifest. Needs @napi-rs/canvas on NODE_PATH. Run: node scripts/letter-rack.cjs, then
 * `npm run shapes` for the outlines.
 */
const { LINE, EDGE, kit, solid, S, drawThing, publish, Path2D } = require('./furnishing-art.cjs');

const HEART = (x, y, s) => `M${x} ${y + 3.4 * s}C${x - 5.2 * s} ${y - 0.4 * s} ${x - 3.4 * s} ${y - 4.2 * s} ${x} ${y - 1.5 * s}C${x + 3.4 * s} ${y - 4.2 * s} ${x + 5.2 * s} ${y - 0.4 * s} ${x} ${y + 3.4 * s}Z`;
const face = ({ P, C }, x, y, s = 1) => {
  for (const d of [-4 * s, 4 * s]) { C(x + d, y, 1.15, '#4a2a34', null, 0, 1.45); C(x + d + 0.35, y - 0.55, 0.4, '#fff', null); C(x + d * 1.75, y + 2.3, 1.4, 'rgba(255,120,130,.45)', null, 0, 0.9); }
  P(`M${x - 1.7} ${y + 1.6}Q${x} ${y + 3.2} ${x + 1.7} ${y + 1.6}`, null, '#4a2a34', 0.95);
};
/** Each thing around (0, 0): its box, its size in the room (the longest side), and how it's drawn. */
const THINGS = {
  love_letter: { name: 'Letter', w: 44, h: 32, px: 45, color: 'white', draw({ P, R, lg, shine }) {
    R(-20, -13.5, 40, 27, 3, lg(-14, 14, '#fffdf6', '#f8e8d6'));
    P('M-19 12.500L-4 0M19 12.500L4 0', null, 'rgba(154,106,110,.5)', 1.1);
    P('M-19 -12.300Q-18 -13.500 -16 -13.500H16Q18 -13.500 19 -12.300L2.500 2.200Q0 4 -2.500 2.200Z', lg(-14, 4, '#fffaf0', '#fbeedd'), LINE, 1.2);
    P(HEART(0, 1.8, 1.5), lg(-5, 8, '#ff9bb0', '#f2708c'), LINE, 1.1); shine(-2.6, -0.6, 1.2, 0.9, 0.7);
  } },
  airmail_letter: { name: 'Airmail letter', w: 46, h: 32, px: 47, color: 'blue', draw({ c, P, R, shine }) {
    const p = new Path2D(); p.roundRect(-21, -13.5, 42, 27, 3); c.fillStyle = '#fffaf0'; c.fill(p); c.save(); c.clip(p); c.lineWidth = 4.2; c.lineCap = 'butt';
    for (let i = -14; i < 16; i++) { c.strokeStyle = i % 2 ? '#f28a94' : '#86aee6'; c.beginPath(); c.moveTo(i * 5.4 - 3, 16); c.lineTo(i * 5.4 + 13, -16); c.stroke(); }
    c.restore(); R(-17.200, -9.700, 34.4, 19.4, 1.8, '#f4f9ff', null); R(-21, -13.5, 42, 27, 3, null);
    R(8.500, -7.800, 7.4, 8.4, 0.9, '#bfe3c4', LINE, 0.8); P('M12.200 -5.700L10.500 -1.500H13.900Z', '#fffaf0', null);
    P('M-13.500 0.500H1.500M-13.500 4.500H5', null, '#9fb2cf', 1.6); shine(-12, -6, 3.2, 1.1, 0.8);
  } },
  harbor_postcard: { name: 'Postcard', w: 44, h: 34, px: 45, color: 'teal', draw({ c, P, C, R, lg, shine }) {
    R(-20, -14.5, 40, 29, 2.2, '#fffdf6'); const p = new Path2D(); p.roundRect(-17, -11.5, 34, 23, 1.2); c.save(); c.clip(p);
    R(-17, -11.5, 34, 23, 0, lg(-12, 4, '#ffd9b8', '#ffeed2'), null); C(8, -3, 4.4, '#ffc25e', null); R(-17, 1.5, 34, 11, 0, lg(1, 12, '#8fd3d6', '#6dbcc8'), null);
    P('M-17 6Q-13 4 -9 6T-1 6T7 6T15 6T23 6', null, 'rgba(255,255,255,.7)', 1.2); P('M-13 3.500H1L-1.500 7.500H-10.500Z', '#f28a94', LINE, 0.9); P('M-6.500 2.500V-8L1 2.500Z', '#fffaf0', LINE, 0.9); P('M-7.800 2.500V-5L-12 2.500Z', '#ffe3e9', LINE, 0.9);
    c.restore(); R(-17, -11.5, 34, 23, 1.2, null, 'rgba(154,106,110,.6)', 0.9); shine(-12, -9, 3.5, 1.1, 0.7);
  } },
  twine_parcel: { name: 'Parcel', w: 44, h: 40, px: 46, color: 'brown', draw(k) {
    const { P, R, lg, shine } = k;
    P('M-19 -7L-13 -15H15L19 -7Z', lg(-15, -7, '#f6d9ac', '#eec48d')); R(-19, -7, 38, 24, 2.4, lg(-7, 17, '#eec48d', '#dba66d'));
    P('M-7.500 -14.800L-10 -7V16.800M-19 9.500H19', null, LINE, 3.4); P('M-7.500 -14.800L-10 -7V16.800M-19 9.500H19', null, '#fff3e0', 1.7);
    P('M-9 -13C-17 -21 -19 -12 -9 -12C1 -12 -1 -21 -9 -13Z', '#fff3e0', LINE, 1.1); R(8, -4.500, 7, 6.6, 0.8, '#bcd4f5', LINE, 0.8); P(HEART(11.500, -1.300, 0.55), '#f2708c', null);
    face(k, 3, 1.6, 0.82); shine(-15, -3, 1.3, 2.4, 0.5);
  } },
  stamp_sheet: { name: 'Stamps', w: 34, h: 38, px: 38, color: 'pink', draw({ P, C, R, shine }) {
    const [W, H, N] = [28, 32, 7]; let d = `M${-W / 2} ${-H / 2}`; const st = (n, x, y) => { for (let i = 0; i < n; i++) d += `a2 2 0 0 0 ${x} ${y}`; };
    st(N, 4, 0); st(8, 0, 4); st(N, -4, 0); st(8, 0, -4); P(`${d}Z`, '#fffdf6', LINE, 1.1);
    for (const [x, y, f] of [[-6.5, -7.7, '#ffc6d3'], [6.5, -7.7, '#c4e6c4'], [-6.5, 7.7, '#c6dcf8'], [6.5, 7.7, '#ffe3a6']]) R(x - 5, y - 6, 10, 12, 1, f, 'rgba(154,106,110,.7)', 0.8);
    P(HEART(-6.5, -7.500, 0.95), '#f2708c', LINE, 0.7); P('M6.500 -3.500V-7M6.500 -7C3.500 -7 3.200 -10.500 3.300 -11.300L5 -9.800L6.500 -11.800L8 -9.800L9.700 -11.300C9.800 -10.500 9.500 -7 6.500 -7Z', '#f28a94', LINE, 0.7);
    P('M-9.800 9.500Q-6.500 12.500 -3.200 9.500L-4.500 9.500L-6.500 4L-7 9.500Z', '#fffaf0', LINE, 0.7); C(6.5, 7.7, 2.6, '#ffb43c', LINE, 0.7); shine(-10, -13, 2.4, 0.9, 0.8);
    P(`M0 ${-H / 2 + 2}V${H / 2 - 2}M${-W / 2 + 2} 0H${W / 2 - 2}`, null, 'rgba(154,106,110,.35)', 0.8);
  } },
  padded_mailer: { name: 'Padded envelope', w: 40, h: 46, px: 48, color: 'yellow', draw(k) {
    const { P, R, lg, shine } = k;
    P('M-16 -20Q-17.500 -20 -17.500 -18L-18 16Q-18 20 -14 20H14Q18 20 18 16L17.500 -18Q17.500 -20 16 -20Z', lg(-20, 20, '#ffe5a3', '#f9c56a')); P('M-17.400 -13.500L-14 -9.500Q-13 -8.500 -11.500 -8.500H11.500Q13 -8.500 14 -9.500L17.400 -13.500V-18Q17.500 -20 16 -20H-16Q-17.500 -20 -17.500 -18Z', lg(-20, -8, '#fff0c6', '#ffdc92'), LINE, 1.1);
    R(-11.5, -4, 23, 12, 1.8, '#fffdf6', LINE, 0.9); P('M-8 -0.500H4M-8 3.700H7', null, '#d3b9a4', 1.5); face(k, 0, 12.6, 0.8); shine(-13.500, 2, 1.3, 5, 0.45);
  } },
  mailing_tube: { name: 'Mailing tube', w: 24, h: 58, px: 60, color: 'green', draw({ P, C, R, lg, shine }) {
    P('M-8 -22V22Q-8 26 0 26T8 22V-22Z', lg(-22, 26, '#f3d3a3', '#e2b27a')); P('M-8 -6H8V9H-8Z', '#fffdf6', LINE, 0.9); P(HEART(0, 1.2, 1.15), '#7cc69a', LINE, 0.8);
    P('M-8.800 -22V-15Q-8.800 -12.200 0 -12.200T8.800 -15V-22Z', lg(-22, -12, '#bfe8cb', '#8fd0a6')); C(0, -22, 8.8, '#d7f2de', LINE, 1.2, 3.2); P('M-8.600 20.500Q-8 23 0 23T8.600 20.500V23Q8 26.800 0 26.800T-8.600 23Z', '#8fd0a6', LINE, 1); shine(-4.8, -2, 1.2, 0, 0); shine(-5, 14, 1.1, 3.2, 0.5);
  } },
};

// ------------------------------------------------------------------ the stand, at the turned camera
const [W, D, LOW, HIGH, TOP, H] = [88, 34, 9, 52, 95, 124];
const RACK = { name: 'letterrack', size: { w: W, d: D, h: H }, pad: 16, surfaces: { rack1: [7, W - 7, 5, D - 6, LOW], rack2: [7, W - 7, 5, D - 6, HIGH], racktop: [4, W - 4, 5, D - 5, TOP] }, draw: drawRack };

function drawRack(c) {
  const { P, C } = kit(c);
  const { flat, wall, slab } = solid(c);
  const quad = (pts, f, line = EDGE, lw = 1.3) => { const p = new Path2D(); pts.forEach(([x, y, z], i) => { const q = S(x, y, z); if (i) p.lineTo(...q); else p.moveTo(...q); }); p.closePath(); if (f) { c.fillStyle = f; c.fill(p); } if (line) { c.strokeStyle = line; c.lineWidth = lw; c.stroke(p); } };
  flat(0, 0, 0, () => { c.fillStyle = 'rgba(120,80,80,.13)'; c.beginPath(); c.roundRect(-3, -5, W + 8, D + 7, 10); c.fill(); });
  // Its back, with a rounded crest above the top, then each board with what shows of the inside under it.
  wall(0, D, 0, () => {
    const p = new Path2D(); p.moveTo(0, 4); p.lineTo(0, TOP + 8); p.quadraticCurveTo(0, TOP + 14, 8, TOP + 14); p.lineTo(22, TOP + 14); p.bezierCurveTo(30, TOP + 14, 30, H, W / 2, H); p.bezierCurveTo(W - 30, H, W - 30, TOP + 14, W - 22, TOP + 14); p.lineTo(W - 8, TOP + 14); p.quadraticCurveTo(W, TOP + 14, W, TOP + 8); p.lineTo(W, 4); p.closePath();
    c.fillStyle = '#cfe0f5'; c.fill(p); c.strokeStyle = EDGE; c.lineWidth = 1.6; c.stroke(p);
    c.fillStyle = 'rgba(110,130,175,.24)'; c.fillRect(4, LOW, W - 8, TOP - LOW - 4);
    // A heart cut into the crest.
    c.translate(W / 2, TOP + 17); c.scale(1, -1); const h = new Path2D(HEART(0, 0, 1.5)); c.fillStyle = '#a9c0e6'; c.fill(h); c.lineWidth = 1.1; c.stroke(h);
  });
  const side = (x) => { quad([[x, 0, 4], [x, D, 4], [x, D, TOP], [x, 0, TOP]], '#b4caea'); };
  // The inside of the left side shows past the boards; the right side is seen from outside.
  quad([[4, 0, 4], [4, D, 4], [4, D, TOP], [4, 0, TOP]], '#dbe7f8', EDGE, 1);
  slab(2, W - 2, 1, D, LOW - 5, LOW, 2, '#f7e2bf', '#e0ba8a');
  slab(2, W - 2, 1, D, HIGH - 5, HIGH, 2, '#f7e2bf', '#e0ba8a');
  side(W);
  quad([[0, 0, 2], [4.5, 0, 2], [4.5, 0, TOP], [0, 0, TOP]], '#dfeafa'); quad([[W - 4.5, 0, 2], [W, 0, 2], [W, 0, TOP], [W - 4.5, 0, TOP]], '#dfeafa');
  slab(-2, W + 2, -1, D, TOP - 5, TOP, 3, '#f7e2bf', '#e0ba8a');
  // A low lip on each board keeps the mail in.
  for (const z of [LOW, HIGH]) quad([[4.5, 0, z - 6], [W - 4.5, 0, z - 6], [W - 4.5, 0, z + 5], [4.5, 0, z + 5]], '#eef4fd', EDGE, 1.1);
  for (const z of [LOW, HIGH]) { const [x, y] = S(W / 2, 0, z); P(HEART(x, y, 0.8), '#f49fb3', EDGE, 0.8); }
}

/** The Letter rack on the upgrade tree. */
function icon({ P, R, lg }) {
  R(4, 8.5, 24, 16.5, 2.4, lg(8, 25, '#fffdf6', '#f8e8d6'), LINE, 1.15); P('M5 24L13 16.500M27 24L19 16.500', null, 'rgba(154,106,110,.5)', 1);
  P('M4.800 9.300Q5.500 8.500 6.500 8.500H25.500Q26.500 8.500 27.200 9.300L17.600 18Q16 19.200 14.400 18Z', '#fffaf0', LINE, 1.1); P(HEART(16, 17.4, 1.05), '#f2708c', LINE, 1);
}

module.exports = { THINGS, drawThing, RACK };

if (require.main === module) publish({ id: 'letters', name: 'Letter rack', made: 'letter-rack', category: 'mail', piece: RACK, things: THINGS, icon });
