import { Rng } from '../gen/Rng';
import { Area } from '../meta/Room';

/**
 * Deals the areas a run stops at. Every unlocked room puts its areas in the deck; the deal is
 * shuffled from the run's seed, reshuffles when it runs out, and avoids the same room twice in a
 * row (and the same area twice in a row) whenever it can.
 */
export function deal(areas: readonly Area[], count: number, rng: Rng): Area[] {
  if (areas.length === 0) throw new Error('a run needs at least one area');
  const out: Area[] = [];
  let pool: Area[] = [];
  while (out.length < count) {
    if (pool.length === 0) pool = shuffle(areas, rng);
    const prev = out[out.length - 1];
    let i = prev ? pool.findIndex((a) => a.roomId !== prev.roomId) : 0;
    if (i < 0) i = pool.findIndex((a) => a.id !== prev!.id);
    if (i < 0) i = 0;
    out.push(pool.splice(i, 1)[0]!);
  }
  return out;
}

function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}
