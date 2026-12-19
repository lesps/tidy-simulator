import type { RoomRule } from '../gen/RoomRules';

/** One part of a room a run can stop at; each has its own background tint. */
export interface Area {
  /** Unique across all rooms: `${roomId}:${name}`. */
  id: string;
  roomId: string;
  name: string;
  background: string;
}

export class Room {
  readonly areas: readonly Area[];

  constructor(
    readonly id: string,
    readonly name: string,
    readonly kinds: readonly string[],
    readonly levelCount = 12,
    /** Stars needed in this room to open the next one. */
    readonly starsToPass = 24,
    areas: readonly { name: string; background: string }[] = [{ name, background: `bg_${id}` }],
    /** The room's twist on the rules, applied to each generated level. */
    readonly rule?: RoomRule,
    /** Kinds that only come in through the twist (pairs, the key), kept out of the normal mix. */
    readonly twistKinds: readonly string[] = [],
  ) {
    this.areas = areas.map((a) => ({ id: `${id}:${a.name.toLowerCase().replace(/\W+/g, '_')}`, roomId: id, ...a }));
  }

  /** Kinds the generator mixes into piles; twist-only kinds are added by the twist. */
  get pool(): string[] {
    return this.kinds.filter((k) => !this.twistKinds.includes(k));
  }

  get maxStars(): number {
    return this.levelCount * 3;
  }

  /** The sprites a room needs before it can be played. */
  get art(): string[] {
    return [...new Set([...this.areas.map((a) => a.background), ...this.kinds])];
  }
}
