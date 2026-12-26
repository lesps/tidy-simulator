import type { Basket } from '../core/Basket';
import type { ItemCatalog } from '../core/ItemCatalog';
import { TapEvent } from '../core/Level';
import { isSweet } from '../data/tools';

/** Baskets closed in a row, without parking anything, that make a combo. */
/** Filled from one family (one variety group, like muffins) or all of one kind. */
export function isMatchingSet(b: Pick<Basket, 'got'>, catalog: ItemCatalog): boolean {
  const got = b.got.filter((k): k is string => !!k);
  if (got.length === 0 || got.length !== b.got.length) return false;
  if (got.every((k) => k === got[0])) return true;
  const groupOf = (k: string) => (catalog.has(k) ? catalog.get(k).group : undefined);
  const g = groupOf(got[0]!);
  return g !== undefined && got.every((k) => groupOf(k) === g);
}

export const COMBO = 4;

/** What happened in one level, for coins, records and the recipe box. */
export interface StopTally {
  stars: number;
  combos: number;
  bestStreak: number;
  parks: number;
  sweets: number;
  /** Kinds put away in a basket, each once. */
  kinds: string[];
  /** Items that went from the tray into a basket (Pack rat). Absent in tallies saved before 0.15.1. */
  fromTray?: number;
  /** Baskets filled from one family (Matching set). */
  sets?: number;
}

export interface ScorerRules {
  /** Parking an item keeps the streak (Sorting tray). */
  parkKeepsStreak?: boolean;
  /** Whether a closed basket was filled from one family. */
  isSet?: (basketId: number) => boolean;
}

/**
 * Watches a level's events. A streak counts baskets closed in a row with nothing parked in
 * between; it pays a combo when it reaches 3. Tray items flying to a basket keep the streak.
 */
export class Scorer {
  private streak = 0;
  private readonly tally: StopTally = { stars: 0, combos: 0, bestStreak: 0, parks: 0, sweets: 0, kinds: [] };

  constructor(
    readonly kindOf: (itemId: number) => string | undefined,
    from?: StopTally & { streak?: number },
    private readonly rules: ScorerRules = {},
  ) {
    if (from) {
      const { streak, ...rest } = from;
      Object.assign(this.tally, rest, { kinds: [...rest.kinds] });
      this.streak = streak ?? 0;
    }
  }

  get currentStreak(): number {
    return this.streak;
  }

  /** Feeds one move's events; returns the streak length when this move just made a combo. */
  record(events: readonly TapEvent[]): number | null {
    let combo: number | null = null;
    for (const ev of events) {
      if (ev.type === 'toTray') {
        this.tally.parks++;
        if (!this.rules.parkKeepsStreak) this.streak = 0;
      } else if (ev.type === 'toBasket' || ev.type === 'trayToBasket') {
        if (ev.type === 'trayToBasket') this.tally.fromTray = (this.tally.fromTray ?? 0) + 1;
        const kind = this.kindOf(ev.itemId);
        if (kind) {
          // A bundle of sweets counts every one in it; for everything else it's one thing, one move.
          if (isSweet(kind)) this.tally.sweets += ev.count ?? 1;
          if (!this.tally.kinds.includes(kind)) this.tally.kinds.push(kind);
        }
      } else if (ev.type === 'basketClosed') {
        if (this.rules.isSet?.(ev.basketId)) this.tally.sets = (this.tally.sets ?? 0) + 1;
        this.streak++;
        this.tally.bestStreak = Math.max(this.tally.bestStreak, this.streak);
        if (this.streak === COMBO) {
          this.tally.combos++;
          combo = this.streak;
        } else if (this.streak > COMBO) combo = this.streak;
      } else if (ev.type === 'complete') this.tally.stars = ev.stars;
    }
    return combo;
  }

  result(): StopTally {
    return { ...this.tally, kinds: [...this.tally.kinds] };
  }

  /** For saving mid-level. */
  toState(): StopTally & { streak: number } {
    return { ...this.result(), streak: this.streak };
  }
}
