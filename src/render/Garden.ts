/**
 * The garden in front of the cottage: a lawn that runs on down past the screen with a path along its middle
 * and four patches to a row, two on each side. It is laid out in the title's frame with the camera at the
 * gate (GARDEN_VIEW), and goes along when the camera moves.
 */
import { GARDEN, seedById } from '../data/garden';
import { Brush, CottageView, GARDEN_VIEW, letterbox, STEP } from './Cottage';
import { drawBloom, drawPatch, drawPiece, PIECE } from './GardenArt';
import { Insets, Point, VIEW_W } from './Layout';
import { line } from './Paint';

type Ctx = CanvasRenderingContext2D;

/** Where the lawn starts, right under the fence, and how far apart the rows are: never less than the tallest piece needs. */
const LAWN_TOP = 260.5;
export const ROW_PITCH = 84;
const FIRST = 352;
const STAGGER = [5, -5, 6, -6];
const COLUMNS = [[38, 114, 246, 322], [44, 120, 240, 316]] as const;
/** The lawn and its path repeat every so many px down. */
const REPEAT = ROW_PITCH * 4;
const PATH_FROM = 258;
/** The path's half width; the patches keep clear of it. */
export const PATH_HALF = 15.5;
/** How wide the lawn is past the screen's edges, for the camera on its way. */
const SPARE = 60;
const GRASS = '#9bd996';
const PATH = '#fdebd3';
const PATH_EDGE = '#d9b79b';
const FLECKS = ['#fff', '#ffb3c4', '#e2d8ff'];
/** How long a piece just planted takes to stand. */
const RISE = 0.4;

const hash = (i: number, j = 0) => {
  const x = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** Where a piece on patch `i` stands. */
export function spotOf(i: number): Point {
  const row = Math.floor(i / GARDEN.row);
  const col = i % GARDEN.row;
  return { x: COLUMNS[row % 2]![col]! + (hash(i) - 0.5) * 5, y: FIRST + row * ROW_PITCH + STAGGER[col]! };
}

/** The middle of the path at a height. */
export const pathAt = (y: number): number => 180 + 6.5 * Math.cos(((y - PATH_FROM) * 2 * Math.PI) / REPEAT);

/** The camera with the garden scrolled up by `up`. */
export const gardenView = (up: number): CottageView => ({ ...GARDEN_VIEW, y: GARDEN_VIEW.y - up, sun: { ...GARDEN_VIEW.sun!, y: GARDEN_VIEW.sun!.y - up } });

/** Puts the garden's frame under a camera: at gardenView(0) nothing moves. */
export function gardenCamera(v: CottageView): { s: number; x: number; y: number } {
  const s = v.s / GARDEN_VIEW.s;
  return { s, x: STEP.x + v.x - (STEP.x + GARDEN_VIEW.x) * s, y: STEP.y + v.y - (STEP.y + GARDEN_VIEW.y) * s };
}

export interface GardenScene {
  readonly planted: Readonly<Record<string, string>>;
  readonly plots: number;
  /** The patch something is being picked for. */
  readonly picking: number | null;
}

interface Sprite {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  w: number;
  h: number;
}

export class Garden {
  private readonly kept = new Map<string, Sprite>();
  private scale = 0;
  private risen: { plot: number; at: number } | null = null;

  /** Something was just planted: it stands up out of the ground. */
  rise(plot: number, now: number): void {
    this.risen = { plot, at: now };
  }

  draw(ctx: Ctx, o: GardenScene, view: CottageView, now: number, bleed: Insets = { top: 0, right: 0, bottom: 0, left: 0 }): void {
    // Node, where the tests run, has no paths to draw with.
    if (typeof Path2D === 'undefined') return;
    const cam = gardenCamera(view);
    ctx.save();
    ctx.translate(cam.x, cam.y);
    ctx.scale(cam.s, cam.s);
    this.sharpen((ctx.getTransform?.().a ?? 1) / cam.s);
    const top = (-bleed.top - 4 - cam.y) / cam.s;
    const bottom = (692 + bleed.bottom - cam.y) / cam.s;
    this.drawLawn(ctx, top, bottom, bleed);
    for (let i = 0; i < o.plots; i++) {
      const at = spotOf(i);
      if (at.y + 20 < top || at.y - PIECE.top - 20 > bottom) continue;
      const seed = o.planted[i];
      const lit = o.picking === i;
      if (!seed || lit) this.put(ctx, this.sprite(lit ? 'lit' : 'patch', { x: -28, y: -24, w: 56, h: 34 }, (c) => drawPatch(c, lit)), at);
      if (!seed) continue;
      for (let d = 0; d < 3; d++) {
        const a = i * 2.3 + d * 2.1;
        const k = (i + d) % 3;
        this.put(ctx, this.sprite(`fleck${k}`, { x: -5, y: -5, w: 10, h: 10 }, (c) => drawBloom(c, 0, 0, 2.6, FLECKS[k])), { x: at.x + Math.cos(a) * 32, y: at.y + 3 + Math.sin(a) * 6 });
      }
      const t = this.risen?.plot === i ? Math.min(1, Math.max(0, (now - this.risen.at) / RISE)) : 1;
      this.put(ctx, this.piece(seed), at, t < 1 ? 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2 : 1);
    }
    ctx.restore();
  }

  /** One piece by itself, standing on (x, y), as in the box they're picked from. */
  drawSeed(ctx: Ctx, id: string, x: number, y: number, s: number): void {
    if (typeof Path2D !== 'undefined') this.put(ctx, this.piece(id), { x, y }, s);
  }

  private put(ctx: Ctx, p: Sprite, at: Point, k = 1): void {
    ctx.drawImage(p.canvas, at.x + p.x * k, at.y + p.y * k, p.w * k, p.h * k);
  }

  /** Pictures are kept at the screen's own sharpness, and made again when that changes. */
  private sharpen(px: number): void {
    const want = Math.round(Math.min(4, px) * 100) / 100;
    if (want === this.scale) return;
    this.scale = want;
    this.kept.clear();
  }

  private sprite(key: string, box: { x: number; y: number; w: number; h: number }, draw: (c: Ctx) => void): Sprite {
    const was = this.kept.get(key);
    if (was) return was;
    const canvas = document.createElement('canvas');
    const s = this.scale || 1;
    canvas.width = Math.ceil(box.w * s);
    canvas.height = Math.ceil(box.h * s);
    const c = canvas.getContext('2d')!;
    c.setTransform(s, 0, 0, s, -box.x * s, -box.y * s);
    draw(c);
    const made = { ...box, w: canvas.width / s, h: canvas.height / s, canvas };
    this.kept.set(key, made);
    return made;
  }

  private piece(id: string): Sprite {
    const seed = seedById(id)!;
    return this.sprite(id, { x: -42, y: -84, w: 84, h: 100 }, (c) => drawPiece(c, seed.kind, seed.tint));
  }

  private drawLawn(ctx: Ctx, top: number, bottom: number, bleed: Insets): void {
    const x = -bleed.left - SPARE;
    const w = VIEW_W + bleed.left + bleed.right + SPARE * 2;
    const tile = this.sprite(`lawn ${x} ${w}`, { x, y: 0, w, h: REPEAT }, (c) => drawTile(c, x, w));
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, LAWN_TOP, w, Math.max(0, bottom - LAWN_TOP));
    ctx.clip();
    // Each a hair over the next, so no line shows between them.
    for (let y = PATH_FROM + Math.max(0, Math.floor((top - PATH_FROM) / REPEAT)) * REPEAT; y < bottom; y += REPEAT) ctx.drawImage(tile.canvas, tile.x, y, tile.w, tile.h + 0.4);
    ctx.restore();
    if (top < LAWN_TOP) {
      // The cottage's own path narrows on its right just before the gate: here it stays as wide as this one.
      const x = pathAt(PATH_FROM) + PATH_HALF;
      ctx.fillStyle = PATH;
      ctx.fillRect(x - 5.5, 250, 5.5, 11.5);
      line(ctx, [[x, 250], [x, 261.5]], 1, PATH_EDGE);
    }
    ctx.save();
    if (top < 380) {
      // By the fence it's the colour of the hill the cottage stands on.
      for (const side of [-1, 1]) {
        const g = ctx.createLinearGradient(0, LAWN_TOP, 0, 380);
        g.addColorStop(0, 'rgba(165, 222, 156, 1)');
        g.addColorStop(1, 'rgba(165, 222, 156, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        const out = side < 0 ? x : x + w;
        ctx.moveTo(out, LAWN_TOP);
        for (let y = LAWN_TOP; y <= 380; y += 8) ctx.lineTo(pathAt(y) + side * (PATH_HALF + 1), y);
        ctx.lineTo(out, 380);
        ctx.fill();
      }
    }
    ctx.restore();
    if (top > LAWN_TOP + 20) return;
    ctx.save();
    ctx.translate(STEP.x + GARDEN_VIEW.x, STEP.y + GARDEN_VIEW.y);
    ctx.scale(GARDEN_VIEW.s, GARDEN_VIEW.s);
    ctx.translate(-STEP.x, -STEP.y);
    letterbox(new Brush(ctx));
    ctx.restore();
  }
}

/** One stretch of lawn with its path, which goes on from its own foot. */
function drawTile(c: Ctx, x: number, w: number): void {
  const b = new Brush(c);
  c.fillStyle = GRASS;
  c.fillRect(x, 0, w, REPEAT + 1);
  const twice = (y: number, r: number, draw: (y: number) => void) => {
    draw(y);
    if (y < r) draw(y + REPEAT);
    if (y > REPEAT - r) draw(y - REPEAT);
  };
  for (let i = 0; i < w / 32; i++) {
    const at = x + ((i * 97) % w);
    twice(hash(i, 3) * REPEAT, 18, (y) => {
      c.fillStyle = i % 2 ? 'rgba(255, 255, 255, 0.08)' : 'rgba(70, 140, 90, 0.06)';
      c.beginPath();
      c.ellipse(at, y, 70, 17, -0.1, 0, Math.PI * 2);
      c.fill();
    });
  }
  for (let i = 0; i < w / 8; i++) {
    const at = x + hash(i, 1) * w;
    const y = 8 + hash(i, 2) * (REPEAT - 10);
    if (Math.abs(at - pathAt(PATH_FROM + y)) > PATH_HALF + 8) b.shape(`M${at} ${y}l-2 -4M${at} ${y}l0 -5M${at} ${y}l2 -4`, null, 'rgba(80, 150, 95, 0.35)', 1);
  }
  const edge = (side: number) => {
    const pts: string[] = [];
    for (let y = -6; y <= REPEAT + 6; y += 6) pts.push(`${pathAt(PATH_FROM + y) + side * PATH_HALF} ${y}`);
    return pts;
  };
  b.shape(`M${[...edge(-1), ...edge(1).reverse()].join('L')}Z`, PATH, null);
  for (const side of [-1, 1]) b.shape(`M${edge(side).join('L')}`, null, PATH_EDGE, 1);
  const stones = 20;
  for (let i = 0; i < stones; i++) {
    const y = ((i + 0.5) * REPEAT) / stones;
    b.disc(pathAt(PATH_FROM + y) + (i % 2 ? 6 : -6), y, 6.4, '#f3d7ba', null, 0, 2.8);
  }
}
