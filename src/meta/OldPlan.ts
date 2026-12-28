import type { TreeLevels } from '../data/tree';

/** What a save owns on the upgrade tree, and what it paid for each. */
export interface Owned {
  tree: Record<string, number>;
  paid: Record<string, number>;
}

/**
 * Where what the house plan sold before the upgrade tree (0.43 and earlier) grows now, at the price paid
 * for it. Anything it sold that isn't here only made coins or workload that did nothing (four of the shop's
 * tools, Pocket change, spring cleaning): leaving it out gives its keepsakes back. Clean streak is in every
 * shop now, so it's given back too.
 */
const MOVED: Readonly<Record<string, readonly [id: string, level: number, cost: number][]>> = {
  slot_2: [['hooks', 1, 2]],
  slot_3: [['hooks', 2, 4]],
  slot_4: [['hooks', 3, 6]],
  trinket_deep_clean: [['deep_clean', 1, 1]],
  trinket_bottom_pile: [['bottom_pile', 1, 2]],
  trinket_look_alikes: [['look_alikes', 1, 1]],
  trinket_narrow_counter: [['narrow_counter', 1, 2]],
  trinket_bargain_hunter: [['haggler', 2, 2]],
  trinket_second_wind: [['broom', 1, 2]],
  tool_wider_counter: [['shelf', 1, 3]],
  perk_toolbelt: [['undo', 1, 1], ['magnifier', 1, 1]],
  perk_haggler: [['haggler', 1, 2]],
};

/** What an older save's house plan becomes. Anyone who has finished a run had the Cozy blanket for nothing: its tray slot is a gift. */
export function fromOldPlan(bought: readonly string[], runs: number): Owned {
  const tree: Record<string, number> = runs > 0 ? { tray: 1 } : {};
  const paid: Record<string, number> = {};
  for (const id of bought)
    for (const [node, level, cost] of MOVED[id] ?? []) {
      tree[node] = Math.max(tree[node] ?? 0, level);
      paid[node] = (paid[node] ?? 0) + cost;
    }
  return { tree, paid };
}

/** Two saves' trees as one: the further grown branch of each, at what it cost. */
export function mergeOwned(a: Owned, b: Owned): Owned {
  const tree: Record<string, number> = {};
  const paid: Record<string, number> = {};
  const at = (o: TreeLevels, id: string) => o[id] ?? 0;
  for (const id of new Set([...Object.keys(a.tree), ...Object.keys(b.tree)])) {
    const [x, y] = [at(a.tree, id), at(b.tree, id)];
    tree[id] = Math.max(x, y);
    const cost = x === y ? Math.min(at(a.paid, id), at(b.paid, id)) : at((x > y ? a : b).paid, id);
    if (cost > 0) paid[id] = cost;
  }
  return { tree, paid };
}
