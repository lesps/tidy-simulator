/**
 * Puts scenes into a room one after another, in the order they happened, as a person would have: each thing
 * goes where its scene wants it, rests on whatever flat thing is already there, or is nudged to the nearest
 * spot where it fits. Nothing floats and nothing cuts through anything; what finds no room is left out.
 */
import type { Rng } from '../Rng';
import { familyOf, footOf, type Kind, type Kinds, lies } from './Kinds';
import { type Room, type Spot, TOP } from './Room';
import type { Part, Scene } from './Scene';

export interface Thing {
  kind: string; piece: string; surface: string;
  x: number; y: number; z: number; rot: number; flip: boolean;
  on?: Thing;
  /** Behind the scenes only, for checks: never shown and never saved with the room. */
  scene: string; beat: number; hand: number;
  key: number; foot: { x: number; y: number; r: number }[]; packed: boolean;
}
export interface Hand { scene: Scene; level: number; spot: Spot; mirror: boolean; /** The whole arrangement turned this far around its middle, in radians. */ turn: number; when: number;
  /** The furthest this one goes while the room's count is made up: some corners stay neat. */
  most: number;
  /** One that furniture was bought for: it stays when the count comes down. */
  keep?: boolean }

/** The most of any one kind in a room. */
const MOST = 6;
const SWAP = 0.45;
/** Later things sometimes never happened, so no scene comes out whole twice. */
const SKIP = 0.12;
/** And small things get carried off and set down somewhere else. */
const CARRIED = 0.16;
const CARRY = new Set(['red_mug', 'blue_mug', 'yellow_mug', 'glass', 'wine_glass', 'teacup', 'spoon', 'fork', 'apple', 'orange', 'pear', 'peach', 'lemon', 'plum', 'choc_chip_cookie', 'sugar_cookie', 'oatmeal_cookie', 'pink_macaron', 'red_lollipop', 'blue_lollipop', 'green_lollipop', 'whisk', 'wooden_spoon', 'spatula', 'oven_mitt', 'sponge', 'egg_cup', 'timer', 'honey_dipper', 'chocolate_cupcake', 'vanilla_cupcake', 'coloured_pencil', 'party_hat', 'tomato', 'bowl', 'salt_shaker', 'jar']);

/** Footprints may run into each other by this share: drawings are a little wider than what they stand on. */
const TOUCH = 0.86;

export class Stager {
  readonly things: Thing[] = [];
  private hands = 0;
  private readonly been: Spot[] = [];
  private rng!: Rng;
  constructor(
    readonly room: Room,
    private readonly kinds: Kinds,
    /** How many of a thing the house has, where not plenty; 0 for one that sits this room out. */
    private readonly owned: Readonly<Record<string, number>>,
    /** Above 0 where people walk and nothing may lie. */
    private readonly path: (x: number, y: number) => number = () => 0,
  ) {}

  /** Puts one scene in, by its own chance. Says how many things it added. */
  stage(h: Hand, rng: Rng): number {
    this.rng = rng;
    const n = this.hands++;
    this.been.push(h.spot);
    const named = new Map<string, Thing | null>();
    let prop: string | undefined;
    if (h.scene.spec.prop) {
      prop = this.standProp(h);
      if (!prop) return 0;
    }
    let placed = 0;
    for (const part of h.scene.at(h.level)) {
      const t = this.place(part, h, n, named, prop);
      if (part.as) named.set(part.as, t);
      if (t && t.hand === n) placed++;
    }
    return placed;
  }

  private standProp(h: Hand): string | undefined {
    const name = this.room.spare(h.scene.spec.prop!);
    if (!name) return undefined;
    const p = this.room.stand(name, 0, 0);
    this.room.pieces.delete(name);
    const taken = this.things.filter((t) => t.piece === 'floor');
    const ok = (x: number, y: number) =>
      this.room.blocks().every(([a, b, c, d]) => x + p.w < a - 5 || x > c + 5 || y + p.d < b - 5 || y > d + 5) &&
      !this.room.hides(x + p.w / 2, y + p.d / 2, 0, p.h) && this.room.reachable(x + p.w / 2, y, 24) && this.room.reachable(x + p.w, y + p.d, 4) &&
      taken.every((t) => t.foot.every((f) => { const [cx, cy] = [t.x + f.x, t.y + f.y]; const dx = Math.max(x - cx, 0, cx - x - p.w); const dy = Math.max(y - cy, 0, cy - y - p.d); return Math.hypot(dx, dy) > f.r * 0.9; }));
    const at = this.nearest(h.spot.x - p.w / 2, h.spot.y - p.d / 2 + 14, 90, ok);
    if (!at) return undefined;
    this.room.stand(name, at[0], at[1]);
    return name;
  }

  private place(part: Part & { beat: number }, h: Hand, n: number, named: Map<string, Thing | null>, prop?: string): Thing | null {
    const plain = !part.as && !part.in && !part.packed;
    if (plain && part.beat > 0 && h.spot.host !== 'shelf' && this.rng.chance(SKIP)) return null;
    const drawn = part.or && this.rng.chance(0.6) ? this.rng.pick(part.or) : part.kind;
    // What sits this room out gives way to what else it could have been.
    const named_ = this.owned[drawn] === 0 ? [part.kind, ...(part.or ?? [])].find((k) => this.owned[k] !== 0) ?? drawn : drawn;
    const family = familyOf.get(named_);
    const kind = this.kinds.of(family && h.spot.host !== 'shelf' && this.rng.chance(SWAP) ? this.rng.pick(family) : named_);
    if (this.things.filter((t) => t.kind === kind.id).length >= (this.owned[kind.id] ?? MOST)) return null;
    const m = h.mirror ? -1 : 1;
    const rot = (part.rot ?? 0) * m + (lies(kind) && !kind.look ? (this.rng.next() - 0.5) * 24 : 0);
    const base = { kind: kind.id, rot, flip: h.mirror !== !!part.flip, scene: h.scene.id, beat: part.beat, hand: n, packed: !!part.packed };
    const foot = footOf(kind, rot);
    if (part.in) {
      // In or on its own scene's thing: exactly there.
      const host = named.get(part.in);
      if (!host) return null;
      const src = h.scene.at(h.level).find((q) => q.as === part.in)!;
      return this.add({ ...base, piece: host.piece, surface: host.surface, x: host.x + (part.u - src.u) * m, y: host.y + (part.v - src.v), z: host.z + (part.up ?? 0), on: host, key: 0, foot });
    }
    if (part.packed) {
      const s = this.room.surface(prop!, 'inside');
      const [x0, y0, x1, y1] = s.box;
      return this.add({ ...base, piece: prop!, surface: 'inside', x: Math.min(x1 - 4, Math.max(x0 + 4, (x0 + x1) / 2 + part.u * m)), y: Math.min(y1, Math.max(y0, (y0 + y1) / 2 + part.v)), z: s.z + (part.up ?? 0), key: 0, foot });
    }
    if (plain && part.beat > 0 && CARRY.has(kind.id) && this.rng.chance(CARRIED)) {
      const to = this.been.filter((q) => q !== h.spot && q.host !== 'shelf' && q.host !== 'lowshelf' && q.host !== 'hob');
      if (to.length) {
        const q = this.rng.pick(to);
        const a = this.rng.next() * Math.PI * 2;
        return this.settle(kind, foot, base, q, q.x + Math.cos(a) * 34, q.y + Math.sin(a) * 26, 40);
      }
    }
    if (part.fell) return this.settle(kind, foot, base, { piece: 'floor', surface: 'floor', z: 0, box: [-900, -900, 1600, 412], tallest: Infinity }, h.spot.x + part.u * m, h.spot.frontY - 8 - part.v, 34);
    const [u, v] = [part.u * m * Math.cos(h.turn) - part.v * Math.sin(h.turn), part.u * m * Math.sin(h.turn) + part.v * Math.cos(h.turn)];
    if (h.spot.host === 'floor') {
      const at = prop ? this.room.pieces.get(prop)! : undefined;
      const [cx, cy] = at ? [at.x + at.w / 2, at.y + 14] : [h.spot.x, h.spot.y];
      return this.settle(kind, foot, base, h.spot, cx + u, cy + v, 44, part.shares);
    }
    if (kind.h > h.spot.tallest) return null;
    return this.settle(kind, foot, base, h.spot, h.spot.x + u, h.spot.y + v, h.spot.host === 'table' ? 30 : 22, part.shares);
  }

  private settle(kind: Kind, foot: Thing['foot'], base: Omit<Thing, 'piece' | 'surface' | 'x' | 'y' | 'z' | 'key' | 'foot'>, s: Pick<Spot, 'piece' | 'surface' | 'z' | 'box' | 'tallest'>, x: number, y: number, far: number, shares?: boolean): Thing | null {
    const near = this.things.filter((t) => t.piece === s.piece && t.surface === s.surface);
    if (shares) {
      const same = near.find((t) => t.kind === kind.id && t.hand !== base.hand && !t.on && Math.hypot(t.x - x, t.y - y) < 60 && !near.some((o) => o.on === t));
      if (same) return same;
    }
    const [x0, y0, x1, y1] = s.box;
    const floor = s.piece === 'floor';
    const shallow = y1 - y0 < 26;
    const reach = foot.length > 1 ? 6 : foot[0]!.r * (lies(kind) ? 0.8 : 0.75);
    const blocks = floor ? this.room.blocks() : [];
    let rest: Thing | undefined;
    const fits = (px: number, py: number): boolean => {
      rest = undefined;
      if (floor) {
        if (!this.room.reachable(px, py, reach * 0.5)) return false;
        for (const f of foot) for (const [a, b, c, d] of blocks) if (px + f.x > a - f.r * 0.8 && px + f.x < c + f.r * 0.8 && py + f.y > b - f.r * 0.8 && py + f.y < d + f.r * 0.8) return false;
        if (this.path(px, py) > 0) return false;
        if (this.room.hides(px, py, 0, kind.h)) return false;
      } else {
        if (s.surface === 'shelf' && this.room.hides(px, py, s.z, kind.h, s.piece)) return false;
        if (px < x0 + reach || px > x1 - reach) return false;
        if (!shallow && (py < y0 + reach || py > y1 - reach)) return false;
        if (shallow && (py < y0 || py > y1)) return false;
        for (const f of foot) if (px + f.x < x0 || px + f.x > x1 || (!shallow && (py + f.y < y0 + 3 || py + f.y > y1))) return false;
      }
      let up = -1;
      for (const o of near) {
        let hit = false;
        for (const a of foot) for (const b of o.foot) if (Math.hypot(px + a.x - o.x - b.x, py + a.y - o.y - b.y) < (a.r + b.r) * TOUCH) hit = true;
        if (!hit) continue;
        const ok = this.kinds.of(o.kind);
        // On something flat, if it's really on it; a cloth takes a thing half on it.
        const over = Math.min(...o.foot.map((b) => Math.hypot(px - o.x - b.x, py - o.y - b.y) - b.r));
        const holds = ok.bears !== undefined && !near.some((q) => q.on === o && q.hand === o.hand && this.touches(foot, px, py, q)) && (over < 0 || (ok.soft && lies(kind)) || ok.soft && over < 4) && (o.on === undefined || this.kinds.of(o.on.kind).soft);
        const thin = kind.pose === 'long' && (ok.pose === 'long' ? false : ok.bears !== undefined);
        if (!holds && !thin) return false;
        if (o.z + (ok.bears ?? 0) > up) { up = o.z + (ok.bears ?? 0); rest = o; }
      }
      return true;
    };
    const at = this.nearest(x, shallow ? Math.min(y1, Math.max(y0, y)) : y, far, fits);
    if (!at) return null;
    fits(at[0], at[1]);
    return this.add({ ...base, piece: s.piece, surface: s.surface, x: at[0], y: at[1], z: rest ? rest.z + this.kinds.of(rest.kind).bears! : s.z, on: rest, key: 0, foot });
  }

  private touches(foot: Thing['foot'], x: number, y: number, o: Thing): boolean {
    return foot.some((a) => o.foot.some((b) => Math.hypot(x + a.x - o.x - b.x, y + a.y - o.y - b.y) < (a.r + b.r) * TOUCH));
  }

  /** The nearest spot to where it's wanted that will do, looking outward from a little off it. */
  private nearest(x: number, y: number, far: number, ok: (x: number, y: number) => boolean): [number, number] | null {
    const [jx, jy] = [(this.rng.next() - 0.5) * 9, (this.rng.next() - 0.5) * 7];
    const turn = this.rng.next() * Math.PI * 2;
    if (ok(x + jx, y + jy)) return [x + jx, y + jy];
    for (let r = 4; r <= far; r += 4) {
      const n = Math.max(6, Math.round(r / 1.6));
      for (let i = 0; i < n; i++) {
        const a = turn + (i * Math.PI * 2) / n;
        const [px, py] = [x + jx + Math.cos(a) * r, y + jy + Math.sin(a) * r];
        if (ok(px, py)) return [px, py];
      }
    }
    return null;
  }

  /** Null when it would be drawn off the room's edge or up behind the baskets. */
  private add(t: Thing): Thing | null {
    const k = this.kinds.of(t.kind);
    const [sx, sy] = this.room.toScreen(t.x, t.y, t.z);
    if (sx - k.w / 2 < 4 || sx + k.w / 2 > 636 || sy - k.h < TOP) return null;
    const own = -this.room.depthOf(t.x, t.y) - (lies(k) ? this.room.stepBack * Math.max(...t.foot.map((f) => f.r + Math.abs(f.y))) * 0.9 : 0);
    t.key = t.on ? Math.max(own, t.on.key + 0.01) : own;
    this.things.push(t);
    return t;
  }
}
