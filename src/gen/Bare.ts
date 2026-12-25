/**
 * How bare an angled stop's surfaces look: for each top, shelf and the open floor, the share of what shows
 * of it that no thing covers, and its biggest empty patch. A stop that leaves a surface much barer than
 * the hand-made picture is rebuilt, not accepted.
 */
import type { FurnitureData } from '../core/Level';
import { furnitureOver } from '../core/Occlusion';
import { GRID, shapeOf } from '../core/Shapes';
import type { ItemData } from '../core/Item';
import { CAMERA, drawKey, ROOM_DEPTH } from './Angled';
import type { AngledArt } from './AngledStop';

export interface Bareness {
  id: string;
  /** Room px of the surface that show, inside the band the player can reach. */
  shows: number;
  /** The share of those that no thing covers. */
  bare: number;
  /** The side of the biggest empty square on it, in room px. */
  gap: number;
}

const W = 640;
/** One cell of the measure, in room px. */
const STEP = 2;

/** Room px no thing covers, as drawn: each thing's outline cells, turned and squashed as it's drawn. */
function coverMap(items: readonly ItemData[], h: number): Uint8Array {
  const cols = Math.ceil(W / STEP);
  const rows = Math.ceil(h / STEP);
  const map = new Uint8Array(cols * rows);
  for (const it of items) {
    const s = shapeOf(it.look ?? it.kind);
    const cx = 30 + it.x * 300;
    const cy = 150 + it.y * 300;
    const k = it.r * 300;
    const c = Math.cos(it.tilt ?? 0);
    const n = Math.sin(it.tilt ?? 0);
    const sq = it.squash ?? 1;
    const mark = (x: number, y: number) => {
      const i = Math.floor(x / STEP);
      const j = Math.floor(y / STEP);
      if (i >= 0 && j >= 0 && i < cols && j < rows) map[j * cols + i] = 1;
    };
    if (!s) {
      for (let a = -k; a <= k; a += STEP) for (let b = -k; b <= k; b += STEP) if (a * a + b * b <= k * k) mark(cx + a, cy + b);
      continue;
    }
    const cw = s.data.cw * k;
    const ch = s.data.ch * k;
    for (let p = 0; p < s.pts.length; p += 2) {
      const u0 = s.pts[p]! * k * (it.flip ? -1 : 1);
      const v0 = s.pts[p + 1]! * k;
      for (let a = -cw / 2; a <= cw / 2; a += STEP / 2)
        for (let b = -ch / 2; b <= ch / 2; b += STEP / 2) {
          const u = u0 + a;
          const v = v0 + b;
          mark(cx + u * c - v * n, cy + (u * n + v * c) * sq);
        }
    }
  }
  void GRID;
  return map;
}

/** The biggest all-true square in a grid of cells, in cells. */
function biggestSquare(cells: Uint8Array, cols: number, rows: number): number {
  const dp = new Uint16Array(cols * rows);
  let best = 0;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const at = j * cols + i;
      if (!cells[at]) continue;
      dp[at] = i && j ? Math.min(dp[at - 1]!, dp[at - cols]!, dp[at - cols - 1]!) + 1 : 1;
      if (dp[at]! > best) best = dp[at]!;
    }
  return best;
}

/**
 * Bareness of each surface of an angled area, within the screen band from `top` to `bottom` (room px of
 * the frame; a room that scrolls up and down reaches further down).
 */
export function bareness(items: readonly ItemData[], furniture: readonly FurnitureData[], art: AngledArt, band = { top: 150, bottom: 580 }): Bareness[] {
  const h = band.bottom + 10;
  const cover = coverMap(items, h);
  const cols = Math.ceil(W / STEP);
  const rows = Math.ceil(h / STEP);
  const regions: { id: string; inside: (x: number, y: number) => boolean }[] = [];
  for (const p of art.pieces)
    for (const [name, [u0, u1, v0, v1, z]] of Object.entries(p.surfaces)) {
      if (name === 'under') continue;
      const key = drawKey(p.Y, z, 1);
      regions.push({
        id: `${p.name}.${name}`,
        inside: (x, y) => {
          // Back from the screen to the surface's plane, then into its rectangle.
          const d = (CAMERA.floorY - z - y) / CAMERA.dy;
          const wx = x - CAMERA.dx * d;
          return wx >= p.X + u0 && wx <= p.X + u1 && d >= p.Y + v0 && d <= p.Y + v1 && !furnitureOver(furniture, x, y, key);
        },
      });
    }
  regions.push({
    id: 'floor',
    inside: (x, y) => {
      const d = (CAMERA.floorY - y) / CAMERA.dy;
      const wx = x - CAMERA.dx * d;
      return wx >= 0 && wx <= W && d >= 0 && d <= ROOM_DEPTH && !furnitureOver(furniture, x, y, -Infinity) && !furnitureOver(furniture, x, y, drawKey(d, 0, 500));
    },
  });
  return regions.map((r) => {
    const empty = new Uint8Array(cols * rows);
    let shows = 0;
    let bare = 0;
    for (let j = Math.floor(band.top / STEP); j < Math.floor(band.bottom / STEP); j++)
      for (let i = 0; i < cols; i++) {
        if (!r.inside(i * STEP + 1, j * STEP + 1)) continue;
        shows++;
        if (!cover[j * cols + i]) {
          bare++;
          empty[j * cols + i] = 1;
        }
      }
    return { id: r.id, shows: shows * STEP * STEP, bare: shows ? bare / shows : 0, gap: biggestSquare(empty, cols, rows) * STEP };
  });
}
