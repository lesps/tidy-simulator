import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildBigStop, type BigStopShape } from '../src/gen/BigStop';
import { DifficultyCurve } from '../src/gen/DifficultyCurve';
import { TURNED_SET, turnedSet } from '../src/data/kitchenAngled';
import { Run } from '../src/run/Run';
import { KITCHEN } from '../src/data/rooms';

const man = JSON.parse(readFileSync('public/art/manifest.json', 'utf8'));
const artOf = (k: string) => man.items[k] ?? {};
const bundles = turnedSet(TURNED_SET).bundles ?? {};
const stackIds = Object.keys(bundles);
const profile = new DifficultyCurve().profileAt(0.4);
const base: BigStopShape = { turned: true, set: TURNED_SET, categories: true };

describe('no x3 stacks in new runs', () => {
  it('the plans draw stacks of plates, bowls, boards and bananas', () => {
    expect(stackIds.sort()).toEqual(['banana_bunch', 'board_pile', 'bowl_nest', 'plate_stack']);
  });

  for (const plan of ['a', 'b', 'c']) {
    it(`plan ${plan}: each stack's place holds one ordinary plate, bowl, board or banana, with no count`, () => {
      for (const seed of ['s1', 's2', 's3']) {
        const old = buildBigStop(seed, profile, artOf, { ...base, plan }).spec.items as { kind: string; count?: number; look?: string }[];
        const now = buildBigStop(seed, profile, artOf, { ...base, plan, singles: true }).spec.items as { kind: string; count?: number; look?: string }[];
        const stacks = old.filter((it) => (it.count ?? 1) > 1);
        expect(stacks.length, 'the old way still makes stacks').toBeGreaterThan(0);
        expect(now.filter((it) => (it.count ?? 1) > 1)).toEqual([]);
        for (const it of now) expect(stackIds, it.look ?? it.kind).not.toContain(it.look ?? '');
        // Each stack became one thing of its base kind.
        for (const kind of new Set(stacks.map((s) => s.kind))) {
          const was = old.filter((it) => it.kind === kind).length;
          const is = now.filter((it) => it.kind === kind).length;
          expect(is, kind).toBeGreaterThanOrEqual(was - 1);
        }
      }
    });
  }

  it('new runs say so, and runs already saved keep their stacks', () => {
    const run = Run.start({ seed: 'x', trinkets: [], perk: null, areas: KITCHEN.areas, pool: [], big: 'kitchen:counter', only: true, plans: ['a'], turned: true, turnedSet: TURNED_SET, sorting: true, singles: true });
    expect(run.state.singles).toBe(true);
    const back = Run.fromState(run.toState(), new Set(['kitchen:counter']))!;
    expect(back.state.singles).toBe(true);
    const old = { ...run.toState() } as Record<string, unknown>;
    delete old.singles;
    expect(Run.fromState(old, new Set(['kitchen:counter']))!.state.singles).toBeUndefined();
  });
});
