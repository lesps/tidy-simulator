import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Run } from '../src/run/Run';
import { Level } from '../src/core/Level';
import { PlayerModel } from '../src/gen/PlayerModel';
import { Rng } from '../src/gen/Rng';
import { KITCHEN } from '../src/data/rooms';
import { CATALOG } from '../src/data/catalog';

/** Big Kitchen runs saved by 0.32.0 and by 0.33.0, 40 moves in (one per plan), made with each version's own code and art. */
const saves = (['0.32', '0.33'] as const).flatMap((v) => (JSON.parse(readFileSync(`test/fixtures/runs-${v}.json`, 'utf8')) as { plan: string; set: number; run: unknown; level: unknown }[]).map((s) => ({ ...s, v })));
const man = JSON.parse(readFileSync('public/art/manifest.json', 'utf8'));
const has = (id: string) => !!(man.items[id] ?? man.ui[id]);

describe('runs saved by earlier versions keep their own room', () => {
  for (const s of saves) {
    it(`${s.v}, plan ${s.plan}: opens on the room it began in, with every picture it draws, and plays on`, () => {
      const run = Run.fromState(JSON.parse(JSON.stringify(s.run)), new Set(KITCHEN.areas.map((a) => a.id)))!;
      expect(run).toBeTruthy();
      expect(run.state.turnedSet).toBe(s.set);
      const lv = Level.fromState(JSON.parse(JSON.stringify(s.level)));
      const spec = lv.toSpec();
      expect(spec.backdrop?.sprite).toBe(`trn${s.set}_kitchen_plan_${s.plan}_room`);
      for (const f of spec.furniture ?? []) expect(has(f.sprite), f.sprite).toBe(true);
      for (const it of lv.pile.items()) {
        expect(CATALOG.has(it.kind), it.kind).toBe(true);
        expect(has(it.look ?? it.kind), it.look ?? it.kind).toBe(true);
      }
      // Its baskets still take what they took: the stop keeps the categories it began with.
      if (s.v === '0.32') expect(lv.queue.baskets[0]!.categories.cake_stand ?? 'plates').toBe('plates');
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
