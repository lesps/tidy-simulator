import SHAPES from '../data/shapes.json';

/** Each sprite's outline is a GRID × GRID grid of cells over its art. */
export const GRID = 16;

/**
 * A sprite's drawn outline, in item radii from the item's middle (where its anchor is drawn):
 * the grid's top-left corner, one cell's size, and one hex row of GRID bits per grid row.
 */
export interface ShapeData {
  x0: number;
  y0: number;
  cw: number;
  ch: number;
  rows: string;
  /** The art's footprint radius, native px (the finer outlines only): what one radius is. */
  foot?: number;
}

/** A shape ready for tests: its drawn cells' middles, and a lookup by cell. */
interface Shape {
  data: ShapeData;
  filled: Uint8Array;
  /** Middles of the drawn cells, in radii. */
  pts: Float64Array;
  /** The farthest any drawn cell reaches from the middle, in radii. */
  reach: number;
}

const cache = new Map<string, Shape | null>();
const table = SHAPES as Record<string, ShapeData>;

export function shapeOf(kind: string): Shape | null {
  let s = cache.get(kind);
  if (s !== undefined) return s;
  const d = table[kind];
  if (!d) s = null;
  else {
    const filled = new Uint8Array(GRID * GRID);
    const pts: number[] = [];
    let reach = 0;
    const hex = GRID / 4;
    for (let j = 0; j < GRID; j++) {
      const bits = parseInt(d.rows.slice(j * hex, (j + 1) * hex), 16);
      for (let i = 0; i < GRID; i++) {
        if (!(bits & (1 << i))) continue;
        filled[j * GRID + i] = 1;
        const u = d.x0 + (i + 0.5) * d.cw;
        const v = d.y0 + (j + 0.5) * d.ch;
        pts.push(u, v);
        reach = Math.max(reach, Math.hypot(Math.abs(u) + d.cw / 2, Math.abs(v) + d.ch / 2));
      }
    }
    s = pts.length ? { data: d, filled, pts: Float64Array.from(pts), reach } : null;
  }
  cache.set(kind, s);
  return s;
}

/** Where an item is drawn: its middle, size, turn and mirror, as the board draws it. */
export interface Placed {
  kind: string;
  /** A bundle's own sprite, whose outline it has. */
  look?: string;
  x: number;
  y: number;
  r: number;
  tilt?: number;
  flip?: boolean;
  /** Drawn this tall after its turn: a thing lying flat at the angled camera. */
  squash?: number;
}

/** True when any drawn cell of `a`, where it lands on screen, falls on a drawn cell of `b`. */
function lands(a: Placed, sa: Shape, b: Placed, sb: Shape): boolean {
  const ca = Math.cos(a.tilt ?? 0);
  const na = Math.sin(a.tilt ?? 0);
  const cb = Math.cos(b.tilt ?? 0);
  const nb = Math.sin(b.tilt ?? 0);
  const fa = a.flip ? -1 : 1;
  const fb = b.flip ? -1 : 1;
  const d = sb.data;
  for (let k = 0; k < sa.pts.length; k += 2) {
    // a's cell to the screen: mirror, turn, scale, move.
    const u = sa.pts[k]! * fa * a.r;
    const v = sa.pts[k + 1]! * a.r;
    const wx = a.x + u * ca - v * na - b.x;
    const wy = (a.y + (u * na + v * ca) * (a.squash ?? 1) - b.y) / (b.squash ?? 1);
    // ...and back into b's grid.
    const bu = ((wx * cb + wy * nb) / b.r) * fb;
    const bv = (-wx * nb + wy * cb) / b.r;
    const i = Math.floor((bu - d.x0) / d.cw);
    const j = Math.floor((bv - d.y0) / d.ch);
    if (i >= 0 && j >= 0 && i < GRID && j < GRID && sb.filled[j * GRID + i]) return true;
  }
  return false;
}

/**
 * Whether two items' drawn pictures overlap, or null when either has no outline (art not in yet),
 * so the caller can fall back to a circle.
 */
export function picturesOverlap(a: Placed, b: Placed): boolean | null {
  const sa = shapeOf(a.look ?? a.kind);
  const sb = shapeOf(b.look ?? b.kind);
  if (!sa || !sb) return null;
  const far = sa.reach * a.r + sb.reach * b.r;
  if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 >= far * far) return false;
  return lands(a, sa, b, sb) || lands(b, sb, a, sa);
}
