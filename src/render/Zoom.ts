import type { Point } from './Layout';

/**
 * How far in the room zooms: twice today's view. On a phone with 3 screen pixels to a point the room's
 * pictures are already near their full detail at today's view, so this far in they are drawn about as
 * sharp as on a phone with 1.5: smooth, not blocky.
 */
export const ZOOM_MOST = 2;

/** The part of the screen the room shows through, or a rect in today's view of the room. */
export interface ZoomBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * The room's zoom: today's view scaled by `z` and moved by (`tx`, `ty`) on screen. Everything the room
 * draws goes through it; the baskets, tray and buttons don't. Zoomed in or out, the view moves about
 * within `content` (the room's picture, in today's view), so nothing past the room shows; at today's
 * view (`z` 1) a pan is handed back whole for the room's own camera to move, as before zoom.
 */
export class Zoom {
  z = 1;
  tx = 0;
  ty = 0;
  /** How far out a pinch goes: the scale at which the whole room fits (set by the board), 1 at most. */
  least = 1;

  constructor(
    private readonly box: ZoomBox,
    private readonly content: () => ZoomBox = () => box,
  ) {}

  get on(): boolean {
    return Math.abs(this.z - 1) > 0.001;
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
    this.z = d0 > 1 ? Math.min(ZOOM_MOST, Math.max(Math.min(1, this.least), (this.z * d1) / d0)) : this.z;
    return this.place(m1.x - under.x * this.z, m1.y - under.y * this.z);
  }

  /** Keeps the view inside the room as the room's camera moves under it. */
  clamp(): void {
    this.place(this.tx, this.ty);
  }

  /** The whole room's middle in the box's middle, at scale z. */
  centre(z: number, room: ZoomBox): void {
    this.z = Math.min(ZOOM_MOST, Math.max(Math.min(1, this.least), z));
    const b = this.box;
    this.place((b.left + b.right) / 2 - ((room.left + room.right) / 2) * this.z, (b.top + b.bottom) / 2 - ((room.top + room.bottom) / 2) * this.z);
  }

  /**
   * Moves the zoomed view with a finger (screen points). Whatever would take it past today's view is
   * returned as a move of the room's camera in today's view's points (0 when not zoomed: all of a pan
   * then moves the camera, as before).
   */
  pan(dx: number, dy: number): Point {
    return this.place(this.tx + dx, this.ty + dy);
  }

  /**
   * Back to today's view, keeping what's under `at` (the box's middle unless given) where it is: returns
   * how far the room's camera has to move for that, in today's view's points.
   */
  reset(at?: Point): Point {
    const b = this.box;
    const p = at ?? { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 };
    const r = this.toRoom(p);
    this.z = 1;
    this.tx = 0;
    this.ty = 0;
    return { x: r.x - p.x, y: r.y - p.y };
  }

  /** Draws what follows as the zoomed room. */
  apply(ctx: CanvasRenderingContext2D): void {
    if (this.on) ctx.transform(this.z, 0, 0, this.z, this.tx, this.ty);
  }

  private place(tx: number, ty: number): Point {
    const b = this.box;
    const z = this.z;
    if (!this.on) {
      // Today's view: the camera does all the moving.
      this.tx = 0;
      this.ty = 0;
      return { x: -tx + 0, y: -ty + 0 };
    }
    const c = this.content();
    // Per side: a room wider than the box keeps the box covered; a narrower one sits in its middle.
    const fit = (t: number, lo: number, hi: number, clo: number, chi: number) =>
      (chi - clo) * z >= hi - lo ? Math.min(lo - clo * z, Math.max(hi - chi * z, t)) : (lo + hi) / 2 - ((clo + chi) / 2) * z;
    this.tx = fit(tx, b.left, b.right, c.left, c.right);
    this.ty = fit(ty, b.top, b.bottom, c.top, c.bottom);
    return { x: 0, y: 0 };
  }
}
