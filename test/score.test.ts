import { describe, expect, it } from 'vitest';
import type { TapEvent } from '../src/core/Level';
import { KITCHEN } from '../src/data/rooms';
import { Meta } from '../src/meta/Meta';
import { MemoryStore } from '../src/meta/Store';
import { Run } from '../src/run/Run';
import { basketScore, gardenTimes, scoreOf, withGarden } from '../src/run/Score';
import { Scorer } from '../src/run/Scorer';

const areas = KITCHEN.areas;
const known = new Set(areas.map((a) => a.id));
const start = (o: object = {}) =>
  Run.start({ seed: 'score', trinkets: [], perk: null, areas, pool: [], big: 'kitchen:counter', only: true, plans: ['a', 'b'], turned: true, turnedSet: 4, sorting: true, singles: true, eye: true, dealt: true, flows: true, scores: true, tree: {}, ...o });
const again = (r: Run) => Run.fromState(JSON.parse(JSON.stringify(r.toState())), known)!;
const level = { level: { trayCapacity: 5, window: 3 }, undos: 0 } as never;
const tally = (points: number, clean: number) => ({ stars: 3, combos: 0, bestStreak: 1, parks: 0, sweets: 0, kinds: [], points, clean });

const fill: TapEvent[] = [{ type: 'toBasket', itemId: 1, basketId: 1, slot: 0 }, { type: 'basketClosed', basketId: 1 }];
const park: TapEvent[] = [{ type: 'toTray', itemId: 1 }];
const spill: TapEvent[] = [{ type: 'toTray', itemId: 1 }, { type: 'overflow', itemId: 1 }];
const part: TapEvent[] = [...fill, { type: 'partDone', part: 1 }];
const watch = (...moves: TapEvent[][]) => {
  const s = new Scorer(() => 'mug');
  for (const m of moves) s.record(m);
  return s;
};

describe('points in a room', () => {
  it('a basket is worth more the more were filled in a row before it, up to 20', () => {
    expect([1, 2, 3, 11, 12, 60].map(basketScore)).toEqual([10, 11, 12, 20, 20, 20]);
    expect(watch(fill, fill, fill).result().points).toBe(33);
    expect(watch(fill, fill, park, fill).result().points).toBe(31);
  });

  it('a part counts as clean when nothing spilled in it, the last one too', () => {
    expect(watch(part, part, [...fill, { type: 'complete', stars: 3 }]).result().clean).toBe(3);
    expect(watch(part, spill, part, [...fill, { type: 'complete', stars: 2 }]).result().clean).toBe(2);
  });

  it('a move taken back takes its points and its spill with it, and gives the row back', () => {
    const s = watch(fill, fill);
    s.record(spill);
    expect(s.currentStreak).toBe(0);
    s.undo();
    expect(s.currentStreak).toBe(2);
    s.record(part);
    expect(s.result()).toMatchObject({ points: 33, clean: 1 });
    s.undo();
    expect(s.result().points).toBe(21);
    expect(s.result().clean ?? 0).toBe(0);
    // A move that did nothing can't be taken back.
    s.record([{ type: 'blocked', itemId: 1, blockers: [2] }]);
    s.undo();
    expect(s.result().points).toBe(10);
  });

  it('is saved with the room', () => {
    const s = watch(fill, spill);
    const on = new Scorer(() => 'mug', JSON.parse(JSON.stringify(s.toState())));
    on.record(part);
    expect(on.result().points).toBe(20);
    expect(on.result().clean ?? 0).toBe(0);
  });
});

describe('the score of a run', () => {
  it('adds a tenth for each point of workload, and nothing off for an easier run', () => {
    const k = [{ baskets: 800, clean: 3 }];
    expect(scoreOf(k, 0)).toMatchObject({ baskets: 800, parts: 150, workload: 1, bare: 950 });
    expect(scoreOf(k, 5).bare).toBe(1425);
    expect(scoreOf(k, -1).bare).toBe(950);
  });

  it('is its better Kitchen, so a longer run is not worth more', () => {
    const r = start({ trinkets: ['long_lease'] });
    r.beginStop(level);
    r.finishStop(tally(700, 1));
    expect(r.score!.bare).toBe(Math.round(750 * (1 + 0.1 * Math.max(0, r.workload))));
    let s = again(r);
    s.beginStop(level);
    s.saveLevel(level, { ...tally(900, 3), streak: 4 });
    s = again(s);
    expect(s.score!.baskets).toBe(900);
    s.finishStop(tally(900, 3));
    expect(s.state.status).toBe('won');
    expect(again(s).score).toMatchObject({ baskets: 900, parts: 150 });
  });

  it('a lost or abandoned run is worth what it did', () => {
    for (const how of ['loseStop', 'giveUp'] as const) {
      const r = start();
      r.beginStop(level);
      r.saveLevel(level, { ...tally(300, 1), streak: 0 });
      const before = r.score!.bare;
      r[how]();
      expect(r.isOver).toBe(true);
      expect(r.score!.bare, how).toBe(before);
      expect(before).toBe(350);
    }
  });

  it('a run from before there were scores has none', () => {
    const r = start({ scores: undefined });
    r.beginStop(level);
    r.finishStop(tally(900, 3));
    expect(r.score).toBeNull();
    expect(again(r).score).toBeNull();
  });
});

describe('the best score', () => {
  it('is kept as it was played, so a garden never wins one and lifts it like any other', () => {
    const store = new MemoryStore();
    const m = new Meta(store);
    m.recordRun(true, 0, 3, 1000);
    m.recordRun(true, 0, 3, 950);
    expect(new Meta(store).data.records.bestScore).toBe(1000);
    expect(gardenTimes(0)).toBe(1);
    expect(withGarden(1000, 10)).toBe(1200);
    // The same play with a fuller garden is no record.
    expect(withGarden(950, 30)).toBeLessThan(withGarden(1000, 30));
  });

  it('survives a merge, and a save from before it starts at none', () => {
    const a = Meta.clean({ records: { runs: 3, runsWon: 3, bestHeat: 0, bestStreak: 2 } });
    expect(a.records.bestScore).toBe(0);
    const b = Meta.clean({ records: { ...a.records, bestScore: 1234 } });
    expect(Meta.merge(a, b).records.bestScore).toBe(1234);
  });
});
