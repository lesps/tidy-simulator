import { Modifier } from '../run/Modifier';

/**
 * House rules (called trinkets in the code): tradeoffs set before a run, as many as slots allow.
 * Their heat, shown to players as workload, sums and sets the coin multiplier. A new one is one
 * entry here plus a house plan node.
 */
export const TRINKETS: readonly Modifier[] = [
  {
    id: 'long_lease',
    name: 'Long lease',
    blurb: '3 more stops. The last one pays double.',
    bigBlurb: 'A second Kitchen after the first, paying double.',
    heat: 0,
    config: (c) => ({ ...c, stops: c.stops + 3, finalPayout: c.finalPayout * 2 }),
  },
  {
    id: 'quick_tidy',
    name: 'Quick tidy',
    blurb: '2 fewer stops, each one messier.',
    bigBlurb: 'A smaller, messier Kitchen. 3 stars there earns half the keepsakes.',
    heat: 1,
    config: (c) => ({ ...c, stops: c.stops - 2, hardness: c.hardness + 0.12 }),
  },
  {
    id: 'small_tray',
    name: 'Small tray',
    blurb: 'One less tray slot.',
    heat: 2,
    profile: (p) => ({ ...p, trayCapacity: p.trayCapacity - 1 }),
  },
  {
    id: 'narrow_counter',
    name: 'Narrow counter',
    blurb: 'One less basket on screen.',
    heat: 3,
    profile: (p) => ({ ...p, window: p.window - 1 }),
  },
  {
    id: 'deep_clean',
    name: 'Deep clean',
    blurb: 'Piles stack two layers deeper.',
    heat: 1,
    profile: (p) => ({ ...p, depthCap: p.depthCap + 2, stackMax: p.stackMax + 2, stackRate: Math.min(0.8, p.stackRate + 0.15) }),
  },
  {
    id: 'look_alikes',
    name: 'Look-alikes',
    blurb: 'More muffins, mugs and other varieties side by side.',
    heat: 1,
    profile: (p) => ({ ...p, varietyRate: p.varietyRate + 0.3 }),
  },
  {
    id: 'bargain_hunter',
    name: 'Bargain hunter',
    blurb: 'A 4th shop offer, but prices go up by 1.',
    heat: 0,
    config: (c) => ({ ...c, shopOffers: c.shopOffers + 1, priceBump: c.priceBump + 1 }),
  },
  {
    id: 'cozy_blanket',
    name: 'Cozy blanket',
    blurb: 'One more tray slot.',
    heat: -1,
    profile: (p) => ({ ...p, trayCapacity: p.trayCapacity + 1 }),
  },
  {
    id: 'second_wind',
    name: 'Second wind',
    blurb: 'One lost stop is forgiven, and the run goes on.',
    bigBlurb: 'Lose the Kitchen once and the part starts over.',
    heat: -2,
    config: (c) => ({ ...c, lives: c.lives + 1 }),
  },
];

export const STARTER_TRINKETS = ['long_lease', 'quick_tidy', 'small_tray', 'cozy_blanket'];

export const trinketById = (id: string) => TRINKETS.find((t) => t.id === id);
