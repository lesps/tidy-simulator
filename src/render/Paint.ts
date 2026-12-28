import { VIEW_W } from './Layout';

/** Nunito comes with the game (public/fonts, SIL Open Font License), so every phone draws the same letters. */
export const FONT = 'Nunito, ui-rounded, "SF Pro Rounded", system-ui, sans-serif';

/** The interface's colours: warm plum ink, cream paper, honey wood. Coral is only ever the one next step. */
export const INK = '#4a2a34';
export const SOFT = '#7d5f69';
export const WHITE = '#fffdf8';
export const CORAL = '#ee6a58';
export const LEAF = '#459a68';
export const GOLD = '#ffd45c';
export const PINK = '#ff9fb8';
/** The thin line round wood, cloth and baskets. */
export const EDGE = '#a86f62';
const CREAM = '#fff8ee';
/** A peg, or a stud, knocked out. */
const HOLE = '#c98a5c';

type Ctx = CanvasRenderingContext2D;

/** A warm shadow at a given strength. */
export const shade = (a: number) => `rgba(96, 52, 66, ${a})`;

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

/** A plank of the game's honey wood, edge on, with a thin line along its top and bottom. */
export function plank(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#ffdcaa');
  g.addColorStop(0.32, '#ffd59f');
  g.addColorStop(0.34, '#f8c88d');
  g.addColorStop(1, '#f2bb7c');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = EDGE;
  ctx.fillRect(x, y - 0.6, w, 1.2);
  ctx.fillRect(x, y + h - 0.6, w, 1.2);
}

/** A stall's awning, `n` strips across: pink and cream with rounded ends, hung from a rail along its top. */
export function awning(ctx: Ctx, x: number, y: number, w: number, h: number, n: number): void {
  const p = w / n;
  softShadow(ctx, x + 2, y + h * 0.5, w - 4, h * 0.42, 8, 6, 4, 0.22);
  for (let i = 0; i < n; i++) {
    ctx.beginPath();
    ctx.moveTo(x + i * p, y);
    ctx.lineTo(x + (i + 1) * p, y);
    ctx.lineTo(x + (i + 1) * p, y + h - p / 2);
    ctx.arc(x + (i + 0.5) * p, y + h - p / 2, p / 2, 0, Math.PI);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    const [top, foot] = i % 2 ? ['#fff1e0', '#fffaf2'] : ['#fb9fb4', '#ffb9c8'];
    g.addColorStop(0, top!);
    g.addColorStop(1, foot!);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = EDGE;
    ctx.stroke();
  }
  ctx.fillStyle = '#ffcf9b';
  ctx.beginPath();
  ctx.roundRect(x - 3, y - 6, w + 6, 10, 5);
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

/** The tray: one board with a slot cut for each place. `slots` gives each slot's middle; `spills` is how many it can still take. */
export function trayBoard(ctx: Ctx, x: number, y: number, w: number, h: number, slots: readonly number[], pitch: number, spills: number, most: number): void {
  softShadow(ctx, x, y, w, h + 4, 22, 9, 4, 0.24);
  ctx.fillStyle = '#f0c391';
  pathOf(ctx, x, y, w, h + 4, 22);
  ctx.fill();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#fff0da');
  g.addColorStop(1, '#ffe2bd');
  ctx.fillStyle = g;
  pathOf(ctx, x, y, w, h, 22);
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = EDGE;
  pathOf(ctx, x, y, w, h + 4, 22);
  ctx.stroke();
  const sw = pitch - 4;
  for (const cx of slots) {
    ctx.fillStyle = '#f3cd9d';
    pathOf(ctx, cx - sw / 2, y + 5.5, sw, h - 11, 10);
    ctx.fill();
    ctx.fillStyle = CREAM;
    pathOf(ctx, cx - sw / 2, y + 7.5, sw, h - 13, 10);
    ctx.fill();
  }
  // Studs on the rim: a spill knocks one out.
  for (let i = 0; i < most; i++) {
    ctx.fillStyle = i < spills ? PINK : '#c9a182';
    ctx.beginPath();
    ctx.arc(studX(i, most), y - 0.5, 4.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
}

export const studX = (i: number, most: number) => VIEW_W / 2 + (i - (most - 1) / 2) * 15;

/** The room's own light wall colour, behind the baskets, so the shelf belongs to the room. */
const WALLS: Record<string, string> = {
  kitchen: '#e6f3e4',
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

/** The point `t` along the shelf's edge, 0 to 1. */
export const shelfAt = (t: number, y: number) => ({ x: 12 + (VIEW_W - 24) * t, y: y + 7 });

export function shelfPlank(ctx: Ctx, y: number, h: number, bleed: { left: number; right: number }, done: number, pegs: readonly number[]): void {
  const x = -bleed.left - 2;
  const w = VIEW_W + bleed.left + bleed.right + 4;
  const s = ctx.createLinearGradient(0, y + h, 0, y + h + 18);
  s.addColorStop(0, shade(0.2));
  s.addColorStop(1, shade(0));
  ctx.fillStyle = s;
  ctx.fillRect(x, y + h, w, 18);
  plank(ctx, x, y, w, h);
  const x0 = 12;
  const len = VIEW_W - 24;
  ctx.fillStyle = 'rgba(168, 100, 60, 0.32)';
  pathOf(ctx, x0, y + 4.7, len, 4.6, 2.3);
  ctx.fill();
  if (done > 0) {
    ctx.fillStyle = CREAM;
    pathOf(ctx, x0, y + 4.7, Math.max(4.6, len * Math.min(1, done)), 4.6, 2.3);
    ctx.fill();
  }
  for (const t of pegs) {
    ctx.fillStyle = done >= t - 1e-6 ? CREAM : HOLE;
    ctx.beginPath();
    ctx.arc(shelfAt(t, y).x, y + 7, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = EDGE;
    ctx.stroke();
  }
}
