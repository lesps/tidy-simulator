import type { FurnitureData } from './Level';
import { shapeOf, type Placed } from './Shapes';

function inPoly(poly: readonly (readonly [number, number])[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Each layer sprite's solid pixels, one bit per room px from its top-left: where it hides and takes taps. */
const MASKS = new Map<string, { w: number; h: number; bits: Uint8Array }>();

export function registerMask(sprite: string, w: number, h: number, base64: string): void {
  const raw = typeof atob === 'function' ? atob(base64) : Buffer.from(base64, 'base64').toString('binary');
  const bits = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bits[i] = raw.charCodeAt(i);
  MASKS.set(sprite, { w, h, bits });
}

function maskHits(sprite: string, x: number, y: number, w: number, h: number): boolean | null {
  const m = MASKS.get(sprite);
  if (!m) return null;
  // The layer may be drawn larger or smaller than its art (a room shown zoomed).
  const i = Math.floor((x * m.w) / (w || m.w));
  const j = Math.floor((y * m.h) / (h || m.h));
  if (i < 0 || j < 0 || i >= m.w || j >= m.h) return false;
  const n = j * m.w + i;
  return (m.bits[n >> 3]! & (1 << (n & 7))) !== 0;
}

/**
 * Whether an angled piece's layer drawn over draw order `z` covers the room point (x, y): a tap there
 * lands on the furniture, and a thing drawn there can't be seen.
 */
export function furnitureOver(furniture: readonly FurnitureData[], x: number, y: number, z: number): boolean {
  for (const f of furniture) {
    if (!f.layers || x < f.x - 2 || x > f.x + f.w + 2 || y < f.y - 2 || y > f.y + f.h + 2) continue;
    for (const l of f.layers) {
      if (l.under || l.z <= z) continue;
      if (l.sprite) {
        const hit = maskHits(l.sprite, x - f.x, y - f.y, f.w, f.h);
        if (hit !== null) {
          if (hit) return true;
          continue;
        }
      }
      if (l.faces?.some((face) => inPoly(face.poly, x, y))) return true;
    }
  }
  return false;
}

/** Room px of the pile frame: where an item's pile point is drawn. */
const PILE_X = 30;
const PILE_Y = 150;
const PILE_W = 300;

/**
 * How much of a thing's drawn outline furniture drawn after it hides, 0 to 1. Things without an outline
 * (art not in yet) count by their middle alone.
 */
export function hiddenByFurniture(p: Placed, z: number, furniture: readonly FurnitureData[]): number {
  if (!furniture.some((f) => f.layers)) return 0;
  const cx = PILE_X + p.x * PILE_W;
  const cy = PILE_Y + p.y * PILE_W;
  const s = shapeOf(p.kind);
  if (!s) return furnitureOver(furniture, cx, cy, z) ? 1 : 0;
  const c = Math.cos(p.tilt ?? 0);
  const n = Math.sin(p.tilt ?? 0);
  const fl = p.flip ? -1 : 1;
  let hid = 0;
  for (let k = 0; k < s.pts.length; k += 2) {
    const u = s.pts[k]! * fl * p.r * PILE_W;
    const v = s.pts[k + 1]! * p.r * PILE_W;
    if (furnitureOver(furniture, cx + u * c - v * n, cy + (u * n + v * c) * (p.squash ?? 1), z)) hid++;
  }
  return hid / (s.pts.length / 2);
}
