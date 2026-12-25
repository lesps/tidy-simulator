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
import { RoomIntent } from '../data/intent';
import { fits, kept, themedPool, upOnly } from './Compose';

/** Bump whenever generator output changes for the same seed. */
export const GENERATOR_VERSION = 13;
/**
 * Mixed into every stop's seed. Kept apart from GENERATOR_VERSION so that restarting saved stops for a
 * layout change in one room doesn't reshuffle every other room's mess; change it only to reshuffle them all.
 */
const SEED_VERSION = 12;

/** The biggest an item is in the free heap, before scaling: a large item's footprint. */
const HEAP_MAX_R = 0.11;
/** Items in a furnished room are drawn this much smaller than in an open heap, so the furniture reads. */
const ROOM_SCALE = 0.85;
/** Seen from above, items are drawn smaller still, so a low carpet of them covers the room. */
export const TOP_SCALE = 0.84;

/**
 * Built from scenes, a room holds about this many things for every item-sized patch of its tops and
 * floor: things overlap and stand on plates, but don't heap. Past it a stop has fewer baskets, and
 * its difficulty comes from what's hidden under what.
 */
const SCENE_PACK = 2.2;
/** How much of that a stop starts out asking for: the rest is room the rules on placing leave bare. */
const SCENE_FILL = 0.65;
/** Built from scenes, a stop has at most this many plates, boards or towels of one kind, and this many of anything else. */
const MAX_COPIES = 5;
const MAX_COPIES_UPRIGHT = 3;
/** At most this many groups on the open floor, of about this many things each (see `Compose`). */
const FLOOR_GROUPS = 4;
const PER_FLOOR_GROUP = 7;
/** A worktop or table holds this many times as much as other furniture of the same area. */
const TOP_PACK = 2;
/** The open floor holds this share of what the same area of worktop does. */
const FLOOR_PACK = 0.45;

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
  /** How the room's things are put down on purpose, when it's built from scenes. */
  private readonly intent?: RoomIntent;
  /** Kinds this stop left out because they found nowhere proper to go. */
  private banned = new Set<string>();
  /** How many baskets the stop asked to show, before any nudging. */
  private window = 3;
  /** The scenes each piece of the room's furniture holds. */
  private readonly pieceHolds: readonly (readonly string[])[];
  /** The kinds a stop can choose from. */
  private readonly pool: readonly string[];
  /** About how many things the room's tops and floor hold, built from scenes. */
  private readonly room: number;
  /** How many of those the furniture holds, rather than the floor. */
  private readonly raised: number;
  /** How many the open floor and the rugs hold. */
  private low = 0;
  /** How many of those the worktops, seats and stools hold, not counting shelves. */
  private readonly tops: number;

  constructor(
    readonly catalog: ItemCatalog,
    readonly kindPool: readonly string[],
    opts: { playouts?: number; surfaces?: readonly Surface[]; halfHeight?: (kind: string, r: number) => number; aspect?: (kind: string) => number; itemScale?: number; area?: number; intent?: RoomIntent } = {},
  ) {
    this.grader = new Grader(opts.playouts ?? 160);
    this.itemScale = opts.itemScale ?? ROOM_SCALE;
    this.area = opts.area ?? 1;
    const surfaces = (opts.surfaces ?? []).filter((s) => s.x1 > s.x0 && s.y1 >= s.y0);
    this.intent = surfaces.length ? opts.intent : undefined;
    // The open floor holds a couple of groups at most, whatever its size.
    const ground = Math.min(FLOOR_GROUPS * PER_FLOOR_GROUP, surfaces.filter((s) => s.purpose === 'floor').reduce((a, s) => a + this.holds(s), 0));
    const rugs = surfaces.filter((s) => s.purpose === 'rug').reduce((a, s) => a + this.holds(s), 0);
    // Built from scenes, a room only has the things it has somewhere proper for: no mixer without a worktop.
    const it = this.intent;
    const pieces = new Map(surfaces.map((s) => [s.piece ?? 'floor', it?.holds[s.piece ?? 'floor'] ?? it?.holds.floor ?? []]));
    this.pieceHolds = [...pieces.values()].filter((h) => h.length > 0);
    this.pool = it ? kindPool.filter((k) => surfaces.some((s) => fits(it.pose[k], catalog.get(k).size, s.purpose ?? 'floor', kept(it, k, s)))) : kindPool;
    this.raised = surfaces.filter((s) => s.purpose && s.purpose !== 'floor' && s.purpose !== 'rug').reduce((a, s) => a + this.holds(s), 0);
    this.tops = surfaces.filter((s) => s.purpose && !['floor', 'rug', 'shelf'].includes(s.purpose)).reduce((a, s) => a + this.holds(s), 0);
    this.low = (ground + rugs) * (it ? 1 : 0);
    this.room = it ? this.raised + ground + rugs : surfaces.reduce((a, s) => a + this.holds(s), 0);
    this.settler = surfaces.length ? new Settler(surfaces, opts.halfHeight ?? ((_k, r) => r * 0.75), opts.aspect, this.intent, (k) => catalog.get(k).size) : null;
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
    const rng = Rng.fromString(`v${SEED_VERSION}:${seed}`);
    const knobs: Knobs = { ...profile };
    if (this.intent && !this.freeHeap && knobs.baskets > this.sceneBaskets()) {
      // A stop cut down to what the room holds makes up the difference elsewhere: more digging ahead,
      // more hidden, and one basket fewer on show when it's lost half or more of its things.
      const cut = 1 - this.sceneBaskets() / knobs.baskets;
      knobs.baskets = this.sceneBaskets();
      knobs.outOfOrder = Math.min(0.9, knobs.outOfOrder + cut * 0.4);
      knobs.coverage = Math.min(0.95, knobs.coverage + cut * 0.3);
      if (cut >= 0.5 && knobs.window > 2) knobs.window--;
    }
    this.window = profile.window;
    this.banned = new Set();
    let best: GeneratedLevel | null = null;
    let tries = 0;
    for (let attempt = 0; attempt < (this.settler && !this.freeHeap ? (this.intent ? 32 : 20) : 8) || (!best && attempt < 30); attempt++) {
      tries++;
      const built = this.build(seed, knobs, rng.fork(`attempt${attempt}`));
      if (!built) {
        // Built from scenes, a stop that won't fit its room properly tries again without the kind that
        // found nowhere to go (a mixer with no worktop free), or failing that, with a little less in it.
        if (this.intent && !this.freeHeap) {
          const stuck = this.settler!.stuck;
          if (stuck && this.banned.size < 6) this.banned.add(stuck);
          // Once a stop this size has settled, another try is only unlucky, so it keeps its size.
          else if (!best || knobs.baskets > best.spec.baskets.length) knobs.baskets = Math.max(6, Math.round(knobs.baskets * 0.95));
        }
        continue;
      }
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

  /** The most baskets a room built from scenes takes: what its tops and floor hold without heaping. */
  sceneBaskets(): number {
    // The furniture settles about two thirds of what it would hold packed solid.
    return Math.max(6, Math.floor((this.room * SCENE_FILL) / 3));
  }

  /** About how many things a surface holds, built from scenes: a shelf board one row of them. */
  private holds(s: Surface): number {
    const r = 0.085 * this.itemScale;
    // A shelf board holds a row, or a back row and a front row where it's deep enough.
    if (s.purpose === 'shelf') return ((s.x1 - s.x0) / (r * 1.7)) * (s.y1 - s.y0 > 0.035 ? 1.4 : 1);
    // The open floor holds only what's been set down on it, so far less than a worktop.
    const floor = s.purpose === 'floor' ? FLOOR_PACK : 1;
    // A worktop or table is packed edge to edge: things on plates and boards and in front of each other.
    const top = s.purpose === 'top' ? TOP_PACK : 1;
    return (((s.x1 - s.x0) * (s.y1 - s.y0)) / (Math.PI * r * r)) * SCENE_PACK * floor * top;
  }

  /** Makes the next attempt harder (+1) or easier (-1). */
  private nudge(k: Knobs, dir: 1 | -1): void {
    const c = (x: number) => Math.min(0.9, Math.max(0, x));
    k.outOfOrder = c(k.outOfOrder + 0.1 * dir);
    k.coverage = c(k.coverage + 0.08 * dir);
    k.stackRate = c(k.stackRate + 0.08 * dir);
    k.density = Math.min(2, Math.max(0.6, k.density + 0.2 * dir));
    // Built from scenes, a stop holds fewer things, so once the pile can't get any harder the baskets
    // on show go down to two, and back up to what the stop asked for when it's too hard.
    if (this.intent && !this.freeHeap) {
      if (dir === 1 && k.outOfOrder >= 0.85 && k.window > 2) k.window--;
      else if (dir === -1 && k.window < this.window) k.window++;
    }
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
    const want = Math.min(k.kinds, slots, this.pool.length);
    const chosen: string[] = [];
    // Built from scenes, a stop is about a few of them, and its things come from those first.
    const pool = this.intent && !this.freeHeap ? themedPool(this.pool.filter((k) => !this.banned.has(k)), want, this.intent, this.pieceHolds, rng) : rng.shuffle([...this.kindPool]);
    // Built from scenes, food and fragile things stay off the floor, and what won't go on a shelf needs a
    // worktop, so a stop takes no more of either than the furniture holds.
    const off = (kind: string) => !!this.intent && !this.freeHeap && upOnly(this.intent, kind);
    const topOnly = (kind: string) => off(kind) && !fits(this.intent!.pose[kind], this.catalog.get(kind).size, 'shelf');
    // The floor and the mat likewise take only what they hold, and no one thing comes more than a few times.
    const scened = !!this.intent && !this.freeHeap;
    const offCap = scened ? this.raised * 0.8 : Infinity;
    const topCap = scened ? this.tops * 0.8 : Infinity;
    const lowCap = scened ? this.low * 0.9 : Infinity;
    let offCount = 0;
    let topCount = 0;
    let lowCount = 0;
    const copies = new Map<string, number>();
    const room = (kind: string) =>
      (!off(kind) || offCount < offCap) && (!topOnly(kind) || topCount < topCap) && (off(kind) || lowCount < lowCap) && (!scened || (copies.get(kind) ?? 0) < (this.isBase(kind) ? MAX_COPIES : MAX_COPIES_UPRIGHT));
    const count = (kind: string) => {
      if (off(kind)) offCount++;
      else lowCount++;
      if (topOnly(kind)) topCount++;
      copies.set(kind, (copies.get(kind) ?? 0) + 1);
    };
    for (const kind of pool) {
      if (chosen.length >= want) break;
      if (chosen.includes(kind) || !room(kind)) continue;
      chosen.push(kind);
      count(kind);
      if (rng.chance(k.varietyRate)) {
        for (const sib of rng.shuffle(this.catalog.siblings(kind, this.intent && !this.freeHeap ? pool : this.pool))) {
          if (chosen.length >= want) break;
          if (!chosen.includes(sib) && room(sib)) {
            chosen.push(sib);
            count(sib);
          }
        }
      }
    }
    const fill = [...chosen];
    // Statement pieces (bigger than large) turn up once each; the rest repeat to fill the baskets.
    const repeats = chosen.filter((kind) => this.catalog.radiusOf(kind) <= HEAP_MAX_R);
    while (fill.length < slots) {
      const from = repeats.length ? repeats : chosen;
      const ok = from.filter(room);
      // Built from scenes, once every place is spoken for the stop has as many baskets as it's filled.
      if (scened && !ok.length) break;
      // Plates, boards and towels come more than once: they're what other things stand on.
      const kind = this.intent && !this.freeHeap ? this.pickBase(ok.length ? ok : from, rng) : rng.pick(ok.length ? ok : from);
      count(kind);
      fill.push(kind);
    }
    fill.length -= fill.length % 3;
    rng.shuffle(fill);
    const baskets: string[][] = [];
    for (let i = 0; i < fill.length; i += 3) baskets.push(fill.slice(i, i + 3));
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
      id ??= this.intent ? this.pickUpright(lv.usefulNow(), rng) : rng.pick(lv.usefulNow()).id;
      lv.tap(id);
      order.push(id);
    }
    return { kinds, order };
  }

  /** Whether a kind holds other things on top: a plate, a board, a towel. */
  private isBase(k: string): boolean {
    return ['flat', 'disc'].includes(this.intent?.pose[k] ?? '') && this.catalog.get(k).size !== 'S';
  }

  /** A kind to repeat, plates, boards and towels more often. */
  private pickBase(kinds: readonly string[], rng: Rng): string {
    const w = (k: string) => (this.isBase(k) ? 2.5 : 1);
    let pick = rng.next() * kinds.reduce((a, k) => a + w(k), 0);
    for (const k of kinds) if ((pick -= w(k)) <= 0) return k;
    return kinds[kinds.length - 1]!;
  }

  /** Built from scenes, upright things tend to be tapped sooner, so they're put down later, on top of plates and boards. */
  private pickUpright(items: readonly Item[], rng: Rng): number {
    const w = (it: Item) => ({ stand: 2.2, round: 1.8, long: 1, disc: 0.45, flat: 0.45 })[this.intent!.pose[it.kind] ?? 'stand'];
    let pick = rng.next() * items.reduce((a, it) => a + w(it), 0);
    for (const it of items) if ((pick -= w(it)) <= 0) return it.id;
    return items[items.length - 1]!.id;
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
