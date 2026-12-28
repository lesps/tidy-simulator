/** A room's furniture as places a scene can happen, seen through its camera. */
import { lensDepth, lensFrom, lensProject, type Lens } from '../Angled';
import type { AngledSet } from '../AngledStop';
import type { Host, SceneSpec } from './Scene';

export interface Piece { name: string; x: number; y: number; w: number; d: number; h: number; split: boolean; rug: boolean; hung: boolean }
/** One place a scene can happen: its middle, the edges things must stay inside, and the front edge things fall from. */
export interface Spot {
  key: string; host: Host; piece: string; surface: string;
  x: number; y: number; z: number;
  box: [number, number, number, number];
  /** Floor spots: what it's next to. */
  by?: string;
  frontY: number;
  /** The most a thing here may be tall, drawn, in room px. */
  tallest: number;
}

/** Nothing is drawn higher than this: the baskets are there. */
export const TOP = 150;
const LOW = new Set(['inside', 'shelf', 'lower', 'under']);
export const isLow = (surface: string): boolean => LOW.has(surface);
const PROPS: Record<NonNullable<SceneSpec['prop']>, string[]> = { bag: ['bag', 'bag2'], tote: ['tote'], crate: ['crate', 'crate2', 'crate3'], basket: ['basket', 'basket2', 'basket3'], box: ['box', 'box2', 'box3'] };
const MOVABLE = /^(bag|tote|crate|basket|box)\d?$/;

interface Solid { piece: string; x0: number; y0: number; x1: number; y1: number; z0: number; z1: number }
/** Whether a screen point is on a box as drawn: its top, its front or its right side. */
function inBox(sx: number, sy: number, b: Solid, S: (x: number, y: number, z: number) => [number, number]): boolean {
  const face = (q: [number, number][]) => q.every((a, i) => { const c = q[(i + 1) % 4]!; return (c[0] - a[0]) * (sy - a[1]) - (c[1] - a[1]) * (sx - a[0]) >= 0; }) || q.every((a, i) => { const c = q[(i + 1) % 4]!; return (c[0] - a[0]) * (sy - a[1]) - (c[1] - a[1]) * (sx - a[0]) <= 0; });
  return face([S(b.x0, b.y0, b.z1), S(b.x1, b.y0, b.z1), S(b.x1, b.y1, b.z1), S(b.x0, b.y1, b.z1)]) ||
    face([S(b.x0, b.y0, b.z0), S(b.x1, b.y0, b.z0), S(b.x1, b.y0, b.z1), S(b.x0, b.y0, b.z1)]) ||
    face([S(b.x1, b.y0, b.z0), S(b.x1, b.y1, b.z0), S(b.x1, b.y1, b.z1), S(b.x1, b.y0, b.z1)]);
}

export class Room {
  readonly pieces = new Map<string, Piece>();
  private readonly lens: Lens;
  constructor(readonly set: AngledSet, readonly layout: string, /** Pieces not owned yet, left out. */ without: readonly string[] = [], /** Furniture bought since the plans were drawn, and where it stands. */ more: readonly (readonly [string, number, number])[] = []) {
    this.lens = lensFrom(set.camera ?? {});
    for (const [name, at] of Object.entries(set.plans[layout]!.pieces)) if (!MOVABLE.test(name) && !without.includes(name)) this.stand(name, at.x, at.y);
    for (const [name, x, y] of more) this.stand(name, x, y);
  }

  /** World to screen, in the plan's 640-wide frame. */
  readonly toScreen = (x: number, y: number, z = 0): [number, number] => {
    const p = lensProject(this.lens, x, y, z);
    return [p.x, p.y];
  };
  /** How far from the viewer: bigger is further back. */
  depthOf(x: number, y: number): number {
    return lensDepth(this.lens, x, y);
  }
  /** How much further back a step into the room is. */
  get stepBack(): number {
    return this.lens.by / Math.hypot(this.lens.bx, this.lens.by);
  }

  stand(name: string, x: number, y: number): Piece {
    const s = this.set.set[name]!;
    const p: Piece = { name, x, y, w: s.size.w, d: s.size.d, h: s.size.h, split: s.container, rug: /^(rug|runner|carpet)$/.test(name), hung: name.startsWith('wallshelf') || !!s.hung };
    this.pieces.set(name, p);
    return p;
  }

  /** A bag, box or crate of that sort nobody has used yet. */
  spare(prop: NonNullable<SceneSpec['prop']>): string | undefined {
    return PROPS[prop].find((n) => !this.pieces.has(n));
  }

  surface(piece: string, name: string): { box: [number, number, number, number]; z: number; tallest: number } {
    const p = this.pieces.get(piece)!;
    const all = this.set.set[piece]!.surfaces;
    const [u0, u1, v0, v1, z] = all[name]!;
    const above = Object.values(all).filter((o) => o[4] > z + 1).map((o) => o[4]);
    const roof = above.length ? Math.min(...above) : name.startsWith('board') && !p.hung ? p.h : Infinity;
    return { box: [p.x + u0, p.y + v0, p.x + u1, p.y + v1], z, tallest: name === 'inside' ? Infinity : (roof - z) * this.lens.kz * 0.97 };
  }

  /** Footprints on the floor that a floor thing can't be in. */
  blocks(): [number, number, number, number][] {
    return [...this.pieces.values()].filter((p) => !p.rug && !p.hung).map((p) => [p.x, p.y, p.x + p.w, p.y + p.d]);
  }

  /** Whether a point on the floor can be seen and reached. */
  reachable(x: number, y: number, r = 0): boolean {
    const [sx, sy] = this.toScreen(x, y);
    // The lower limit wanders a little, so heaps at the front never line up along it.
    return sx > 16 + r && sx < 624 - r && sy > 215 && sy < 742 + 26 * Math.sin(sx * 0.031 + sy * 0.02) && y < 412;
  }

  /**
   * Whether a thing standing here would be mostly behind furniture: nobody should have to look for what
   * can't be seen. Each piece is one or two solid boxes; the thing is tested at three heights.
   */
  hides(x: number, y: number, z: number, tall: number, own?: string): boolean {
    let lost = 0;
    for (const f of [0.15, 0.5, 0.85]) {
      const [sx, sy] = this.toScreen(x, y, z + (tall * f) / this.lens.kz);
      if (this.solids().some((b) => (b.piece === own ? b.z0 > z : b.y1 <= y || b.x0 >= x) && inBox(sx, sy, b, this.toScreen))) lost++;
    }
    return lost >= 2;
  }

  private boxes?: { n: number; list: Solid[] };
  private solids(): Solid[] {
    if (this.boxes?.n === this.pieces.size) return this.boxes.list;
    const list: Solid[] = [];
    for (const p of this.pieces.values()) {
      if (p.rug || p.hung || /^(stool|chair)/.test(p.name)) continue;
      const add = (z0: number, z1: number) => list.push({ piece: p.name, x0: p.x, y0: p.y, x1: p.x + p.w, y1: p.y + p.d, z0, z1 });
      if (/^(table|cart)/.test(p.name)) { add(p.h - 10, p.h); add(16, 24); } else add(0, p.h);
    }
    this.boxes = { n: this.pieces.size, list };
    return list;
  }

  /** Whether enough of a board can be seen, past what stands in front and below the baskets, for anything to be kept on it. */
  private shows(piece: string, board: string): boolean {
    const { box: [x0, y0, x1, y1], z } = this.surface(piece, board);
    const y = (y0 + y1) / 2;
    const seen = [0.15, 0.3, 0.5, 0.7, 0.85].map((f) => x0 + (x1 - x0) * f).filter((x) => !this.hides(x, y, z, 28, piece) && this.toScreen(x, y, z)[1] - 28 > TOP);
    return seen.length > 1;
  }

  spots(): Spot[] {
    const out: Spot[] = [];
    const add = (host: Host, piece: string, surface: string, fx: number, fy: number) => {
      if (!this.pieces.has(piece)) return;
      const s = this.surface(piece, surface);
      const [x0, y0, x1, y1] = s.box;
      out.push({ key: `${piece}.${surface}.${fx}`, host, piece, surface, x: x0 + (x1 - x0) * fx, y: y0 + (y1 - y0) * fy, z: s.z, box: s.box, frontY: this.pieces.get(piece)!.y, tallest: s.tallest });
    };
    for (const [name] of this.pieces) {
      const has = Object.keys(this.set.set[name]!.surfaces);
      if (name === 'table') { add('table', name, 'top', 0.24, 0.5); add('table', name, 'top', 0.52, 0.62); add('table', name, 'top', 0.78, 0.42); add('lowshelf', name, 'shelf', 0.5, 0.4); }
      if (name === 'counter') { add('worktop', name, 'right_top', 0.32, 0.5); add('worktop', name, 'right_top', 0.72, 0.5); add('hob', name, 'hob', 0.5, 0.5); }
      if (name === 'cart') { add('worktop', name, 'top', 0.5, 0.5); add('shelf', name, 'lower', 0.5, 0.4); }
      if (name.startsWith('dresser')) add('shelf', name, 'worktop', 0.5, 0.5);
      for (const b of has.filter((k) => k.startsWith('board'))) if (this.shows(name, b)) add('shelf', name, b, 0.5, 0.35);
      if (has.includes('seat')) add('seat', name, 'seat', 0.5, 0.5);
      if (has.includes('perch')) add('perch', name, 'perch', 0.5, 0.5);
      if (has.includes('sill')) add('sill', name, 'sill', 0.5, 0.4);
      for (const b of has.filter((k) => k.startsWith('rack'))) add(b === 'racktop' ? 'racktop' : 'rack', name, b, 0.5, 0.4);
      if (has.includes('freezer')) { add('freezer', name, 'freezer', 0.5, 0.45); add('fridgetop', name, 'fridgetop', 0.5, 0.4); }
    }
    return out;
  }

  floorSpots(): Spot[] {
    const out: Spot[] = [];
    const add = (by: string, x: number, y: number) => {
      if (this.reachable(x, y) && !this.hides(x, y, 0, 30)) out.push({ key: `floor.${by}.${Math.round(x)}.${Math.round(y)}`, host: 'floor', piece: 'floor', surface: 'floor', x, y, z: 0, box: [-900, -900, 1600, 412], by, frontY: y, tallest: Infinity });
    };
    for (const p of this.pieces.values()) {
      const kind = p.name.replace(/\d$/, '');
      if (kind === 'table') { for (const f of [0.12, 0.45, 0.8]) add('table', p.x + p.w * f, p.y - 52); add('table', p.x + p.w + 62, p.y + 30); add('table', p.x - 66, p.y + 40); }
      if (kind === 'counter' || kind === 'dresser') for (const f of [0.25, 0.75]) add(kind, p.x + p.w * f, p.y - 44);
      if (kind === 'cart') add('counter', p.x + 60, p.y - 50);
      if (kind === 'chair' || kind === 'stool') { add('chair', p.x + 20, p.y - 48); add('chair', p.x - 58, p.y + 6); }
      if (kind === 'cattree') { add('cat', p.x + p.w * 0.35, p.y - 46); add('cat', p.x - 52, p.y + 8); add('cat', p.x + p.w + 48, p.y + 6); add('cat', p.x + p.w + 6, p.y - 74); }
      if (kind === 'letterrack') { add('rack', p.x + p.w * 0.4, p.y - 46); add('rack', p.x - 56, p.y + 10); add('rack', p.x - 50, p.y - 58); }
      if (kind === 'fridge') { add('fridge', p.x + p.w * 0.6, p.y - 70); add('fridge', p.x - 30, p.y - 84); add('fridge', p.x + p.w + 40, p.y - 40); }
      if (kind === 'rug') for (const [fx, fy] of [[0.2, 0.3], [0.55, 0.55], [0.85, 0.25]] as const) add('rug', p.x + p.w * fx, p.y + p.d * fy);
      if (kind === 'carpet') for (const [x, y] of [[p.x + 150, p.y + 310], [p.x + 240, p.y + 270], [p.x + 330, p.y + 330], [p.x + 430, p.y + 400], [p.x + 400, p.y + 300], [p.x + 190, p.y + 205], [p.x + 340, p.y + 250]] as const) add('rug', x, y);
    }
    // The way in is on the right: what was carried in was set down there.
    add('door', 520, 336); add('door', 630, 150); add('door', 560, 84); add('door', 600, 260);
    return out;
  }
}
