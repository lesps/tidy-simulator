import { CATEGORY, type Basket } from './Basket';

/**
 * Things that fit two baskets (new runs from 0.42): a room stays finishable when the things left (in the
 * room and the tray) can fill the open places exactly, each thing in a basket of one of its categories.
 * That is a matching, worked out afresh from the level each time, so nothing extra is saved.
 */

/** One kind of thing still to put away: the categories it fits, and how many of it are left. */
export interface Need {
  cats: readonly string[];
  n: number;
}

export interface Match {
  /** How many things found a place. */
  placed: number;
  /** Categories with open places nothing left can fill. */
  spare: string[];
  /** Categories some thing left wanted, with no place for it. */
  short: string[];
}

/** The biggest matching of things to open places (flow, on a graph of a few dozen nodes). */
export function match(needs: readonly Need[], places: ReadonlyMap<string, number>): Match {
  const cats = [...new Set([...places.keys(), ...needs.flatMap((d) => d.cats)])];
  const ci = new Map(cats.map((c, i) => [c, i] as const));
  // Nodes: 0 source, 1..N needs, then categories, then the sink.
  const N = needs.length;
  const sink = 1 + N + cats.length;
  const cap = new Map<string, number>();
  const adj: number[][] = Array.from({ length: sink + 1 }, () => []);
  const edge = (a: number, b: number, c: number) => {
    cap.set(`${a},${b}`, (cap.get(`${a},${b}`) ?? 0) + c);
    if (!cap.has(`${b},${a}`)) cap.set(`${b},${a}`, 0);
    adj[a]!.push(b);
    adj[b]!.push(a);
  };
  needs.forEach((d, i) => {
    edge(0, 1 + i, d.n);
    for (const c of d.cats) edge(1 + i, 1 + N + ci.get(c)!, d.n);
  });
  for (const [c, n] of places) edge(1 + N + ci.get(c)!, sink, n);
  let placed = 0;
  for (;;) {
    const from = new Array<number>(sink + 1).fill(-1);
    from[0] = 0;
    const queue = [0];
    while (queue.length && from[sink] === -1) {
      const a = queue.shift()!;
      for (const b of adj[a]!) if (from[b] === -1 && cap.get(`${a},${b}`)! > 0) ((from[b] = a), queue.push(b));
    }
    if (from[sink] === -1) break;
    let push = Infinity;
    for (let b = sink; b !== 0; b = from[b]!) push = Math.min(push, cap.get(`${from[b]},${b}`)!);
    for (let b = sink; b !== 0; b = from[b]!) {
      cap.set(`${from[b]},${b}`, cap.get(`${from[b]},${b}`)! - push);
      cap.set(`${b},${from[b]}`, cap.get(`${b},${from[b]}`)! + push);
    }
    placed += push;
  }
  const spare = cats.filter((c) => cap.get(`${1 + N + ci.get(c)!},${sink}`)! > 0);
  const short = [...new Set(needs.flatMap((d, i) => (cap.get(`0,${1 + i}`)! > 0 ? d.cats : [])))];
  return { placed, spare, short };
}

/** What a level shows of itself to the matching. */
export interface TwoBasketLevel {
  queue: { baskets: readonly Basket[]; visible(): Basket[] };
  /** Kinds of everything still to put away, in the room and the tray (a stack is one thing in a sorting basket). */
  leftKinds(): string[];
}

/** The categories a kind fits in these baskets: its own, and its second where it has one. */
export function catsOf(kind: string, b: Basket): string[] {
  const own = b.categories[kind];
  const also = b.also[kind];
  return own === undefined ? [] : also && also !== own ? [own, also] : [own];
}

/** Open places by category, over every basket not yet full. */
export function openPlaces(baskets: readonly Basket[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const b of baskets) b.wants.forEach((w, i) => w.startsWith(CATEGORY) && !b.filled[i] && out.set(w.slice(CATEGORY.length), (out.get(w.slice(CATEGORY.length)) ?? 0) + 1));
  return out;
}

export function needsOf(level: TwoBasketLevel): Need[] {
  const b = level.queue.baskets[0];
  if (!b) return [];
  const by = new Map<string, Need>();
  for (const kind of level.leftKinds()) {
    const cats = catsOf(kind, b);
    if (!cats.length) continue;
    const key = cats.join('|');
    const d = by.get(key) ?? { cats, n: 0 };
    d.n++;
    by.set(key, d);
  }
  return [...by.values()];
}

/** Whether every thing left can still find a place, so the last basket closes on a spotless room. */
export function finishable(level: TwoBasketLevel): boolean {
  const needs = needsOf(level);
  const total = needs.reduce((a, d) => a + d.n, 0);
  return match(needs, openPlaces(level.queue.baskets)).placed === total;
}
