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
import { Settler, Surface } from './Settle';

/** Bump whenever generator output changes for the same seed. */
export const GENERATOR_VERSION = 9;

/** The biggest an item is in the free heap, before scaling: a large item's footprint. */
const HEAP_MAX_R = 0.11;
/** Items in a furnished room are drawn this much smaller than in an open heap, so the furniture reads. */
const ROOM_SCALE = 0.85;
/** Seen from above, items are drawn smaller still, so a low carpet of them covers the room. */
export const TOP_SCALE = 0.84;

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

interface Placed {
  item: Item;
  /** Items directly above this one that overlap it. */
  coverers: Item[];
}

export class LevelGenerator {
  private readonly grader: Grader;
  /** Furniture and floor the clutter rests on; without them, the old free heap. */
  private readonly settler: Settler | null;
  /** True while a level that won't fit on the furniture is being built as a free heap instead. */
  private freeHeap = false;
  /** How big items are drawn on furniture, against their art: smaller seen from above, so a carpet of them fits. */
  private readonly itemScale: number;
  /** How much floor there is, in screens: a wide room spreads the same layers over more of it. */
  private readonly area: number;

  constructor(
    readonly catalog: ItemCatalog,
    readonly kindPool: readonly string[],
    opts: { playouts?: number; surfaces?: readonly Surface[]; halfHeight?: (kind: string, r: number) => number; aspect?: (kind: string) => number; itemScale?: number; area?: number } = {},
  ) {
    this.grader = new Grader(opts.playouts ?? 160);
    this.itemScale = opts.itemScale ?? ROOM_SCALE;
    this.area = opts.area ?? 1;
    const surfaces = (opts.surfaces ?? []).filter((s) => s.x1 > s.x0 && s.y1 >= s.y0);
    this.settler = surfaces.length ? new Settler(surfaces, opts.halfHeight ?? ((_k, r) => r * 0.75), opts.aspect) : null;
  }

  /** Builds a level; clutter that can't be made to rest on the furniture falls back to a free heap rather than fail. */
  generate(seed: string, profile: DifficultyProfile): GeneratedLevel {
    this.freeHeap = false;
    try {
      return this.attempt(seed, profile);
    } catch (e) {
      if (!this.settler) throw e;
      this.freeHeap = true;
      return this.attempt(seed, profile);
    }
  }

  private attempt(seed: string, profile: DifficultyProfile): GeneratedLevel {
    const rng = Rng.fromString(`v${GENERATOR_VERSION}:${seed}`);
    const knobs: Knobs = { ...profile };
    let best: GeneratedLevel | null = null;
    let tries = 0;
    for (let attempt = 0; attempt < (this.settler && !this.freeHeap ? 20 : 8) || (!best && attempt < 30); attempt++) {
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
    const placed =
      this.settler && !this.freeHeap
        ? this.settler.place(kinds, order, (kind) => this.catalog.radiusOf(kind) * this.settleScale(kinds, k), k, rng.fork('place'))
        : this.place(kinds, order, k, rng.fork('place'));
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
    // Statement pieces (bigger than large) turn up once each; the rest repeat to fill the baskets.
    const repeats = chosen.filter((kind) => this.catalog.radiusOf(kind) <= HEAP_MAX_R);
    while (fill.length < slots) fill.push(rng.pick(repeats.length ? repeats : chosen));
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
      // In the free heap nothing anchors a pile, so statement pieces (XL, XXL) are drawn no bigger than large.
      const r = Math.min(this.catalog.radiusOf(kind), HEAP_MAX_R) * scale;
      const cands = this.candidates(r, placed, open, k, rng);
      let chosen: (typeof cands)[number] | null = null;
      let fallback: { c: (typeof cands)[number]; depth: number } | null = null;
      for (const c of cands) {
        const item = new Item(id, kind, c.x, c.y, z, r);
        // A stack only grows where the new picture really lies over the one on top.
        if (c.stack && !placed.some((p) => p.item.id === c.stack![c.stack!.length - 1] && item.overlaps(p.item))) continue;
        const depth = this.maxDepthWith(placed, item);
        if (depth <= k.depthCap) {
          chosen = c;
          break;
        }
        if (!fallback || depth < fallback.depth) fallback = { c, depth };
      }
      if (!chosen) {
        for (let i = 0; i < 48 && !chosen; i++) {
          const c = this.clampToPile(rng.next() * this.area, rng.next() * PILE_HEIGHT, r);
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

  /**
   * On furniture, items keep close to their drawn size, a little smaller when there are a great many,
   * and a touch smaller than drawn so the room around them shows. Surfaces scale them again for depth.
   */
  private settleScale(kinds: string[], k: Knobs): number {
    return this.itemScale * Math.min(1.15, Math.max(0.75, this.radiusScale(kinds, k)));
  }

  /** Shrinks or grows items so the pile has roughly the number of layers the difficulty asks for. */
  private radiusScale(kinds: string[], k: Knobs): number {
    const area = kinds.reduce((sum, kind) => sum + Math.PI * Math.min(this.catalog.radiusOf(kind), this.settler && !this.freeHeap ? Infinity : HEAP_MAX_R) ** 2, 0);
    const layers = (0.9 + 0.3 * k.depthCap) * k.density;
    // On furniture the size is set by the room (itemScale); only the free heap spreads over a wide room's floor.
    const floor = this.settler && !this.freeHeap ? 1 : this.area;
    return Math.min(1.15, Math.max(0.55, Math.sqrt((layers * PILE_HEIGHT * floor) / area)));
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
      if (y >= r) out.push({ x: top.x + rng.range(-0.01, 0.01), y, stack });
    }
    if (placed.length > 0 && rng.chance(k.coverage)) {
      for (let i = 0; i < 4; i++) {
        const under = rng.pick(placed).item;
        const ang = rng.range(0, Math.PI * 2);
        const dist = rng.range(0.15, 0.55) * (under.r + r);
        out.push(this.clampToPile(under.x + Math.cos(ang) * dist, under.y + Math.sin(ang) * dist, r));
      }
    }
    for (let i = 0; i < 12; i++) {
      const x = ((rng.next() + rng.next()) / 2) * this.area;
      const y = ((rng.next() + rng.next()) / 2) * PILE_HEIGHT;
      out.push(this.clampToPile(x, y, r));
    }
    return out;
  }

  private clampToPile(x: number, y: number, r: number): { x: number; y: number } {
    return { x: Math.min(this.area - r, Math.max(r, x)), y: Math.min(PILE_HEIGHT - r, Math.max(r, y)) };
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
