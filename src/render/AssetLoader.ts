import { artFile } from './artFile';
import { TileBudget, ZoomTiles, type ZoomSpec } from './ZoomTiles';
import { ItemCatalog } from '../core/ItemCatalog';
import { distances, FAR_GLOW, glowLayers, glowWidth, type Layer, underlay, widen } from './Glow';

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
  const more = info as unknown as { local?: boolean; view?: string };
  const folder = info.file.split('/')[0];
  if (more.local && more.view === 'turned') return false;
  if (folder === 'angled') return false;
  return true;
}

/**
 * The room whose pack a picture is in, if any: the items, backdrops and furniture of a room other than the
 * Kitchen. Those rooms are on hold, so their packs aren't in the offline download and load only when
 * something needs them (`AssetLoader.loadPack`); `scripts/offline.ts` leaves the same files out.
 */
export function packOf(info: { file: string; room?: string }): string | null {
  const folder = info.file.split('/')[0];
  return (folder === 'items' || folder === 'rooms' || folder === 'furniture') && info.room && info.room !== 'kitchen' ? info.room : null;
}

export interface ArtManifest {
  version: number;
  items: Record<string, SpriteInfo>;
  ui: Record<string, SpriteInfo>;
}

/**
 * How a covered thing is drawn: nearly half its colour taken out and a third of the way to a pale lilac, so
 * dark pans and bright fruit alike step back, and it still reads as what it is.
 */
export function shadeCovered(r: number, g: number, b: number): [number, number, number] {
  const grey = 0.3 * r + 0.59 * g + 0.11 * b;
  const mix = (c: number, to: number) => (c * 0.55 + grey * 0.45) * 0.66 + to * 0.34;
  return [mix(r, 214), mix(g, 200), mix(b, 216)];
}

/** Whether a thing in the room can be picked up; `far` is a free one with the whole room in view. */
export type ItemState = 'free' | 'far' | 'covered';

type EdgeName = 'on' | 'hint' | 'hintFar' | 'flat';

/** A thing's picture with its state drawn into it, for one size. */
interface Baked {
  c: HTMLCanvasElement;
  scale: number;
  /** Room px round the picture, for the glow. */
  pad: number;
}

/** The most real pixels a room px covers: a phone with 3 to a point, zoomed in twice. */
const MOST_PX = 6.7;
/** The same with the whole room in view. */
const FAR_PX = 2.5;
/** What's soft is worked out at this many px to a room px, then drawn larger. */
const SOFT_PX = 2.5;

/** Sizes within a few per cent of each other share one baked picture. */
const keyFor = (name: string, scale: number): string => `${name}${Math.round(Math.log(scale) * 12)}`;

/** A drawable image plus what the game needs to place it and hit-test it. */
export class Sprite {
  private mask: Uint8ClampedArray | null = null;
  private rim: number[] | null = null;
  private readonly states = new Map<string, Baked>();
  /** Its sharper copy for zooming in, where the art has one. */
  tiles: ZoomTiles | null = null;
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

  /** The art at `res` px to a room px, `pad` room px round it, for a thing drawn at `scale`. */
  private stage(scale: number, res: number, pad: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil((this.w * scale + pad * 2) * res));
    c.height = Math.max(1, Math.ceil((this.h * scale + pad * 2) * res));
    const g = c.getContext('2d')!;
    g.imageSmoothingEnabled = this.density > 1;
    g.imageSmoothingQuality = 'high';
    return { c, g };
  }

  private put(g: CanvasRenderingContext2D, scale: number, res: number, pad: number): void {
    g.drawImage(this.image, pad * res, pad * res, this.w * scale * res, this.h * scale * res);
  }

  /** What lies under the art: a glow or an edge, from its outline. */
  private under(scale: number, layers: readonly Layer[], pad: number, res: number): HTMLCanvasElement {
    const { c, g } = this.stage(scale, res, pad);
    this.put(g, scale, res, pad);
    const px = g.getImageData(0, 0, c.width, c.height);
    const alpha = new Uint8Array(c.width * c.height);
    for (let i = 0; i < alpha.length; i++) alpha[i] = px.data[i * 4 + 3]!;
    underlay(distances(alpha, c.width, c.height), res, layers, px.data);
    g.putImageData(px, 0, 0);
    return c;
  }

  private bake(name: string, scale: number, make: () => Baked): Baked {
    const key = keyFor(name, scale);
    let b = this.states.get(key);
    if (!b) this.states.set(key, (b = make()));
    return b;
  }

  private drawBaked(ctx: CanvasRenderingContext2D, b: Baked, scale: number): void {
    const k = scale / b.scale;
    const pad = b.pad * k;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(b.c, -this.anchor[0] * scale - pad, -this.anchor[1] * scale - pad, this.w * scale + pad * 2, this.h * scale + pad * 2);
  }

  /**
   * Draws a thing in the room, anchor at the origin: glowing if it's free, faded if it's covered. Baked
   * once for its size (`grown` draws that larger for a moment), so it's one picture a frame.
   */
  drawState(ctx: CanvasRenderingContext2D, scale: number, state: ItemState, grown = 1): void {
    this.drawBaked(ctx, this.bake(state, scale, () => this.makeState(scale, state)), scale * grown);
  }

  /** Bakes a state ahead of time, with the outline its shadow needs; false if it was there already. */
  prepare(scale: number, state: ItemState): boolean {
    const had = this.isReady(scale, state);
    this.outline();
    this.bake(state, scale, () => this.makeState(scale, state));
    return !had;
  }

  isReady(scale: number, state: ItemState): boolean {
    return this.states.has(keyFor(state, scale));
  }

  private makeState(scale: number, state: ItemState): Baked {
    // Smooth art is kept at its own detail; pixel art is drawn up, so the soft parts have room.
    const most = state === 'far' ? FAR_PX : MOST_PX;
    const res = this.density > 1 ? Math.min(most, Math.max(2, this.density / scale)) : 3;
    const layers = state === 'covered' ? [] : state === 'far' ? widen(glowLayers(), FAR_GLOW) : glowLayers();
    const pad = layers.length ? Math.ceil(glowWidth(layers)) : 0;
    const { c, g } = this.stage(scale, res, pad);
    if (layers.length) {
      const soft = this.under(scale, layers, pad, SOFT_PX);
      g.imageSmoothingEnabled = true;
      g.drawImage(soft, 0, 0, c.width, c.height);
      soft.width = soft.height = 0; // Safari holds a canvas's memory until told.
      g.imageSmoothingEnabled = this.density > 1;
    }
    this.put(g, scale, res, pad);
    if (state === 'covered') {
      const px = g.getImageData(0, 0, c.width, c.height);
      const d = px.data;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue;
        const [r, gg, b] = shadeCovered(d[i]!, d[i + 1]!, d[i + 2]!);
        d[i] = r;
        d[i + 1] = gg;
        d[i + 2] = b;
      }
      g.putImageData(px, 0, 0);
    }
    return { c, scale, pad };
  }

  /** Draws only an edge round a thing, to go under its picture: the covered sign's or the hint's, or a flat shadow. */
  drawEdge(ctx: CanvasRenderingContext2D, scale: number, name: EdgeName, layers: readonly Layer[], grown = 1): void {
    this.drawBaked(ctx, this.bakeEdge(scale, name, layers), scale * grown);
  }

  private bakeEdge(scale: number, name: EdgeName, layers: readonly Layer[]): Baked {
    const pad = Math.ceil(glowWidth(layers));
    return this.bake(name, scale, () => ({ c: this.under(scale, layers, pad, name === 'flat' ? SOFT_PX : 5), scale, pad }));
  }

  /** Bakes an edge ahead of time; false if it was there already. */
  prepareEdge(scale: number, name: EdgeName, layers: readonly Layer[]): boolean {
    const had = this.states.has(keyFor(name, scale));
    this.bakeEdge(scale, name, layers);
    return !had;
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

  /** The picture's outline: the first and last solid pixel of every other row, from the anchor, as x and y in turn. */
  outline(): readonly number[] {
    if (this.rim) return this.rim;
    const px = this.alpha();
    const rim: number[] = [];
    for (let y = 0; y < this.h; y += this.h > 24 ? 2 : 1) {
      let [a, b] = [-1, -1];
      for (let x = 0; x < this.w; x++) {
        if (px[(y * this.w + x) * 4 + 3]! < 128) continue;
        if (a < 0) a = x;
        b = x;
      }
      if (a >= 0) rim.push(a - this.anchor[0], y + 1 - this.anchor[1], b + 1 - this.anchor[0], y + 1 - this.anchor[1]);
    }
    return (this.rim = rim);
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
  private readonly packs = new Map<string, string[]>();
  private readonly packLoads = new Map<string, Promise<void>>();

  /**
   * Loads the pictures `first` picks (all of them, by default) and resolves; the rest keep loading
   * behind, and `whenAll` waits for them.
   */
  async load(first: (id: string, info: SpriteInfo) => boolean = () => true): Promise<void> {
    const manifest = await this.fetchManifest();
    const entries = manifest ? [...Object.entries(manifest.items), ...Object.entries(manifest.ui)] : [];
    for (const [id, info] of entries) this.listed.set(id, info);
    for (const [id, info] of entries) {
      const room = packOf(info as SpriteInfo & { room?: string });
      if (room) this.packs.set(room, [...(this.packs.get(room) ?? []), id]);
    }
    const loose = entries.filter(([, info]) => !packOf(info as SpriteInfo & { room?: string }));
    const now = loose.filter(([id, info]) => first(id, info));
    const later = loose.filter(([id, info]) => !first(id, info));
    for (const [id] of later) this.later.add(id);
    await Promise.all(now.map(([id, info]) => this.loadOne(id, info)));
    this.complete = later.length === 0;
    this.rest = Promise.all(later.map(([id, info]) => this.loadOne(id, info))).then(() => {
      this.complete = true;
    });
  }

  /** A room's pack, by picture id. */
  packIds(room: string): string[] {
    return this.packs.get(room) ?? [];
  }

  /** Loads a room's pack, once; resolves when each picture has come in or failed (`retry` tries again). */
  loadPack(room: string): Promise<void> {
    let p = this.packLoads.get(room);
    if (!p) {
      p = Promise.all(this.packIds(room).map((id) => this.loadOne(id, this.listed.get(id)!))).then(() => undefined);
      this.packLoads.set(room, p);
    }
    return p;
  }

  /** Resolves once every picture outside the packs has come in or failed. */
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
        img = await this.loadImage(this.baseUrl + artFile(info.fileHD));
        density = info.hdScale ?? img.naturalWidth / info.w;
      } catch {
        img = await this.loadImage(this.baseUrl + artFile(info.file));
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
