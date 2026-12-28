import { STYLES } from './furniture';
import { FUTURE_ROOMS, RUN_ROOMS } from './rooms';

/** What buying a house plan node opens up. */
export type Unlock =
  | { type: 'room'; id: string }
  | { type: 'style'; room: string; style: string };

export interface PlanNode {
  id: string;
  name: string;
  blurb: string;
  branch: 'Rooms' | 'Furniture';
  cost: number;
  requires: string[];
  unlock: Unlock;
}

/**
 * The house plan: rooms for the deck and furniture styles, which only change how a room looks. It is kept
 * for the old square-on game (`?flat`); what makes runs different grows on the upgrade tree (tree.ts).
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
];

export const planById = (id: string) => PLAN.find((n) => n.id === id);
