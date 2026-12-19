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
}

/** How high a heap can climb above its ground, in pile widths (about 60 px). */
const MAX_RISE = 0.26;
/** Two pictures closer than this, as a share of their radii, touch on screen. */
const TOUCH = 0.95;

interface Body {
  item: Item;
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

  constructor(
    private readonly surfaces: readonly Surface[],
    /** An item's half height, from its radius and kind. */
    private readonly halfHeight: (kind: string, r: number) => number,
  ) {}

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
    this.counts = this.surfaces.map(() => 0);
    this.density = k.density;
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
      const bury = rng.chance(Math.min(0.95, 0.1 + k.coverage * 1.3));
      let best: { b: Body; depth: number; score: number; stack?: number[] } | null = null;
      for (const c of this.candidates(base, due, open, bury, rng)) {
        const r = base * this.scaleAt(c.surface, c.ground);
        const h = this.halfHeight(kind, r);
        const b = this.settle(id, kind, z, r, h, c.x, c.ground, c.surface, rng);
        if (!b) continue;
        const depth = this.depthWith(b);
        const covers = this.bodies.some((o) => b.item.overlaps(o.item));
        // Low, open and where it's due beats high, crowded and where there's plenty already.
        const rise = b.ground - (b.item.y + h);
        const room = this.roomAround(b);
        const score = c.stack ? 9 : c.due * 0.6 + room * 0.8 - rise * 3 + (bury && covers ? 1.2 + k.coverage : 0) + rng.next() * 0.05;
        const fits = depth <= k.depthCap;
        const bestFits = best !== null && best.depth <= k.depthCap;
        if (!best || (fits && !bestFits) || (fits === bestFits && (fits ? score > best.score : depth < best.depth))) best = { b, depth, score, stack: c.stack };
      }
      if (!best) return null;
      this.bodies.push(best.b);
      this.counts[best.b.surface]!++;
      if (best.stack) {
        best.stack.push(id);
        if (best.stack.length >= k.stackMax) open.splice(open.indexOf(best.stack), 1);
      } else if (rng.chance(k.stackRate)) {
        const s = [id];
        stacks.push(s);
        open.push(s);
      }
    }
    // A crowded room may bury one item a layer deeper than asked; the grader still judges the result.
    if (this.depthWith() > k.depthCap + 1) return null;
    return {
      items: this.bodies.map((b) => b.item.toData()).sort((a, b) => a.id - b.id),
      stacks: stacks.filter((s) => s.length >= 2),
    };
  }

  /** How much open space is around a body on its surface, 0 (touching another) to 1 (plenty). */
  private roomAround(b: Body): number {
    let near = Infinity;
    for (const o of this.bodies) {
      if (o.surface !== b.surface) continue;
      const d = Math.hypot(o.item.x - b.item.x, (o.ground - b.ground) * 2.2) / (o.item.r + b.item.r);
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
      out.push({ x: top.item.x + rng.range(-0.008, 0.008), ground: top.ground, surface: top.surface, stack, due: dueOf(top.surface) });
    }
    const ranked = this.surfaces.map((_, i) => i).sort((a, b) => due[b]! - due[a]!);
    for (const si of ranked.slice(0, 3)) for (let i = 0; i < 5; i++) out.push(this.anywhere(si, base, dueOf(si), rng));
    for (let i = 0; i < 4; i++) {
      const si = rng.int(this.surfaces.length);
      out.push(this.anywhere(si, base, dueOf(si), rng));
    }
    if (bury && this.bodies.length > 0) {
      for (let i = 0; i < 8; i++) {
        const o = rng.pick(this.bodies);
        const s = this.surfaces[o.surface]!;
        // Just in front of it, or on it.
        const forward = rng.chance(0.5) ? rng.range(0, Math.min(0.06, s.y1 - o.ground)) : 0;
        out.push(this.clamp(o.item.x + gauss(rng) * o.item.r * 0.5, o.ground + forward, o.surface, base, dueOf(o.surface)));
      }
    }
    return out;
  }

  private anywhere(si: number, base: number, due: number, rng: Rng): Spot {
    const s = this.surfaces[si]!;
    return this.clamp(s.x0 + rng.next() * (s.x1 - s.x0), s.y0 + rng.next() * (s.y1 - s.y0), si, base, due);
  }

  private clamp(x: number, ground: number, surface: number, r: number, due: number): Spot {
    const s = this.surfaces[surface]!;
    return { x: Math.min(Math.min(s.x1, 1 - r * 0.6), Math.max(Math.max(s.x0, r * 0.6), x)), ground: Math.min(s.y1, Math.max(s.y0, ground)), surface, due };
  }

  /**
   * Drops an item at x onto its ground: it rests on the highest thing below it on the same surface
   * and row (nestled a little, so it sits in the pile rather than on a point), else on the ground
   * itself. Returns null where its picture would touch something further forward in the room, which
   * is drawn before it and would wrongly end up behind it.
   */
  private settle(id: number, kind: string, z: number, r: number, h: number, x: number, ground: number, surface: number, rng: Rng): Body | null {
    const same = (b: Body) => b.surface === surface && Math.abs(b.ground - ground) < 0.03;
    let y = ground - h;
    let support: Body | null = null;
    for (const b of this.bodies) {
      if (!same(b) || Math.abs(b.item.x - x) > (b.item.r + r) * 0.62) continue;
      const rest = b.item.y - (b.h + h) * 0.8;
      if (rest < y) {
        y = rest;
        support = b;
      }
    }
    // Nothing balances more than a hand's height above where it stands.
    if (y - h < -0.02 || ground - (y + h) > MAX_RISE) return null;
    const item = new Item(id, kind, x, y, z, r);
    // Leaning: off-centre on what it rests on, it tips that way; on flat ground, barely at all.
    item.tilt = support ? clampTilt(((x - support.item.x) / (support.item.r + r)) * 0.9) : clampTilt(gauss(rng) * 0.06);
    const body: Body = { item, h, ground: support ? support.ground : ground, surface };
    item.ground = body.ground;
    item.surface = surface;
    for (const b of this.bodies) {
      const reach = (item.r + b.item.r) * TOUCH;
      if ((item.x - b.item.x) ** 2 + (item.y - b.item.y) ** 2 >= reach * reach) continue;
      if (body.ground < b.ground - 1e-9) return null;
    }
    return body;
  }

  /** The deepest any item would be buried with `extra` added: the longest chain of items lying over it. */
  private depthWith(extra?: Body): number {
    const all = extra ? [...this.bodies, extra] : [...this.bodies];
    all.sort((a, b) => b.item.z - a.item.z);
    const depth = new Map<number, number>();
    let worst = 0;
    for (let i = 0; i < all.length; i++) {
      const x = all[i]!;
      let d = 0;
      for (let j = 0; j < i; j++) {
        const o = all[j]!;
        if (o.item.overlaps(x.item)) d = Math.max(d, depth.get(o.item.id)! + 1);
      }
      depth.set(x.item.id, d);
      worst = Math.max(worst, d);
    }
    return worst;
  }
}

function gauss(rng: Rng): number {
  return (rng.next() + rng.next() + rng.next() - 1.5) / 0.5;
}

function clampTilt(t: number): number {
  return Math.max(-0.35, Math.min(0.35, t));
}
