import type { RunConfig } from '../run/Modifier';
import { trinketById } from './trinkets';

/** One thing a branch can grow into: its price in keepsakes, and what it gives in a few words. */
export interface TreeLevel {
  readonly cost: number;
  readonly says: string;
}

export type Bough = 'helpers' | 'challenges' | 'kitchen';

/**
 * One place on the upgrade tree, where keepsakes are spent. A helper is yours in every run from then on,
 * a challenge is a charm to hang (or a hook to hang it on), and a Kitchen piece is new furniture.
 */
export interface TreeNode {
  readonly id: string;
  readonly name: string;
  readonly bough: Bough;
  /** Where it grows, in the title's frame with the camera on the tree. */
  readonly x: number;
  readonly y: number;
  /** What it grows from: shown once that is owned. None grows straight from the trunk. */
  readonly from?: string;
  readonly icon: string;
  readonly levels: readonly TreeLevel[];
  /** Levels owned from the very start. */
  readonly free?: number;
  /** The charm it gives. */
  readonly charm?: string;
  /** Each level is one more hook for a charm. */
  readonly hooks?: boolean;
  /** What a run gets from it at a level. */
  helps?(c: RunConfig, level: number): RunConfig;
}

const costs = (says: (level: number) => string, ...prices: number[]): TreeLevel[] => prices.map((cost, i) => ({ cost, says: says(i + 1) }));
const start = (id: string) => (c: RunConfig, n: number): RunConfig => ({ ...c, startTools: { ...c.startTools, [id]: (c.startTools[id] ?? 0) + n } });
const charm = (id: string, cost: number, at: Pick<TreeNode, 'x' | 'y'> & Partial<TreeNode>): TreeNode => {
  const t = trinketById(id)!;
  return { id, name: t.name, bough: 'challenges', icon: id === 'look_alikes' ? 'trinket_lookalikes' : `trinket_${id}`, charm: id, levels: [{ cost, says: t.short ?? t.blurb }], ...at };
};

/** The whole tree. A new branch is one entry here: where it grows, its prices, and what it does. */
export const TREE: readonly TreeNode[] = [
  { id: 'undo', name: 'Undo', bough: 'helpers', x: 122, y: 418, icon: 'tool_undo', levels: costs((n) => (n === 1 ? 'Start with an Undo' : `Start with ${n} Undos`), 1, 5, 10), helps: start('undo') },
  { id: 'magnifier', name: 'Magnifier', bough: 'helpers', x: 66, y: 440, from: 'undo', icon: 'tool_magnifier', levels: costs((n) => (n === 1 ? 'Start with a Magnifier' : `Start with ${n} Magnifiers`), 2, 5, 10), helps: start('magnifier') },
  { id: 'peek', name: 'Peek', bough: 'helpers', x: 27, y: 390, from: 'magnifier', icon: 'tool_peek', levels: costs((n) => (n === 1 ? 'Start with a Peek' : `Start with ${n} Peeks`), 5, 12), helps: start('peek') },
  { id: 'broom', name: 'Broom', bough: 'helpers', x: 82, y: 372, from: 'undo', icon: 'tool_neat_freak', levels: [{ cost: 12, says: 'Sweeps up the last spill, once a run' }], helps: (c, n) => ({ ...c, lives: c.lives + n }) },
  { id: 'tray', name: 'Bigger tray', bough: 'helpers', x: 132, y: 340, icon: 'tool_bigger_tray', levels: costs((n) => `${5 + n} tray slots`, 5, 20), helps: (c, n) => ({ ...c, tray: c.tray + n }) },
  { id: 'shelf', name: 'Wider counter', bough: 'helpers', x: 80, y: 294, from: 'tray', icon: 'tool_wider_counter', levels: [{ cost: 18, says: 'A 4th basket' }], helps: (c, n) => ({ ...c, baskets: c.baskets + n }) },
  { id: 'list', name: 'Shopping list', bough: 'helpers', x: 122, y: 246, from: 'shelf', icon: 'tree_list', levels: [{ cost: 9, says: 'See what the next basket wants' }], helps: (c) => ({ ...c, list: true }) },
  charm('small_tray', 0, { x: 238, y: 418, free: 1 }),
  { id: 'hooks', name: 'Hooks', bough: 'challenges', x: 294, y: 438, from: 'small_tray', icon: 'ui_trinket_slot', hooks: true, levels: costs((n) => `Hang ${n + 1} charms at once`, 5, 8, 12, 16) },
  charm('deep_clean', 8, { x: 230, y: 340 }),
  charm('narrow_counter', 14, { x: 283, y: 312, from: 'deep_clean' }),
  charm('bottom_pile', 18, { x: 332, y: 276, from: 'narrow_counter' }),
  charm('look_alikes', 10, { x: 234, y: 262, from: 'deep_clean' }),
  { id: 'cat', name: 'Cat corner', bough: 'kitchen', x: 180, y: 384, icon: 'tree_cat', levels: [{ cost: 14, says: 'A cat, and its toys to tidy' }] },
  { id: 'herbs', name: 'Herb window', bough: 'kitchen', x: 181, y: 304, from: 'cat', icon: 'tree_herbs', levels: [{ cost: 16, says: 'A sunny sill, and plants to tidy' }] },
  { id: 'letters', name: 'Letter rack', bough: 'kitchen', x: 180, y: 222, from: 'herbs', icon: 'tree_letters', levels: [{ cost: 18, says: 'A stand for the mail, and mail to tidy' }] },
  { id: 'fridge', name: 'Fridge', bough: 'kitchen', x: 237, y: 194, from: 'letters', icon: 'tree_fridge', levels: [{ cost: 22, says: 'A cold little fridge, and ice pops to tidy' }] },
];

/** Coins left over that make one keepsake, by level of the Cookie jar, and the most it gives a run. */
export const JAR = { coins: [10, 6], most: 3 };

/** What the tree of 0.44 also sold, for the shop there was partway through a run: given back since, and kept for runs begun with them. */
const GONE: readonly Pick<TreeNode, 'id' | 'levels' | 'helps'>[] = [
  { id: 'haggler', levels: costs(() => '', 3, 10), helps: (c, n) => ({ ...c, freeRerolls: c.freeRerolls + 1, shopOffers: c.shopOffers + (n > 1 ? 1 : 0) }) },
  { id: 'jar', levels: costs(() => '', 6, 14), helps: (c, n) => ({ ...c, jar: JAR.coins[n - 1]! }) },
];

export const treeById = (id: string) => TREE.find((n) => n.id === id);

/** Levels owned, by node id. */
export type TreeLevels = Readonly<Record<string, number>>;

export const levelIn = (levels: TreeLevels, n: Pick<TreeNode, 'id' | 'levels' | 'free'>): number => Math.min(n.levels.length, Math.max(n.free ?? 0, levels[n.id] ?? 0));

/** The part of what's owned that a run takes with it: the helpers and the furniture. */
export function helpersIn(levels: TreeLevels): Record<string, number> {
  const out: Record<string, number> = {};
  for (const n of [...TREE, ...GONE]) if ((n.helps || ('bough' in n && n.bough === 'kitchen')) && levelIn(levels, n) > 0) out[n.id] = levelIn(levels, n);
  return out;
}

/** What those helpers make of a run. */
export const withHelpers = (levels: TreeLevels, c: RunConfig): RunConfig =>
  [...TREE, ...GONE].reduce((acc, n) => (n.helps && levels[n.id] ? n.helps(acc, levels[n.id]!) : acc), c);
