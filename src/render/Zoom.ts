import type { Point } from './Layout';

/**
 * How far in the room zooms: twice today's view. On a phone with 3 screen pixels to a point the room's
 * pictures are already near their full detail at today's view, so this far in they are drawn about as
 * sharp as on a phone with 1.5: smooth, not blocky.
 */
export const ZOOM_MOST = 2;

/** The part of the screen the room shows through: today's view of it never moves for a zoom. */
export interface ZoomBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * The room's zoom: today's view scaled by `z` and moved by (`tx`, `ty`) on screen. Everything the room
 * draws goes through it; the baskets, tray and buttons don't. A zoomed view always lies inside today's
 * view: a pan past its edge is handed back for the room's own camera to move.
 */
export class Zoom {
  z = 1;
  tx = 0;
  ty = 0;

  constructor(private readonly box: ZoomBox) {}

  get on(): boolean {
    return this.z > 1.001;
  }

  /** Where a point on screen is in today's view of the room. */
  toRoom(p: Point): Point {
    return { x: (p.x - this.tx) / this.z, y: (p.y - this.ty) / this.z };
  }

  /** Where a point in today's view of the room is on screen. */
  toScreen(p: Point): Point {
    return { x: p.x * this.z + this.tx, y: p.y * this.z + this.ty };
  }

  /**
   * Two fingers moved from `was` to `now`: the zoom follows their spread, and what was under the middle of
   * them stays under it. Returns what's left over past today's view, as for `pan`.
   */
  pinch(was: readonly [Point, Point], now: readonly [Point, Point]): Point {
    const d0 = Math.hypot(was[1].x - was[0].x, was[1].y - was[0].y);
    const d1 = Math.hypot(now[1].x - now[0].x, now[1].y - now[0].y);
    const m0 = { x: (was[0].x + was[1].x) / 2, y: (was[0].y + was[1].y) / 2 };
    const m1 = { x: (now[0].x + now[1].x) / 2, y: (now[0].y + now[1].y) / 2 };
    const under = this.toRoom(m0);
    this.z = d0 > 1 ? Math.min(ZOOM_MOST, Math.max(1, (this.z * d1) / d0)) : this.z;
    if (!this.on) this.z = 1;
    return this.place(m1.x - under.x * this.z, m1.y - under.y * this.z);
  }

  /**
   * Moves the zoomed view with a finger (screen points). Whatever would take it past today's view is
   * returned as a move of the room's camera in today's view's points (0 when not zoomed: all of a pan
   * then moves the camera, as before).
   */
  pan(dx: number, dy: number): Point {
    return this.place(this.tx + dx, this.ty + dy);
  }

  reset(): void {
    this.z = 1;
    this.tx = 0;
    this.ty = 0;
  }

  /** Draws what follows as the zoomed room. */
  apply(ctx: CanvasRenderingContext2D): void {
    if (this.on) ctx.transform(this.z, 0, 0, this.z, this.tx, this.ty);
  }

  private place(tx: number, ty: number): Point {
    const b = this.box;
    const x = Math.min(b.left * (1 - this.z), Math.max(b.right * (1 - this.z), tx));
    const y = Math.min(b.top * (1 - this.z), Math.max(b.bottom * (1 - this.z), ty));
    const over = { x: (x - tx) / this.z, y: (y - ty) / this.z };
    this.tx = x;
    this.ty = y;
    return { x: over.x + 0, y: over.y + 0 };
  }
}
