import { Room } from '../meta/Room';
import { KITCHEN_KINDS, LIVING_ROOM_KINDS } from './catalog';

export const KITCHEN = new Room('kitchen', 'Kitchen', KITCHEN_KINDS.map((k) => k.id), 12, 24, [
  { name: 'Counter', background: 'bg_kitchen' },
  { name: 'Pantry', background: 'bg_kitchen_blue' },
  { name: 'Breakfast table', background: 'bg_kitchen_butter' },
]);

export const LIVING_ROOM = new Room('living_room', 'Living room', LIVING_ROOM_KINDS.map((k) => k.id), 12, 24, [
  { name: 'Sofa', background: 'bg_living_room' },
  { name: 'Bookshelf', background: 'bg_living_room_blue' },
  { name: 'Coffee table', background: 'bg_living_room_green' },
]);

/** The campaign's rooms, in order. */
export const ROOMS: Room[] = [KITCHEN];

/**
 * Rooms a run can add to its deck through the house plan. A room is only offered once its
 * art is in the manifest; until then the plan shows it as coming soon.
 */
export const RUN_ROOMS: Room[] = [KITCHEN, LIVING_ROOM];

/** Rooms planned but not yet drawn or written, shown as coming soon on the house plan. */
export const FUTURE_ROOMS = [
  { id: 'bedroom', name: 'Bedroom' },
  { id: 'study', name: 'Study' },
  { id: 'bathroom', name: 'Bathroom' },
  { id: 'craft_room', name: 'Craft room' },
  { id: 'garage', name: 'Garage' },
  { id: 'attic', name: 'Attic' },
];
