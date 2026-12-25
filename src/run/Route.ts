import { STOP_TAGS, StopTagId } from '../data/route';
import { Rng } from '../gen/Rng';
import { Area } from '../meta/Room';
import { deal } from './Deck';

/** One stop on the route: a room's area, its badge, and which stops of the next row it leads to. */
export interface RouteNode {
  area: string;
  tag: StopTagId;
  next: number[];
}

/** Where a node sits across its row, 0 (left) to 1 (right). */
export const across = (row: number, width: number) => (width === 1 ? 0.5 : row / (width - 1));

/**
 * Lays out a run's route: one row per stop, two or three stops to a row, the final stop alone at
 * the end. Each stop leads to the one or two nearest it in the next row, and every stop can be
 * reached, so the path is chosen one stop at a time but can be planned ahead.
 */
export function makeRoute(areas: readonly Area[], stops: number, rng: Rng, gentle = false, big?: { area: string; at: number }): RouteNode[][] {
  const widths = Array.from({ length: stops }, (_, i) => (i === stops - 1 ? 1 : gentle && i === 0 ? 2 : big?.at === i ? 2 : rng.chance(0.55) ? 3 : 2));
  // The big room has its own row: two ways into it, with different badges. Every other row deals the short stops.
  const short = big ? areas.filter((a) => a.id !== big.area) : areas;
  const dealt = deal(short, widths.reduce((a, b, i) => a + (big?.at === i ? 0 : b), 0), rng);
  const tags = STOP_TAGS.filter((t) => !(gentle && t.hard));
  const route: RouteNode[][] = [];
  let at = 0;
  for (let i = 0; i < stops; i++) {
    const row: RouteNode[] = [];
    const used = new Set<StopTagId>();
    for (let j = 0; j < widths[i]!; j++) {
      // A final stop is its own reward; elsewhere badges differ along a row, plain ones aside.
      let tag: StopTagId = 'plain';
      if (i < stops - 1 && !(gentle && i === 0)) {
        const open = tags.filter((t) => t.id === 'plain' || !used.has(t.id));
        tag = pickWeighted(open, rng).id;
        used.add(tag);
      }
      row.push({ area: big?.at === i ? big.area : dealt[at++]!.id, tag, next: [] });
    }
    // Two stops side by side are never the same room.
    if (big?.at !== i) for (let j = 1; j < row.length; j++) if (row[j]!.area === row[j - 1]!.area) row[j]!.area = (short.find((a) => a.id !== row[j - 1]!.area) ?? short[0]!).id;
    route.push(row);
  }
  for (let i = 0; i + 1 < stops; i++) link(route[i]!, route[i + 1]!, rng);
  return route;
}

function link(row: RouteNode[], next: RouteNode[], rng: Rng): void {
  const pos = (k: number, n: number) => across(k, n);
  for (let j = 0; j < row.length; j++) {
    const p = pos(j, row.length);
    const by = next.map((_, k) => k).sort((a, b) => Math.abs(pos(a, next.length) - p) - Math.abs(pos(b, next.length) - p));
    row[j]!.next.push(by[0]!);
    // Often a second way on, to the next nearest, as long as paths don't cross.
    if (by.length > 1 && Math.abs(pos(by[1]!, next.length) - p) <= 0.5 + 1e-9 && rng.chance(0.6)) row[j]!.next.push(by[1]!);
  }
  // Every stop in the next row can be reached.
  for (let k = 0; k < next.length; k++) {
    if (row.some((n) => n.next.includes(k))) continue;
    const q = pos(k, next.length);
    const from = row.map((_, j) => j).sort((a, b) => Math.abs(pos(a, row.length) - q) - Math.abs(pos(b, row.length) - q))[0]!;
    row[from]!.next.push(k);
  }
  for (const n of row) n.next.sort((a, b) => a - b);
}

function pickWeighted<T extends { weight: number }>(items: readonly T[], rng: Rng): T {
  let r = rng.next() * items.reduce((s, t) => s + t.weight, 0);
  for (const t of items) if ((r -= t.weight) < 0) return t;
  return items[items.length - 1]!;
}
