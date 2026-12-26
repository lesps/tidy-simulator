import { describe, expect, it } from 'vitest';
import { outside } from '../src/core/outside';

describe('tests on every machine', () => {
  for (const time of ['first', 'second'])
    it(`play the same rooms at the same speed, the ${time} time too`, () => {
      const set = process.env.ROOMS ?? '1';
      expect([outside.seed(), outside.seed()]).toEqual([`test-${set}-0`, `test-${set}-1`]);
      const t = outside.clock();
      for (let i = 0, end = Date.now() + 5; Date.now() < end; i++);
      expect(outside.clock()).toBe(t);
    });
});
