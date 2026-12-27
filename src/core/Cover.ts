import SHAPES32 from '../data/shapes32.json';
import type { Item } from './Item';
import type { FurnitureData } from './Level';
import { furnitureTop } from './Occlusion';
import type { Placed, ShapeData } from './Shapes';

/**
 * Covered is what the eye sees (from 0.38): a thing is covered when the things drawn over it, on any
 * surface, together hide COVER_LIMIT of its picture or more. What is on it is each of those that hides
 * ON_LIMIT or more, and only those count toward the limit, so a covered thing always has something to
 * clear. Furniture never counts. Outlines are COVER_GRID cells a side.
 */
export const COVER_LIMIT = 0.1;
export const ON_LIMIT = 0.03;
export const COVER_GRID = 32;

const WORDS = (COVER_GRID * COVER_GRID) / 32;

interface Outline {
  d: ShapeData;
  filled: Uint8Array;
  /** Indices of drawn cells. */
  cells: Int32Array;
}

const table = SHAPES32 as Record<string, ShapeData>;
const cache = new Map<string, Outline | null>();

function outlineOf(kind: string): Outline | null {
  let o = cache.get(kind);
  if (o !== undefined) return o;
  const d = table[kind];
  if (!d) o = null;
  else {
    const filled = new Uint8Array(COVER_GRID * COVER_GRID);
    const cells: number[] = [];
    const hex = COVER_GRID / 4;
    for (let j = 0; j < COVER_GRID; j++) {
      const bits = parseInt(d.rows.slice(j * hex, (j + 1) * hex), 16);
      for (let i = 0; i < COVER_GRID; i++) if (Math.floor(bits / 2 ** i) % 2) (filled[j * COVER_GRID + i] = 1), cells.push(j * COVER_GRID + i);
    }
    o = cells.length ? { d, filled, cells: Int32Array.from(cells) } : null;
  }
  cache.set(kind, o);
  return o;
}

/**
 * A thing as the board draws it. The board sizes every picture by its kind's footprint, so a thing drawn
 * as another picture (`look`, a turned drawing) shows at its kind's scale: its outline, measured in the
 * look's own radii, is scaled to match.
 */
function drawnAs(it: Item): Item {
  if (!it.look || it.look === it.kind) return it;
  const own = table[it.look]?.foot;
  const kind = table[it.kind]?.foot;
  if (!own || !kind) return it;
  const c = it.clone();
  (c as { r: number }).r = (it.r * own) / kind;
  return c;
}

/** A cell's middle of `a`, on screen. */
function toScreen(a: Placed, o: Outline, cell: number): [number, number] {
  const i = cell % COVER_GRID;
  const j = (cell - i) / COVER_GRID;
  const u = (o.d.x0 + (i + 0.5) * o.d.cw) * (a.flip ? -1 : 1) * a.r;
  const v = (o.d.y0 + (j + 0.5) * o.d.ch) * a.r;
  const c = Math.cos(a.tilt ?? 0);
  const s = Math.sin(a.tilt ?? 0);
  return [a.x + u * c - v * s, a.y + (u * s + v * c) * (a.squash ?? 1)];
}

/** How far a picture reaches from its middle, in screen px. */
function reach(a: Placed, o: Outline): number {
  const d = o.d;
  const corners = [
    [d.x0, d.y0],
    [d.x0 + COVER_GRID * d.cw, d.y0],
    [d.x0, d.y0 + COVER_GRID * d.ch],
    [d.x0 + COVER_GRID * d.cw, d.y0 + COVER_GRID * d.ch],
  ];
  return Math.max(...corners.map(([u, v]) => Math.hypot(u!, v!))) * a.r * Math.max(1, a.squash ?? 1);
}

/** What one thing drawn over another hides of it: the cells, as bits, and their share. */
export interface Hide {
  by: number;
  bits: Uint32Array;
  share: number;
}

/**
 * Who hides what of whom, worked out once, since things never move. For each thing, the things that
 * may be drawn over it (higher z when the level began, kept both ways since a thing put back from the
 * tray goes on top) with the cells of its picture each hides.
 */
export class CoverTable {
  /** For each thing: its drawn cells' count, and what each other thing would hide of it if drawn over it. */
  private constructor(readonly of: Map<number, { n: number; hides: Hide[] }>) {
    for (const [t, e] of of) for (const h of e.hides) if (h.share >= ON_LIMIT) (this.hidden.get(h.by) ?? this.hidden.set(h.by, []).get(h.by)!).push(t);
  }

  /** For each thing, the things it hides ON_LIMIT or more of. */
  private readonly hidden = new Map<number, number[]>();

  /** The things `id` hides enough of to be on them, were it drawn over them. */
  hidesSome(id: number): readonly number[] {
    return this.hidden.get(id) ?? [];
  }

  /**
   * Only what shows counts: a cell of a thing hidden by another counts only where no furniture is drawn
   * over that other there, so a cover tucked behind a piece covers nothing behind the piece.
   */
  static build(items: readonly Item[], furniture: readonly FurnitureData[] = []): CoverTable {
    // Building a stop measures the same room several times (planning, replaying, grading): once is enough.
    const key = items.map((it) => `${it.id},${it.look ?? it.kind},${it.x},${it.y},${it.z},${it.r},${it.tilt ?? 0},${it.flip ? 1 : 0},${it.squash ?? 1}`).join(';') + '|' + furniture.map((f) => `${f.x},${f.y},${(f.layers ?? []).map((l) => `${l.sprite ?? ''}:${l.z}:${l.under ? 1 : 0}`).join(',')}`).join(';');
    const had = recent.get(key);
    if (had) return had;
    const made = CoverTable.measure(items, furniture);
    recent.set(key, made);
    if (recent.size > RECENT) recent.delete(recent.keys().next().value!);
    return made;
  }

  private static measure(items: readonly Item[], furniture: readonly FurnitureData[]): CoverTable {
    const layered = furniture.some((f) => f.layers?.length);
    const out = new Map<number, { n: number; hides: Hide[] }>();
    const placed = items.map((it) => ({ it: drawnAs(it), o: outlineOf(it.look ?? it.kind) }));
    const far = placed.map(({ it, o }) => (o ? reach(it, o) : it.r));
    for (let t = 0; t < placed.length; t++) {
      const { it: T, o: oT } = placed[t]!;
      const entry = { n: oT ? oT.cells.length : 0, hides: [] as Hide[] };
      out.set(T.id, entry);
      if (!oT) continue;
      const pts = Array.from(oT.cells, (c) => toScreen(T, oT, c));
      // Room px of the pile frame: PILE_X + x * PILE_W, as the board draws it.
      // What furniture is drawn over each cell, found the first time a cover reaches it.
      const top = layered ? new Float64Array(pts.length).fill(NaN) : null;
      const topAt = (p: number) => {
        let z = top![p]!;
        if (Number.isNaN(z)) top![p] = z = furnitureTop(furniture, 30 + pts[p]![0] * 300, 150 + pts[p]![1] * 300);
        return z;
      };
      for (let a = 0; a < placed.length; a++) {
        if (a === t) continue;
        const { it: A, o: oA } = placed[a]!;
        if (!oA) continue;
        const d = far[t]! + far[a]!;
        if ((T.x - A.x) ** 2 + (T.y - A.y) ** 2 >= d * d) continue;
        const bits = new Uint32Array(WORDS);
        let k = 0;
        // A's turn and size worked out once, and a point off its reach skipped before any of it.
        const c = Math.cos(A.tilt ?? 0);
        const sn = Math.sin(A.tilt ?? 0);
        const sq = 1 / (A.squash ?? 1);
        const fl = (A.flip ? -1 : 1) / A.r;
        const ir = 1 / A.r;
        const reach2 = far[a]! * far[a]!;
        const dd = oA.d;
        for (let p = 0; p < pts.length; p++) {
          const [x, y] = pts[p]!;
          const wx = x - A.x;
          const wy0 = y - A.y;
          if (wx * wx + wy0 * wy0 > reach2) continue;
          if (top && topAt(p) >= A.z) continue;
          const wy = wy0 * sq;
          const i = Math.floor(((wx * c + wy * sn) * fl - dd.x0) / dd.cw);
          const j = Math.floor(((-wx * sn + wy * c) * ir - dd.y0) / dd.ch);
          if (i >= 0 && j >= 0 && i < COVER_GRID && j < COVER_GRID && oA.filled[j * COVER_GRID + i] === 1) {
            const cell = oT.cells[p]!;
            bits[cell >>> 5]! |= 1 << (cell & 31);
            k++;
          }
        }
        if (k) entry.hides.push({ by: A.id, bits, share: k / entry.n });
      }
    }
    return new CoverTable(out);
  }

  /**
   * The things on `id` by the eye's rule: those drawn over it now (`over` says which are) that each hide
   * ON_LIMIT or more, when together they hide COVER_LIMIT or more; otherwise none.
   */
  onIt(id: number, over: (by: number) => boolean): number[] {
    const e = this.of.get(id);
    if (!e || e.n === 0) return [];
    const on: Hide[] = [];
    for (const h of e.hides) if (h.share >= ON_LIMIT && over(h.by)) on.push(h);
    if (!on.length) return [];
    if (on.some((h) => h.share >= COVER_LIMIT)) return on.map((h) => h.by);
    const u = new Uint32Array(WORDS);
    for (const h of on) for (let w = 0; w < WORDS; w++) u[w]! |= h.bits[w]!;
    let n = 0;
    for (let w = 0; w < WORDS; w++) n += popcount(u[w]!);
    return n / e.n >= COVER_LIMIT ? on.map((h) => h.by) : [];
  }

  /** How much of `id` the things drawn over it hide together: all of them, and only those that count (ON_LIMIT each). */
  shares(id: number, over: (by: number) => boolean): { all: number; counted: number } {
    const e = this.of.get(id);
    if (!e || e.n === 0) return { all: 0, counted: 0 };
    const all = new Uint32Array(WORDS);
    const counted = new Uint32Array(WORDS);
    for (const h of e.hides) {
      if (!over(h.by)) continue;
      for (let w = 0; w < WORDS; w++) {
        all[w]! |= h.bits[w]!;
        if (h.share >= ON_LIMIT) counted[w]! |= h.bits[w]!;
      }
    }
    let a = 0;
    let c = 0;
    for (let w = 0; w < WORDS; w++) (a += popcount(all[w]!)), (c += popcount(counted[w]!));
    return { all: a / e.n, counted: c / e.n };
  }

  /** Whether a thing was measured (it has an outline at this grid). */
  measured(id: number): boolean {
    return (this.of.get(id)?.n ?? 0) > 0;
  }
}

/** The last few rooms measured. */
const RECENT = 4;
const recent = new Map<string, CoverTable>();

function popcount(x: number): number {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}
