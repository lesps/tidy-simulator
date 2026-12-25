import { Item, ItemData } from '../core/Item';
import { Rng } from './Rng';

/**
 * Where things can come to rest, in pile coordinates (x 0..1 across, y down in pile widths). Each
 * surface is a top face seen from above, a band of ground lines from its back edge `y0` to its front
 * edge `y1`: a table top, a shelf board, a seat, the rug, the floor. An item rests with its bottom on
 * a ground line in the band, or on whatever it landed on.
 */
export interface Surface {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** Floor below this surface's front edge, by index: where things knocked off it land. */
  spill?: number;
  /** The furniture it belongs to. */
  piece?: string;
  /** How big things look at the front edge (1 = full size); further into the room is smaller. */
  scale?: number;
  /** How big things look at the back edge. */
  scaleBack?: number;
  /** How much of the clutter it takes; by default its width. */
  weight?: number;
  /** Seen from above, things lie at all angles: how far they turn, in radians (a spread). */
  scatter?: number;
  /** Seen from above, how far above its back edge things on it show, in pile widths: a shelf's bay. */
  rise?: number;
}

/** How high anything sits above its ground, in pile widths (about 60 px): a mess is wide and low. */
const MAX_RISE = 0.2;
/** The tallest a stack gets. */
const STACK_CAP = 3;
/** Seen from above, how much covering bare room counts against hiding what's there. */
const COVER_GAIN = 2.5;
const COVER_HIDE = 1.2;
/** Seen from above, a settled room with more of its open floor and tops still bare than this is made again. */
const MAX_BARE = 0.4;
/** Half the height of something lying on its side, for its radius. */
export const TIPPED_HALF = 0.6;
/** Two pictures closer than this, as a share of their radii, touch on screen. */
const TOUCH = 0.95;

interface Body {
  item: Item;
  /** 0 on the surface, 1 resting on something, more in a stack. */
  level: number;
  /** Half the item's visible height. */
  h: number;
  /** The ground line it stands on (or the one under the pile it sits on). */
  ground: number;
  surface: number;
}

interface Spot {
  x: number;
  ground: number;
  surface: number;
  stack?: number[];
  /** Chosen because the surface is short of its share of the clutter. */
  due: number;
}

export interface SettleKnobs {
  /** Above 1, things are dropped closer together. */
  density: number;
  depthCap: number;
  /** How often a new item lands on or just in front of something already there, partly hiding it, rather than in open space. */
  coverage: number;
  stackRate: number;
  stackMax: number;
}

/**
 * Lays clutter out in a room seen from a little above: every surface takes its share, things are
 * spaced across each surface and front to back, they rest on the furniture, the floor and each
 * other, and they're drawn back to front. Harder levels put more things on and just in front of
 * others, so they hide what's behind and under them. Items are placed in reverse tap order (the last
 * tapped goes first), so anything placed later is drawn later and tapped earlier, and the perfect run
 * is never blocked whatever the shapes.
 */
export class Settler {
  private bodies: Body[] = [];
  private counts: number[] = [];
  private density = 1;
  /** For each placed body, the bodies it lies over, worked out once when it's placed. */
  private underOf = new Map<number, Body[]>();
  /** Bodies something lies over. */
  private covered = new Set<number>();
  /** The deepest anything is buried so far. */
  private worst = 0;
  /** Seen from above: which cells of the room some picture already covers, to fill the room evenly. */
  private cover: CoverGrid | null = null;

  constructor(
    private readonly surfaces: readonly Surface[],
    /** An item's half height, from its radius and kind. */
    private readonly halfHeight: (kind: string, r: number) => number,
    /** How tall a kind is for its width, as drawn: the taller and thinner, the likelier it lies tipped over. */
    private readonly aspect: (kind: string) => number = () => 1,
  ) {
    // The room's side walls: a screen's width, or further right in a room that scrolls.
    this.right = Math.max(1.07, ...surfaces.map((s) => s.x1 + 0.02));
  }

  private readonly right: number;
  /** How much of the room the last settled pile left bare, for checking. */
  lastBare = 0;

  /** How often a kind lies on its side: cutlery and crayons usually, bottles and jars sometimes, round things never. */
  private tipChance(kind: string): number {
    const a = this.aspect(kind);
    return a > 1.9 ? 0.7 : a > 1.5 ? 0.35 : a > 1.25 ? 0.15 : 0;
  }

  /** How big things look on a surface at a ground line: smaller toward its back edge. */
  scaleAt(surface: number, ground: number): number {
    const s = this.surfaces[surface]!;
    const front = s.scale ?? 1;
    const back = s.scaleBack ?? front;
    const t = s.y1 > s.y0 ? (s.y1 - ground) / (s.y1 - s.y0) : 0;
    return front + (back - front) * Math.min(1, Math.max(0, t));
  }

  place(kinds: string[], order: number[], radius: (kind: string) => number, k: SettleKnobs, rng: Rng): { items: ItemData[]; stacks: number[][] } | null {
    this.bodies = [];
    this.underOf = new Map();
    this.covered = new Set();
    this.worst = 0;
    this.counts = this.surfaces.map(() => 0);
    this.density = k.density;
    this.cover = this.surfaces.some((s) => (s.scatter ?? 0) > 0) ? new CoverGrid(this.surfaces) : null;
    const stacks: number[][] = [];
    const open: number[][] = [];
    const reversed = [...order].reverse();
    const weights = this.surfaces.map((s) => s.weight ?? s.x1 - s.x0);
    const total = weights.reduce((a, b) => a + b, 0);
    for (let z = 0; z < reversed.length; z++) {
      const id = reversed[z]!;
      const kind = kinds[id]!;
      const base = radius(kind);
      // Each surface's fair share of what's placed so far; the ones furthest behind come first.
      const placed = z + 1;
      const due = this.surfaces.map((_, i) => (placed * weights[i]!) / total - this.counts[i]!);
      const bury = rng.chance(Math.min(0.95, 0.18 + k.coverage * 1.4));
      let best: { b: Body; depth: number; score: number; stack?: number[]; lies: Body[] } | null = null;
      // When nothing among the usual spots fits (a crowded room, narrow boards), every surface gets a few more tries.
      const first = this.candidates(base, due, open, bury, rng);
      const most = Math.max(...due);
      const rescue = () => this.surfaces.flatMap((_, si) => [0, 1, 2].map(() => this.anywhere(si, base, most > 0 ? Math.max(-1, due[si]! / most) : 0, rng)));
      for (let round = 0; round < 2 && !best; round++)
      for (const c of round === 0 ? first : rescue()) {
        const r = base * this.scaleAt(c.surface, c.ground);
        const b = this.settle(id, kind, z, r, c.x, c.ground, c.surface, rng, c.stack ? Math.min(k.stackMax, STACK_CAP) : 0);
        if (!b) continue;
        const lies = this.bodies.filter((o) => b.item.overlaps(o.item));
        // A stack only grows where the new picture really lies over the one on top.
        if (c.stack && !lies.some((o) => o.item.id === c.stack![c.stack!.length - 1])) continue;
        const depth = this.depthWith(lies);
        const under = lies.length;
        // Low, open and where it's due beats high, crowded and where there's plenty already. Burying
        // partly covers one or two things at a time, so the mess hides things all over rather than
        // gathering in a heap.
        const rise = b.ground - (b.item.y + b.h);
        const room = this.roomAround(b);
        // Hiding only counts where that part of the room is still short of its share of the mess.
        const hides = bury && under > 0 && c.due > -0.6 ? 1.2 + k.coverage - (under > 2 ? 0.8 : 0) : 0;
        // Seen from above, the mess is one carpet: what counts most is how much bare room it covers.
        const score = this.cover
          ? this.cover.gain(b.item.x, b.item.y, b.item.r) * COVER_GAIN + c.due * 0.6 + hides * COVER_HIDE + (c.stack ? 0.4 : 0) + rng.next() * 0.05
          : c.stack
            ? 9
            : c.due * 1.4 + room * 0.8 - rise * 4 + hides + rng.next() * 0.05;
        const fits = depth <= k.depthCap;
        const bestFits = best !== null && best.depth <= k.depthCap;
        if (!best || (fits && !bestFits) || (fits === bestFits && (fits ? score > best.score : depth < best.depth))) best = { b, depth, score, stack: c.stack, lies };
      }
      if (!best) return null;
      this.bodies.push(best.b);
      this.underOf.set(best.b.item.id, best.lies);
      for (const o of best.lies) this.covered.add(o.item.id);
      this.worst = best.depth;
      this.cover?.mark(best.b.item.x, best.b.item.y, best.b.item.r);
      this.counts[best.b.surface]!++;
      if (best.stack) {
        best.stack.push(id);
        if (best.stack.length >= Math.min(k.stackMax, STACK_CAP)) open.splice(open.indexOf(best.stack), 1);
      } else if (rng.chance(k.stackRate)) {
        const s = [id];
        stacks.push(s);
        open.push(s);
      }
    }
    // A crowded room may bury one item a layer deeper than asked; the grader still judges the result.
    if (this.worst > k.depthCap + 1) return null;
    // Seen from above, a room left patchy (things heaped in a few places) is tried again.
    this.lastBare = this.cover?.bareShare() ?? 0;
    if (this.lastBare > MAX_BARE) return null;
    return {
      items: this.bodies.map((b) => b.item.toData()).sort((a, b) => a.id - b.id),
      stacks: stacks.filter((s) => s.length >= 2),
    };
  }

  /** How much open space is around a body on its surface, 0 (touching another) to 1 (plenty). */
  private roomAround(b: Body): number {
    let near = Infinity;
    // Seen from above, the floor is cut into cells, so neighbours across a cell's edge count too.
    const flat = (this.surfaces[b.surface]!.scatter ?? 0) > 0;
    for (const o of this.bodies) {
      if (o.surface !== b.surface && !(flat && (this.surfaces[o.surface]!.scatter ?? 0) > 0)) continue;
      const d = Math.hypot(o.item.x - b.item.x, (o.ground - b.ground) * (flat ? 1 : 2.2)) / (o.item.r + b.item.r);
      near = Math.min(near, d);
    }
    return Math.min(1, near / (2.4 / Math.max(0.6, this.density)));
  }

  /**
   * Spots to try: on an open stack; anywhere across the surfaces most short of their share; just on
   * or in front of something already there when burying; and a few anywhere at all.
   */
  private candidates(base: number, due: number[], open: number[][], bury: boolean, rng: Rng): Spot[] {
    const out: Spot[] = [];
    const byId = new Map(this.bodies.map((b) => [b.item.id, b]));
    const most = Math.max(...due);
    const dueOf = (i: number) => (most > 0 ? Math.max(-1, due[i]! / most) : 0);
    if (open.length > 0 && rng.chance(0.6)) {
      const stack = rng.pick(open);
      const top = byId.get(stack[stack.length - 1]!)!;
      const loose = (this.surfaces[top.surface]!.scatter ?? 0) > 0 ? top.item.r * 0.35 : 0.008;
      out.push({ x: top.item.x + rng.range(-loose, loose), ground: top.ground, surface: top.surface, stack, due: dueOf(top.surface) });
    }
    const ranked = this.surfaces.map((_, i) => i).sort((a, b) => due[b]! - due[a]!);
    for (const si of ranked.slice(0, 3)) for (let i = 0; i < 5; i++) out.push(this.anywhere(si, base, dueOf(si), rng));
    for (let i = 0; i < 4; i++) {
      const si = rng.int(this.surfaces.length);
      out.push(this.anywhere(si, base, dueOf(si), rng));
    }
    if (bury && this.bodies.length > 0) {
      // Partly over something on its own: beside it, overlapping its edge, or just in front of it.
      const loose = this.bodies.filter((o) => o.level === 0 && !this.covered.has(o.item.id));
      const pool = loose.length ? loose : this.bodies;
      // Hide things where the room is still short of its share, so burying doesn't pull everything into one heap.
      const weights = pool.map((o) => Math.max(0.05, due[o.surface]!));
      const total = weights.reduce((a, b) => a + b, 0);
      for (let i = 0; i < 10; i++) {
        let pick = rng.next() * total;
        let at = 0;
        while (at < pool.length - 1 && (pick -= weights[at]!) > 0) at++;
        const o = pool[at]!;
        const s = this.surfaces[o.surface]!;
        if ((s.scatter ?? 0) > 0) {
          // Seen from above: over its edge from any side, so the mess spreads out as it hides things.
          const a = rng.next() * Math.PI * 2;
          const d = rng.range(0.5, 0.85) * (o.item.r + base);
          const at = this.nearestSurface(o.item.x + Math.cos(a) * d, o.ground + Math.sin(a) * d, o.surface);
          out.push(this.clamp(o.item.x + Math.cos(a) * d, o.ground + Math.sin(a) * d, at, base, dueOf(at)));
          continue;
        }
        const side = (rng.chance(0.5) ? 1 : -1) * rng.range(0.35, 0.7) * (o.item.r + base);
        const forward = rng.chance(0.6) ? rng.range(0, Math.min(0.07, s.y1 - o.ground)) : 0;
        out.push(this.clamp(o.item.x + side, o.ground + forward, o.surface, base, dueOf(o.surface)));
      }
    }
    return out;
  }

  /** The scattered surface a spot lies on, or the one it came from when it falls off every one. */
  private nearestSurface(x: number, ground: number, from: number): number {
    const i = this.surfaces.findIndex((s) => (s.scatter ?? 0) > 0 && x >= s.x0 && x <= s.x1 && ground >= s.y0 && ground <= s.y1);
    return i >= 0 ? i : from;
  }

  private anywhere(si: number, base: number, due: number, rng: Rng): Spot {
    const s = this.surfaces[si]!;
    return this.clamp(s.x0 + rng.next() * (s.x1 - s.x0), s.y0 + rng.next() * (s.y1 - s.y0), si, base, due);
  }

  private clamp(x: number, ground: number, surface: number, r: number, due: number): Spot {
    const s = this.surfaces[surface]!;
    // Keep the whole thing on its surface, not hanging past the edge, where the surface is wide enough.
    const inset = Math.min(r * 0.35, (s.x1 - s.x0) / 2);
    const lo = Math.max(s.x0 + inset, -0.07 + r * 0.6);
    const hi = Math.min(s.x1 - inset, this.right - r * 0.6);
    return { x: Math.min(hi, Math.max(lo, x)), ground: Math.min(s.y1, Math.max(s.y0, ground)), surface, due };
  }

  /**
   * Drops an item at x onto its ground. On the surface it rests flat, or, if it's tall, now and then
   * lying tipped over. Beside something on the same row it leans up against it: the closer it lands
   * to the other's middle the higher it rests, so neighbours overlap sideways and nothing balances
   * on a point. It only ever rests on things that are on the surface themselves, so nothing towers;
   * a stack (`stackCap` > 0) is the one exception. Returns null where its picture would touch
   * something further forward in the room, which is drawn before it and would wrongly end up behind it.
   */
  private settle(id: number, kind: string, z: number, r: number, x: number, ground: number, surface: number, rng: Rng, stackCap: number): Body | null {
    const same = (b: Body) => b.surface === surface && Math.abs(b.ground - ground) < 0.03;
    const overhead = (this.surfaces[surface]!.scatter ?? 0) > 0;
    const upright = this.halfHeight(kind, r);
    let lift = 0;
    let support: Body | null = null;
    for (const b of this.bodies) {
      if (!same(b)) continue;
      if (stackCap > 0 ? b.level >= stackCap - 1 : b.level > 0) continue;
      const reach = (b.item.r + r) * (stackCap > 0 ? 0.62 : 0.75);
      const dx = Math.abs(b.item.x - x);
      if (dx >= reach) continue;
      // Seen from above, something lying on another rises only a little on screen.
      const top = b.ground - (b.item.y - b.h);
      const l = top * (overhead ? 0.4 : 0.85) * (1 - (dx / reach) ** 2);
      if (l > lift) {
        lift = l;
        support = b;
      }
    }
    // Barely touching counts as on the surface.
    if (lift < 0.012) {
      lift = 0;
      support = null;
    }
    const tip = !support && rng.chance(this.tipChance(kind));
    const h = tip ? r * TIPPED_HALF : upright;
    if (lift > MAX_RISE) return null;
    const y = (support ? support.ground : ground) - lift - h;
    if (y - h < -0.02) return null;
    const item = new Item(id, kind, x, y, z, r);
    if (tip) item.tilt = (rng.chance(0.5) ? 1 : -1) * rng.range(1.15, 1.45);
    // Leaning against what it rests on, it tips away from that one's middle; on flat ground, barely at all.
    else {
      const scatter = this.surfaces[surface]!.scatter ?? 0;
      item.tilt = support ? clampTilt(((x - support.item.x) / (support.item.r + r)) * 0.9, scatter) : clampTilt(gauss(rng) * Math.max(0.06, scatter), scatter);
    }
    const body: Body = { item, h, level: support ? support.level + 1 : 0, ground: support ? support.ground : ground, surface };
    item.ground = body.ground;
    item.surface = surface;
    for (const b of this.bodies) {
      const reach = (item.r + b.item.r) * TOUCH;
      if ((item.x - b.item.x) ** 2 + (item.y - b.item.y) ** 2 >= reach * reach) continue;
      if (body.ground < b.ground - 1e-9) return null;
    }
    return body;
  }

  /**
   * The deepest any item would be buried with one more body on top, lying over `lies`: the longest
   * chain of items over anything. Only chains through the new body are new, and they run down
   * through what each placed body was found to lie over when it was placed.
   */
  private depthWith(lies: Body[]): number {
    if (lies.length === 0) return this.worst;
    const dist = new Map<number, number>();
    for (const o of lies) dist.set(o.item.id, 1);
    let worst = this.worst;
    // Bodies were placed bottom first, so walking them top first meets every chain in order.
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const b = this.bodies[i]!;
      const d = dist.get(b.item.id);
      if (d === undefined) continue;
      worst = Math.max(worst, d);
      for (const u of this.underOf.get(b.item.id) ?? []) dist.set(u.item.id, Math.max(dist.get(u.item.id) ?? 0, d + 1));
    }
    return worst;
  }
}

function gauss(rng: Rng): number {
  return (rng.next() + rng.next() + rng.next() - 1.5) / 0.5;
}

/** Leaning stays gentle from the side; seen from above, things may lie at any angle up to a quarter turn. */
function clampTilt(t: number, scatter = 0): number {
  const most = scatter > 0 ? 0.75 : 0.35;
  return Math.max(-most, Math.min(most, t));
}

/** The room seen from above as a grid of small cells, each covered or bare. */
class CoverGrid {
  private static readonly CELL = 0.025;
  private readonly x0: number;
  private readonly y0: number;
  private readonly w: number;
  private readonly h: number;
  private readonly bare: Uint8Array;
  /** Only cells on some surface count: under furniture there's nothing to cover. */
  private readonly open: Uint8Array;

  constructor(surfaces: readonly Surface[]) {
    const C = CoverGrid.CELL;
    this.x0 = Math.min(...surfaces.map((s) => s.x0)) - 0.1;
    this.y0 = Math.min(...surfaces.map((s) => s.y0)) - 0.2;
    this.w = Math.ceil((Math.max(...surfaces.map((s) => s.x1)) + 0.1 - this.x0) / C);
    this.h = Math.ceil((Math.max(...surfaces.map((s) => s.y1)) + 0.05 - this.y0) / C);
    this.open = new Uint8Array(this.w * this.h);
    for (const s of surfaces)
      for (let j = 0; j < this.h; j++)
        for (let i = 0; i < this.w; i++) {
          const x = this.x0 + (i + 0.5) * C;
          const y = this.y0 + (j + 0.5) * C;
          if (x >= s.x0 && x <= s.x1 && y >= s.y0 - (s.rise ?? 0.06) && y <= s.y1) this.open[j * this.w + i] = 1;
        }
    this.bare = this.open.slice();
  }

  private each(x: number, y: number, r: number, fn: (k: number) => void): void {
    const C = CoverGrid.CELL;
    const i0 = Math.max(0, Math.floor((x - r - this.x0) / C));
    const i1 = Math.min(this.w - 1, Math.floor((x + r - this.x0) / C));
    const j0 = Math.max(0, Math.floor((y - r - this.y0) / C));
    const j1 = Math.min(this.h - 1, Math.floor((y + r - this.y0) / C));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const dx = this.x0 + (i + 0.5) * C - x;
        const dy = this.y0 + (j + 0.5) * C - y;
        if (dx * dx + dy * dy <= r * r) fn(j * this.w + i);
      }
  }

  /** The share of a picture's cells that would cover bare room, 0..1. */
  gain(x: number, y: number, r: number): number {
    let all = 0;
    let bare = 0;
    this.each(x, y, r, (k) => {
      all++;
      bare += this.bare[k]!;
    });
    return all ? bare / all : 0;
  }

  /** How much of the open room is still bare, 0..1. */
  bareShare(): number {
    let open = 0;
    let bare = 0;
    for (let k = 0; k < this.open.length; k++) {
      open += this.open[k]!;
      bare += this.bare[k]!;
    }
    return open ? bare / open : 0;
  }

  mark(x: number, y: number, r: number): void {
    this.each(x, y, r, (k) => (this.bare[k] = 0));
  }
}
