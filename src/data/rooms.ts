import { Room } from '../meta/Room';
import { KITCHEN_KINDS } from './catalog';

export const KITCHEN = new Room('kitchen', 'Kitchen', KITCHEN_KINDS.map((k) => k.id));

export const ROOMS: Room[] = [KITCHEN];
