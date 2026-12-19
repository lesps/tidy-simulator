import { Point, VIEW_H, VIEW_W } from '../render/Layout';
import type { App } from './App';
import { Button, ButtonGroup, QUIET } from './Button';
import { Screen } from './Screen';
import { Text } from './Text';

const TOP = 70;
const DRAG = 8;

/**
 * A screen with a title, a back button, a scrolling middle and an optional fixed footer.
 * Subclasses build their rows with `layout()`, which can be called again whenever they change.
 */
export abstract class MenuScreen implements Screen {
  protected scroll = 0;
  protected contentH = 0;
  protected rows = new ButtonGroup();
  protected footer = new ButtonGroup();
  private readonly chrome: ButtonGroup;
  private press: { y: number; scroll: number; dragging: boolean; inRows: boolean } | null = null;
  protected now = 0;

  constructor(
    protected readonly app: App,
    readonly title: string,
    /** Height kept for the footer at the bottom. */
    protected readonly footerH = 0,
  ) {
    this.chrome = new ButtonGroup([new Button(10, 14, 44, 36, '‹', () => this.back(), QUIET)]);
  }

  protected back(): void {
    this.app.home();
  }

  protected get bottom(): number {
    return VIEW_H - this.footerH;
  }

  protected abstract layout(): void;
  /** Draws the scrolling part, in content coordinates (0 at the top of the list). */
  protected abstract drawContent(ctx: CanvasRenderingContext2D): void;
  protected drawFooter(_ctx: CanvasRenderingContext2D): void {}
  protected drawHeader(_ctx: CanvasRenderingContext2D): void {}

  update(now: number): void {
    this.now = now;
  }

  private clampScroll(): void {
    const max = Math.max(0, this.contentH - (this.bottom - TOP) + 16);
    this.scroll = Math.max(0, Math.min(max, this.scroll));
  }

  /** What shows behind the list: a soft cream wash over the kitchen, unless a screen has its own. */
  protected drawBackdrop(ctx: CanvasRenderingContext2D): void {
    this.app.assets.get('bg_kitchen').draw(ctx, 0, 0, 1);
    ctx.fillStyle = 'rgba(255, 250, 236, 0.92)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    this.drawBackdrop(ctx);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, TOP, VIEW_W, this.bottom - TOP);
    ctx.clip();
    ctx.translate(0, TOP - this.scroll);
    this.drawContent(ctx);
    this.rows.draw(ctx);
    ctx.restore();
    if (this.contentH > this.bottom - TOP) {
      const track = this.bottom - TOP - 8;
      const h = Math.max(30, (track * (this.bottom - TOP)) / this.contentH);
      const max = this.contentH - (this.bottom - TOP) + 16;
      ctx.fillStyle = 'rgba(42, 29, 44, 0.25)';
      ctx.fillRect(VIEW_W - 5, TOP + 4 + ((track - h) * this.scroll) / max, 3, h);
    }
    ctx.fillStyle = '#f3e7d3';
    ctx.fillRect(0, 0, VIEW_W, TOP);
    ctx.fillStyle = 'rgba(42, 29, 44, 0.15)';
    ctx.fillRect(0, TOP - 2, VIEW_W, 2);
    Text.draw(ctx, this.title, VIEW_W / 2, 32, { size: 20 });
    this.drawHeader(ctx);
    this.chrome.draw(ctx);
    if (this.footerH) {
      ctx.fillStyle = '#f3e7d3';
      ctx.fillRect(0, this.bottom, VIEW_W, this.footerH);
      ctx.fillStyle = 'rgba(42, 29, 44, 0.15)';
      ctx.fillRect(0, this.bottom, VIEW_W, 2);
      this.drawFooter(ctx);
      this.footer.draw(ctx);
    }
  }

  private toContent(p: Point): Point {
    return { x: p.x, y: p.y - TOP + this.scroll };
  }

  pointerDown(p: Point): void {
    if (this.chrome.down(p) || this.footer.down(p)) return;
    const inRows = p.y > TOP && p.y < this.bottom;
    this.press = { y: p.y, scroll: this.scroll, dragging: false, inRows };
    if (inRows) this.rows.down(this.toContent(p));
  }

  pointerMove(p: Point): void {
    const pr = this.press;
    if (!pr) return;
    if (!pr.dragging && Math.abs(p.y - pr.y) > DRAG) {
      pr.dragging = true;
      this.rows.up({ x: -1e4, y: -1e4 });
    }
    if (pr.dragging) {
      this.scroll = pr.scroll - (p.y - pr.y);
      this.clampScroll();
    }
  }

  pointerUp(p: Point): void {
    const pr = this.press;
    this.press = null;
    if (this.chrome.up(p) || this.footer.up(p)) return;
    if (pr && !pr.dragging && pr.inRows) this.tap(this.toContent(p)) || this.rows.up(this.toContent(p));
    else this.rows.up({ x: -1e4, y: -1e4 });
  }

  /** A tap in the list that isn't on a button; return true if handled. */
  protected tap(_p: Point): boolean {
    return false;
  }

  /** Rebuilds the rows and keeps the scroll in range. */
  protected refresh(): void {
    this.layout();
    this.clampScroll();
  }
}

/** A card behind a row of a menu list. */
export function card(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill = '#fffaec'): void {
  ctx.fillStyle = 'rgba(42, 29, 44, 0.12)';
  ctx.beginPath();
  ctx.roundRect(x, y + 3, w, h, 12);
  ctx.fill();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(42, 29, 44, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}
