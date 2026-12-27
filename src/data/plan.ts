import { STYLES } from './furniture';
import { FUTURE_ROOMS, RUN_ROOMS } from './rooms';

/** What buying a house plan node opens up. */
export type Unlock =
  | { type: 'room'; id: string }
  | { type: 'tool'; id: string }
  | { type: 'trinket'; id: string }
  | { type: 'slot' }
  | { type: 'perk'; id: string }
  | { type: 'spring' }
  | { type: 'style'; room: string; style: string };

/** A record a feat node needs before it can be bought. */
export interface Feat {
  stat: 'bestStreak' | 'runsWon' | 'bestHeat';
  min: number;
  label: string;
}

export interface PlanNode {
  id: string;
  name: string;
  blurb: string;
  branch: 'Rooms' | 'Furniture' | 'House rules' | 'Tools' | 'Perks' | 'Spring cleaning';
  cost: number;
  requires: string[];
  feat?: Feat;
  unlock: Unlock;
}

/**
 * The house plan: keepsakes buy nodes, and nodes only widen choice (more rooms in the deck,
 * more trinkets and slots, more tools in the shop, a perk to pick) or change how a room looks
 * (furniture styles). None makes runs easier on its own. A new node is one entry here.
 */
export const PLAN: readonly PlanNode[] = [
  ...RUN_ROOMS.slice(1).map((r, i): PlanNode => ({ id: `room_${r.id}`, name: r.name, blurb: `Adds the ${r.name.toLowerCase()} to the deck.`, branch: 'Rooms', cost: 3 + Math.floor(i / 2), requires: [], unlock: { type: 'room', id: r.id } })),
  ...FUTURE_ROOMS.map((r): PlanNode => ({ id: `room_${r.id}`, name: r.name, blurb: `Adds the ${r.name.toLowerCase()} to the deck.`, branch: 'Rooms', cost: 3, requires: [], unlock: { type: 'room', id: r.id } })),
  ...RUN_ROOMS.flatMap((r) =>
    STYLES.slice(1).map((st, i): PlanNode => ({
      id: `style_${r.id}_${st.id}`,
      name: `${st.name} ${r.name.toLowerCase()}`,
      blurb: `${st.name} furniture for the ${r.name.toLowerCase()}. Looks only.`,
      branch: 'Furniture',
      cost: 2 + i,
      requires: r.id === 'kitchen' ? [] : [`room_${r.id}`],
      unlock: { type: 'style', room: r.id, style: st.id },
    })),
  ),
  { id: 'slot_2', name: 'Two house rules', blurb: 'Set two house rules for a run.', branch: 'House rules', cost: 2, requires: [], unlock: { type: 'slot' } },
  { id: 'slot_3', name: 'Three house rules', blurb: 'Set three house rules for a run.', branch: 'House rules', cost: 4, requires: ['slot_2'], unlock: { type: 'slot' } },
  { id: 'slot_4', name: 'Four house rules', blurb: 'Set four house rules for a run.', branch: 'House rules', cost: 6, requires: ['slot_3'], unlock: { type: 'slot' } },
  { id: 'trinket_deep_clean', name: 'Deep clean', blurb: 'House rule: a much messier Kitchen, with one more shop. +2 workload.', branch: 'House rules', cost: 1, requires: [], unlock: { type: 'trinket', id: 'deep_clean' } },
  { id: 'trinket_bottom_pile', name: 'Bottom of the pile', blurb: 'House rule: baskets ask for what lies underneath. +3 workload.', branch: 'House rules', cost: 2, requires: ['trinket_deep_clean'], unlock: { type: 'trinket', id: 'bottom_pile' } },
  { id: 'trinket_look_alikes', name: 'Look-alikes', blurb: 'House rule: more lookalikes. +1 workload.', branch: 'House rules', cost: 1, requires: [], unlock: { type: 'trinket', id: 'look_alikes' } },
  { id: 'trinket_narrow_counter', name: 'Narrow counter', blurb: 'House rule: one less basket. +3 workload.', branch: 'House rules', cost: 2, requires: ['trinket_deep_clean'], unlock: { type: 'trinket', id: 'narrow_counter' } },
  { id: 'trinket_bargain_hunter', name: 'Bargain hunter', blurb: 'House rule: a 4th shop offer at higher prices.', branch: 'House rules', cost: 2, requires: [], unlock: { type: 'trinket', id: 'bargain_hunter' } },
  { id: 'trinket_second_wind', name: 'Second wind', blurb: 'House rule: one lost stop is forgiven. -2 workload.', branch: 'House rules', cost: 2, requires: [], unlock: { type: 'trinket', id: 'second_wind' } },
  { id: 'tool_sweet_tooth', name: 'Sweet tooth', blurb: 'Shop tool: coins for sweets.', branch: 'Tools', cost: 1, requires: [], unlock: { type: 'tool', id: 'sweet_tooth' } },
  { id: 'tool_wider_counter', name: 'Wider counter', blurb: 'Shop tool: one more basket on screen.', branch: 'Tools', cost: 3, requires: [], unlock: { type: 'tool', id: 'wider_counter' } },
  { id: 'tool_clean_streak', name: 'Clean streak', blurb: 'Shop tool: a Magnifier for every combo.', branch: 'Tools', cost: 2, requires: ['tool_neat_freak'], unlock: { type: 'tool', id: 'clean_streak' } },
  { id: 'tool_sorting_tray', name: 'Sorting tray', blurb: 'Shop tool: parking keeps your streak.', branch: 'Tools', cost: 2, requires: [], unlock: { type: 'tool', id: 'sorting_tray' } },
  { id: 'tool_overtime', name: 'Overtime', blurb: 'Shop tool: coins for workload.', branch: 'Tools', cost: 2, requires: [], unlock: { type: 'tool', id: 'overtime' } },
  { id: 'tool_neat_freak', name: 'Neat freak', blurb: 'Shop tool: big coins for combos.', branch: 'Tools', cost: 2, requires: [], feat: { stat: 'bestStreak', min: 5, label: 'Close 5 baskets in a row' }, unlock: { type: 'tool', id: 'neat_freak' } },
  { id: 'perk_pocket_change', name: 'Pocket change', blurb: 'Perk: start runs with 4 coins.', branch: 'Perks', cost: 1, requires: [], unlock: { type: 'perk', id: 'pocket_change' } },
  { id: 'perk_toolbelt', name: 'Toolbelt', blurb: 'Perk: start with an Undo and a Magnifier.', branch: 'Perks', cost: 2, requires: ['perk_pocket_change'], unlock: { type: 'perk', id: 'toolbelt' } },
  { id: 'perk_haggler', name: 'Haggler', blurb: 'Perk: a free reroll at every shop.', branch: 'Perks', cost: 2, requires: ['perk_pocket_change'], feat: { stat: 'runsWon', min: 3, label: 'Finish 3 runs' }, unlock: { type: 'perk', id: 'haggler' } },
];

export const planById = (id: string) => PLAN.find((n) => n.id === id);

/** Spring cleaning never runs out: each level is one more point of workload any run can take on, a keepsake dearer than the last. */
export const SPRING_BASE = 3;
export const springCost = (level: number) => SPRING_BASE + level;
export const SPRING_PREFIX = 'spring_';

export function springNode(bought: number): PlanNode {
  const level = bought + 1;
  return {
    id: `${SPRING_PREFIX}${level}`,
    name: `Spring cleaning ${level}`,
    blurb: bought === 0 ? 'Runs can take on a point of workload beyond the house rules: harder stops, more coins, and keepsakes past workload 8.' : `One more point of workload for runs, ${level} in all.`,
    branch: 'Spring cleaning',
    cost: springCost(bought),
    requires: [],
    unlock: { type: 'spring' },
  };
}
