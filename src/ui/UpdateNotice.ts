import type { Movement } from '../render/Faces';
import { BAR_Y, Point } from '../render/Layout';
import { easeBack } from '../render/Motion';
import { disc, EDGE, INK, LEAF, paper, PINK, shade, softShadow, WHITE } from '../render/Paint';
import { Text } from './Text';
import type { Updates } from './Updates';

type Ctx = CanvasRenderingContext2D;

/** Where the notice stands in a run: beside the pause button, clear of the tray above and the tools to its right. */
export const TAG_BOX = { x: 58, y: BAR_Y - 18, w: 146, h: 36 };
/** The same once it's a button. */
const BUTTON_W = 112;
/** Seconds it stands beside pause: on its way, and once it's in. */
const NEWS = 3.2;
const OFFER = 7;
/** A tap this soon after the button appears was meant for the room. */
const GUARD = 0.4;
/** How long the full bar is seen before the page loads by itself. */
const FULL = 0.6;

/**
 * Tells of a new version: a small parcel with a bar of what's really in (`Updates.progress`). By the
 * cottage's letterbox on the title, on the last line of the settings, and in a run beside the pause
 * button for a moment, then as a ring round it. Once it's in, the parcel wakes and offers it at a tap.
 */
export class UpdateNotice {
  /** How full the bar is drawn: it eases up to the download and never runs ahead of it. */
  shown = 0;
  /** Movement is off: nothing slides, hops or eases. */
  still = false;
  private now = 0;
  private phase: Updates['phase'] = 'none';
  /** When this phase began. */
  private since = 0;
  /** Seconds left beside the pause button, counted only while it can be seen there. */
  private left = 0;
  private drawnAt = -1;
  private fullSince: number | null = null;
  /** A bar was on show, so its end should be too. */
  private seen = false;

  constructor(private readonly updates: Updates) {}

  tick(now: number, level: Movement): void {
    const dt = Math.min(0.1, Math.max(0, now - this.now));
    this.now = now;
    this.still = level === 'none';
    const { phase, progress } = this.updates;
    if (phase !== this.phase) {
      if (phase === 'none' || this.phase === 'none') this.shown = 0;
      this.phase = phase;
      this.since = now;
      this.left = phase === 'loading' ? NEWS : phase === 'ready' ? OFFER : 0;
    }
    const to = phase === 'ready' ? 1 : (progress ?? 0);
    this.shown = this.still || to < this.shown ? to : Math.min(to, this.shown + (to - this.shown) * Math.min(1, dt * 7) + dt * 0.05);
    if (phase === 'loading') this.seen = true;
    if (phase === 'ready' && this.shown >= 0.999) this.fullSince ??= now;
    else this.fullSince = null;
  }

  /** Something to show at all. */
  get on(): boolean {
    return this.phase !== 'none';
  }

  /** Waiting for a tap. */
  get ready(): boolean {
    return this.phase === 'ready';
  }

  /** The bar has been seen full, or there never was one: the page may load. */
  get done(): boolean {
    return !this.seen || (this.fullSince !== null && this.now - this.fullSince >= FULL);
  }

  /** In a run it's open beside the pause button, not tucked away on it. */
  get open(): boolean {
    return this.on && this.left > 0;
  }

  /** A tap at `p` on the notice drawn from `x`, its middle at `y`, asks for the update. */
  offers(p: Point, x: number, y: number): boolean {
    return this.ready && this.now - this.since >= GUARD && p.x >= x - 2 && p.x <= x + BUTTON_W + 4 && Math.abs(p.y - y) <= 23;
  }

  /** How far it has slid out or popped up, 0 to 1. */
  private get out(): number {
    if (this.still) return 1;
    return easeBack(Math.min(1, (this.now - this.since) / 0.3));
  }

  static width(ready: boolean): number {
    return ready ? BUTTON_W : TAG_BOX.w;
  }

  /** The notice from `x`, its middle at `y`. `tail` points down from it, at the letterbox. `asks` makes it a button once it's in. */
  draw(ctx: Ctx, x: number, y: number, opts: { tail?: number; asks?: boolean } = {}): void {
    if (!this.on) return;
    const asks = !!opts.asks && this.ready;
    const w = UpdateNotice.width(asks);
    const h = TAG_BOX.h;
    const k = this.out;
    ctx.save();
    const px = opts.tail ?? x;
    const py = opts.tail === undefined ? y : y + h / 2 + 8;
    ctx.translate(px, py);
    ctx.scale(k, k);
    ctx.translate(-px, -py);
    if (asks) {
      softShadow(ctx, x, y - h / 2, w, h, h / 2, 7, 3, 0.28);
      ctx.fillStyle = LEAF;
      ctx.beginPath();
      ctx.roundRect(x, y - h / 2, w, h, h / 2);
      ctx.fill();
    } else paper(ctx, x, y - h / 2, w, h, h / 2);
    if (opts.tail !== undefined) {
      ctx.fillStyle = WHITE;
      ctx.beginPath();
      ctx.moveTo(opts.tail - 7, y + h / 2 - 1);
      ctx.lineTo(opts.tail, y + h / 2 + 7);
      ctx.lineTo(opts.tail + 7, y + h / 2 - 1);
      ctx.fill();
    }
    this.parcel(ctx, x + 20, y, 1);
    const tx = x + 37;
    if (asks) Text.draw(ctx, 'Update', tx, y + 1, { size: 17, weight: 900, align: 'left', color: '#fff' });
    else {
      const known = this.ready || this.updates.progress !== null;
      Text.draw(ctx, 'New version', tx, known ? y - 6 : y + 1, { size: 14, weight: 900, align: 'left', color: INK });
      if (known) this.bar(ctx, tx, y + 6, w - 53, 7);
    }
    ctx.restore();
  }

  private bar(ctx: Ctx, x: number, y: number, w: number, h: number): void {
    ctx.fillStyle = shade(0.16);
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, h / 2);
    ctx.fill();
    if (this.shown <= 0) return;
    ctx.fillStyle = LEAF;
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(h, w * this.shown), h, h / 2);
    ctx.fill();
  }

  /** Beside the pause button, or tucked away on it: a ring while it comes, the parcel once it's in. `pinned` keeps it open. */
  drawByPause(ctx: Ctx, pause: Point & { r: number }, pinned: boolean, quiet: boolean): void {
    if (!this.on) return;
    if (!pinned && !quiet && this.open && this.now !== this.drawnAt) {
      if (this.drawnAt >= 0) this.left -= Math.min(0.1, Math.max(0, this.now - this.drawnAt));
    }
    this.drawnAt = this.now;
    if (pinned || (this.open && !quiet)) return this.draw(ctx, TAG_BOX.x, pause.y, { asks: true });
    if (this.ready) {
      disc(ctx, pause.x + 15, pause.y - 15, 10.5);
      return this.parcel(ctx, pause.x + 15, pause.y - 15, 0.62);
    }
    if (this.updates.progress === null) return;
    const ring = (color: string, to: number) => {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(pause.x, pause.y, pause.r + 2.5, -Math.PI / 2, -Math.PI / 2 + to * Math.PI * 2);
      ctx.stroke();
    };
    ctx.lineCap = 'round';
    ctx.lineWidth = 4;
    ring('rgba(255, 253, 248, 0.9)', 1);
    if (this.shown > 0) ring(LEAF, this.shown);
  }

  /** A little parcel, asleep on its way and awake once it's here. */
  private parcel(ctx: Ctx, x: number, y: number, s: number): void {
    const hop = this.ready && !this.still ? Math.max(0, Math.sin((this.now - this.since) * 5)) * Math.max(0, 1 - ((this.now - this.since) % 4) / 1.3) * 3 : 0;
    ctx.save();
    ctx.translate(x, y - hop);
    ctx.scale(s, s);
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = EDGE;
    // The box, its lid and the bow.
    ctx.fillStyle = '#ffd9a8';
    ctx.beginPath();
    ctx.roundRect(-10, -4, 20, 14, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffc488';
    ctx.beginPath();
    ctx.roundRect(-11.5, -7.5, 23, 6, 2.6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PINK;
    for (const d of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(d * 4, -10, 4, 2.6, d * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.strokeStyle = INK;
    ctx.fillStyle = INK;
    ctx.lineWidth = 1.3;
    for (const d of [-1, 1]) {
      ctx.beginPath();
      if (this.ready) ctx.arc(d * 4.3, 2.6, 1.35, 0, Math.PI * 2), ctx.fill();
      else ctx.arc(d * 4.3, 2, 1.7, 0.25, Math.PI - 0.25), ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 4.3, 1.8, 0.2, Math.PI - 0.2);
    ctx.stroke();
    ctx.restore();
  }
}
