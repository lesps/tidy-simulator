import type { FurnitureData } from './Level';
import { GRID, shapeOf, type Placed } from './Shapes';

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

/** The draw order of the last furniture layer drawn over a room point, or -Infinity where none is. */
export function furnitureTop(furniture: readonly FurnitureData[], x: number, y: number): number {
  let top = -Infinity;
  for (const f of furniture) {
    if (!f.layers || x < f.x - 2 || x > f.x + f.w + 2 || y < f.y - 2 || y > f.y + f.h + 2) continue;
    for (const l of f.layers) {
      if (l.under || l.z <= top) continue;
      let hit = false;
      if (l.sprite) {
        const m = maskHits(l.sprite, x - f.x, y - f.y, f.w, f.h);
        if (m !== null) hit = m;
        else hit = !!l.faces?.some((face) => inPoly(face.poly, x, y));
      } else hit = !!l.faces?.some((face) => inPoly(face.poly, x, y));
      if (hit) top = l.z;
    }
  }
  return top;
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
  const s = shapeOf(p.look ?? p.kind);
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

/** Whether a room point lies on a thing's drawn outline. */
function onPicture(p: Placed, x: number, y: number): boolean {
  const s = shapeOf(p.look ?? p.kind);
  if (!s) return Math.hypot(x - (PILE_X + p.x * PILE_W), y - (PILE_Y + p.y * PILE_W)) < p.r * PILE_W * 0.8;
  const c = Math.cos(p.tilt ?? 0);
  const n = Math.sin(p.tilt ?? 0);
  const wx = (x - PILE_X) / PILE_W - p.x;
  const wy = ((y - PILE_Y) / PILE_W - p.y) / (p.squash ?? 1);
  const u = ((wx * c + wy * n) / p.r) * (p.flip ? -1 : 1);
  const v = (-wx * n + wy * c) / p.r;
  const i = Math.floor((u - s.data.x0) / s.data.cw);
  const j = Math.floor((v - s.data.y0) / s.data.ch);
  return i >= 0 && j >= 0 && i < GRID && j < GRID && !!s.filled[j * GRID + i];
}

/**
 * How much of a thing's drawn outline shows, 0 to 1: not under furniture drawn after it, nor under things
 * drawn over it. At the angled camera a thing standing in front of another doesn't block it, but it does
 * take the taps where it's drawn, so this is how much of it a finger can reach.
 */
export function shownShare(p: Placed & { z: number }, over: readonly (Placed & { z: number })[], furniture: readonly FurnitureData[] = []): number {
  const s = shapeOf(p.look ?? p.kind);
  if (!s) return 1;
  const cx = PILE_X + p.x * PILE_W;
  const cy = PILE_Y + p.y * PILE_W;
  const c = Math.cos(p.tilt ?? 0);
  const n = Math.sin(p.tilt ?? 0);
  const fl = p.flip ? -1 : 1;
  const reach = s.reach * p.r * PILE_W;
  const near = over.filter((o) => o.z > p.z && Math.hypot(PILE_X + o.x * PILE_W - cx, PILE_Y + o.y * PILE_W - cy) < reach + (shapeOf(o.look ?? o.kind)?.reach ?? 1) * o.r * PILE_W);
  let shown = 0;
  for (let k = 0; k < s.pts.length; k += 2) {
    const u = s.pts[k]! * fl * p.r * PILE_W;
    const v = s.pts[k + 1]! * p.r * PILE_W;
    const x = cx + u * c - v * n;
    const y = cy + (u * n + v * c) * (p.squash ?? 1);
    if (furniture.length && furnitureOver(furniture, x, y, p.z)) continue;
    if (near.some((o) => onPicture(o, x, y))) continue;
    shown++;
  }
  return shown / (s.pts.length / 2);
}
