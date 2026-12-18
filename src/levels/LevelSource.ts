import { CATALOG } from '../data/catalog';
import { Room } from '../meta/Room';
import { DifficultyCurve } from '../gen/DifficultyCurve';
import { LevelGenerator, LevelSpec } from '../gen/LevelGenerator';

/** Where a level to play comes from. */
export type LevelRef = { mode: 'campaign'; room: Room; index: number } | { mode: 'endless'; room: Room; counter: number };

export const campaignSeed = (room: Room, index: number) => `campaign:${room.id}:${index}`;
export const endlessSeed = (room: Room, counter: number) => `endless:${room.id}:${counter}`;

/**
 * Campaign levels are generated ahead of time (npm run bake) so everyone gets the same
 * hand-checked set; endless levels are generated on the device from a counter.
 */
export class LevelSource {
  private readonly curve = new DifficultyCurve();

  constructor(
    private readonly baked: Record<string, LevelSpec[]>,
    private readonly rooms: readonly Room[],
  ) {}

  get(ref: LevelRef): LevelSpec {
    if (ref.mode === 'campaign') {
      const spec = this.baked[ref.room.id]?.[ref.index];
      return spec ?? this.generate(ref.room, campaignSeed(ref.room, ref.index), ref.index, 160);
    }
    const roomIndex = this.rooms.indexOf(ref.room);
    const profile = this.curve.forEndless(roomIndex, ref.counter);
    return new LevelGenerator(CATALOG, ref.room.kinds, { playouts: 60 }).generate(endlessSeed(ref.room, ref.counter), profile).spec;
  }

  private generate(room: Room, seed: string, index: number, playouts: number): LevelSpec {
    const roomIndex = this.rooms.indexOf(room);
    const profile = this.curve.forLevel(roomIndex * room.levelCount + index);
    return new LevelGenerator(CATALOG, room.kinds, { playouts }).generate(seed, profile).spec;
  }
}
