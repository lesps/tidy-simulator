import { Item, ItemData } from '../core/Item';
import { Pose, RoomIntent } from '../data/intent';
import { Composition, compose, fits as suits, kept } from './Compose';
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
  /** What it's for, from its furniture's shape (`top`, `shelf`, `seat`, `small`, `rug`) or `floor`. */
  purpose?: string;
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
/** Built from scenes, a room keeps open floor between its groups, and the floor holds little. */
const SCENE_BARE = 0.8;
/** What can hold something else on top: a plate, a board, a towel. Nothing stands on a mug. */
const HOLDS: ReadonlySet<Pose> = new Set(['flat', 'disc']);
const UPRIGHT: ReadonlySet<Pose> = new Set(['stand', 'round']);
/** How far inside a worktop's back edge a thing stands, in pile widths. */
export const EDGE = 0.03;
/** Built with intent, two upright things on the same line stand at least this far apart, as a share of their radii. */
export const SIDE_BY_SIDE = 0.6;
/** How far above the back of its patch of floor a thing on the floor may show, in pile widths. */
const FLOOR_REACH = 0.08;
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
    /** How the room's things are put down on purpose: poses and scenes. Without it, clutter is scattered. */
    private readonly intent?: RoomIntent,
    private readonly sizeOf: (kind: string) => string = () => 'M',
  ) {
    // The room's side walls: a screen's width, or further right in a room that scrolls.
    this.right = Math.max(1.07, ...surfaces.map((s) => s.x1 + 0.02));
  }

  private readonly right: number;
  /** How much of the room the last settled pile left bare, for checking. */
  lastBare = 0;
  /** The kind that found nowhere to go when the last pile failed to settle, if that's why. */
  stuck: string | null = null;
  /** This stop's scenes and whose things are in each, when built with intent. */
  private plan: Composition | null = null;
  /** What's been put down in each scene so far. */
  private sceneBodies: Body[][] = [];
  /** How many more upright things may lie tipped over this stop: a few, on purpose. */
  private tipsLeft = 0;

  private poseOf(kind: string): Pose {
    return this.intent?.pose[kind] ?? 'stand';
  }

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
    this.stuck = null;
    this.plan = this.intent ? compose(kinds, this.surfaces, this.sizeOf, this.intent, rng.fork('compose')) : null;
    this.sceneBodies = this.plan ? this.plan.scenes.map(() => []) : [];
    this.tipsLeft = Math.max(1, Math.round(kinds.length / 40));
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
      const plan = this.plan;
      const pose = this.poseOf(kind);
      const scene = plan ? plan.sceneOf[id]! : -1;
      // A few tall things lie tipped over on the floor, on purpose: mostly ones left lying about.
      const tip = !!plan && this.tipsLeft > 0 && pose === 'stand' && this.aspect(kind) > 1.15 && rng.chance(scene < 0 ? 0.5 : 0.04);
      const first = plan ? this.intentCandidates(id, kind, base, due, open, tip, k.coverage, rng) : this.candidates(base, due, open, bury, rng);
      const most = Math.max(...due);
      const proper = (si: number) => !plan || suits(pose, this.sizeOf(kind), this.surfaces[si]!.purpose ?? 'floor', kept(this.intent!, kind, this.surfaces[si]!));
      const rescue = () => {
        const where = this.surfaces.map((_, si) => si).filter(proper);
        const each = plan ? Math.max(8, Math.ceil(160 / Math.max(1, where.length))) : 3;
        const spots = where.flatMap((si) => Array.from({ length: each }, () => this.anywhere(si, base, most > 0 ? Math.max(-1, due[si]! / most) : 0, rng)));
        if (!plan) return spots;
        // Built with intent, the front of each proper surface and the top of each plate or board come
        // first: nothing is ever behind the front, and a plate holds more.
        const front = where.flatMap((si) => {
          const s = this.surfaces[si]!;
          return Array.from({ length: 10 }, (_, j) => this.clamp(s.x0 + ((j + rng.next()) / 10) * (s.x1 - s.x0), s.y1 - rng.next() * 0.02, si, base, 0));
        });
        const onBases = this.bodies
          .filter((b) => HOLDS.has(this.poseOf(b.item.kind)) && b.level === 0 && proper(b.surface) && !HOLDS.has(pose))
          .map((b) => this.clamp(b.item.x + gauss(rng) * b.item.r * 0.3, b.ground, b.surface, base, 0));
        return [...onBases, ...front, ...spots];
      };
      for (let round = 0; round < 2 && !best; round++)
      for (const c of round === 0 ? first : rescue()) {
        if (plan && !proper(c.surface)) continue;
        const r = base * this.scaleAt(c.surface, c.ground);
        const b = this.settle(id, kind, z, r, c.x, c.ground, c.surface, rng, c.stack ? Math.min(k.stackMax, STACK_CAP) : 0, tip);
        if (!b) continue;
        // On the floor or a mat, nothing stands on its own: each thing is set down beside the rest of its group.
        if (plan && scene >= 0 && this.alone(scene, b)) continue;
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
        const score = plan
          ? this.sceneScore(b, scene, c.due, hides, k.coverage, rng)
          : this.cover
          ? this.cover.gain(b.item.x, b.item.y, b.item.r) * COVER_GAIN + c.due * 0.6 + hides * COVER_HIDE + (c.stack ? 0.4 : 0) + rng.next() * 0.05
          : c.stack
            ? 9
            : c.due * 1.4 + room * 0.8 - rise * 4 + hides + rng.next() * 0.05;
        const fits = depth <= k.depthCap;
        const bestFits = best !== null && best.depth <= k.depthCap;
        if (!best || (fits && !bestFits) || (fits === bestFits && (fits ? score > best.score : depth < best.depth))) best = { b, depth, score, stack: c.stack, lies };
      }
      if (!best) {
        this.stuck = kind;
        return null;
      }
      this.bodies.push(best.b);
      this.underOf.set(best.b.item.id, best.lies);
      for (const o of best.lies) this.covered.add(o.item.id);
      this.worst = best.depth;
      this.cover?.mark(best.b.item.x, best.b.item.y, best.b.item.r);
      this.counts[best.b.surface]!++;
      if (plan && scene >= 0) this.sceneBodies[scene]!.push(best.b);
      if (plan && Math.abs(best.b.item.tilt ?? 0) > 0.8 && pose === 'stand') this.tipsLeft--;
      if (best.stack) {
        best.stack.push(id);
        if (best.stack.length >= Math.min(k.stackMax, STACK_CAP)) open.splice(open.indexOf(best.stack), 1);
      } else if ((!plan || HOLDS.has(pose)) && rng.chance(k.stackRate)) {
        const s = [id];
        stacks.push(s);
        open.push(s);
      }
    }
    // A crowded room may bury one item a layer deeper than asked; the grader still judges the result.
    if (this.worst > k.depthCap + (this.plan ? 3 : 1)) return null;
    // Built with intent, a thing left on its own on the floor, its group never filled in around it, is tried again.
    if (this.plan) {
      const low = this.bodies.filter((b) => ['floor', 'rug'].includes(this.surfaces[b.surface]!.purpose ?? ''));
      if (low.some((b) => !low.some((o) => o !== b && Math.hypot(o.item.x - b.item.x, o.ground - b.ground) < (o.item.r + b.item.r) * 1.6))) return null;
    }
    // Seen from above, a room left patchy (things heaped in a few places) is tried again.
    this.lastBare = this.cover?.bareShare() ?? 0;
    if (this.lastBare > (this.plan ? SCENE_BARE : MAX_BARE)) return null;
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
  private nearestSurface(x: number, ground: number, from: number, purpose?: string): number {
    const i = this.surfaces.findIndex((s) => (s.scatter ?? 0) > 0 && (!purpose || s.purpose === purpose) && x >= s.x0 && x <= s.x1 && ground >= s.y0 && ground <= s.y1);
    return i >= 0 ? i : from;
  }

  private anywhere(si: number, base: number, due: number, rng: Rng): Spot {
    const s = this.surfaces[si]!;
    return this.clamp(s.x0 + rng.next() * (s.x1 - s.x0), s.y0 + rng.next() * (s.y1 - s.y0), si, base, due);
  }

  private clamp(x: number, ground: number, surface: number, r: number, due: number): Spot {
    const s = this.surfaces[surface]!;
    // Keep the whole thing on its surface, not hanging past the edge, where the surface is wide enough.
    // Built with intent, things on furniture sit wholly on it.
    const raised = this.plan && s.purpose !== 'floor' && s.purpose !== 'rug';
    // A mat's things lie wholly on it too.
    const onMat = this.plan && s.purpose === 'rug';
    const inset = Math.min(r * (raised ? 0.6 : onMat ? 0.85 : 0.35), (s.x1 - s.x0) / 2);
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
  private settle(id: number, kind: string, z: number, r: number, x: number, ground: number, surface: number, rng: Rng, stackCap: number, wantTip = false): Body | null {
    const same = (b: Body) => b.surface === surface && Math.abs(b.ground - ground) < 0.03;
    const overhead = (this.surfaces[surface]!.scatter ?? 0) > 0;
    const upright = this.halfHeight(kind, r);
    const pose = this.poseOf(kind);
    let lift = 0;
    let support: Body | null = null;
    for (const b of this.bodies) {
      if (!same(b)) continue;
      const reach = (b.item.r + r) * (stackCap > 0 ? 0.62 : 0.75);
      const dx = Math.abs(b.item.x - x);
      // Built with intent, only a plate, a board or a towel holds something; nothing goes into a mug's place.
      if (this.plan && dx < (b.item.r + r) * SIDE_BY_SIDE && !this.canRestOn(pose, b)) return null;
      if (stackCap > 0 ? b.level >= stackCap - 1 : b.level > 0) continue;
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
    const floorish = ['floor', 'rug'].includes(this.surfaces[surface]!.purpose ?? '');
    const tip = this.plan ? wantTip && !support && floorish : !support && rng.chance(this.tipChance(kind));
    const posed = this.plan && !tip ? this.poseTilt(pose, support !== null, this.sizeOf(kind) !== 'S', rng) : null;
    const h = tip || (posed !== null && Math.abs(posed) > 0.8) ? r * TIPPED_HALF : upright;
    if (lift > MAX_RISE) return null;
    const y = (support ? support.ground : ground) - lift - h;
    if (y - h < -0.02) return null;
    // Built with intent, things on a worktop, a seat or a stool stand inside its back edge, not on it as if against the wall.
    const sf = this.surfaces[surface]!;
    if (this.plan && !floorish && sf.purpose !== 'shelf' && y + h < sf.y0 + EDGE) return null;
    // On the floor, nothing reaches far up its patch's back edge, half behind the furniture there.
    if (this.plan && floorish && y - h < sf.y0 - (sf.purpose === 'rug' ? 0.01 : FLOOR_REACH)) return null;
    const item = new Item(id, kind, x, y, z, r);
    if (tip) item.tilt = (rng.chance(0.5) ? 1 : -1) * (this.plan ? rng.range(1.42, 1.72) : rng.range(1.15, 1.45));
    else if (posed !== null) item.tilt = posed;
    // Leaning against what it rests on, it tips away from that one's middle; on flat ground, barely at all.
    else {
      const scatter = this.surfaces[surface]!.scatter ?? 0;
      item.tilt = support ? clampTilt(((x - support.item.x) / (support.item.r + r)) * 0.9, scatter) : clampTilt(gauss(rng) * Math.max(0.06, scatter), scatter);
    }
    const body: Body = { item, h, level: support ? support.level + 1 : 0, ground: support ? support.ground : ground, surface };
    // Resting on something can move it onto another line; check its neighbours there too.
    if (this.plan && support)
      for (const b of this.bodies)
        if (b !== support && b.surface === surface && Math.abs(b.ground - body.ground) < 0.03 && Math.abs(b.item.x - x) < (b.item.r + r) * SIDE_BY_SIDE && !this.canRestOn(pose, b)) return null;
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
   * Whether a thing on the floor or a mat would stand apart from its group: a group belonging up on
   * the furniture, or too far from the rest of a floor group or from where that group was set down.
   */
  private alone(scene: number, b: Body): boolean {
    const floorish = (si: number) => ['floor', 'rug'].includes(this.surfaces[si]!.purpose ?? '');
    if (!floorish(b.surface)) return false;
    const sc = this.plan!.scenes[scene]!;
    if (!floorish(sc.surface)) return true;
    const mates = this.sceneBodies[scene]!;
    if (!mates.length) return Math.hypot(b.item.x - sc.x, b.ground - sc.ground) > 0.15;
    return !mates.some((o) => Math.hypot(o.item.x - b.item.x, o.ground - b.ground) < (o.item.r + b.item.r) * 1.5);
  }

  /**
   * Built with intent, what may rest on what: anything on a plate, a board or a towel, and fruit
   * heaped on fruit. Nothing stands on a mug, and nothing lies on something tipped over.
   */
  private canRestOn(pose: Pose, b: Body): boolean {
    const under = this.poseOf(b.item.kind);
    if (Math.abs(b.item.tilt ?? 0) > 0.8 && under === 'stand') return false;
    return HOLDS.has(under) || (pose === 'round' && under === 'round');
  }



  /** How a thing lies in its natural pose: upright things stand straight, flat ones turn, cutlery points any way. */
  private poseTilt(pose: Pose, resting: boolean, big: boolean, rng: Rng): number {
    const g = (sd: number, most: number) => Math.max(-most, Math.min(most, gauss(rng) * sd));
    switch (pose) {
      case 'stand':
        return resting ? g(0.025, 0.06) : g(0.02, 0.05);
      case 'round':
        return g(0.15, 0.4);
      case 'disc':
        return g(0.12, 0.35);
      case 'flat':
        // Cutters and cookies turn any way; a board or a towel is drawn a little from the side, so barely.
        return big ? g(0.15, 0.3) : rng.range(-0.6, 0.6);
      case 'long':
        // Cutlery, tools and lollipops lie down: drawn upright, they're turned onto their side.
        return (rng.chance(0.5) ? 1 : -1) * (Math.PI / 2 + g(0.15, 0.35));
    }
  }

  /**
   * Spots to try for a thing in a scene: the scene's middle for its first thing; then on one of its
   * plates or boards, or beside something already in it, in a row along a shelf. Things left lying
   * about go on the floor, now and then near a scene as if dropped from it.
   */
  private intentCandidates(id: number, kind: string, base: number, due: number[], open: number[][], tip: boolean, coverage: number, rng: Rng): Spot[] {
    const plan = this.plan!;
    const out: Spot[] = [];
    const most = Math.max(...due);
    const dueOf = (i: number) => (most > 0 ? Math.max(-1, due[i]! / most) : 0);
    const pose = this.poseOf(kind);
    const purpose = (i: number) => this.surfaces[i]!.purpose ?? 'floor';
    // A floor group spreads across the floor's pieces but not onto the rug, and a rug's group stays on its rug.
    const at = (x: number, ground: number, from: number) => {
      const si = purpose(from) === 'floor' ? this.nearestSurface(x, ground, from, 'floor') : from;
      return this.clamp(x, ground, si, base, dueOf(si));
    };
    if (open.length > 0 && HOLDS.has(pose) && rng.chance(0.5)) {
      const byId = new Map(this.bodies.map((b) => [b.item.id, b]));
      const stack = rng.pick(open);
      const top = byId.get(stack[stack.length - 1]!)!;
      if (HOLDS.has(this.poseOf(top.item.kind)) && plan.sceneOf[top.item.id] === plan.sceneOf[id])
        out.push({ x: top.item.x + rng.range(-1, 1) * top.item.r * 0.25, ground: top.ground, surface: top.surface, stack, due: dueOf(top.surface) });
    }
    const si = plan.sceneOf[id]!;
    if (si < 0 || tip) {
      const floors = this.surfaces.map((_, i) => i).filter((i) => purpose(i) === 'floor' || purpose(i) === 'rug');
      const pool = floors.length ? floors : this.surfaces.map((_, i) => i);
      for (let i = 0; i < 6; i++) {
        const s = rng.pick(pool);
        out.push(this.anywhere(s, base, dueOf(s), rng));
      }
      for (let i = 0; i < 4 && plan.scenes.length; i++) {
        const sc = plan.scenes[rng.int(plan.scenes.length)]!;
        const a = rng.next() * Math.PI * 2;
        const d = rng.range(0.1, 0.2);
        out.push(at(sc.x + Math.cos(a) * d, sc.ground + Math.abs(Math.sin(a)) * d, sc.surface));
      }
      return out;
    }
    const sc = plan.scenes[si]!;
    const placed = this.sceneBodies[si]!;
    if (!placed.length) {
      for (let i = 0; i < 6; i++) out.push(at(sc.x + gauss(rng) * 0.02, sc.ground + (sc.row ? 0 : gauss(rng) * 0.015), sc.surface));
      return out;
    }
    const bases = placed.filter((b) => HOLDS.has(this.poseOf(b.item.kind)) && b.level === 0 && b.item.r >= base * 0.5);
    // Another of the same thing goes beside it on the same line, so the two read as a set.
    for (const twin of this.bodies.filter((b) => b.item.kind === kind)) {
      const d = (twin.item.r + base) * rng.range(0.95, 1.1);
      for (const side of [-1, 1]) out.push(this.clamp(twin.item.x + side * d, twin.ground, twin.surface, base, dueOf(twin.surface)));
    }
    for (let i = 0; i < 20; i++) {
      if (!sc.row && bases.length && pose !== 'long' && (UPRIGHT.has(pose) || base < bases[0]!.item.r) && rng.chance(0.65)) {
        // On a plate, a board or a towel.
        const b = rng.pick(bases);
        out.push(this.clamp(b.item.x + gauss(rng) * b.item.r * 0.3, b.ground, b.surface, base, dueOf(b.surface)));
        continue;
      }
      const m = sc.anchor !== undefined && rng.chance(0.3) ? (placed.find((b) => b.item.id === sc.anchor) ?? rng.pick(placed)) : rng.pick(placed);
      if (sc.row) {
        const s = this.surfaces[m.surface]!;
        // A shelf has a back row and a front row: things in front partly hide the ones behind.
        if (purpose(m.surface) === 'shelf' && s.y1 - s.y0 > 0.035 && rng.chance(0.35)) {
          const other = Math.abs(m.ground - s.y1) < 0.01 ? s.y0 : s.y1;
          out.push(this.clamp(m.item.x + (rng.next() - 0.5) * (m.item.r + base), other, m.surface, base, dueOf(m.surface)));
          continue;
        }
        // Side by side in a row, just apart, so a row doesn't become one long chain of things over things.
        const d = (m.item.r + base) * rng.range(1.0, 1.15);
        out.push(at(m.item.x + (rng.chance(0.5) ? d : -d), m.ground, m.surface));
        continue;
      }
      // Mostly beside or in front: what goes down later is drawn later, so it can't tuck in behind.
      const a = rng.range(-0.2, 1.2) * Math.PI;
      // The harder the stop, the closer things crowd in, each partly over its neighbour.
      const d = (m.item.r + base) * rng.range(0.45, 1.15 - 0.45 * coverage);
      out.push(at(m.item.x + Math.cos(a) * d, m.ground + Math.sin(a) * d * 0.7, m.surface));
    }
    // When its own scene is full, it can join another scene it belongs in, beside what's there.
    const themes = this.intent?.themes[kind] ?? [];
    const kin = plan.scenes.map((c, j) => ({ c, j })).filter(({ c, j }) => j !== si && themes.includes(c.theme) && this.sceneBodies[j]!.length > 0);
    for (let i = 0; i < 6 && kin.length; i++) {
      const { c, j } = rng.pick(kin);
      const m = rng.pick(this.sceneBodies[j]!);
      const d = (m.item.r + base) * rng.range(1.0, 1.15);
      if (c.row) out.push(at(m.item.x + (rng.chance(0.5) ? d : -d), m.ground, m.surface));
      else {
        const a = rng.range(-0.2, 1.2) * Math.PI;
        out.push(at(m.item.x + Math.cos(a) * d, m.ground + Math.sin(a) * d * 0.7, m.surface));
      }
    }
    return out;
  }

  /** Close to the middle of its scene, on something where it can be, and hiding what the stop asks for. */
  private sceneScore(b: Body, scene: number, due: number, hides: number, coverage: number, rng: Rng): number {
    const gain = this.cover ? this.cover.gain(b.item.x, b.item.y, b.item.r) : 0;
    if (scene < 0) return gain * COVER_GAIN + hides * COVER_HIDE + due * 0.4 + rng.next() * 0.05;
    const sc = this.plan!.scenes[scene]!;
    const placed = this.sceneBodies[scene]!;
    const cx = placed.length ? placed.reduce((a, o) => a + o.item.x, 0) / placed.length : sc.x;
    const cg = placed.length ? placed.reduce((a, o) => a + o.ground, 0) / placed.length : sc.ground;
    const dist = Math.hypot(b.item.x - cx, (b.ground - cg) * 1.3);
    // The same thing again close by reads as a set only in a row or a stack; otherwise it's kept apart.
    const twins = sc.row ? 0 : this.bodies.filter((o) => o.item.kind === b.item.kind && Math.abs(o.ground - b.ground) > 0.03 && Math.hypot(o.item.x - b.item.x, o.item.y - b.item.y) < (o.item.r + b.item.r) * 1.3).length;
    return -twins * 5 - dist * (3 + 4 * coverage) + gain * (1.2 - coverage) + hides * COVER_HIDE * (0.5 + coverage) + (b.level > 0 ? 0.3 + coverage : 0) + rng.next() * 0.1;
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
