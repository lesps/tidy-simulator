/**
 * Earlier versions had fixed Kitchen levels with stars, saved under the `progress` key. They're
 * gone now; their stars carry over as keepsakes, one for every few stars, so no effort is lost.
 * The old save is left in place and backups keep carrying it, so this can always be worked out again.
 */
export const STARS_PER_KEEPSAKE = 6;

/** Total stars in an old `progress` save, or 0 when there is none or it can't be read. */
export function oldStars(raw: unknown): number {
  if (!raw || typeof raw !== 'object') return 0;
  const stars = (raw as { stars?: unknown }).stars;
  if (!stars || typeof stars !== 'object') return 0;
  let total = 0;
  for (const list of Object.values(stars as Record<string, unknown>)) {
    if (!Array.isArray(list)) continue;
    for (const n of list) if (typeof n === 'number' && Number.isFinite(n)) total += Math.max(0, Math.min(3, n));
  }
  return total;
}

export const keepsakesForStars = (stars: number): number => Math.ceil(stars / STARS_PER_KEEPSAKE);
