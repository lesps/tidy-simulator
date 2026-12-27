import { ART_WEBP } from './artFile';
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

/**
 * Tiles held decoded at once, across every picture (each up to 4 MB in memory: 48 is 192 MB at most). The
 * busiest view at 2x needs about 60 (plan c); past the limit the middle of the screen gets tiles first and
 * the rest keeps today's picture. One value, to raise once the game has been played on a phone at this.
 */
export const ZOOM_TILES_MOST = 48;

/** A held tile gives way to a wanted one only when the wanted one is this much nearer the middle. */
const SWAP = 0.7;

/** Every budget made, so a return to today's view can empty them all. */
const budgets = new Set<TileBudget>();

interface Tile {
  img: CanvasImageSource | null;
  loading: boolean;
  usedAt: number;
  /** The last frame (`ZoomTiles.frame`) it was drawn in, and how far its part was from the screen's middle. */
  seen: number;
  dist: number;
}

/** Remembers whether tiles were held, so a page closed while zoomed in (out of memory) opens without them. */
export interface TileGuard {
  get(): boolean;
  set(held: boolean): void;
}

const KEY = 'tidy.zoomTilesHeld';
const storageGuard: TileGuard = {
  get: () => {
    try {
      return globalThis.localStorage?.getItem(KEY) === '1';
    } catch {
      return false;
    }
  },
  set: (held) => {
    try {
      if (held) globalThis.localStorage?.setItem(KEY, '1');
      else globalThis.localStorage?.removeItem(KEY);
    } catch {
      // No storage: nothing to remember.
    }
  },
};

/**
 * The zoom tiles shared by every picture: how many may be held decoded at once, and how many load
 * together. Each frame the tiles wanted in view are taken nearest the screen's middle first; a tile in
 * view is let go of only for a wanted one much nearer the middle, so at a still view nothing changes.
 */
export class TileBudget {
  readonly most: number;
  readonly together: number;
  private loading = 0;
  private readonly kept = new Set<Tile>();
  private readonly wants = new Map<Tile, { dist: number; go: () => void }>();
  private clock = 0;

  constructor(o: { most?: number; together?: number } = {}) {
    this.most = o.most ?? ZOOM_TILES_MOST;
    this.together = o.together ?? 4;
    budgets.add(this);
  }

  /** Lets go of every tile's picture; they load again (from the offline cache) when next in view. */
  release(): void {
    for (const k of this.kept) k.img = null;
    this.kept.clear();
    this.wants.clear();
  }

  get held(): number {
    return this.kept.size;
  }

  now(): number {
    return ++this.clock;
  }

  want(t: Tile, dist: number, go: () => void): void {
    const had = this.wants.get(t);
    if (!had || dist < had.dist) this.wants.set(t, { dist, go });
  }

  /** Starts what this frame's wants can have: nearest the middle first. */
  settle(): void {
    const frame = ZoomTiles.frame;
    const wanted = [...this.wants].sort((a, b) => a[1].dist - b[1].dist);
    this.wants.clear();
    for (const [t, w] of wanted) {
      if (t.img || t.loading) continue;
      if (this.loading >= this.together) break;
      if (this.kept.size + this.loading >= this.most) {
        // Out of view for a frame or more, or much farther from the middle than this one: that one goes.
        let out: Tile | null = null;
        for (const k of this.kept) {
          const gone = k.seen < frame - 1;
          const score = gone ? Infinity : k.dist;
          if ((gone || k.dist * SWAP > w.dist) && (!out || score > (out.seen < frame - 1 ? Infinity : out.dist))) out = k;
        }
        if (!out) break;
        out.img = null;
        this.kept.delete(out);
      }
      w.go();
    }
  }

  started(): void {
    this.loading++;
  }

  finished(t: Tile, ok: boolean): void {
    this.loading--;
    if (!ok) return;
    if (this.kept.size === 0) ZoomTiles.guard.set(true);
    this.kept.add(t);
  }
}

/**
 * A picture's sharper copy for zooming in, in tiles. While `ZoomTiles.on` (the zoomed room is drawing),
 * a slice of the picture is drawn tile by tile: from the tile where it's in, else from today's picture
 * (and the tile wanted), so nothing goes blank. Never both: under a tile's soft edge today's rougher
 * edge would show through as specks. Each part's edges land on whole screen pixels, so neighbouring parts
 * meet with no seam. At today's view nothing is asked for and only today's picture is drawn. A tile that
 * fails to load, or a page that last closed while tiles were held, turns tiles off for the session.
 */
export class ZoomTiles {
  static on = false;
  /** Off for this session: today's pictures only. */
  static off = false;
  static guard: TileGuard = storageGuard;
  /** Counted up once a drawn frame (`GameScreen`), so a tile in view is never let go of. */
  static frame = 0;
  /** `ZOOM_FROM`; tests set it. */
  static from = ZOOM_FROM;
  private static idle = 0;

  /** At start: if the page last closed while tiles were held, it may have run out of memory, so none now. */
  static startSession(): void {
    if (ZoomTiles.guard.get()) ZoomTiles.off = true;
    ZoomTiles.guard.set(false);
  }

  /** No more tiles this session (a load failed): every one held lets go. */
  static stop(): void {
    ZoomTiles.off = true;
    ZoomTiles.releaseAll();
  }

  /** The page went to the background: let go of tiles, so it isn't closed for their memory there. */
  static pageHidden(): void {
    ZoomTiles.releaseAll();
  }

  private static releaseAll(): void {
    for (const b of budgets) b.release();
    ZoomTiles.guard.set(false);
  }

  /** Called once a frame drawn at today's view (`GameScreen`); after a while there, tiles are let go of. */
  static atTodaysView(): void {
    if (++ZoomTiles.idle === RELEASE_AFTER) ZoomTiles.releaseAll();
  }

  /** Called once a frame drawn zoomed, before drawing: the last frame's wants start loading. */
  static zoomed(): void {
    if (!ZoomTiles.off) for (const b of budgets) b.settle();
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
    for (let i = 0; i < spec.cols * spec.rows; i++) this.tiles.push({ img: null, loading: false, usedAt: 0, seen: -Infinity, dist: Infinity });
  }

  url(col: number, row: number): string {
    return `${this.baseUrl}${this.spec.dir}${this.stem}_z${col}_${row}${ART_WEBP ? '.webp' : '.png'}`;
  }

  /** Draws the picture's pixels (sx, sy, sw, sh) into (dx, dy, dw, dh), as `Sprite.drawSlice` does. */
  drawSlice(ctx: CanvasRenderingContext2D, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number): void {
    const d = this.density;
    const m = ctx.getTransform();
    const enlarged = Math.max(Math.hypot(m.a, m.b) * (dw / sw), Math.hypot(m.c, m.d) * (dh / sh)) / d;
    if (!ZoomTiles.on || ZoomTiles.off || sw <= 0 || sh <= 0 || !(enlarged >= ZoomTiles.from)) {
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
        if (Math.max(left, right) <= 0 || Math.min(left, right) >= W || Math.max(top, bottom) <= 0 || Math.min(top, bottom) >= H) continue;
        const t = this.tiles[r * this.spec.cols + c]!;
        const dist = Math.hypot((left + right) / 2 - W / 2, (top + bottom) / 2 - H / 2);
        if (t.img) {
          t.usedAt = this.budget.now();
          t.seen = ZoomTiles.frame;
          t.dist = dist;
          if (!hq) {
            hq = true;
            was = ctx.imageSmoothingQuality;
            ctx.imageSmoothingQuality = 'high';
          }
          ctx.drawImage(t.img, (ix - c * S) * sc, (iy - r * S) * sc, (ix2 - ix) * sc, (iy2 - iy) * sc, x, y, w, h);
        } else {
          ctx.drawImage(this.image, ix * d, iy * d, (ix2 - ix) * d, (iy2 - iy) * d, x, y, w, h);
          if (!t.loading) this.budget.want(t, dist, () => this.fetch(t, c, r));
        }
      }
    }
    if (hq) ctx.imageSmoothingQuality = was;
  }

  private fetch(t: Tile, c: number, r: number): void {
    t.loading = true;
    this.budget.started();
    this.load(this.url(c, r)).then(
      (img) => {
        t.loading = false;
        if (ZoomTiles.off) return this.budget.finished(t, false);
        t.img = img;
        t.usedAt = this.budget.now();
        t.seen = ZoomTiles.frame;
        this.budget.finished(t, true);
      },
      () => {
        t.loading = false;
        this.budget.finished(t, false);
        ZoomTiles.stop();
      },
    );
  }
}
