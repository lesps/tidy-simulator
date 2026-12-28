/**
 * Draws the Cat corner: its scratching post at the turned camera and the cat's things, as shapes, into
 * public/art and its manifest. Needs @napi-rs/canvas on NODE_PATH. Run: node scripts/cat-corner.cjs
 * The cat itself is drawn live by src/render/Cat.ts. Then run `npm run shapes` for the outlines.
 */
const { LINE, EDGE, kit, solid, S, pieceAt, drawThing, publish, Path2D } = require('./furnishing-art.cjs');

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

// ------------------------------------------------------------------ the scratching post, at the turned camera
/** `h` leaves room above the bed for the cat, which is drawn live but hides what's behind it like the rest. */
const BED = [27, 30, 86];
/** Where the cat lies, as src/render/Cat.ts draws it, from the middle of its bed: solid, like the post. */
const CAT = [[2, -7, 24, 13], [-10, -19, 15, 15]];
const POST = { name: 'cattree', size: { w: 78, d: 60, h: 128 }, pad: 16, surfaces: { perch: [40, 74, 8, 52, 50] }, draw: drawPost, also: CAT.map(([x, y, rx, ry]) => [S(...BED)[0] + x, S(...BED)[1] + y, rx, ry]) };

function drawPost(c) {
  const { P, C } = kit(c);
  const { flat, slab } = solid(c);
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

/** The Cat corner on the upgrade tree. */
function icon({ P, C, lg }) {
  P('M5.500 5Q6 3.500 7.500 4.500L12 8Q16 7 20 8L24.500 4.500Q26 3.500 26.500 5L27.500 14Q30 26.500 16 27.500Q2 26.500 4.500 14Z', lg(4, 28, '#ffe0b0', '#fbc07c'), LINE, 1.15);
  P('M8 8L7.600 11.500L10.600 9.500ZM24 8L24.400 11.500L21.400 9.500Z', '#ffb9c9', null);
  for (const x of [11, 21]) { C(x, 16.5, 1.7, '#4a2a34', null, 0, 2.2); C(x + 0.5, 15.7, 0.6, '#fff', null); }
  for (const x of [8, 24]) C(x, 20, 2, 'rgba(255,138,160,.55)', null, 0, 1.4);
  P('M14.600 19.500H17.400L16 21Z', '#ff8fab', null); P('M16 21Q14.500 23.500 12.500 22.500M16 21Q17.500 23.500 19.500 22.500', null, LINE, 1.2);
}

module.exports = { THINGS, drawThing, postAt: (s) => pieceAt(POST, s), POST };

if (require.main === module) publish({ id: 'cat', name: 'Cat corner', made: 'cat-corner', category: 'cat', piece: POST, things: THINGS, icon });
