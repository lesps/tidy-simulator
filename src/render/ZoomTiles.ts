/** How the art side cut a picture's sharper copy for zooming in (manifest `zoom`, build/ZOOM-ART.md). */
export interface ZoomSpec {
  /** Tile pixels to one picture pixel (8: twice today's 4x). */
  scale: number;
  /** Tile size in tile pixels; the last column and row are smaller. */
  tile: number;
  cols: number;
  rows: number;
  /** Folder under the art's base URL. */
  dir: string;
}

/**
 * Tiles are used only where today's picture would be drawn at least this many times its own pixels' size:
 * below that it's sharp enough, and a wide view (zoomed out, or barely in) would want more tiles than can be
 * held. On a phone (3 screen pixels to a point, today's pictures at 4x) that's from about 1.8x zoom.
 */
export const ZOOM_FROM = 1.5;

/** Frames at today's view (about 2 s) before every tile held lets go of its picture. */
export const RELEASE_AFTER = 120;

/** Every budget made, so a return to today's view can empty them all. */
const budgets = new Set<TileBudget>();

interface Tile {
  img: CanvasImageSource | null;
  loading: boolean;
  /** When a failed load may be tried again (performance clock, ms). */
  retryAt: number;
  usedAt: number;
  /** The last frame (`ZoomTiles.frame`) it was drawn in. */
  seen: number;
}

/**
 * The zoom tiles shared by every picture: how many may be held decoded at once (each is up to 4 MB in
 * memory), how many load together, and how soon a failed one is tried again. The busiest view at 2x in the
 * turned Kitchen needs about 60 (plan c), so up to 64 are held (256 MB at most), and only while zoomed in.
 */
export class TileBudget {
  readonly most: number;
  readonly together: number;
  readonly retryAfter: number;
  private loading = 0;
  private readonly kept = new Set<Tile>();
  private clock = 0;

  constructor(o: { most?: number; together?: number; retryAfter?: number } = {}) {
    this.most = o.most ?? 64;
    this.together = o.together ?? 4;
    this.retryAfter = o.retryAfter ?? 10000;
    budgets.add(this);
  }

  /** Lets go of every tile's picture; they load again (from the offline cache) when next in view. */
  release(): void {
    for (const k of this.kept) k.img = null;
    this.kept.clear();
  }

  get held(): number {
    return this.kept.size;
  }

  now(): number {
    return ++this.clock;
  }

  /**
   * Room to load one more: under the limit, counting those loading, or one held that hasn't been drawn
   * this frame or the last, to let go of. Tiles in view are never let go of, so none loads over and over;
   * past the limit the rest of the view keeps today's picture.
   */
  canStart(): boolean {
    if (this.loading >= this.together) return false;
    if (this.kept.size + this.loading < this.most) return true;
    for (const k of this.kept) if (k.seen < ZoomTiles.frame - 1) return true;
    return false;
  }

  started(): void {
    this.loading++;
  }

  finished(t: Tile, ok: boolean): void {
    this.loading--;
    if (!ok) return;
    this.kept.add(t);
    // Over the limit: the tiles least lately drawn let go of their pictures, and load again if needed.
    while (this.kept.size > this.most) {
      let old: Tile | null = null;
      for (const k of this.kept) if (k.seen < ZoomTiles.frame - 1 && (!old || k.usedAt < old.usedAt)) old = k;
      if (!old) break;
      old.img = null;
      this.kept.delete(old);
    }
  }
}

/**
 * A picture's sharper copy for zooming in, in tiles. While `ZoomTiles.on` (the zoomed room is drawing),
 * a slice of the picture is drawn tile by tile: from the tile where it's in, else from today's picture
 * (and the tile asked for), so nothing goes blank. Never both: under a tile's soft edge today's rougher
 * edge would show through as specks. Each part's edges land on whole screen pixels, so neighbouring parts
 * meet with no seam. At today's view nothing is asked for and only today's picture is drawn.
 */
export class ZoomTiles {
  static on = false;
  /** Counted up once a drawn frame (`GameScreen`), so a tile in view is never let go of. */
  static frame = 0;
  /** `ZOOM_FROM`; tests set it. */
  static from = ZOOM_FROM;
  private static idle = 0;

  /** Called once a frame drawn at today's view (`GameScreen`); after a while there, tiles are let go of. */
  static atTodaysView(): void {
    if (++ZoomTiles.idle === RELEASE_AFTER) for (const b of budgets) b.release();
  }

  /** Called once a frame drawn zoomed. */
  static zoomed(): void {
    ZoomTiles.frame++;
    ZoomTiles.idle = 0;
  }
  private readonly tiles: Tile[] = [];
  /** Picture pixels a tile covers. */
  private readonly step: number;

  constructor(
    private readonly baseUrl: string,
    private readonly stem: string,
    private readonly spec: ZoomSpec,
    /** The picture's size in its own pixels. */
    private readonly w: number,
    private readonly h: number,
    /** Today's picture, and its image pixels to one picture pixel. */
    private readonly image: CanvasImageSource,
    private readonly density: number,
    private readonly load: (url: string) => Promise<CanvasImageSource>,
    private readonly budget: TileBudget,
  ) {
    this.step = spec.tile / spec.scale;
    for (let i = 0; i < spec.cols * spec.rows; i++) this.tiles.push({ img: null, loading: false, retryAt: 0, usedAt: 0, seen: -Infinity });
  }

  url(col: number, row: number): string {
    return `${this.baseUrl}${this.spec.dir}${this.stem}_z${col}_${row}.png`;
  }

  /** Draws the picture's pixels (sx, sy, sw, sh) into (dx, dy, dw, dh), as `Sprite.drawSlice` does. */
  drawSlice(ctx: CanvasRenderingContext2D, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number): void {
    const d = this.density;
    const m = ctx.getTransform();
    const enlarged = Math.max(Math.hypot(m.a, m.b) * (dw / sw), Math.hypot(m.c, m.d) * (dh / sh)) / d;
    if (!ZoomTiles.on || sw <= 0 || sh <= 0 || !(enlarged >= ZoomTiles.from)) {
      ctx.drawImage(this.image, sx * d, sy * d, sw * d, sh * d, dx, dy, dw, dh);
      return;
    }
    const kx = dw / sw;
    const ky = dh / sh;
    // Square on (no turn or slant): snap a part's edges to whole device pixels, in the view's own units.
    const square = m.b === 0 && m.c === 0 && m.a !== 0 && m.d !== 0;
    const snapX = (u: number) => (square ? (Math.round(m.a * u + m.e) - m.e) / m.a : u);
    const snapY = (v: number) => (square ? (Math.round(m.d * v + m.f) - m.f) / m.d : v);
    const W = ctx.canvas?.width ?? Infinity;
    const H = ctx.canvas?.height ?? Infinity;
    const S = this.step;
    const sc = this.spec.scale;
    const c0 = Math.max(0, Math.floor(sx / S));
    const c1 = Math.min(this.spec.cols - 1, Math.ceil((sx + sw) / S) - 1);
    const r0 = Math.max(0, Math.floor(sy / S));
    const r1 = Math.min(this.spec.rows - 1, Math.ceil((sy + sh) / S) - 1);
    // A tile has more pixels than the screen shows: shrunk with plain smoothing, a hairline in it beats with
    // the screen's pixels into a row of specks, so tiles are drawn with the finer filter.
    let hq = false;
    let was: ImageSmoothingQuality = 'low';
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const ix = Math.max(sx, c * S);
        const iy = Math.max(sy, r * S);
        const ix2 = Math.min(sx + sw, (c + 1) * S, this.w);
        const iy2 = Math.min(sy + sh, (r + 1) * S, this.h);
        if (ix2 <= ix || iy2 <= iy) continue;
        const x = snapX(dx + (ix - sx) * kx);
        const y = snapY(dy + (iy - sy) * ky);
        const w = snapX(dx + (ix2 - sx) * kx) - x;
        const h = snapY(dy + (iy2 - sy) * ky) - y;
        if (w === 0 || h === 0) continue;
        // On screen at all? The canvas's own transform says where this part lands, in device pixels.
        const left = m.a * x + m.c * y + m.e;
        const top = m.b * x + m.d * y + m.f;
        const right = left + m.a * w + m.c * h;
        const bottom = top + m.b * w + m.d * h;
        if (Math.max(left, right) < 0 || Math.min(left, right) > W || Math.max(top, bottom) < 0 || Math.min(top, bottom) > H) continue;
        const t = this.tiles[r * this.spec.cols + c]!;
        if (t.img) {
          t.usedAt = this.budget.now();
          t.seen = ZoomTiles.frame;
          if (!hq) {
            hq = true;
            was = ctx.imageSmoothingQuality;
            ctx.imageSmoothingQuality = 'high';
          }
          ctx.drawImage(t.img, (ix - c * S) * sc, (iy - r * S) * sc, (ix2 - ix) * sc, (iy2 - iy) * sc, x, y, w, h);
        } else {
          ctx.drawImage(this.image, ix * d, iy * d, (ix2 - ix) * d, (iy2 - iy) * d, x, y, w, h);
          this.ask(t, c, r);
        }
      }
    }
    if (hq) ctx.imageSmoothingQuality = was;
  }

  private ask(t: Tile, c: number, r: number): void {
    if (t.loading || performance.now() < t.retryAt || !this.budget.canStart()) return;
    t.loading = true;
    this.budget.started();
    this.load(this.url(c, r)).then(
      (img) => {
        t.loading = false;
        t.img = img;
        t.usedAt = this.budget.now();
        t.seen = ZoomTiles.frame;
        this.budget.finished(t, true);
      },
      () => {
        t.loading = false;
        t.retryAt = performance.now() + this.budget.retryAfter;
        this.budget.finished(t, false);
      },
    );
  }
}
