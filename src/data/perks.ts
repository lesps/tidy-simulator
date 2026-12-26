import { Modifier } from '../run/Modifier';

/** Perks: one picked at the start of a run, once bought on the house plan. Small head starts, no heat. */
export const PERKS: readonly Modifier[] = [
  {
    id: 'pocket_change',
    name: 'Pocket change',
    short: 'Start with 4 coins',
    blurb: 'Start the run with 4 coins.',
    heat: 0,
    config: (c) => ({ ...c, startCoins: c.startCoins + 4 }),
  },
  {
    id: 'toolbelt',
    name: 'Toolbelt',
    short: 'Start with an Undo and a Magnifier',
    blurb: 'Start with an Undo and a Magnifier.',
    heat: 0,
    config: (c) => ({ ...c, startTools: { ...c.startTools, undo: (c.startTools.undo ?? 0) + 1, magnifier: (c.startTools.magnifier ?? 0) + 1 } }),
  },
  {
    id: 'haggler',
    name: 'Haggler',
    short: 'New offers free, once a shop',
    blurb: 'One free reroll at every shop.',
    heat: 0,
    config: (c) => ({ ...c, freeRerolls: c.freeRerolls + 1 }),
  },
];

export const perkById = (id: string) => PERKS.find((p) => p.id === id);
