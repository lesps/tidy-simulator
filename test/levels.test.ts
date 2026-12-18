import { describe, expect, it } from 'vitest';
import levels from '../src/data/levels.json';
import { ROOMS } from '../src/data/rooms';
import { Level } from '../src/core/Level';
import { GENERATOR_VERSION, LevelSpec } from '../src/gen/LevelGenerator';
import { Grader } from '../src/gen/Grader';
import { Rng } from '../src/gen/Rng';

const baked = levels as unknown as Record<string, LevelSpec[]>;

describe('baked campaign levels', () => {
  it('has every level of every room, from the current generator', () => {
    for (const room of ROOMS) {
      const list = baked[room.id]!;
      expect(list).toHaveLength(room.levelCount);
      for (const spec of list) expect(spec.version).toBe(GENERATOR_VERSION);
    }
  });

  it('only uses the room’s items, and every item fills one basket slot', () => {
    for (const room of ROOMS) {
      for (const spec of baked[room.id]!) {
        const kinds = new Set(room.kinds);
        expect(spec.items.every((i) => kinds.has(i.kind))).toBe(true);
        expect(spec.baskets.flat().length).toBe(spec.items.length);
      }
    }
  });

  it('can be cleared with 3 stars', () => {
    const grader = new Grader(40);
    for (const room of ROOMS) {
      baked[room.id]!.forEach((spec, n) => {
        const g = grader.grade(Level.fromSpec(spec), Rng.fromString(`check:${n}`));
        expect(g.threeStarRate, `${room.id} level ${n + 1}`).toBeGreaterThan(0);
      });
    }
  });
});
