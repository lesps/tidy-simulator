import { Item, ItemData } from '../core/Item';
import { Rng } from './Rng';

/**
 * Where things can come to rest, in pile coordinates (x 0..1 across, y down in pile widths).
 * `y0..y1` is the band of ground lines: a shelf or table top is one line (y0 = y1); a rug, a seat
 * or the floor is a band, deeper into the room as y grows. An item rests with its bottom on the
 * ground, or on whatever it landed on.
 */
export interface Surface {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** Floor below this surface's front edge, by index: where things knocked off it land. */
  spill?: number;
}

/** How high a heap can climb above its ground, in pile widths (about 60 px). */
const MAX_RISE = 0.32;

interface Body {
  item: Item;
  /** Half the item's visible height. */
  h: number;
  /** The ground line it stands on (or the one under the pile it sits on). */
  ground: number;
  surface: number;
}

/** A cluster where things were dropped: most clutter gathers in a few of these. */
interface Clump {
  surface: number;
  x: number;
  ground: number;
}

export interface SettleKnobs {
  /** Above 1, things are dropped closer together. */
  density: number;
  depthCap: number;
  /** How often a new item lands on something already there, burying it, rather than beside it. */
  coverage: number;
  stackRate: number;
  stackMax: number;
}

/**
 * Builds a pile the way a room really gets messy: things are dropped in a few spots, they rest on
 * the furniture, the floor and each other, some slide off a table onto the floor below, and the
 * odd stray lands on its own. Items are placed in reverse tap order (the last tapped goes first, at
 * the bottom), so anything placed later is higher and tapped earlier, and the perfect run is never
 * blocked whatever the shapes.
 */
export class Settler {
  private bodies: Body[] = [];
  private density = 1;
  private clumps: Clump[] = [];

  constructor(
    private readonly surfaces: readonly Surface[],
    /** An item's half height, from its radius and kind. */
    private readonly halfHeight: (kind: string, r: number) => number,
  ) {}

  place(kinds: string[], order: number[], radius: (kind: string) => number, k: SettleKnobs, rng: Rng): { items: ItemData[]; stacks: number[][] } | null {
    this.bodies = [];
    this.density = k.density;
    this.clumps = this.makeClumps(Math.max(3, Math.round(order.length / 9)), rng);
    const stacks: number[][] = [];
    const open: number[][] = [];
    const reversed = [...order].reverse();
    for (let z = 0; z < reversed.length; z++) {
      const id = reversed[z]!;
      const kind = kinds[id]!;
      const r = radius(kind);
      const h = this.halfHeight(kind, r);
      // Like real clutter, a thing comes to rest low: of the spots it could land in, the lowest wins
      // (with a little chance), so heaps spread out instead of growing into towers. A stack is the
      // exception: it goes on its stack whenever it can.
      // Harder levels bury more: then a spot on top of something beats a spot beside it.
      const bury = rng.chance(k.coverage);
      let best: { b: Body; depth: number; score: number; stack?: number[] } | null = null;
      for (const c of this.candidates(r, h, open, rng)) {
        const b = this.settle(id, kind, z, r, h, c.x, c.ground, c.surface, rng);
        if (!b) continue;
        const depth = this.depthWith(b);
        const covers = this.bodies.some((o) => b.item.overlaps(o.item));
        const low = b.item.y + h - (b.ground - b.item.y - h) * 2;
        const score = c.stack ? 9 : (bury && covers ? 0.5 + k.coverage : 0) + low + rng.next() * 0.06;
        const fits = depth <= k.depthCap;
        const bestFits = best !== null && best.depth <= k.depthCap;
        if (!best || (fits && !bestFits) || (fits === bestFits && (fits ? score > best.score : depth < best.depth))) best = { b, depth, score, stack: c.stack };
      }
      if (!best) return null;
      this.bodies.push(best.b);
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

  private makeClumps(n: number, rng: Rng): Clump[] {
    const out: Clump[] = [];
    const weights = this.surfaces.map((s) => s.x1 - s.x0 + 0.12);
    const total = weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < n; i++) {
      let pick = rng.next() * total;
      let si = 0;
      for (; si < weights.length - 1; si++) {
        pick -= weights[si]!;
        if (pick <= 0) break;
      }
      const s = this.surfaces[si]!;
      out.push({ surface: si, x: s.x0 + rng.next() * (s.x1 - s.x0), ground: s.y0 + rng.next() * (s.y1 - s.y0) });
    }
    return out;
  }

  /** Spots to try, best first: on an open stack, near a clump (sometimes knocked off onto the floor), or a stray. */
  private candidates(r: number, h: number, open: number[][], rng: Rng): { x: number; ground: number; surface: number; stack?: number[] }[] {
    const out: { x: number; ground: number; surface: number; stack?: number[] }[] = [];
    const byId = new Map(this.bodies.map((b) => [b.item.id, b]));
    if (open.length > 0 && rng.chance(0.6)) {
      const stack = rng.pick(open);
      const top = byId.get(stack[stack.length - 1]!)!;
      out.push({ x: top.item.x + rng.range(-0.008, 0.008), ground: top.ground, surface: top.surface, stack });
    }
    for (let i = 0; i < 10; i++) {
      const c = rng.pick(this.clumps);
      const s = this.surfaces[c.surface]!;
      // Some of what's left on a table or shelf ends up on the floor in front of it.
      if (s.spill !== undefined && rng.chance(0.18)) {
        const f = this.surfaces[s.spill]!;
        out.push(this.clamp(c.x + rng.range(-0.08, 0.08), f.y0 + rng.next() * (f.y1 - f.y0), s.spill, r));
        continue;
      }
      const spread = (0.03 + 0.5 * h) / Math.max(0.6, this.density);
      out.push(this.clamp(c.x + gauss(rng) * spread, c.ground + gauss(rng) * spread * 0.4, c.surface, r));
    }
    for (let i = 0; i < 8; i++) {
      const si = rng.int(this.surfaces.length);
      const s = this.surfaces[si]!;
      out.push(this.clamp(s.x0 + rng.next() * (s.x1 - s.x0), s.y0 + rng.next() * (s.y1 - s.y0), si, r));
    }
    return out;
  }

  private clamp(x: number, ground: number, surface: number, r: number): { x: number; ground: number; surface: number } {
    const s = this.surfaces[surface]!;
    return { x: Math.min(Math.min(s.x1, 1 - r * 0.6), Math.max(Math.max(s.x0, r * 0.6), x)), ground: Math.min(s.y1, Math.max(s.y0, ground)), surface };
  }

  /**
   * Drops an item at x onto its ground: it rests on the highest thing below it on the same surface
   * (nestled a little, so it sits in the pile rather than on a point), else on the ground itself.
   * Returns null where it would end up behind something it isn't resting on, which would look wrong.
   */
  private settle(id: number, kind: string, z: number, r: number, h: number, x: number, ground: number, surface: number, rng: Rng): Body | null {
    const same = (b: Body) => b.surface === surface && Math.abs(b.ground - ground) < 0.05;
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
    for (const b of this.bodies) {
      if (!item.overlaps(b.item)) continue;
      const restsOn = item.y + h >= b.item.y - b.h - 1e-9;
      const inFront = body.ground >= b.ground - 1e-9;
      if (!restsOn && !inFront) return null;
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
