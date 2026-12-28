import { Modifier } from '../run/Modifier';

/**
 * House rules (called trinkets in the code): tradeoffs set before a run, as many as slots allow.
 * Their heat, shown to players as workload, sums and pays keepsakes for each finished Kitchen. A new one is one
 * entry here plus a place on the upgrade tree. A helper owned there never softens a charm that holds the
 * same thing down (`outranks`). Second look eases a run, so it takes a little off what the others pay. Bargain hunter, Cozy blanket and Second wind became helpers: they are kept
 * for runs from before the tree.
 */
/** How much harder Deep clean makes a stop, on the difficulty curve. */
export const DEEP_CLEAN_HARDER = 0.06;
/** How much messier Deep clean makes a dealt Kitchen: from messy to chaotic. */
export const DEEP_CLEAN_MESS = 0.25;
/** How often baskets ask for buried things with Bottom of the pile. */
export const BURIED_RULE = 0.9;
/** How much more of a sorting stop Look-alikes turns into lookalikes. */
export const LOOKALIKE_RULE = 0.03;
/** How much messier Look-alikes makes the Kitchen. */
export const LOOKALIKE_HARDER = 0.05;

export const TRINKETS: readonly Modifier[] = [
  {
    id: 'long_lease',
    name: 'Long lease',
    short: 'A second Kitchen after the first',
    blurb: '3 more stops. The last one pays double.',
    bigBlurb: 'A second Kitchen after the first, a little messier.',
    heat: 0,
    config: (c) => ({ ...c, stops: c.stops + 3, finalPayout: c.finalPayout * 2 }),
  },
  {
    id: 'quick_tidy',
    name: 'Quick tidy',
    short: 'A smaller, messier Kitchen',
    blurb: '2 fewer stops, each one messier.',
    bigBlurb: 'A smaller, messier Kitchen.',
    heat: 1,
    config: (c) => ({ ...c, stops: c.stops - 2, hardness: c.hardness + 0.12 }),
  },
  {
    id: 'second_look',
    name: 'Second look',
    short: 'Tap twice to put a thing away',
    blurb: 'A tap lifts a thing so you can look at it, and a second tap puts it away.',
    heat: -1,
    config: (c) => ({ ...c, confirm: true }),
  },
  {
    id: 'small_tray',
    name: 'Small tray',
    short: 'Only 4 tray slots',
    blurb: 'One less tray slot.',
    heat: 2,
    outranks: 'tray',
    profile: (p) => ({ ...p, trayCapacity: p.trayCapacity - 1 }),
  },
  {
    id: 'narrow_counter',
    name: 'Narrow counter',
    short: 'Only 2 baskets',
    blurb: 'One less basket on screen.',
    heat: 3,
    outranks: 'baskets',
    profile: (p) => ({ ...p, window: p.window - 1 }),
  },
  {
    id: 'deep_clean',
    name: 'Deep clean',
    short: 'A much messier Kitchen',
    blurb: 'Piles stack two layers deeper.',
    bigBlurb: 'A much messier Kitchen: about a quarter more to put away, and one more keepsake on the way.',
    heat: 2,
    // The big Kitchen's heaps are drawn, so there it's a harder stop.
    config: (c) => ({ ...c, hardness: c.hardness + DEEP_CLEAN_HARDER, mess: c.mess + DEEP_CLEAN_MESS }),
    profile: (p) => ({ ...p, depthCap: p.depthCap + 2, stackMax: p.stackMax + 2, stackRate: Math.min(0.8, p.stackRate + 0.15) }),
  },
  {
    id: 'bottom_pile',
    name: 'Bottom of the pile',
    short: 'Baskets ask for what lies underneath',
    blurb: 'Baskets ask for things from deeper in the pile.',
    bigBlurb: 'Baskets often ask for what lies under other things, so there is more to clear first.',
    heat: 3,
    profile: (p) => ({ ...p, outOfOrder: Math.min(0.9, p.outOfOrder + 0.2), buried: BURIED_RULE }),
  },
  {
    id: 'look_alikes',
    name: 'Look-alikes',
    short: 'More things that pass for something else',
    blurb: 'More muffins, mugs and other varieties side by side.',
    bigBlurb: 'More lookalikes in the Kitchen, things that pass for something of another basket, and a little more mess.',
    heat: 1,
    // More lookalikes alone can ease a sorting Kitchen for someone never fooled, so its room is a little messier too.
    config: (c) => ({ ...c, hardness: c.hardness + LOOKALIKE_HARDER }),
    profile: (p) => ({ ...p, varietyRate: p.varietyRate + 0.3, lookalikes: (p.lookalikes ?? 0) + LOOKALIKE_RULE }),
  },
  {
    id: 'bargain_hunter',
    name: 'Bargain hunter',
    short: 'A 4th shop offer, each a coin dearer',
    blurb: 'A 4th shop offer, but prices go up by 1.',
    heat: 0,
    config: (c) => ({ ...c, shopOffers: c.shopOffers + 1, priceBump: c.priceBump + 1 }),
  },
  {
    id: 'cozy_blanket',
    name: 'Cozy blanket',
    short: 'One more tray slot',
    blurb: 'One more tray slot.',
    heat: -1,
    profile: (p) => ({ ...p, trayCapacity: p.trayCapacity + 1 }),
  },
  {
    id: 'second_wind',
    name: 'Second wind',
    short: 'Lose once and the part starts over',
    blurb: 'One lost stop is forgiven, and the run goes on.',
    bigBlurb: 'Lose the Kitchen once and the part starts over.',
    heat: -2,
    config: (c) => ({ ...c, lives: c.lives + 1 }),
  },
];

/** Charms owned from the start that aren't on the tree. */
export const STARTER_TRINKETS = ['long_lease', 'quick_tidy', 'second_look'];

export const trinketById = (id: string) => TRINKETS.find((t) => t.id === id);
