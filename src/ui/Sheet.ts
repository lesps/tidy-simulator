import { FRAME_H, Insets, Point, VIEW_W } from '../render/Layout';
import { Motion } from '../render/Motion';
import { softShadow, WHITE } from '../render/Paint';
import { dimAll } from './RoomControls';

const OPEN_TIME = 0.26;
const CLOSE_TIME = 0.2;
/** A press that moves this far is a drag, not a tap. */
const SLOP = 8;

/**
 * A white sheet that comes up from the bottom over the screen it belongs to. A tap above it, or a pull
 * down on it, puts it away. What's on it is drawn and tapped in its own coordinates, 0 at its top.
 */
export abstract class Sheet {
  protected now = 0;
  private openedAt: number | null = null;
  private closedAt: number | null = null;
  private press: { at: Point; dragging: boolean; scroll: number } | null = null;
  private pull = 0;
  protected scroll = 0;

  /** Called once as it starts to close. */
  constructor(private readonly closed: () => void) {}

  protected abstract get height(): number;
  /** How far what's on it runs, when that's more than it shows; it scrolls then. */
  protected get contentH(): number {
    return 0;
  }
  /** The part at the top that stays put while the rest scrolls. */
  protected get headH(): number {
    return 0;
  }
  protected abstract tap(p: Point): void;
  protected abstract drawBody(ctx: CanvasRenderingContext2D): void;
  protected drawHead(_ctx: CanvasRenderingContext2D): void {}
  /** What stands behind its top edge, drawn before the paper. */
  protected drawBehind(_ctx: CanvasRenderingContext2D): void {}

  get gone(): boolean {
    return this.closedAt !== null && this.now - this.closedAt >= CLOSE_TIME;
  }

  close(): void {
    if (this.closedAt !== null) return;
    this.closedAt = Motion.reduced ? this.now - CLOSE_TIME : this.now;
    this.closed();
  }

  update(now: number): void {
    this.now = now;
    this.openedAt ??= now;
    if (!this.press) this.pull *= 0.7;
  }

  private get up(): number {
    if (this.closedAt !== null) return 1 - Math.min(1, (this.now - this.closedAt) / CLOSE_TIME) ** 2;
    if (Motion.reduced || this.openedAt === null) return 1;
    return 1 - (1 - Math.min(1, (this.now - this.openedAt) / OPEN_TIME)) ** 3;
  }

  protected get top(): number {
    return FRAME_H - this.height;
  }

  private get maxScroll(): number {
    return Math.max(0, this.contentH - (this.height - this.headH));
  }

  pointerDown(p: Point): void {
    if (this.closedAt !== null) return;
    this.press = { at: p, dragging: false, scroll: this.scroll };
  }

  pointerMove(p: Point): void {
    const pr = this.press;
    if (!pr || p.x < -1000) return;
    const dy = p.y - pr.at.y;
    if (!pr.dragging && Math.abs(dy) < SLOP) return;
    pr.dragging = true;
    if (pr.at.y < this.top) return;
    const want = pr.scroll - dy;
    this.scroll = Math.max(0, Math.min(this.maxScroll, want));
    // Past the top of what's on it, the sheet itself comes down with the finger.
    this.pull = Math.max(0, -want);
  }

  pointerUp(p: Point): void {
    const pr = this.press;
    this.press = null;
    if (!pr || this.closedAt !== null) return;
    if (this.pull > 70) return this.close();
    if (pr.dragging) return;
    if (p.y < this.top) return this.close();
    const y = p.y - this.top;
    this.tap({ x: p.x, y: y > this.headH ? y + this.scroll : y });
  }

  draw(ctx: CanvasRenderingContext2D, bleed?: Insets): void {
    const t = this.up;
    const b = bleed ?? { top: 0, right: 0, bottom: 0, left: 0 };
    dimAll(ctx, 0.4 * t, bleed);
    ctx.save();
    ctx.translate(0, this.top + (1 - t) * (this.height + b.bottom + 30) + this.pull * t);
    const x = -b.left;
    const w = VIEW_W + b.left + b.right;
    const h = this.height + b.bottom + 60;
    this.drawBehind(ctx);
    softShadow(ctx, x, 0, w, h, 30, 16, -2, 0.36);
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    ctx.roundRect(x, 0, w, h, [30, 30, 0, 0]);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, this.headH, w, h - this.headH);
    ctx.clip();
    ctx.translate(0, -this.scroll);
    this.drawBody(ctx);
    ctx.restore();
    this.drawHead(ctx);
    ctx.restore();
  }
}
