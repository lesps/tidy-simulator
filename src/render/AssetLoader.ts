import { TileBudget, ZoomTiles, type ZoomSpec } from './ZoomTiles';
import { ItemCatalog } from '../core/ItemCatalog';

/** One entry of art/manifest.json. Coordinates are native art pixels. */
export interface SpriteInfo {
  file: string;
  /** Smooth, high-resolution art drawn into the same box as `file` (hdScale times its size). */
  fileHD?: string;
  hdScale?: number;
  w: number;
  h: number;
  anchor: [number, number];
  footprintRadius?: number;
  /** The visible pixels: [left, top, right, bottom]. */
  bbox?: [number, number, number, number];
  name?: string;
  /** House picture frame: where each room's picture goes, and its size. */
  slots?: Record<string, [number, number]>;
  slotSize?: [number, number];
  /** Room pictures: where the room's three keepsakes stand, in picture pixels. */
  keepsakeSpots?: [number, number][];
  /** Furniture: where item centres may land, as fractions of the box, when the art moves a surface. */
  spots?: [number, number, number, number][];
  /** Furniture: each top face as [left, back edge, right, front edge], fractions of the box. */
  tops?: [number, number, number, number][];
  /** Room backdrops and furniture drawn from above. */
  view?: 'top' | 'side';
  /** Furniture: the style's name, when the art names it. */
  styleName?: string;
  /** A sharper copy in tiles, loaded only while zoomed in (build/ZOOM-ART.md). */
  zoom?: ZoomSpec;
  /** Kawaii items: where a face goes, in picture px (ux/SPEC.md "Living faces"). */
  face?: import('./Faces').FaceAnchor;
}

/**
 * What the first screen and a new run need: everything but the other rooms' things and furniture, the
 * earlier sets of turned plans (kept for old runs) and the square-on Kitchen's pieces. Those load after.
 */
export function neededFirst(_id: string, info: SpriteInfo): boolean {
  const more = info as unknown as { room?: string; local?: boolean; view?: string };
  const folder = info.file.split('/')[0];
  if (more.local && more.view === 'turned') return false;
  if (folder === 'angled') return false;
  if ((folder === 'items' || folder === 'rooms' || folder === 'furniture') && more.room && more.room !== 'kitchen') return false;
  return true;
}

export interface ArtManifest {
  version: number;
  items: Record<string, SpriteInfo>;
  ui: Record<string, SpriteInfo>;
}

/**
 * How a covered thing is drawn: a third of its colour taken out and 10% darker, about 18% darker in all,
 * so it still reads as what it is but plainly not yet free.
 */
export function shadeCovered(r: number, g: number, b: number): [number, number, number] {
  const grey = 0.3 * r + 0.59 * g + 0.11 * b;
  const mix = (c: number) => (c * 0.7 + grey * 0.3) * 0.9;
  return [mix(r), mix(g), mix(b)];
}

/** A drawable image plus what the game needs to place it and hit-test it. */
export class Sprite {
  private mask: Uint8ClampedArray | null = null;
  /** Its sharper copy for zooming in, where the art has one. */
  tiles: ZoomTiles | null = null;
  private dark: HTMLCanvasElement | null = null;
  private shadow: HTMLCanvasElement | null = null;

  constructor(
    readonly id: string,
    readonly image: CanvasImageSource,
    readonly w: number,
    readonly h: number,
    readonly anchor: readonly [number, number],
    /** Radius from the anchor that covers every visible pixel. */
    readonly footprint: number,
    /** How many image pixels make one art pixel: 1 for pixel art, more for smooth HD art. */
    readonly density = 1,
    /** The visible pixels: left, top, right, bottom. */
    readonly bbox?: readonly [number, number, number, number],
  ) {}

  /** Smooth art is drawn with smoothing on; pixel art stays crisp. */
  private paint(ctx: CanvasRenderingContext2D, img: CanvasImageSource, x: number, y: number, scale: number): void {
    if (img === this.image && this.tiles && ZoomTiles.on) return this.drawSlice(ctx, 0, 0, this.w, this.h, x - this.anchor[0] * scale, y - this.anchor[1] * scale, this.w * scale, this.h * scale);
    const was = ctx.imageSmoothingEnabled;
    if (this.density > 1) ctx.imageSmoothingEnabled = true;
    ctx.drawImage(img, x - this.anchor[0] * scale, y - this.anchor[1] * scale, this.w * scale, this.h * scale);
    ctx.imageSmoothingEnabled = was;
  }

  /** A copy of the art at its own resolution, to tint. */
  private copy(): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } {
    const c = document.createElement('canvas');
    c.width = Math.round(this.w * this.density);
    c.height = Math.round(this.h * this.density);
    const g = c.getContext('2d')!;
    g.drawImage(this.image, 0, 0, c.width, c.height);
    return { c, g };
  }

  /** Draws with the anchor at (x, y), scaled. */
  draw(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
    this.paint(ctx, this.image, x, y, scale);
  }

  /** Draws part of the art, given in its own logical pixels, at (dx, dy) and dw by dh (its own size unless given). */
  drawSlice(ctx: CanvasRenderingContext2D, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw = sw, dh = sh): void {
    const d = this.density;
    const was = ctx.imageSmoothingEnabled;
    if (d > 1) ctx.imageSmoothingEnabled = true;
    if (this.tiles) this.tiles.drawSlice(ctx, sx, sy, sw, sh, dx, dy, dw, dh);
    else ctx.drawImage(this.image, sx * d, sy * d, sw * d, sh * d, dx, dy, dw, dh);
    ctx.imageSmoothingEnabled = was;
  }

  /** Draws a darkened copy, for items that are still covered. */
  drawShaded(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
    if (!this.dark) {
      const { c, g } = this.copy();
      const data = g.getImageData(0, 0, c.width, c.height);
      for (let i = 0; i < data.data.length; i += 4) {
        const [r, gg, b] = shadeCovered(data.data[i]!, data.data[i + 1]!, data.data[i + 2]!);
        data.data[i] = r;
        data.data[i + 1] = gg;
        data.data[i + 2] = b;
      }
      g.putImageData(data, 0, 0);
      this.dark = c;
    }
    this.paint(ctx, this.dark, x, y, scale);
  }

  /** Draws the shape only, filled flat: unfound items in the recipe box. */
  drawSilhouette(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
    if (!this.shadow) {
      const { c, g } = this.copy();
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = '#8a7a86';
      g.fillRect(0, 0, c.width, c.height);
      this.shadow = c;
    }
    this.paint(ctx, this.shadow, x, y, scale);
  }

  /** Draws the visible part of the art centred on (x, y), its longer side `size`: an icon, whatever room the art leaves around itself. */
  drawIcon(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, alpha = 1): void {
    const [l, t, r, b] = this.bbox ?? [0, 0, this.w - 1, this.h - 1];
    const k = size / Math.max(r - l + 1, b - t + 1);
    const was = ctx.globalAlpha;
    ctx.globalAlpha = was * alpha;
    this.paint(ctx, this.image, x - ((l + r + 1) / 2 - this.anchor[0]) * k, y - ((t + b + 1) / 2 - this.anchor[1]) * k, k);
    ctx.globalAlpha = was;
  }

  /** Scale that makes the sprite fit a square box of the given size. */
  fit(size: number): number {
    return size / (this.footprint * 2);
  }

  /** True when the native pixel at (px, py), measured from the anchor, is visible. */
  hitsLocal(px: number, py: number): boolean {
    const x = Math.floor(px + this.anchor[0]);
    const y = Math.floor(py + this.anchor[1]);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return false;
    // Smooth art has soft edges, so only fairly solid pixels count as a hit.
    return this.alpha()[(y * this.w + x) * 4 + 3]! > (this.density > 1 ? 64 : 0);
  }

  private alpha(): Uint8ClampedArray {
    if (!this.mask) {
      const c = document.createElement('canvas');
      c.width = this.w;
      c.height = this.h;
      const ctx = c.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(this.image, 0, 0, this.w, this.h);
      this.mask = ctx.getImageData(0, 0, this.w, this.h).data;
    }
    return this.mask;
  }
}

const NATIVE_SIZE = { S: 24, M: 32, L: 48, XL: 64, XXL: 80 } as const;
const PLACEHOLDER_COLORS = ['#e2564c', '#ee973c', '#d4a12c', '#3c8545', '#2a8586', '#3858ae', '#74479d', '#c45789'];

/**
 * The only place that knows where art comes from. Any id the manifest lacks
 * gets a generated placeholder, so new art is a file drop plus a manifest entry.
 */
export class AssetLoader {
  private readonly sprites = new Map<string, Sprite>();
  private readonly infos = new Map<string, SpriteInfo>();

  constructor(
    private readonly baseUrl: string,
    private readonly catalog: ItemCatalog,
  ) {}

  /** No picture is still on its way: false only while the later ones load behind the first screen. */
  complete = true;
  private rest: Promise<void> = Promise.resolve();
  /** Pictures that couldn't be fetched (offline, or the download failed), by id: drawn as placeholders. */
  readonly failed = new Set<string>();
  /** Pictures left for after the first screen, by id. */
  readonly later = new Set<string>();
  private readonly listed = new Map<string, SpriteInfo>();

  /**
   * Loads the pictures `first` picks (all of them, by default) and resolves; the rest keep loading
   * behind, and `whenAll` waits for them.
   */
  async load(first: (id: string, info: SpriteInfo) => boolean = () => true): Promise<void> {
    const manifest = await this.fetchManifest();
    const entries = manifest ? [...Object.entries(manifest.items), ...Object.entries(manifest.ui)] : [];
    for (const [id, info] of entries) this.listed.set(id, info);
    const now = entries.filter(([id, info]) => first(id, info));
    const later = entries.filter(([id, info]) => !first(id, info));
    for (const [id] of later) this.later.add(id);
    await Promise.all(now.map(([id, info]) => this.loadOne(id, info)));
    this.complete = later.length === 0;
    this.rest = Promise.all(later.map(([id, info]) => this.loadOne(id, info))).then(() => {
      this.complete = true;
    });
  }

  /** Resolves once every picture has come in or failed. */
  whenAll(): Promise<void> {
    return this.rest;
  }

  /** Tries the given pictures that failed once more; resolves with those still missing. */
  async retry(ids: Iterable<string>): Promise<string[]> {
    const again = [...ids].filter((id) => this.failed.has(id) && this.listed.has(id));
    await Promise.all(again.map((id) => this.loadOne(id, this.listed.get(id)!)));
    return again.filter((id) => this.failed.has(id));
  }

  private async loadOne(id: string, info: SpriteInfo): Promise<void> {
    try {
      const footprint = info.footprintRadius ?? Math.hypot(info.w, info.h) / 2;
      let img: HTMLImageElement;
      let density = 1;
      try {
        if (!info.fileHD) throw new Error('no HD art');
        img = await this.loadImage(this.baseUrl + info.fileHD);
        density = info.hdScale ?? img.naturalWidth / info.w;
      } catch {
        img = await this.loadImage(this.baseUrl + info.file);
      }
      const sprite = new Sprite(id, img, info.w, info.h, info.anchor, footprint, density, info.bbox);
      if (info.zoom) {
        const stem = (info.fileHD ?? info.file).replace(/^.*\//, '').replace(/(@\d+x)?\.png$/, '');
        sprite.tiles = new ZoomTiles(this.baseUrl, stem, info.zoom, info.w, info.h, img, density, (url) => this.loadTile(url), this.tileBudget);
      }
      this.sprites.set(id, sprite);
      this.infos.set(id, info);
      this.failed.delete(id);
    } catch {
      // Falls back to a placeholder; `retry` can try again.
      this.failed.add(id);
    }
  }

  /** The sprite for an item kind or ui id, never missing. */
  get(id: string): Sprite {
    let s = this.sprites.get(id);
    if (!s) {
      s = this.placeholder(id);
      this.sprites.set(id, s);
    }
    return s;
  }

  /** The manifest entry for a loaded sprite, for art that carries layout data. */
  /** Every item's info as plain data, for a worker that lays out a level. */
  itemInfos(ids: Iterable<string>): Record<string, SpriteInfo> {
    const out: Record<string, SpriteInfo> = {};
    for (const id of ids) {
      const i = this.infos.get(id);
      if (i) out[id] = i;
    }
    return out;
  }

  info(id: string): SpriteInfo | undefined {
    return this.infos.get(id);
  }

  has(id: string): boolean {
    return this.sprites.has(id);
  }

  protected async fetchManifest(): Promise<ArtManifest | null> {
    try {
      const res = await fetch(this.baseUrl + 'manifest.json');
      return res.ok ? ((await res.json()) as ArtManifest) : null;
    } catch {
      return null;
    }
  }

  /** Zoom tiles held at once and loading together, across every picture. */
  private readonly tileBudget = new TileBudget();

  /** A zoom tile, decoded before it's handed over, so it never draws half in. */
  protected async loadTile(url: string): Promise<CanvasImageSource> {
    const img = await this.loadImage(url);
    await img.decode?.().catch(() => undefined);
    return img;
  }

  protected loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  }

  private placeholder(id: string): Sprite {
    const kind = this.catalog.has(id) ? this.catalog.get(id) : null;
    const size = kind ? NATIVE_SIZE[kind.size] : 32;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d')!;
    let hash = 0;
    for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
    ctx.fillStyle = PLACEHOLDER_COLORS[Math.abs(hash) % PLACEHOLDER_COLORS.length]!;
    ctx.strokeStyle = '#2a1d2c';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(1.5, 1.5, size - 3, size - 3, size / 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fffdf7';
    ctx.font = `bold ${Math.round(size / 2.4)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = (kind?.name ?? id).split(/[\s_]+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
    ctx.fillText(label, size / 2, size / 2 + 1);
    return new Sprite(id, c, size, size, [size / 2, size / 2], size / 2);
  }
}
