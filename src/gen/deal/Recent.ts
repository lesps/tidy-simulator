/** What the last rooms were dealt, oldest first, kept with the player's save so that the next one is another room. */
export interface Recent {
  days: string[];
  /** The scenes of each of the last few rooms. */
  rooms: string[][];
  /** Which scene was where, as `place|scene`. */
  places: string[];
  /** The loud things of each of the last few rooms. */
  loud: string[][];
}

/** How many rooms a scene stays away for where another will do, how long a loud thing does, and where scenes were for about eight. */
export const KEPT = { days: 5, rooms: 6, places: 300, loud: 2 };

/** Reads it from a save: whatever isn't what it should be is dropped. */
export function readRecent(x: unknown): Recent | undefined {
  if (!x || typeof x !== 'object') return undefined;
  const r = x as Partial<Recent>;
  if (!Array.isArray(r.days) || !Array.isArray(r.rooms) || !Array.isArray(r.places) || !Array.isArray(r.loud)) return undefined;
  const words = (list: unknown[], most: number) => list.filter((s): s is string => typeof s === 'string').slice(-most);
  const lists = (all: unknown[], most: number) => all.filter((l): l is unknown[] => Array.isArray(l)).slice(-most).map((l) => words(l, 80));
  return { days: words(r.days, KEPT.days), rooms: lists(r.rooms, KEPT.rooms), places: words(r.places, KEPT.places), loud: lists(r.loud, KEPT.loud) };
}
