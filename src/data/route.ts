/**
 * Stop badges: a reward or a catch on a stop of the route, so choosing the next stop is a real
 * choice. A new badge is one entry here; its effects are read by `Run`.
 */
export type StopTagId = 'plain' | 'messy' | 'light' | 'yard_sale' | 'heirloom' | 'helper';

export interface StopTag {
  id: StopTagId;
  name: string;
  blurb: string;
  /** Sprite id of its badge. A missing sprite draws a stand-in. */
  icon: string;
  /** Added to the stop's difficulty (0..1 scale). */
  hardness: number;
  /** Multiplies the coins the stop pays. */
  pay: number;
  /** How often it turns up on the route, against the others. */
  weight: number;
  /** Kept off a gentle first run. */
  hard?: boolean;
}

export const STOP_TAGS: readonly StopTag[] = [
  { id: 'plain', name: 'Ordinary', blurb: 'A room like any other.', icon: '', hardness: 0, pay: 1, weight: 5 },
  { id: 'messy', name: 'Extra messy', blurb: 'Harder, and pays ×1.5.', icon: 'tag_messy', hardness: 0.12, pay: 1.5, weight: 3, hard: true },
  { id: 'light', name: 'Light tidy', blurb: 'Easier, and pays half.', icon: 'tag_light', hardness: -0.12, pay: 0.5, weight: 2 },
  { id: 'yard_sale', name: 'Yard sale', blurb: 'The shop after it has 2 more offers, each a coin cheaper.', icon: 'tag_yard_sale', hardness: 0, pay: 1, weight: 2 },
  { id: 'heirloom', name: 'Heirloom', blurb: '3 stars here: one tool free at the next shop.', icon: 'tag_heirloom', hardness: 0.06, pay: 1, weight: 2 },
  { id: 'helper', name: 'Helping hand', blurb: 'Finish it to gain a spare life.', icon: 'tag_helper', hardness: 0, pay: 1, weight: 1 },
];

export const stopTag = (id: string | undefined): StopTag => STOP_TAGS.find((t) => t.id === id) ?? STOP_TAGS[0]!;

/** Yard sale: how many more offers, and how much cheaper each. */
export const YARD_SALE = { offers: 2, discount: 1 };
/** Helping hand never stacks spare lives past this. */
export const MAX_LIVES = 2;
