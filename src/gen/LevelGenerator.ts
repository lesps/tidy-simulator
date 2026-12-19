import { Item, ItemData } from '../core/Item';
import { ItemCatalog } from '../core/ItemCatalog';
import { FlatPile } from '../core/Pile';
import { Basket } from '../core/Basket';
import { BasketQueue } from '../core/BasketQueue';
import { Tray } from '../core/Tray';
import { Level, LevelLayout } from '../core/Level';
import { DifficultyProfile } from './DifficultyCurve';
import { Grade, Grader } from './Grader';
import { Rng } from './Rng';

/** Bump whenever generator output changes for the same seed. */
export const GENERATOR_VERSION = 2;

/** The pile area is 1 wide and this tall, in item-radius units. */
export const PILE_HEIGHT = 1.2;

export interface LevelSpec extends LevelLayout {
  version: number;
  seed: string;
  /** Item ids of each stack, bottom to top. */
  stacks: number[][];
}

export interface GeneratedLevel {
  spec: LevelSpec;
  /** A tap order that clears the level with 3 stars. */
  witness: number[];
  grade: Grade;
  inBand: boolean;
  attempts: number;
}

interface Knobs extends DifficultyProfile {}

/** A part of the pile where item centres may land, in pile coordinates (x 0..1, y 0..PILE_HEIGHT). */
export interface PileRegion {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface Placed {
  item: Item;
  /** Items directly above this one that overlap it. */
  coverers: Item[];
}

export class LevelGenerator {
  private readonly grader: Grader;
  /** Furniture surfaces: when given, items only land with their centres inside these. */
  private readonly surfaces: readonly PileRegion[];
  /** The surfaces in use for this attempt: grown a little if the pile won't fit on them. */
  private regions: readonly PileRegion[] = [];

  constructor(
    readonly catalog: ItemCatalog,
    readonly kindPool: readonly string[],
    opts: { playouts?: number; regions?: readonly PileRegion[] } = {},
  ) {
    this.grader = new Grader(opts.playouts ?? 160);
    this.surfaces = (opts.regions ?? []).filter((r) => r.x1 > r.x0 && r.y1 > r.y0);
  }

  /**
   * Builds a level. On furniture, a pile too big for the surfaces spreads a little past their
   * edges, then over the whole floor, rather than fail.
   */
  generate(seed: string, profile: DifficultyProfile): GeneratedLevel {
    const pads = this.surfaces.length ? [0, 0.05, 0.12, null] : [null];
    let last: unknown;
    for (const pad of pads) {
      this.regions = pad === null ? [] : this.surfaces.map((g) => grow(g, pad));
      try {
        return this.attempt(seed, profile);
      } catch (e) {
        last = e;
      }
    }
    throw last;
  }

  private attempt(seed: string, profile: DifficultyProfile): GeneratedLevel {
    const rng = Rng.fromString(`v${GENERATOR_VERSION}:${seed}`);
    const knobs: Knobs = { ...profile };
    let best: GeneratedLevel | null = null;
    let tries = 0;
    for (let attempt = 0; attempt < 8 || (!best && attempt < 30); attempt++) {
      tries++;
      const built = this.build(seed, knobs, rng.fork(`attempt${attempt}`));
      if (!built) continue;
      const grade = this.grader.grade(Level.fromSpec(built.spec), rng.fork(`grade${attempt}`));
      const [lo, hi] = profile.targetBand;
      const inBand = grade.threeStarRate >= lo && grade.threeStarRate <= hi;
      const candidate = { ...built, grade, inBand, attempts: tries };
      const miss = (g: Grade) => Math.max(lo - g.threeStarRate, g.threeStarRate - hi, 0);
      if (!best || miss(grade) < miss(best.grade)) best = candidate;
      if (inBand) return candidate;
      this.nudge(knobs, grade.threeStarRate > hi ? 1 : -1);
    }
    if (!best) throw new Error(`could not build a level for seed ${seed}`);
    return { ...best, attempts: tries };
  }

  /** Makes the next attempt harder (+1) or easier (-1). */
  private nudge(k: Knobs, dir: 1 | -1): void {
    const c = (x: number) => Math.min(0.9, Math.max(0, x));
    k.outOfOrder = c(k.outOfOrder + 0.1 * dir);
    k.coverage = c(k.coverage + 0.08 * dir);
    k.stackRate = c(k.stackRate + 0.08 * dir);
    k.density = Math.min(2, Math.max(0.6, k.density + 0.2 * dir));
  }

  private build(seed: string, k: Knobs, rng: Rng): { spec: LevelSpec; witness: number[] } | null {
    const baskets = this.fillBaskets(k, rng.fork('baskets'));
    const { kinds, order } = this.planWitness(baskets, k, rng.fork('witness'));
    const placed = this.place(kinds, order, k, rng.fork('place'));
    if (!placed) return null;
    return {
      spec: {
        version: GENERATOR_VERSION,
        seed,
        trayCapacity: k.trayCapacity,
        window: k.window,
        items: placed.items,
        baskets,
        stacks: placed.stacks,
      },
      witness: order,
    };
  }

  /** Chooses kinds (pulling in look-alike varieties) and groups them into baskets of three. */
  fillBaskets(k: Knobs, rng: Rng): string[][] {
    const slots = k.baskets * 3;
    const want = Math.min(k.kinds, slots, this.kindPool.length);
    const chosen: string[] = [];
    const pool = rng.shuffle([...this.kindPool]);
    for (const kind of pool) {
      if (chosen.length >= want) break;
      if (chosen.includes(kind)) continue;
      chosen.push(kind);
      if (rng.chance(k.varietyRate)) {
        for (const sib of rng.shuffle(this.catalog.siblings(kind, this.kindPool))) {
          if (chosen.length >= want) break;
          if (!chosen.includes(sib)) chosen.push(sib);
        }
      }
    }
    const fill = [...chosen];
    while (fill.length < slots) fill.push(rng.pick(chosen));
    rng.shuffle(fill);
    const baskets: string[][] = [];
    for (let i = 0; i < slots; i += 3) baskets.push(fill.slice(i, i + 3));
    return baskets;
  }

  /** Plays a perfect run on a pile where nothing blocks, sometimes digging ahead into the tray. */
  planWitness(baskets: string[][], k: Knobs, rng: Rng): { kinds: string[]; order: number[] } {
    const kinds = rng.shuffle(baskets.flat());
    const items = kinds.map((kind, id) => new Item(id, kind, 0, 0, 0, 0));
    const lv = new Level(
      new FlatPile(items),
      new BasketQueue(baskets.map((w, i) => new Basket(i, w)), k.window),
      new Tray(k.trayCapacity),
    );
    const budget = k.trayCapacity - k.traySlack;
    const order: number[] = [];
    while (!lv.isComplete) {
      let id: number | undefined;
      if (lv.tray.size < budget && rng.chance(k.outOfOrder)) {
        const soon = new Set(lv.queue.upcoming(2).flatMap((b) => b.openKinds()));
        const ahead = lv.pile.items().filter((it) => soon.has(it.kind) && !lv.queue.wants(it.kind));
        if (ahead.length > 0) id = rng.pick(ahead).id;
      }
      id ??= rng.pick(lv.usefulNow()).id;
      lv.tap(id);
      order.push(id);
    }
    return { kinds, order };
  }

  /**
   * Places items in reverse tap order: the last item tapped goes in first, at the bottom.
   * Anything placed later sits higher and is tapped earlier, so the witness can never be blocked.
   */
  place(kinds: string[], order: number[], k: Knobs, rng: Rng): { items: ItemData[]; stacks: number[][] } | null {
    const scale = this.radiusScale(kinds, k);
    const placed: Placed[] = [];
    const stacks: number[][] = [];
    const open: number[][] = [];
    const reversed = [...order].reverse();

    for (let z = 0; z < reversed.length; z++) {
      const id = reversed[z]!;
      const kind = kinds[id]!;
      const r = this.catalog.radiusOf(kind) * scale;
      const cands = this.candidates(r, placed, open, k, rng);
      let chosen: (typeof cands)[number] | null = null;
      let fallback: { c: (typeof cands)[number]; depth: number } | null = null;
      for (const c of cands) {
        const item = new Item(id, kind, c.x, c.y, z, r);
        const depth = this.maxDepthWith(placed, item);
        if (depth <= k.depthCap) {
          chosen = c;
          break;
        }
        if (!fallback || depth < fallback.depth) fallback = { c, depth };
      }
      if (!chosen) {
        for (let i = 0; i < 48 && !chosen; i++) {
          const c = this.anywhere(r, rng);
          const depth = this.maxDepthWith(placed, new Item(id, kind, c.x, c.y, z, r));
          if (depth <= k.depthCap) chosen = c;
          else if (depth < fallback!.depth) fallback = { c, depth };
        }
      }
      const pick = chosen ?? fallback!.c;
      const item = new Item(id, kind, pick.x, pick.y, z, r);
      for (const p of placed) if (item.overlaps(p.item)) p.coverers.push(item);
      placed.push({ item, coverers: [] });

      if (pick.stack) {
        pick.stack.push(id);
        if (pick.stack.length >= k.stackMax) open.splice(open.indexOf(pick.stack), 1);
      } else if (rng.chance(k.stackRate)) {
        const s = [id];
        stacks.push(s);
        open.push(s);
      }
    }
    if (this.depths(placed).some((d) => d > k.depthCap)) return null;
    return {
      items: placed.map((p) => p.item.toData()).sort((a, b) => a.id - b.id),
      stacks: stacks.filter((s) => s.length >= 2),
    };
  }

  /** Shrinks or grows items so the pile has roughly the number of layers the difficulty asks for. */
  private radiusScale(kinds: string[], k: Knobs): number {
    const area = kinds.reduce((sum, kind) => sum + Math.PI * this.catalog.radiusOf(kind) ** 2, 0);
    const layers = (0.9 + 0.3 * k.depthCap) * k.density;
    return Math.min(1.15, Math.max(0.55, Math.sqrt((layers * this.spreadArea()) / area)));
  }

  private candidates(
    r: number,
    placed: Placed[],
    open: number[][],
    k: Knobs,
    rng: Rng,
  ): { x: number; y: number; stack?: number[] }[] {
    const out: { x: number; y: number; stack?: number[] }[] = [];
    const byId = new Map(placed.map((p) => [p.item.id, p.item]));
    if (open.length > 0 && rng.chance(k.stackRate)) {
      const stack = rng.pick(open);
      const top = byId.get(stack[stack.length - 1]!)!;
      const y = top.y - (top.r + r) * 0.45;
      const x = top.x + rng.range(-0.01, 0.01);
      if (y >= r && this.fits(x, y)) out.push({ x, y, stack });
    }
    if (placed.length > 0 && rng.chance(k.coverage)) {
      for (let i = 0; i < 4; i++) {
        const under = rng.pick(placed).item;
        const ang = rng.range(0, Math.PI * 2);
        const dist = rng.range(0.2, 0.7) * (under.r + r);
        out.push(this.clampToPile(under.x + Math.cos(ang) * dist, under.y + Math.sin(ang) * dist, r));
      }
    }
    for (let i = 0; i < 12; i++) out.push(this.anywhere(r, rng, true));
    return out;
  }

  /** A random spot: on a furniture surface when there are some, else anywhere in the pile. */
  private anywhere(r: number, rng: Rng, central = false): { x: number; y: number } {
    const u = () => (central ? (rng.next() + rng.next()) / 2 : rng.next());
    if (this.regions.length === 0) return this.clampToPile(u(), u() * PILE_HEIGHT, r);
    const total = this.regions.reduce((s, g) => s + this.weight(g), 0);
    let pick = rng.next() * total;
    let g = this.regions[0]!;
    for (const x of this.regions) {
      g = x;
      pick -= this.weight(x);
      if (pick <= 0) break;
    }
    return { x: g.x0 + u() * (g.x1 - g.x0), y: g.y0 + u() * (g.y1 - g.y0) };
  }

  /** How often a surface is picked: by its width, so a shelf or table top holds about as much as the rug in front. */
  private weight(g: PileRegion): number {
    return g.x1 - g.x0 + 0.15;
  }

  private fits(x: number, y: number): boolean {
    return this.regions.length === 0 || this.regions.some((g) => x >= g.x0 && x <= g.x1 && y >= g.y0 && y <= g.y1);
  }

  private clampToPile(x: number, y: number, r: number): { x: number; y: number } {
    if (this.regions.length > 0) {
      // The nearest point on any surface.
      let best = { x, y };
      let bestD = Infinity;
      for (const g of this.regions) {
        const cx = Math.min(g.x1, Math.max(g.x0, x));
        const cy = Math.min(g.y1, Math.max(g.y0, y));
        const d = (cx - x) ** 2 + (cy - y) ** 2;
        if (d < bestD) {
          bestD = d;
          best = { x: cx, y: cy };
        }
      }
      return best;
    }
    return { x: Math.min(1 - r, Math.max(r, x)), y: Math.min(PILE_HEIGHT - r, Math.max(r, y)) };
  }

  /** The area items can spread over: the furniture surfaces plus an item's width around them, or the whole pile. */
  private spreadArea(): number {
    if (this.regions.length === 0) return PILE_HEIGHT;
    return Math.min(PILE_HEIGHT, this.regions.reduce((s, g) => s + (g.x1 - g.x0 + 0.12) * (g.y1 - g.y0 + 0.12), 0));
  }

  /** Depth of every placed item, computed top-down (later placements are higher). */
  private depths(placed: Placed[], extra?: Item): number[] {
    const depth = new Map<number, number>();
    if (extra) depth.set(extra.id, 0);
    const out: number[] = new Array(placed.length);
    for (let i = placed.length - 1; i >= 0; i--) {
      const p = placed[i]!;
      let d = 0;
      for (const c of p.coverers) d = Math.max(d, depth.get(c.id)! + 1);
      if (extra && extra.overlaps(p.item)) d = Math.max(d, 1);
      depth.set(p.item.id, d);
      out[i] = d;
    }
    return out;
  }

  private maxDepthWith(placed: Placed[], item: Item): number {
    return Math.max(0, ...this.depths(placed, item));
  }
}

/** A surface grown by `pad` on every side, kept inside the pile. */
function grow(g: PileRegion, pad: number): PileRegion {
  return { x0: Math.max(0, g.x0 - pad), y0: Math.max(0, g.y0 - pad), x1: Math.min(1, g.x1 + pad), y1: Math.min(PILE_HEIGHT, g.y1 + pad) };
}
