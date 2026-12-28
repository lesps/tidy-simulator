import { GARDEN, SEEDS, seedsOpen } from '../data/garden';
import type { CottageView } from '../render/Cottage';
import { Garden, gardenCamera, spotOf } from '../render/Garden';
import { drawBloom, PIECE } from '../render/GardenArt';
import { Insets, Point, VIEW_W } from '../render/Layout';
import { Motion } from '../render/Motion';
import { CORAL, EDGE, INK, line, paper, SOFT, softShadow, WHITE } from '../render/Paint';
import { gardenTimes, withGarden } from '../run/Score';
import type { App } from './App';
import { keepsakeTag } from './Doors';
import { Text } from './Text';
import { drawFoot, onBack, onGo } from './TreeView';

type Ctx = CanvasRenderingContext2D;

/** The box of pieces, a price lower when there's nothing to pay, and its cells, a finger's width each. */
const BOX = { x: 14, y: 424, w: VIEW_W - 28, foot: 686, price: 34 };
const CELL = { x: 48, y: 66, w: 66, h: 66, across: 5, down: 3 };
const PAGE = CELL.across * CELL.down;
/** A piece in a cell is drawn this much smaller than on the lawn. */
const SMALL = 0.7;
/** The last row stands no lower than this, over the buttons; with the box up, a patch no lower than that. */
const LOWEST = 604;
const OVER_BOX = BOX.y - 24;
/** A finger that moves this far is scrolling, not tapping. */
const SLIP = 8;

export interface GardenHost {
  readonly app: App;
  readonly go: string;
  onGo(): void;
  back(): void;
}

type Hit = 'go' | 'back' | 'box' | { plot: number } | { cell: number };
const same = (a: Hit | null, b: Hit | null) => JSON.stringify(a) === JSON.stringify(b);

/** ×1.24, as the garden and the end of a run show it. */
export const timesOf = (k: number): string => `×${k.toFixed(2)}`;

/**
 * The garden, where keepsakes go once the tree is done. A tap on a patch opens the box of pieces and a tap
 * on one plants it there; a planted patch opens the same box, and swapping costs nothing. The lawn scrolls
 * under a finger, and runs a row further each time the last one is full.
 */
export class GardenView {
  private readonly garden = new Garden();
  private now = 0;
  /** How far down the lawn is scrolled, where it's going by itself, and how fast it still runs after a finger. */
  up = 0;
  private goal: number | null = null;
  private speed = 0;
  /** The patch something is being picked for, and the page of the box. */
  private picking: number | null = null;
  private pickedAt = 0;
  private page = 0;
  private pressed: Hit | null = null;
  private finger: { x: number; y: number; from: Point; drags: 'lawn' | 'box' | null; at: number } | null = null;

  constructor(private readonly host: GardenHost) {}

  private get meta() {
    return this.host.app.meta;
  }

  private get most(): number {
    return Math.max(0, spotOf(this.meta.plots - 1).y + 12 - LOWEST);
  }

  /** The scroll that shows a patch, as near as it can be to where the lawn is now. */
  private showing(plot: number, lowest = LOWEST): number {
    const { y } = spotOf(plot);
    const low = Math.max(0, y - lowest);
    return Math.min(Math.max(this.up, low), Math.max(low, y - PIECE.top - 70, 0));
  }

  /** Coming in: the lawn stands where the next piece goes. */
  enter(): void {
    this.picking = null;
    this.goal = null;
    this.speed = 0;
    this.up = 0;
    this.up = Math.min(this.most, this.showing(this.meta.nextPlot));
  }

  update(now: number): void {
    const dt = Math.min(0.05, Math.max(0, now - this.now));
    this.now = now;
    if (this.finger?.drags === 'lawn') return;
    if (this.goal === null && this.picking === null && this.up > this.most) this.goal = this.most;
    if (this.goal !== null) {
      this.up += (this.goal - this.up) * (Motion.reduced ? 1 : 1 - Math.exp(-dt * 11));
      if (Math.abs(this.goal - this.up) < 0.3) [this.up, this.goal] = [this.goal, null];
      return;
    }
    if (Math.abs(this.speed) < 4) return;
    this.up = Math.max(0, Math.min(this.most, this.up + this.speed * dt));
    this.speed *= Math.exp(-dt * 3.2);
  }

  private get pages(): number {
    return Math.ceil(Math.min(SEEDS.length, seedsOpen(this.meta.planted) + 1) / PAGE);
  }

  /** The kind that came last, while it hasn't been planted yet. */
  private get fresh(): number | null {
    const i = seedsOpen(this.meta.planted) - 1;
    return i < GARDEN.first || Object.values(this.meta.data.garden).includes(SEEDS[i]!.id) ? null : i;
  }

  /** The top of the box as it is for the patch being picked for. */
  private get boxTop(): number {
    return BOX.y + (this.picking !== null && this.picking in this.meta.data.garden ? BOX.price : 0);
  }

  private hit(p: Point): Hit | null {
    if (this.picking !== null && p.x >= BOX.x && p.x <= BOX.x + BOX.w && p.y >= this.boxTop) {
      const c = Math.floor((p.x - CELL.x) / CELL.w + 0.5);
      const r = Math.floor((p.y - this.boxTop - CELL.y + 18) / CELL.h + 0.5);
      const cell = this.page * PAGE + r * CELL.across + c;
      const inside = c >= 0 && c < CELL.across && r >= 0 && r < CELL.down && cell < seedsOpen(this.meta.planted);
      return inside ? { cell } : 'box';
    }
    if (this.picking === null) {
      if (onGo(p)) return 'go';
      if (onBack(p)) return 'back';
    }
    let best: Hit | null = null;
    let near = 42;
    for (let i = 0; i < this.meta.plots; i++) {
      const at = spotOf(i);
      const tall = i in this.meta.data.garden ? 44 : 22;
      const y = at.y - this.up;
      const d = Math.hypot(p.x - at.x, Math.max(0, y - tall - p.y, p.y - y - 4) * 1.6);
      if (d < near) [best, near] = [{ plot: i }, d];
    }
    return best;
  }

  down(p: Point): void {
    this.pressed = this.hit(p);
    this.goal = null;
    this.speed = 0;
    this.finger = { x: p.x, y: p.y, from: p, drags: null, at: this.now };
  }

  move(p: Point): void {
    const f = this.finger;
    if (!f) return;
    if (p.x < -1000) return void ([this.finger, this.pressed] = [null, null]);
    const box = this.picking !== null && f.from.y >= this.boxTop;
    if (!f.drags && (box ? Math.abs(p.x - f.from.x) : Math.abs(p.y - f.from.y)) > SLIP) {
      f.drags = box ? 'box' : 'lawn';
      f.y = p.y;
      this.pressed = null;
    }
    if (f.drags === 'lawn') {
      const by = f.y - p.y;
      const dt = Math.max(0.008, this.now - f.at);
      const free = this.up + by;
      // Past either end it gives only a little.
      const most = this.picking === null ? this.most : Math.max(this.most, this.showing(this.picking, OVER_BOX));
      this.up = free < 0 || free > most ? this.up + by * 0.25 : free;
      this.speed = this.speed * 0.5 + (by / dt) * 0.5;
      f.at = this.now;
    }
    f.x = p.x;
    f.y = p.y;
    if (this.pressed && !same(this.pressed, this.hit(p))) this.pressed = null;
  }

  lift(p: Point): void {
    const f = this.finger;
    const h = this.pressed;
    this.finger = null;
    this.pressed = null;
    if (f?.drags === 'box') return this.turn(p.x < f.from.x ? 1 : -1);
    if (f?.drags) {
      if (this.now - f.at > 0.08) this.speed = 0;
      if (this.up < 0) this.goal = 0;
      return;
    }
    if (h && !same(h, this.hit(p))) return;
    if (h === 'go') return this.host.onGo();
    if (h === 'back') return this.host.back();
    if (h === 'box') return;
    if (!h) return this.close();
    if ('cell' in h) return this.plant(SEEDS[h.cell]!.id);
    if (h.plot === this.picking) return this.close();
    this.open(h.plot);
  }

  private turn(by: number): void {
    const page = Math.max(0, Math.min(this.pages - 1, this.page + by));
    if (page === this.page) return;
    this.page = page;
    this.host.app.sfx.pop(2);
  }

  /** Opens the box for a patch, with the lawn moved so that the patch shows over it. */
  private open(plot: number): void {
    if (this.picking === null) this.pickedAt = this.now;
    this.picking = plot;
    const now = this.meta.data.garden[plot];
    this.page = now ? Math.floor(SEEDS.findIndex((s) => s.id === now) / PAGE) : 0;
    this.goal = this.showing(plot, OVER_BOX);
    this.host.app.sfx.pop(2);
  }

  private close(): void {
    if (this.picking === null) return;
    this.picking = null;
    this.goal = Math.min(this.up, this.most);
  }

  private plant(seed: string): void {
    const { app } = this.host;
    const plot = this.picking!;
    const was = this.meta.data.garden[plot];
    if (was === seed) return this.close();
    if (!this.meta.plant(plot, seed)) return app.sfx.blocked();
    this.picking = null;
    if (!Motion.reduced) this.garden.rise(plot, this.now);
    if (was) app.sfx.pop(4);
    else app.sfx.coin();
    Motion.buzz(12, app.sfx.enabled);
    // On to where the next one goes, a row further when this one is full.
    this.goal = Math.min(this.most, was ? this.up : this.showing(this.meta.nextPlot));
  }

  // ---- drawing ----

  /** The lawn and all that's on it; `k` is how far the camera has come, 0 to 1. */
  drawLawn(ctx: Ctx, view: CottageView, k: number, bleed?: Insets): void {
    const m = this.meta;
    ctx.save();
    ctx.globalAlpha = k;
    this.garden.draw(ctx, { planted: m.data.garden, plots: m.plots, picking: this.picking }, view, this.now, bleed);
    const cam = gardenCamera(view);
    ctx.translate(cam.x, cam.y);
    ctx.scale(cam.s, cam.s);
    if (m.data.records.bestScore > 0) this.drawBest(ctx);
    if (this.picking === null) {
      const at = spotOf(m.nextPlot);
      keepsakeTag(ctx, this.host.app, at.x, at.y - 28, m.plantPrice, m.points >= m.plantPrice);
    }
    ctx.restore();
  }

  /** The best score on a board by the gate, with the garden as it is now. */
  private drawBest(ctx: Ctx): void {
    const text = withGarden(this.meta.data.records.bestScore, this.meta.planted).toLocaleString('en-US');
    const w = Text.width(ctx, text, 13.5, 900) + 34;
    const x = 78 - w / 2;
    const y = 245;
    const g = ctx.createLinearGradient(0, y, 0, y + 22);
    g.addColorStop(0, '#ffdcaa');
    g.addColorStop(1, '#f0b97c');
    ctx.fillStyle = g;
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(x, y, w, 22, 6);
    ctx.fill();
    ctx.stroke();
    this.host.app.assets.get('ui_star').drawIcon(ctx, x + 14, y + 10.5, 14);
    Text.draw(ctx, text, x + 25, y + 11.8, { size: 13.5, weight: 900, color: INK, align: 'left' });
  }

  /** What stays put over the lawn. */
  draw(ctx: Ctx, k: number, bleed?: Insets): void {
    const { app } = this.host;
    const m = this.meta;
    const b = bleed ?? { top: 0, right: 0, bottom: 0, left: 0 };
    const x = -b.left - 4;
    const w = VIEW_W + b.left + b.right + 8;
    ctx.save();
    ctx.globalAlpha = k;
    // The lawn is thinner under the numbers at the top and the buttons at the foot.
    const foot = ctx.createLinearGradient(0, LOWEST + 8, 0, LOWEST + 38);
    foot.addColorStop(0, 'rgba(155, 217, 150, 0)');
    foot.addColorStop(1, 'rgba(155, 217, 150, 1)');
    ctx.fillStyle = foot;
    ctx.fillRect(x, LOWEST + 8, w, 700 + b.bottom - LOWEST);
    if (this.up > 0) {
      ctx.globalAlpha = k * Math.min(1, this.up / 60);
      const head = ctx.createLinearGradient(0, -b.top, 0, 64);
      head.addColorStop(0, 'rgba(208, 238, 226, 1)');
      head.addColorStop(0.7, 'rgba(200, 236, 210, 0.92)');
      head.addColorStop(1, 'rgba(190, 230, 190, 0)');
      ctx.fillStyle = head;
      ctx.fillRect(x, -b.top - 4, w, b.top + 68);
      ctx.globalAlpha = k;
    }
    app.assets.get('ui_keepsake').drawIcon(ctx, 28, 20, 27);
    Text.draw(ctx, String(m.points), 46, 21.5, { size: 26, weight: 900, align: 'left', color: INK });
    this.drawTimes(ctx);
    ctx.restore();
    if (this.picking !== null && k === 1) this.drawBox(ctx, this.picking);
    else drawFoot(ctx, this.host.go, k, this.pressed === 'go', this.pressed === 'back');
  }

  /** What the garden makes of a score. */
  private drawTimes(ctx: Ctx): void {
    const text = timesOf(gardenTimes(this.meta.planted));
    const w = Text.width(ctx, text, 18, 900) + 46;
    const x = VIEW_W - 12 - w;
    softShadow(ctx, x, 5, w, 31, 15, 4, 2, 0.18);
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    ctx.roundRect(x, 5, w, 31, 15.5);
    ctx.fill();
    bloom(ctx, x + 19, 20.5, 8.4);
    Text.draw(ctx, text, x + 33, 21.5, { size: 18, weight: 900, color: INK, align: 'left' });
  }

  private drawBox(ctx: Ctx, plot: number): void {
    const { app } = this.host;
    const m = this.meta;
    const t = Motion.reduced ? 1 : Math.min(1, (this.now - this.pickedAt) / 0.18);
    ctx.save();
    ctx.translate(0, (1 - t) ** 2 * 300);
    const top = this.boxTop;
    paper(ctx, BOX.x, top, BOX.w, BOX.foot - top, 24);
    const open = seedsOpen(m.planted);
    const has = m.data.garden[plot];
    for (let i = 0; i < PAGE; i++) {
      const n = this.page * PAGE + i;
      const seed = SEEDS[n];
      if (!seed) break;
      const x = CELL.x + (i % CELL.across) * CELL.w;
      const y = top + CELL.y + Math.floor(i / CELL.across) * CELL.h;
      if (n >= open) {
        ctx.fillStyle = 'rgba(96, 52, 66, 0.09)';
        ctx.beginPath();
        ctx.arc(x, y - 18, 13, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      const on = has === seed.id;
      const down = typeof this.pressed === 'object' && this.pressed !== null && 'cell' in this.pressed && this.pressed.cell === n;
      if (on || down) {
        ctx.fillStyle = on ? '#dff0d8' : '#f1ebe6';
        ctx.beginPath();
        ctx.roundRect(x - 31, y - 54, 62, 64, 16);
        ctx.fill();
      }
      this.garden.drawSeed(ctx, seed.id, x, y, SMALL);
      if (n === this.fresh) dot(ctx, x + 24, y - 47, 4, CORAL);
    }
    this.drawPages(ctx, top + 214);
    if (!has) this.drawPrice(ctx, app);
    ctx.restore();
  }

  private drawPages(ctx: Ctx, y: number): void {
    if (this.pages < 2) return;
    const fresh = this.fresh;
    for (let i = 0; i < this.pages; i++) {
      const at = VIEW_W / 2 + (i - (this.pages - 1) / 2) * 13;
      const calls = fresh !== null && Math.floor(fresh / PAGE) === i && i !== this.page;
      dot(ctx, at, y, i === this.page ? 3.6 : 3, calls ? CORAL : i === this.page ? INK : '#dccfd2');
    }
  }

  /** What the next piece costs, and what the score is multiplied by with it. */
  private drawPrice(ctx: Ctx, app: App): void {
    const m = this.meta;
    const y = BOX.foot - 23;
    const ok = m.points >= m.plantPrice;
    const cost = String(m.plantPrice);
    const next = timesOf(gardenTimes(m.planted + 1));
    const [a, b] = [Text.width(ctx, cost, 19, 900), Text.width(ctx, next, 19, 900)];
    let x = VIEW_W / 2 - (a + b + 90) / 2;
    app.assets.get('ui_keepsake').drawIcon(ctx, x + 10, y, 21, ok ? 1 : 0.5);
    Text.draw(ctx, cost, x + 24, y + 1, { size: 19, weight: 900, color: ok ? INK : SOFT, align: 'left' });
    x += 24 + a + 12;
    line(ctx, [[x, y], [x + 15, y]], 2.4, '#a98f98');
    line(ctx, [[x + 10, y - 4.5], [x + 15, y], [x + 10, y + 4.5]], 2.4, '#a98f98');
    bloom(ctx, x + 34, y, 7.4);
    Text.draw(ctx, next, x + 47, y + 1, { size: 19, weight: 900, color: ok ? INK : SOFT, align: 'left' });
  }
}

function dot(ctx: Ctx, x: number, y: number, r: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** The garden's own sign, a pink flower. */
export function bloom(ctx: Ctx, x: number, y: number, r: number): void {
  if (typeof Path2D !== 'undefined') drawBloom(ctx, x, y, r);
}
