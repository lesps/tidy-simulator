import { Modifier } from '../run/Modifier';

/**
 * Trinkets: tradeoffs equipped before a run, stacked as slots allow. Heat sums across them and
 * sets the coin multiplier. A new trinket is one entry here plus a house plan node.
 */
export const TRINKETS: readonly Modifier[] = [
  {
    id: 'long_lease',
    name: 'Long lease',
    blurb: '3 more stops. The last one pays double.',
    heat: 0,
    config: (c) => ({ ...c, stops: c.stops + 3, finalPayout: c.finalPayout * 2 }),
  },
  {
    id: 'quick_tidy',
    name: 'Quick tidy',
    blurb: '2 fewer stops, and each one is harder.',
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
    heat: 2,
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
    blurb: 'One more tray slot. Fewer coins.',
    heat: -1,
    profile: (p) => ({ ...p, trayCapacity: p.trayCapacity + 1 }),
  },
  {
    id: 'second_wind',
    name: 'Second wind',
    blurb: 'The run survives one lost level. Fewer coins.',
    heat: -2,
    config: (c) => ({ ...c, lives: c.lives + 1 }),
  },
];

export const STARTER_TRINKETS = ['long_lease', 'quick_tidy', 'small_tray', 'cozy_blanket'];

export const trinketById = (id: string) => TRINKETS.find((t) => t.id === id);
