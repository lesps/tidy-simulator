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

interface Tile {
  img: CanvasImageSource | null;
  loading: boolean;
  /** When a failed load may be tried again (performance clock, ms). */
  retryAt: number;
  usedAt: number;
}

/**
 * The zoom tiles shared by every picture: how many may be held decoded at once (each is up to 4 MB in
 * memory), how many load together, and how soon a failed one is tried again.
 */
export class TileBudget {
  readonly most: number;
  readonly together: number;
  readonly retryAfter: number;
  private loading = 0;
  private readonly kept = new Set<Tile>();
  private clock = 0;

  constructor(o: { most?: number; together?: number; retryAfter?: number } = {}) {
    this.most = o.most ?? 32;
    this.together = o.together ?? 4;
    this.retryAfter = o.retryAfter ?? 10000;
  }

  get held(): number {
    return this.kept.size;
  }

  now(): number {
    return ++this.clock;
  }

  canStart(): boolean {
    return this.loading < this.together;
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
      for (const k of this.kept) if (!old || k.usedAt < old.usedAt) old = k;
      old!.img = null;
      this.kept.delete(old!);
    }
  }
}

/**
 * A picture's sharper copy for zooming in, in tiles. While `ZoomTiles.on` (the zoomed room is drawing),
 * a slice of the picture is drawn from today's picture and then from every tile of it that is in, over
 * it, so nothing goes blank and a seam shows today's picture, not a gap; tiles in view that aren't in yet
 * are asked for. At today's view nothing is asked for and only today's picture is drawn.
 */
export class ZoomTiles {
  static on = false;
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
    for (let i = 0; i < spec.cols * spec.rows; i++) this.tiles.push({ img: null, loading: false, retryAt: 0, usedAt: 0 });
  }

  url(col: number, row: number): string {
    return `${this.baseUrl}${this.spec.dir}${this.stem}_z${col}_${row}.png`;
  }

  /** Draws the picture's pixels (sx, sy, sw, sh) into (dx, dy, dw, dh), as `Sprite.drawSlice` does. */
  drawSlice(ctx: CanvasRenderingContext2D, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number): void {
    const d = this.density;
    ctx.drawImage(this.image, sx * d, sy * d, sw * d, sh * d, dx, dy, dw, dh);
    if (!ZoomTiles.on || sw <= 0 || sh <= 0) return;
    const kx = dw / sw;
    const ky = dh / sh;
    const m = ctx.getTransform();
    const W = ctx.canvas?.width ?? Infinity;
    const H = ctx.canvas?.height ?? Infinity;
    const S = this.step;
    const sc = this.spec.scale;
    const c0 = Math.max(0, Math.floor(sx / S));
    const c1 = Math.min(this.spec.cols - 1, Math.ceil((sx + sw) / S) - 1);
    const r0 = Math.max(0, Math.floor(sy / S));
    const r1 = Math.min(this.spec.rows - 1, Math.ceil((sy + sh) / S) - 1);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const ix = Math.max(sx, c * S);
        const iy = Math.max(sy, r * S);
        const ix2 = Math.min(sx + sw, (c + 1) * S, this.w);
        const iy2 = Math.min(sy + sh, (r + 1) * S, this.h);
        if (ix2 <= ix || iy2 <= iy) continue;
        const x = dx + (ix - sx) * kx;
        const y = dy + (iy - sy) * ky;
        const w = (ix2 - ix) * kx;
        const h = (iy2 - iy) * ky;
        // On screen at all? The canvas's own transform says where this part lands, in device pixels.
        const left = m.a * x + m.c * y + m.e;
        const top = m.b * x + m.d * y + m.f;
        const right = left + m.a * w + m.c * h;
        const bottom = top + m.b * w + m.d * h;
        if (Math.max(left, right) < 0 || Math.min(left, right) > W || Math.max(top, bottom) < 0 || Math.min(top, bottom) > H) continue;
        const t = this.tiles[r * this.spec.cols + c]!;
        if (t.img) {
          t.usedAt = this.budget.now();
          ctx.drawImage(t.img, (ix - c * S) * sc, (iy - r * S) * sc, (ix2 - ix) * sc, (iy2 - iy) * sc, x, y, w, h);
        } else this.ask(t, c, r);
      }
    }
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
