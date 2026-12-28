/**
 * The cottage on its hill: the title, the house under its upgrade tree, and what stands behind the stall between rooms.
 * All of it is drawn here as shapes, in the title's 360 x 690 frame. What stays still is kept as one
 * picture and only made again when a room, a keepsake or the screen changes; the sky, the sun and the
 * smoke are drawn every frame. Each room has its own opening, in its own shape. An open room has its light
 * on and a window box under it, where each of its keepsakes is a flower.
 */
import type { Faces } from './Faces';
import { Insets, Point, VIEW_W } from './Layout';

type Ctx = CanvasRenderingContext2D;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where the camera stands: how much bigger than on the title, and how far the cottage's doorstep has moved. */
export interface CottageView {
  readonly s: number;
  readonly x: number;
  readonly y: number;
  /** Where the sun stands on screen, and how big, where that isn't its place on the title. */
  readonly sun?: Point & { readonly s: number };
}

/** The title, the house from further back with the upgrade tree on its roof, and small behind the stall. */
export const TITLE_VIEW: CottageView = { s: 1, x: 0, y: 0 };
export const TREE_VIEW: CottageView = { s: 0.57, x: 8, y: 132, sun: { x: 44, y: 112, s: 0.8 } };
/** Down by the garden gate: the doorstep near the top and the lawn below it. */
export const GARDEN_VIEW: CottageView = { s: 0.62, x: -4, y: -292, sun: { x: 44, y: 96, s: 0.7 } };
export const STALL_VIEW: CottageView = { s: 0.62, x: 0, y: -232 };

/** Part of the way from one view to another. */
export const between = (a: CottageView, b: CottageView, k: number): CottageView => {
  const mix = (p: number, q: number) => p + (q - p) * k;
  const [m, n] = [sunOf(a), sunOf(b)];
  return { s: mix(a.s, b.s), x: mix(a.x, b.x), y: mix(a.y, b.y), sun: { x: mix(m.x, n.x), y: mix(m.y, n.y), s: mix(m.s, n.s) } };
};

/** How one room looks from outside: curtains drawn until it's open, then a light and its keepsakes in order. */
export interface RoomLook {
  open: boolean;
  keepsakes: readonly boolean[];
  /** Anything else its picture hangs on, so a change of it is seen. */
  look?: string;
}

interface Opening extends Box {
  shape: 'round' | 'arch' | 'bay' | 'sash';
  curtain: string;
  frame: number;
  bars?: 'v' | 'h' | 'x';
  /** Its window box: the middle of its top edge, and its width. */
  sill: readonly [number, number, number];
}

const OPENINGS: Readonly<Record<string, Opening>> = {
  attic: { x: 153, y: 235, w: 26, h: 26, shape: 'round', curtain: '#ffd9e2', frame: 3.4, bars: 'x', sill: [166, 262, 30] },
  bedroom: { x: 99.5, y: 303, w: 29, h: 32, shape: 'arch', curtain: '#d5e6ff', frame: 3, sill: [114, 335, 36] },
  study: { x: 203.5, y: 303, w: 29, h: 32, shape: 'arch', curtain: '#ffe3c2', frame: 3, sill: [218, 335, 36] },
  kitchen: { x: 87, y: 411, w: 58, h: 50, shape: 'bay', curtain: '#ffd9e2', frame: 3.8, bars: 'v', sill: [116, 462, 64] },
  bathroom: { x: 170.5, y: 399.5, w: 19, h: 19, shape: 'round', curtain: '#d9d4f5', frame: 2.6, sill: [180, 419, 24] },
  living_room: { x: 212, y: 420, w: 32, h: 38, shape: 'sash', curtain: '#cfe9d6', frame: 3.4, bars: 'h', sill: [228, 459, 36] },
  craft_room: { x: 276, y: 399, w: 20, h: 20, shape: 'round', curtain: '#fff0c8', frame: 2.6, sill: [286, 420, 25] },
  garage: { x: 272, y: 458, w: 28, h: 19, shape: 'arch', curtain: '#ffd9e2', frame: 2.2, sill: [286, 478, 28] },
};
/** The doorstep's middle: the point the camera moves about. */
export const STEP: Point = { x: VIEW_W / 2, y: 512 };
/** The cottage with its garden room, on the title. */
const WALLS: Box = { x: 34, y: 184, w: 292, h: 330 };
/** What a finger needs, in frame px: 44 points on the smallest phone, which draws the frame at 0.94. */
export const FINGER = 47;

/** The lawn's colour where it's nearest. */
const LAWN = '#8fd38a';
/** The sky's colour at the top of the screen. */
export const SKY_TOP = '#bfe3fb';
/** The thin line round everything drawn here. */
export const LINE = '#9a6a6e';
const FRAME = '#fffaf2';
const PETALS = ['#ff8fab', '#ffffff', '#ffd56b'];
const HEARTS = ['#ffc94f', '#ffc94f', '#ff9f7a'];
const SUN: Point = { x: 52, y: 170 };
/** The sun's face, across. */
const SUN_FACE = 30;
/** How long a new flower takes to open. */
const BLOOM = 0.45;
/** The picture kept of what stays still is never larger than this many pixels. */
const MOST_PIXELS = 12e6;

const place = (v: CottageView, p: Point): Point => ({ x: STEP.x + v.x + (p.x - STEP.x) * v.s, y: STEP.y + v.y + (p.y - STEP.y) * v.s });
const sunOf = (v: CottageView): Point & { s: number } => v.sun ?? { ...place(v, SUN), s: v.s };
const placeBox = (v: CottageView, b: Box): Box => ({ ...place(v, b), w: b.w * v.s, h: b.h * v.s });

/** A room's opening as seen from a view. */
export function openingOf(roomId: string, v: CottageView): Box | null {
  const o = OPENINGS[roomId];
  return o ? placeBox(v, { x: o.x, y: o.y, w: o.w, h: o.h }) : null;
}

/** Where a tap counts for a room: its opening and window box, and never less than a finger's width. */
export function touchOf(roomId: string, v: CottageView): Box | null {
  const b = openingOf(roomId, v);
  if (!b) return null;
  const h = b.h + 12 * v.s;
  const dx = Math.max(0, FINGER - b.w) / 2;
  const dy = Math.max(0, FINGER - h) / 2;
  return { x: b.x - dx, y: b.y - dy, w: b.w + dx * 2, h: h + dy * 2 };
}

const holds = (b: Box, p: Point) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;

/** The room a point touches: the nearest, where two are in reach. */
export function roomUnder(p: Point, v: CottageView): string | null {
  let best: string | null = null;
  let far = Infinity;
  for (const id of Object.keys(OPENINGS)) {
    if (!holds(touchOf(id, v)!, p)) continue;
    const b = openingOf(id, v)!;
    const d = Math.hypot(Math.max(b.x - p.x, 0, p.x - b.x - b.w), Math.max(b.y - p.y, 0, p.y - b.y - b.h));
    if (d < far) [best, far] = [id, d];
  }
  return best;
}

/** Whether a point is on the cottage at all. */
export const onCottage = (p: Point, v: CottageView): boolean => holds(placeBox(v, WALLS), p);

export interface CottageScene {
  readonly view: CottageView;
  readonly rooms: Readonly<Record<string, RoomLook>>;
  /** Draws a room's picture into a box; the opening's shape is already cut. */
  picture(ctx: Ctx, roomId: string, box: Box): void;
  readonly now: number;
  /** The sun's face; it and the smoke move as far as its level lets them. */
  readonly faces: Faces;
}

export class Cottage {
  private layer: { key: string; canvas: HTMLCanvasElement; x: number; y: number; w: number; h: number } | null = null;
  /** Keepsakes already seen in bloom, by room; null until the first look. */
  private static seen: Record<string, readonly boolean[]> | null = null;
  private opening: { room: string; i: number; at: number }[] = [];

  /** `views` are all it will be drawn at or between: the kept picture reaches as far as the widest and is sharp at the closest. */
  constructor(private readonly views: readonly CottageView[]) {}

  /** Starts a flower opening for every keepsake that wasn't there at the last look. */
  private greet(o: CottageScene, lively: boolean): void {
    const was = Cottage.seen;
    if (was && lively)
      for (const [room, look] of Object.entries(o.rooms))
        look.keepsakes.forEach((has, i) => {
          if (has && !was[room]?.[i]) this.opening.push({ room, i, at: o.now + 0.35 + this.opening.length * 0.15 });
        });
    Cottage.seen = Object.fromEntries(Object.entries(o.rooms).map(([id, r]) => [id, r.keepsakes]));
  }

  draw(ctx: Ctx, o: CottageScene, bleed: Insets = { top: 0, right: 0, bottom: 0, left: 0 }): void {
    // Node, where the tests run, has no paths to draw with; what can be touched is all above.
    if (typeof Path2D === 'undefined') return;
    const { view, now, faces } = o;
    const edge = { left: -bleed.left - 2, right: VIEW_W + bleed.right + 2, top: -bleed.top - 2, bottom: 692 + bleed.bottom };
    const lively = faces.moving(faces.get(0, 'sun'));
    this.greet(o, lively);
    this.opening = this.opening.filter((f) => now < f.at + BLOOM);
    drawSky(ctx, edge);
    this.drawSun(ctx, faces, view);
    ctx.save();
    ctx.translate(STEP.x + view.x, STEP.y + view.y);
    ctx.scale(view.s, view.s);
    ctx.translate(-STEP.x, -STEP.y);
    drawSmoke(ctx, lively ? now : null);
    const l = this.still(ctx, o, edge);
    ctx.drawImage(l.canvas, l.x, l.y, l.w, l.h);
    // On the way down to the garden the lawn goes on below the picture.
    const foot = (edge.bottom - STEP.y - view.y) / view.s + STEP.y;
    if (foot > l.y + l.h) {
      ctx.fillStyle = LAWN;
      ctx.fillRect(l.x, l.y + l.h - 1, l.w, foot - l.y - l.h + 2);
    }
    for (const f of this.opening) {
      const k = Math.max(0, Math.min(1, (now - f.at) / BLOOM));
      const e = 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
      if (k > 0) flower(new Brush(ctx), OPENINGS[f.room]!, f.i, e);
    }
    ctx.restore();
  }

  private drawSun(ctx: Ctx, faces: Faces, view: CottageView): void {
    const b = new Brush(ctx);
    const at = sunOf(view);
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.scale(at.s, at.s);
    ctx.translate(-SUN.x, -SUN.y);
    b.glow(SUN.x, SUN.y, 62, 62, '255, 226, 130', 0.75, 0.16);
    b.disc(SUN.x, SUN.y, 23, b.shade(SUN.y - 23, SUN.y + 23, '#ffe58c', '#ffcf5e'), '#c8965a');
    const f = faces.get(0, 'sun');
    f.at = at;
    ctx.translate(SUN.x, SUN.y + 2);
    faces.draw(ctx, f, SUN_FACE);
    ctx.restore();
  }

  /** The kept picture of everything that stays still, made again when what it shows has changed. */
  private still(ctx: Ctx, o: CottageScene, edge: { left: number; right: number; bottom: number }): NonNullable<Cottage['layer']> {
    // In the scene's own px: what the screen's edges are in each view, and the widest of those.
    const { views } = this;
    const x = Math.floor(Math.min(...views.map((v) => STEP.x + (edge.left - STEP.x - v.x) / v.s))) - 2;
    const right = Math.ceil(Math.max(...views.map((v) => STEP.x + (edge.right - STEP.x - v.x) / v.s))) + 2;
    const y = 180;
    const bottom = Math.ceil(Math.max(...views.map((v) => STEP.y + (edge.bottom - STEP.y - v.y) / v.s))) + 2;
    const w = right - x;
    const h = bottom - y;
    const m = ctx.getTransform?.();
    const want = ((m?.a ?? 1) / o.view.s) * Math.max(...views.map((v) => v.s));
    const scale = Math.min(want, Math.sqrt(MOST_PIXELS / (w * h)));
    const waiting = this.opening.map((f) => `${f.room}${f.i}`).join();
    const key = [x, w, h, scale.toFixed(3), JSON.stringify(o.rooms), waiting].join('|');
    if (this.layer?.key === key) return this.layer;
    const canvas = this.layer?.canvas ?? document.createElement('canvas');
    canvas.width = Math.ceil(w * scale);
    canvas.height = Math.ceil(h * scale);
    const g = canvas.getContext('2d')!;
    g.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    drawGround(new Brush(g), x, right, bottom);
    drawCottage(new Brush(g), o, (room, i) => !this.opening.some((f) => f.room === room && f.i === i));
    drawGarden(new Brush(g), x, right);
    return (this.layer = { key, canvas, x, y, w: canvas.width / scale, h: canvas.height / scale });
  }
}

/** Short words for shapes with a fill and a thin line. */
export class Brush {
  constructor(readonly c: Ctx) {
    c.lineJoin = 'round';
    c.lineCap = 'round';
  }

  /** A fill that goes from one colour to the next, from y0 down to y1. */
  shade(y0: number, y1: number, ...colors: string[]): CanvasGradient {
    const g = this.c.createLinearGradient(0, y0, 0, y1);
    colors.forEach((s, i) => g.addColorStop(i / (colors.length - 1), s));
    return g;
  }

  across(x0: number, x1: number, ...colors: string[]): CanvasGradient {
    const g = this.c.createLinearGradient(x0, 0, x1, 0);
    colors.forEach((s, i) => g.addColorStop(i / (colors.length - 1), s));
    return g;
  }

  path(p: Path2D, fill: string | CanvasGradient | null, stroke: string | null = LINE, width = 1.5): Path2D {
    if (fill) {
      this.c.fillStyle = fill;
      this.c.fill(p);
    }
    if (stroke) {
      this.c.strokeStyle = stroke;
      this.c.lineWidth = width;
      this.c.stroke(p);
    }
    return p;
  }

  shape(d: string, fill: string | CanvasGradient | null, stroke: string | null = LINE, width = 1.5): Path2D {
    return this.path(new Path2D(d), fill, stroke, width);
  }

  box(x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient | null, stroke: string | null = LINE, width = 1.5): void {
    const p = new Path2D();
    p.roundRect(x, y, w, h, r);
    this.path(p, fill, stroke, width);
  }

  disc(x: number, y: number, r: number, fill: string | CanvasGradient, stroke: string | null = LINE, width = 1.5, ry = r): void {
    const p = new Path2D();
    p.ellipse(x, y, r, ry, 0, 0, Math.PI * 2);
    this.path(p, fill, stroke, width);
  }

  /** A soft spot of light or shadow, full in its middle (out to `core` of the way) and gone at its rim. */
  glow(x: number, y: number, rx: number, ry: number, rgb: string, alpha: number, core = 0): void {
    const { c } = this;
    c.save();
    c.translate(x, y);
    c.scale(1, ry / rx);
    const g = c.createRadialGradient(0, 0, rx * core, 0, 0, rx);
    g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    c.fillStyle = g;
    c.fillRect(-rx, -rx, rx * 2, rx * 2);
    c.restore();
  }

  inside(p: Path2D, draw: () => void): void {
    this.c.save();
    this.c.clip(p);
    draw();
    this.c.restore();
  }

  /** Draws in a small space of its own, with 0, 0 at (x, y). */
  at(x: number, y: number, s: number, draw: () => void): void {
    this.c.save();
    this.c.translate(x, y);
    this.c.scale(s, s);
    draw();
    this.c.restore();
  }
}

// ---- the parts, back to front ----

function drawSky(ctx: Ctx, e: { left: number; right: number; top: number; bottom: number }): void {
  const b = new Brush(ctx);
  ctx.fillStyle = b.shade(e.top, 480, SKY_TOP, '#dcecfb', '#fdeaf0', '#fff1e2');
  ctx.fillRect(e.left, e.top, e.right - e.left, e.bottom - e.top);
  const cloud = (x: number, y: number, s: number) =>
    b.at(x, y, s, () => {
      const p = new Path2D();
      for (const [cx, cy, r] of [[-26, 2, 11], [-10, -6, 15], [10, -3, 13], [26, 3, 9]] as const) {
        p.moveTo(cx + r, cy);
        p.arc(cx, cy, r, 0, Math.PI * 2);
      }
      p.roundRect(-36, 0, 72, 13, 6.5);
      b.path(p, '#fff', null);
    });
  cloud(322, 196, 0.95);
  cloud(26, 268, 0.7);
  cloud(300, 300, 0.5);
  // A wide window has more sky to fill.
  for (let x = 540, i = 0; x < e.right + 40; x += 210, i++) cloud(x, 150 + (i % 3) * 62, 0.7 + (i % 2) * 0.35);
  for (let x = -150, i = 0; x > e.left - 40; x -= 210, i++) cloud(x, 210 - (i % 3) * 50, 0.65 + (i % 2) * 0.35);
}

/** Puffs that rise and thin out from the chimney; `now` null keeps them where they are. */
function drawSmoke(ctx: Ctx, now: number | null): void {
  const b = new Brush(ctx);
  const t = now === null ? 0.12 : (now / 7) % 1;
  for (let i = 0; i < 4; i++) {
    const k = (t + i / 4) % 1;
    const y = 180 - 62 * k;
    const x = 233 + 40 * k * k + Math.sin(k * 5) * 3;
    const a = Math.min(1, k * 8) * (1 - k) ** 0.7;
    b.disc(x, y, 4.5 + 7 * k, `rgba(255, 255, 255, ${0.95 * a})`, null);
  }
}

function drawGround(b: Brush, l: number, r: number, bottom: number): void {
  const down = `V${bottom + 20}H${l - 20}Z`;
  b.shape(`M${l - 20} 486C-50 470 -30 480 -10 470C60 405 120 430 180 440S320 392 372 430C400 446 420 440 ${r + 20} 462${down}`, '#d3efcf', null);
  b.shape(`M${l - 20} 512C-60 515 -40 520 -10 500C40 455 90 470 140 480S300 440 372 476C400 490 430 480 ${r + 20} 496${down}`, '#bfe8bb', null);
  b.shape(`M${l - 20} 566C-70 546 -30 532 -10 520C70 474 130 468 185 468S310 476 372 522C400 538 430 545 ${r + 20} 566${down}`, b.shade(470, bottom, '#a9e09f', LAWN), null);
  tree(b, 30, 512, 1.02, '#a5e0a0', '#7ccb8d');
  tree(b, 347, 500, 0.72, '#b4e6a4', '#8bd394');
  for (let x = 470, i = 0; x < r + 40; x += 150, i++) tree(b, x, 552 + (i % 2) * 14, 0.8 + (i % 3) * 0.14, '#a5e0a0', '#7ccb8d');
  for (let x = -110, i = 0; x > l - 40; x -= 150, i++) tree(b, x, 552 + (i % 2) * 14, 0.74 + (i % 3) * 0.14, '#b4e6a4', '#8bd394');
}

function tree(b: Brush, x: number, y: number, s: number, light: string, dark: string): void {
  b.at(x, y, s, () => {
    b.shape('M-4 0C-3 -14 -4 -24 -5 -34H5C4 -24 3 -14 5 0Z', '#c08a62');
    b.shape('M0 -98C22 -98 27 -80 27 -70C40 -62 36 -34 16 -32C8 -26 -8 -26 -16 -32C-36 -34 -40 -62 -27 -70C-27 -80 -22 -98 0 -98Z', b.shade(-98, -28, light, dark), '#5f9a70');
    b.disc(-10, -78, 7, 'rgba(255, 255, 255, 0.35)', null, 0, 5);
  });
}

function bush(b: Brush, x: number, y: number, s: number, berries: string): void {
  b.at(x, y, s, () => {
    b.shape('M-26 0C-34 -12 -22 -22 -14 -19C-10 -30 10 -31 14 -19C24 -22 34 -10 26 0Z', b.shade(-30, 0, '#a8e2a0', '#7fcd8c'), '#5f9a70');
    for (const [dx, dy] of [[-14, -9], [0, -18], [12, -10], [-3, -6]] as const) b.disc(dx, dy, 3, berries, null);
  });
}

function drawCottage(b: Brush, o: CottageScene, inBloom: (room: string, i: number) => boolean): void {
  const window = (id: string) => drawOpening(b, id, o, (i) => inBloom(id, i));
  b.glow(190, 503, 165, 18, '80, 120, 90', 0.42, 0.5);
  b.shape('M218 192H244L242 280H220Z', b.across(218, 240, '#ffb7a4', '#f0907f'));
  b.shape('M217 184H245A5 5 0 0 1 245 196H217A5 5 0 0 1 217 184Z', '#ffe9d6');

  // The garden room: the garage, and the craft room over it.
  b.shape('M250 420H322C326 450 326 480 324 503H248Z', b.shade(420, 503, '#fff3e0', '#ffe6cd'));
  const doors = b.shape('M263 503V473A23 23 0 0 1 309 473V503Z', '#ffc98f');
  b.inside(doors, () => {
    for (const x of [271, 278, 294, 301]) b.shape(`M${x} 450V503`, null, 'rgba(180, 110, 80, 0.4)', 1.2);
  });
  b.shape('M286 450V503', null, LINE, 1.4);
  window('garage');
  for (const x of [281, 291]) b.disc(x, 492, 1.7, '#fff3c4');
  b.shape('M234 436C240 428 252 404 270 388C280 379 292 379 302 388C320 404 332 428 338 436C341 446 330 450 322 444C304 434 268 434 250 444C242 450 231 446 234 436Z', b.shade(380, 446, '#ffc1cb', '#f79fb0'));
  window('craft_room');

  // The walls, wider at the foot, with a few stones along it.
  const wall = b.shape('M82 352H250C254 400 258 460 262 503C200 510 130 510 70 503C74 460 78 400 82 352Z', b.across(82, 262, '#fffaf0', '#fff1dd'));
  b.inside(wall, () => {
    b.disc(166, 366, 120, 'rgba(214, 150, 130, 0.2)', null, 0, 22);
    const stones = ['#f4d9c4', '#eeddd0', '#f7e3cf'];
    for (let i = 0; i < 14; i++) {
      const p = new Path2D();
      p.roundRect(64 + i * 15 - (i % 2) * 2, 493 - (i % 3), 13.5, 14, 5);
      b.path(p, stones[i % 3]!, null);
    }
  });
  window('kitchen');
  window('living_room');
  window('bathroom');
  b.shape('M158 503V452A21.5 21.5 0 0 1 201 452V503Z', FRAME);
  b.shape('M162 503V453A17.5 17.5 0 0 1 197 453V503Z', b.across(162, 197, '#8fd6cd', '#6fc3bc'));
  b.shape('M179.5 462C176 455.5 169.5 459 172 464.5C173.5 468 177 470 179.5 472.5C182 470 185.5 468 187 464.5C189.5 459 183 455.5 179.5 462Z', '#fff6d8', '#5aa39d', 1);
  b.disc(191, 480, 2.2, '#ffe08a', '#b9853f', 1);
  b.shape('M150 503H209A5 5 0 0 1 209 512H150A5 5 0 0 1 150 503Z', '#f1dccb');

  // The roof, with a few rows of shingles and a shaded brim.
  const roof = b.shape(
    'M42 366C32 354 46 346 56 328C68 304 74 276 94 250C114 226 140 212 166 212C192 212 218 226 238 250C258 276 264 304 276 328C286 346 300 354 290 366C286 379 268 377 256 371C214 385 118 385 76 371C64 377 46 379 42 366Z',
    b.shade(194, 376, '#ffb9c6', '#f48ea4'),
  );
  b.inside(roof, () => {
    for (const [x, y] of [[200, 248], [214, 248], [72, 344], [86, 344], [152, 346], [166, 346], [180, 346], [258, 340], [244, 340], [152, 294], [166, 294], [180, 294]] as const) {
      const p = new Path2D();
      p.arc(x, y, 7, 0.35, Math.PI - 0.35);
      b.path(p, null, 'rgba(255, 255, 255, 0.42)', 2);
    }
    b.shape('M30 352C110 378 220 378 300 352V392H30Z', 'rgba(178, 70, 100, 0.17)', null);
    const shine = new Path2D();
    shine.ellipse(112, 254, 8, 21, 0.62, 0, Math.PI * 2);
    b.path(shine, 'rgba(255, 255, 255, 0.28)', null);
  });
  for (const id of ['bedroom', 'study']) {
    const { x, y, w, h } = OPENINGS[id]!;
    const m = x + w / 2;
    b.shape(`M${x - 4} ${y + h + 3}V${y + 6}H${x + w + 4}V${y + h + 3}Z`, '#fff6e8');
    window(id);
    // Its own little roof.
    b.shape(
      `M${x - 11} ${y + 9}C${x - 4} ${y - 14} ${m - 8} ${y - 17} ${m} ${y - 17}S${x + w + 4} ${y - 14} ${x + w + 11} ${y + 9}C${x + w + 8} ${y + 14} ${x + w + 3} ${y + 12} ${x + w + 1} ${y + 8}C${x + w - 3} ${y - 7} ${x + 3} ${y - 7} ${x - 1} ${y + 8}C${x - 3} ${y + 12} ${x - 8} ${y + 14} ${x - 11} ${y + 9}Z`,
      '#ffa9ba',
    );
  }
  window('attic');
  if (o.rooms.kitchen?.open) b.glow(112, 520, 46, 12, '255, 236, 150', 0.62, 0.35);
}

function outline(o: Opening): Path2D {
  const p = new Path2D();
  if (o.shape === 'round') p.arc(o.x + o.w / 2, o.y + o.h / 2, o.w / 2, 0, Math.PI * 2);
  else if (o.shape === 'bay') p.roundRect(o.x, o.y, o.w, o.h, [22, 22, 6, 6]);
  else if (o.shape === 'sash') p.roundRect(o.x, o.y, o.w, o.h, [12, 12, 5, 5]);
  else {
    p.moveTo(o.x, o.y + o.h);
    p.lineTo(o.x, o.y + o.w / 2);
    p.arc(o.x + o.w / 2, o.y + o.w / 2, o.w / 2, Math.PI, 0);
    p.lineTo(o.x + o.w, o.y + o.h);
    p.closePath();
  }
  return p;
}

function drawOpening(b: Brush, id: string, scene: CottageScene, inBloom: (i: number) => boolean): void {
  const o = OPENINGS[id]!;
  const { x, y, w, h } = o;
  const room = scene.rooms[id];
  const p = outline(o);
  const { c } = b;
  if (room?.open) {
    const r = Math.max(w, h) * 1.25;
    b.glow(x + w / 2, y + h / 2, r, r, '255, 214, 110', 0.8, 0.06);
    b.inside(p, () => {
      c.fillStyle = '#ffe9b0';
      c.fillRect(x - 2, y - 2, w + 4, h + 4);
      scene.picture(c, id, { x: x - 1, y: y - 1, w: w + 2, h: h + 2 });
      c.fillStyle = 'rgba(255, 220, 140, 0.3)';
      c.fillRect(x - 2, y - 2, w + 4, h + 4);
    });
  } else
    b.inside(p, () => {
      c.fillStyle = b.shade(y, y + h, '#b9d5ee', '#d8e8f6');
      c.fillRect(x, y, w, h);
      for (const d of [-1, 1]) {
        const e = d < 0 ? x : x + w;
        const at = (k: number) => e - d * w * k;
        b.shape(
          `M${e} ${y}H${at(0.5)}C${at(0.46)} ${y + h * 0.42} ${at(0.2)} ${y + h * 0.5} ${at(0.17)} ${y + h * 0.62}C${at(0.2)} ${y + h * 0.8} ${at(0.24)} ${y + h} ${at(0.24)} ${y + h}H${e}Z`,
          o.curtain,
          'rgba(200, 120, 140, 0.45)',
          1,
        );
      }
    });
  b.path(p, null, LINE, o.frame + 2.4);
  b.path(p, null, FRAME, o.frame);
  if (o.bars === 'v' || o.bars === 'x') b.shape(`M${x + w / 2} ${y}V${y + h}`, null, FRAME, o.frame * 0.6);
  if (o.bars === 'h' || o.bars === 'x') b.shape(`M${x} ${y + h / 2}H${x + w}`, null, FRAME, o.frame * 0.6);
  if (!room?.open) return;
  // The window box, and what's in bloom.
  const [sx, sy, sw] = o.sill;
  const f = boxScale(o);
  const foot = sy + 6.4 * f;
  const l = sx - sw / 2;
  const r = sx + sw / 2;
  b.shape(`M${l} ${sy}H${r}L${r - 2.5 * f} ${foot}Q${r - 3 * f} ${foot + 1} ${r - 4.5 * f} ${foot + 1}H${l + 4.5 * f}Q${l + 3 * f} ${foot + 1} ${l + 2.5 * f} ${foot}Z`, '#f3a77c', LINE, 1.2);
  const n = Math.round(sw / (4.6 * f));
  for (let i = 0; i < n; i++) b.disc(l + (sw * (i + 0.5)) / n, sy - 0.6 * f - (i % 2) * 1.2 * f, 2.9 * f, i % 2 ? '#7fcd8c' : '#97d99a', null);
  room.keepsakes.forEach((has, i) => {
    if (has && inBloom(i)) flower(b, o, i);
  });
}

const boxScale = (o: Opening) => Math.max(0.82, Math.min(1.5, o.sill[2] / 42));

/** The flower of a room's keepsake `i` in its window box; `k` is how far open it is. */
function flower(b: Brush, o: Opening, i: number, k = 1): void {
  const f = boxScale(o);
  const [sx, sy, sw] = o.sill;
  b.at(sx + (i - 1) * sw * 0.31, sy - 4.2 * f - (i === 1 ? 1.3 * f : 0), f * k, () => {
    for (const [reach, r, line] of [[2.1, 1.75, true], [1.9, 1.5, false]] as const)
      for (let q = 0; q < 5; q++) {
        const a = (q * Math.PI * 2) / 5 - Math.PI / 2;
        b.disc(Math.cos(a) * reach, Math.sin(a) * reach, r, PETALS[i % 3]!, line ? 'rgba(154, 106, 110, 0.55)' : null, 0.5);
      }
    b.disc(0, 0, 1.35, HEARTS[i % 3]!, null);
  });
}

/** By the gate, in front of the fence. */
export function letterbox(b: Brush): void {
  b.shape('M246 596V560H251V596Z', '#c08a62');
  b.shape('M232 561V549A10 10 0 0 1 242 539H258A10 10 0 0 1 268 549V561Z', '#ffd77a');
  b.shape('M232 561V549A9 9 0 0 1 250 549V561Z', '#ffe7a8');
  b.shape('M262 545V532H271V538H264', null, '#f08a9d', 2.6);
}

function drawGarden(b: Brush, l: number, r: number): void {
  // It passes the gate straight down, where the garden's own path takes over from it (PATH_FROM in Garden.ts).
  b.shape('M160 512H200C203 531 222 546 222 573C222 596 198 606 206 640C212 664 216 690 222 760H126C134 690 132 660 140 636C150 606 172 597 172 573C172 548 158 533 160 512Z', '#fdebd3', '#d9b79b', 1.3);
  for (const [x, y, rx, ry] of [[182, 524, 9, 3.4], [196, 543, 10, 4], [190, 562, 12, 4.6], [204, 574, 8, 3.4], [180, 588, 12, 5], [186, 610, 12, 5.4], [160, 617, 11, 5]] as const) b.disc(x, y, rx, '#f3d7ba', null, 0, ry);
  bush(b, 66, 511, 0.86, '#fff');
  bush(b, 238, 512, 0.72, '#ffb3c4');
  // The fence runs from the path out past both edges of the screen.
  const fence = (from: number, to: number, y: (x: number) => number) => {
    const ends = `M${from} ${y(from) - 13}L${to} ${y(to) - 13}`;
    b.shape(ends, null, LINE, 5.4);
    b.shape(ends, null, FRAME, 3.2);
    const d = Math.sign(to - from) * 13.1;
    for (let x = from + d * 0.25; d > 0 ? x < to : x > to; x += d) {
      const f = y(x);
      b.shape(`M${x - 3.6} ${f}V${f - 20}C${x - 3.6} ${f - 27} ${x + 3.6} ${f - 27} ${x + 3.6} ${f - 20}V${f}Z`, '#fffdf8', LINE, 1.2);
    }
  };
  fence(102, l - 14, (x) => 574 - 0.06 * (Math.max(x, 0) - 6));
  fence(258, r + 14, (x) => 569 + 0.07 * (Math.min(x, 360) - 262));
  letterbox(b);
  const meadow: [number, number, number, string][] = [[22, 600, 1.15, '#ff9fb8'], [42, 609, 1, '#fff'], [66, 597, 1.1, '#c6b5f2'], [96, 606, 1.15, '#ff9fb8'], [118, 594, 0.9, '#fff'], [286, 604, 1.15, '#fff'], [306, 594, 1, '#ff9fb8'], [332, 605, 1.15, '#c6b5f2'], [232, 606, 0.9, '#ff9fb8']];
  const more = ['#ff9fb8', '#fff', '#c6b5f2'];
  for (let x = 372, i = 0; x < r; x += 27, i++) meadow.push([x, 594 + ((i * 7) % 5) * 4, 1, more[i % 3]!]);
  for (let x = -12, i = 0; x > l; x -= 27, i++) meadow.push([x, 594 + ((i * 7) % 5) * 4, 1, more[i % 3]!]);
  for (const [x, y, s, color] of meadow)
    b.at(x, y, s, () => {
      b.shape('M0 0V-9', null, '#6fb878', 1.6);
      for (let q = 0; q < 5; q++) {
        const a = (q * Math.PI * 2) / 5 - Math.PI / 2;
        b.disc(Math.cos(a) * 3.5, -11 + Math.sin(a) * 3.5, 2.9, color, null);
      }
      b.disc(0, -11, 2.2, '#ffd35e', null);
    });
}
