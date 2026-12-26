import { VIEW_W } from './Layout';

/** Nunito comes with the game (public/fonts, SIL Open Font License), so every phone draws the same letters. */
export const FONT = 'Nunito, ui-rounded, "SF Pro Rounded", system-ui, sans-serif';

/** The interface's colours. Wood and ink come from the art; coral is only ever the one next step. */
export const INK = '#3a2230';
export const SOFT = '#775f6c';
export const WHITE = '#fffefb';
export const CORAL = '#ee6a58';
export const LEAF = '#4f9d62';
export const GOLD = '#ffd45c';
const WOOD_HI = '#e9b67c';
const WOOD = '#d79a5f';
const WOOD_LO = '#b87a45';
const WOOD_DARK = '#8d5630';

type Ctx = CanvasRenderingContext2D;

/** Ink at a given strength, for dims and shadows. */
export const shade = (a: number) => `rgba(58, 34, 48, ${a})`;

function pathOf(ctx: Ctx, x: number, y: number, w: number, h: number, r: number | number[]): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** A soft shadow under a rounded shape: a few faint layers, much cheaper on a phone than a canvas blur. */
export function softShadow(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, spread = 7, dy = 3, strength = 0.24): void {
  const layers = 5;
  ctx.fillStyle = shade(strength / layers);
  for (let i = 1; i <= layers; i++) {
    const g = (spread * i) / layers - spread * 0.25;
    pathOf(ctx, x - g, y - g + dy, w + g * 2, h + g * 2, Math.max(0, r + g));
    ctx.fill();
  }
}

/** A round white button's face. */
export function disc(ctx: Ctx, x: number, y: number, r: number, fill = WHITE): void {
  softShadow(ctx, x - r, y - r, r * 2, r * 2, r, 5, 2.5);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** The one coral button of a screen, without its words. */
export function pill(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  softShadow(ctx, x, y, w, h, h / 2, 9, 5, 0.3);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#f98672');
  g.addColorStop(0.55, CORAL);
  g.addColorStop(1, '#e25a4a');
  ctx.fillStyle = g;
  pathOf(ctx, x, y, w, h, h / 2);
  ctx.fill();
}

/** A white rounded piece: a quiet pill, a bubble, a sheet. */
export function paper(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  softShadow(ctx, x, y, w, h, r, 7, 3, 0.28);
  ctx.fillStyle = WHITE;
  pathOf(ctx, x, y, w, h, r);
  ctx.fill();
}

export function line(ctx: Ctx, pts: readonly (readonly [number, number])[], width: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

/** A plank of the game's wood, edge on, with ink along its top and bottom. */
export function plank(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, WOOD_HI);
  g.addColorStop(0.42, WOOD);
  g.addColorStop(0.46, '#c98a50');
  g.addColorStop(1, WOOD_LO);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255, 240, 210, 0.55)';
  ctx.fillRect(x, y, w, 1.2);
  ctx.fillStyle = INK;
  ctx.fillRect(x, y - 1.4, w, 1.4);
  ctx.fillRect(x, y + h, w, 1.4);
}

/** The tray: one board with a slot cut for each place. `slots` gives each slot's middle; `spills` is how many it can still take. */
export function trayBoard(ctx: Ctx, x: number, y: number, w: number, h: number, slots: readonly number[], pitch: number, spills: number, most: number): void {
  softShadow(ctx, x, y, w, h + 4, 15, 9, 4, 0.36);
  ctx.fillStyle = WOOD_LO;
  pathOf(ctx, x, y, w, h + 4, 15);
  ctx.fill();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, WOOD_HI);
  g.addColorStop(1, '#d2945a');
  ctx.fillStyle = g;
  pathOf(ctx, x, y, w, h, 15);
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = INK;
  pathOf(ctx, x, y, w, h + 4, 15);
  ctx.stroke();
  const sw = pitch - 4;
  for (const cx of slots) {
    ctx.fillStyle = '#a8703f';
    pathOf(ctx, cx - sw / 2, y + 5.5, sw, h - 11, 10);
    ctx.fill();
    ctx.fillStyle = '#f3dcb2';
    pathOf(ctx, cx - sw / 2, y + 7.5, sw, h - 13, 10);
    ctx.fill();
  }
  // Studs on the rim: a spill knocks one out.
  for (let i = 0; i < most; i++) {
    ctx.fillStyle = i < spills ? GOLD : WOOD_DARK;
    ctx.beginPath();
    ctx.arc(studX(i, most), y - 0.5, 4.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

export const studX = (i: number, most: number) => VIEW_W / 2 + (i - (most - 1) / 2) * 15;

/** The room's own light wall colour, behind the baskets, so the shelf belongs to the room. */
const WALLS: Record<string, string> = {
  kitchen: '#dce8d4',
  living_room: '#f3e9d2',
  bedroom: '#e7e1f1',
  study: '#efe5d0',
  bathroom: '#dcebf1',
  craft_room: '#f5e2df',
  attic: '#eee1cc',
  garage: '#e2e6e8',
};
export const wallOf = (roomId: string | undefined) => WALLS[roomId ?? ''] ?? WALLS.kitchen!;

/**
 * The wall and shelf the baskets stand on. The wall is solid, so nothing in the room ever shows behind
 * what a basket wants. The plank's edge fills as the room gets tidy (`done`, 0 to 1), with a peg where
 * the shop opens (`pegs`, 0 to 1 along it).
 */
export function shelfWall(ctx: Ctx, wall: string, y: number, bleed: { top: number; left: number; right: number }): void {
  const x = -bleed.left - 2;
  const w = VIEW_W + bleed.left + bleed.right + 4;
  ctx.fillStyle = wall;
  ctx.fillRect(x, -bleed.top - 4, w, y + bleed.top + 4);
  const g = ctx.createLinearGradient(0, -bleed.top, 0, y);
  g.addColorStop(0, 'rgba(255, 255, 255, 0)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0.55)');
  ctx.fillStyle = g;
  ctx.fillRect(x, -bleed.top - 4, w, y + bleed.top + 4);
}

export function shelfPlank(ctx: Ctx, y: number, h: number, bleed: { left: number; right: number }, done: number, pegs: readonly number[]): void {
  const x = -bleed.left - 2;
  const w = VIEW_W + bleed.left + bleed.right + 4;
  const s = ctx.createLinearGradient(0, y + h, 0, y + h + 18);
  s.addColorStop(0, shade(0.3));
  s.addColorStop(1, shade(0));
  ctx.fillStyle = s;
  ctx.fillRect(x, y + h, w, 18);
  plank(ctx, x, y, w, h);
  const x0 = 12;
  const len = VIEW_W - 24;
  ctx.fillStyle = 'rgba(80, 40, 20, 0.38)';
  pathOf(ctx, x0, y + 4.7, len, 4.6, 2.3);
  ctx.fill();
  if (done > 0) {
    ctx.fillStyle = '#fff2c4';
    pathOf(ctx, x0, y + 4.7, Math.max(4.6, len * Math.min(1, done)), 4.6, 2.3);
    ctx.fill();
  }
  for (const t of pegs) {
    ctx.fillStyle = done >= t - 1e-6 ? '#fff2c4' : WOOD_DARK;
    ctx.beginPath();
    ctx.arc(x0 + len * t, y + 7, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
}
