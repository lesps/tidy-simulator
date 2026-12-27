/** What the last rooms were dealt, oldest first, kept with the player's save so that the next one is another room. */
export interface Recent {
  days: string[];
  scenes: string[];
  /** Which scene was where, as `place|scene`. */
  places: string[];
}

/** How much of that is kept: about the last two rooms' scenes, and where they were for the last eight. */
export const KEPT = { days: 5, scenes: 60, places: 240 };

/** Reads it from a save: whatever isn't what it should be is dropped. */
export function readRecent(x: unknown): Recent | undefined {
  if (!x || typeof x !== 'object') return undefined;
  const r = x as Partial<Recent>;
  if (!Array.isArray(r.days) || !Array.isArray(r.scenes) || !Array.isArray(r.places)) return undefined;
  const words = (list: unknown[], most: number) => list.filter((s): s is string => typeof s === 'string').slice(-most);
  return { days: words(r.days, KEPT.days), scenes: words(r.scenes, KEPT.scenes), places: words(r.places, KEPT.places) };
}
