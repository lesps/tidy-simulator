import type { RoomRule } from '../gen/RoomRules';
import { Room } from '../meta/Room';
import { ATTIC_KINDS, BATHROOM_KINDS, BEDROOM_KINDS, CRAFT_ROOM_KINDS, GARAGE_KINDS, ItemKindList, KITCHEN_KINDS, KITCHEN_PLAN_KINDS, LIVING_ROOM_KINDS, STUDY_KINDS } from './catalog';

// The big Kitchen's plan kinds are in the recipe box with the rest, but come only through the plans:
// kept out of the overhead mix the way a twist's kinds are.
export const KITCHEN = new Room(
  'kitchen',
  'Kitchen',
  [...KITCHEN_KINDS, ...KITCHEN_PLAN_KINDS].map((k) => k.id),
  [
    { name: 'Counter', background: 'bg_kitchen' },
    { name: 'Pantry', background: 'bg_kitchen_blue' },
    { name: 'Breakfast table', background: 'bg_kitchen_butter' },
  ],
  undefined,
  KITCHEN_PLAN_KINDS.map((k) => k.id),
);

export const LIVING_ROOM = new Room(
  'living_room',
  'Living room',
  LIVING_ROOM_KINDS.map((k) => k.id),
  [
    { name: 'Sofa', background: 'bg_living_room' },
    { name: 'Bookshelf', background: 'bg_living_room_blue' },
    { name: 'Coffee table', background: 'bg_living_room_green' },
  ],
  'categories',
);

/** Kinds that only appear through a twist: pair halves and the key. */
const twistOnly = (kinds: ItemKindList) => kinds.filter((k) => k.traits?.some((t) => t.startsWith('pair_') || t === 'key')).map((k) => k.id);

const room = (id: string, name: string, kinds: ItemKindList, areas: [string, string][], rule?: RoomRule) =>
  new Room(id, name, kinds.map((k) => k.id), areas.map(([n, background]) => ({ name: n, background })), rule, rule ? twistOnly(kinds) : []);

export const BEDROOM = room('bedroom', 'Bedroom', BEDROOM_KINDS, [['Bed', 'bg_bedroom'], ['Dresser', 'bg_bedroom_sage'], ['Closet', 'bg_bedroom_blue']], 'pairs');
export const STUDY = room('study', 'Study', STUDY_KINDS, [['Desk', 'bg_study'], ['Bookcase', 'bg_study_blue'], ['Window seat', 'bg_study_butter']], 'drawers');
export const BATHROOM = room('bathroom', 'Bathroom', BATHROOM_KINDS, [['Sink', 'bg_bathroom'], ['Bathtub', 'bg_bathroom_mint'], ['Vanity', 'bg_bathroom_dusk']], 'fragile');
export const CRAFT_ROOM = room('craft_room', 'Craft room', CRAFT_ROOM_KINDS, [['Sewing table', 'bg_craft_room'], ['Easel', 'bg_craft_room_blue'], ['Supply shelf', 'bg_craft_room_dusk']], 'dust');
export const ATTIC = room('attic', 'Attic', ATTIC_KINDS, [['Trunk', 'bg_attic'], ['Rafters', 'bg_attic_blue'], ['Wardrobe', 'bg_attic_dusk']], 'chest');
export const GARAGE = room('garage', 'Garage', GARAGE_KINDS, [['Workbench', 'bg_garage'], ['Tool wall', 'bg_garage_blue'], ['Storage shelves', 'bg_garage_butter']], 'boxes');

/**
 * Rooms a run can deal. The Kitchen is always in; each other room is bought on the house plan,
 * in this order of cost, and only offered once all of its art is in the manifest. A new room is
 * its items in the catalog, an entry here, and its art.
 */
export const RUN_ROOMS: Room[] = [KITCHEN, LIVING_ROOM, BEDROOM, STUDY, BATHROOM, CRAFT_ROOM, ATTIC, GARAGE];

/** Rooms planned but not yet drawn or written, shown as coming soon on the house plan. */
export const FUTURE_ROOMS: { id: string; name: string }[] = [];
