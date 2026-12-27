import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Run } from '../src/run/Run';
import { Level } from '../src/core/Level';
import { SeenPile } from '../src/core/Pile';
import { PlayerModel } from '../src/gen/PlayerModel';
import { Rng } from '../src/gen/Rng';
import { KITCHEN } from '../src/data/rooms';

/** Big Kitchen runs saved by 0.37.0, 40 moves in, one per plan, made with that version's own code and art. */
const saves = JSON.parse(readFileSync('test/fixtures/runs-0.37.json', 'utf8')) as { plan: string; set: number; run: any; level: any; free: number[] }[];

describe('runs saved by 0.37.0 reopen as they were', () => {
  for (const s of saves) {
    it(`plan ${s.plan}: every thing and piece where it was, the same things free, the old covering rule, and it plays on`, () => {
      const run = Run.fromState(JSON.parse(JSON.stringify(s.run)), new Set(KITCHEN.areas.map((a) => a.id)))!;
      expect(run).toBeTruthy();
      expect(run.state.eye).toBeUndefined();
      const lv = Level.fromState(JSON.parse(JSON.stringify(s.level)));
      expect(lv.pile).not.toBeInstanceOf(SeenPile);
      const now = lv.toState();
      expect(now.pile).toEqual(s.level.pile);
      expect(now.furniture).toEqual(s.level.furniture);
      expect(lv.pile.freeItems().map((i) => i.id).sort((a, b) => a - b)).toEqual(s.free);
      if (s.plan === 'c') {
        // The third wall shelf moved in the art's new plan c; this run keeps it where it hung.
        const shelf = now.furniture!.find((f) => f.sprite.includes('wallshelf3'));
        expect(shelf, 'plan c keeps its third wall shelf').toBeTruthy();
        expect(shelf!.x).toBe(s.level.furniture.find((f: any) => f.sprite.includes('wallshelf3')).x);
      }
      const m = new PlayerModel();
      const rng = Rng.fromString('later');
      let moves = 0;
      while (!lv.isOver && moves < 600) {
        const mv = m.move(lv, rng);
        lv.place(mv.itemId, mv.dest);
        moves++;
      }
      expect(lv.isOver).toBe(true);
    });
  }
});
