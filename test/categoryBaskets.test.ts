import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Level } from '../src/core/Level';
import { Basket, CATEGORY } from '../src/core/Basket';
import { isMatchingSet } from '../src/run/Scorer';
import { CATALOG } from '../src/data/catalog';
import { KITCHEN_CATEGORIES, kitchenCategoryOf } from '../src/data/categories';
import { KITCHEN_TURNED } from '../src/data/kitchenAngled';
import { kindsFor } from '../src/gen/SceneStop';
import { buildBigStop } from '../src/gen/BigStop';
import { DifficultyCurve } from '../src/gen/DifficultyCurve';
import { KITCHEN } from '../src/data/rooms';
import { TOOLS } from '../src/data/tools';
import { DEEP_CLEAN_HARDER, LONG_EASIER, Run, SMALL_HARDER, SORT_LONG_EASIER, SORT_SMALL_HARDER } from '../src/run/Run';
import { TURNED_SET } from '../src/data/kitchenAngled';

const man = JSON.parse(readFileSync('public/art/manifest.json', 'utf8'));
const art = (k: string) => man.items[k] ?? {};
const curve = new DifficultyCurve();
const catOfWant = (w: string) => (w.startsWith(CATEGORY) ? w.slice(CATEGORY.length) : null);

describe('the Kitchen categories', () => {
  it('puts every kind the turned plans use in exactly one category', () => {
    const used = new Set(Object.values(KITCHEN_TURNED.slots).flat().flatMap((s) => kindsFor(s.accepts, CATALOG)));
    const seen = new Map<string, number>();
    for (const c of KITCHEN_CATEGORIES) for (const k of c.kinds) seen.set(k, (seen.get(k) ?? 0) + 1);
    expect([...seen.values()].every((n) => n === 1)).toBe(true);
    for (const k of used) expect(kitchenCategoryOf(k), k).toBeDefined();
    for (const k of seen.keys()) expect(CATALOG.has(k), k).toBe(true);
  });
});

describe('baskets that ask for a category and a number', () => {
  const stops = ['a', 'b', 'c'].map((plan) => buildBigStop(`cat-${plan}`, curve.profileAt(0.4), art, { plan, turned: true, set: 2, categories: true }));

  it('asks each basket for one category, with sizes that grow through the room', () => {
    for (const { spec } of stops) {
      for (const b of spec.baskets) {
        expect(new Set(b).size).toBe(1);
        expect(catOfWant(b[0]!)).not.toBeNull();
        expect(b.length).toBeGreaterThanOrEqual(1);
      }
      const sizes = spec.baskets.map((b) => b.length);
      const third = Math.floor(sizes.length / 3);
      const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
      // The middle of the room asks for more at a time than its start; its end mops up what's left.
      expect(avg(sizes.slice(third, 2 * third))).toBeGreaterThan(avg(sizes.slice(0, third)));
      expect(Math.max(...sizes.slice(0, third))).toBeLessThanOrEqual(5);
      expect(Math.max(...sizes.slice(third))).toBeGreaterThanOrEqual(6);
    }
  });

  it('wants exactly what the room holds, a stack counting as one thing, so it ends spotless', () => {
    for (const { spec } of stops) {
      const held = new Map<string, number>();
      for (const it of spec.items) held.set(spec.categories![it.kind]!, (held.get(spec.categories![it.kind]!) ?? 0) + 1);
      const wanted = new Map<string, number>();
      for (const b of spec.baskets) wanted.set(catOfWant(b[0]!)!, (wanted.get(catOfWant(b[0]!)!) ?? 0) + b.length);
      expect(wanted).toEqual(held);
    }
  });

  it('never shows two open baskets for the same category, along the perfect run', () => {
    for (const { spec, witness } of stops) {
      const lv = Level.fromSpec(spec);
      for (const s of witness) {
        const cats = lv.queue.visible().map((b) => b.wants[0]);
        expect(new Set(cats).size).toBe(cats.length);
        lv.step(s);
      }
      expect(lv.isComplete).toBe(true);
      expect(lv.overflows).toBe(0);
    }
  });
});

describe('the signs', () => {
  it('has one word of at most 8 letters for each category, no two alike', () => {
    const signs = KITCHEN_CATEGORIES.map((c) => c.sign);
    expect(new Set(signs).size).toBe(signs.length);
    for (const w of signs) expect(w).toMatch(/^[A-Z][a-z]{1,7}$/);
  });
});

describe('a run keeps the basket rule it started with', () => {
  const setup = { seed: 'sort', trinkets: [], perk: null, areas: KITCHEN.areas, pool: TOOLS.map((t) => t.id), big: 'kitchen:counter', only: true, plans: ['a'], turned: true, turnedSet: TURNED_SET };
  const known = new Set(KITCHEN.areas.map((a) => a.id));
  it('a new run sorts by category, through a save; a run from before keeps baskets of kinds', () => {
    const r = Run.start({ ...setup, sorting: true });
    expect(r.state.sorting).toBe(true);
    expect(Run.fromState(JSON.parse(JSON.stringify(r.toState())), known)!.state.sorting).toBe(true);
    expect(Run.fromState(JSON.parse(JSON.stringify(Run.start(setup).toState())), known)!.state.sorting).toBeUndefined();
  });

  it('builds an old run’s stops with baskets of kinds', () => {
    const old = buildBigStop('kinds', curve.profileAt(0.4), art, { plan: 'b', turned: true, set: 2 });
    expect(old.spec.categories).toBeUndefined();
    expect(old.spec.baskets.every((b) => b.length === 3 && !b[0]!.startsWith(CATEGORY))).toBe(true);
  }, 60000);
});

describe('tools and house rules with sorting baskets', () => {
  it('shows three sorting baskets, and two with Narrow counter', () => {
    const p = curve.profileAt(0.4);
    const plain = buildBigStop('nc', p, art, { plan: 'c', turned: true, set: 2, categories: true });
    const narrow = buildBigStop('nc', { ...p, window: p.window - 1 }, art, { plan: 'c', turned: true, set: 2, categories: true });
    expect(plain.spec.window).toBe(3);
    expect(narrow.spec.window).toBe(2);
  }, 60000);

  it('counts a basket of one kind, or of one family, as a matching set', () => {
    const b = (got: string[]) => ({ got }) as unknown as Basket;
    expect(isMatchingSet(b(['apple', 'apple', 'apple']), CATALOG)).toBe(true);
    expect(isMatchingSet(b(['blueberry_muffin', 'bran_muffin']), CATALOG)).toBe(true);
    expect(isMatchingSet(b(['egg', 'egg']), CATALOG)).toBe(true);
    expect(isMatchingSet(b(['egg', 'cheese']), CATALOG)).toBe(false);
    expect(isMatchingSet(b(['blueberry_muffin', 'glazed_donut']), CATALOG)).toBe(false);
  });
});

describe('difficulty with sorting baskets', () => {
  it('makes Quick tidy harder and Long lease less eased than with baskets of kinds', () => {
    const base = { seed: 'k', perk: null, areas: KITCHEN.areas, pool: [], big: 'kitchen:counter', only: true, plans: ['a'], turned: true, turnedSet: TURNED_SET };
    const t = (trinkets: string[], sorting: boolean) => Run.start({ ...base, trinkets, ...(sorting ? { sorting: true } : {}) }).profileFor().t;
    expect(t(['quick_tidy'], true) - t(['quick_tidy'], false)).toBeCloseTo(SORT_SMALL_HARDER - SMALL_HARDER);
    expect(t(['long_lease'], true) - t(['long_lease'], false)).toBeCloseTo(LONG_EASIER - SORT_LONG_EASIER);
    expect(t([], true)).toBeCloseTo(t([], false));
  });
});

describe('house rules in the big Kitchen', () => {
  const base = { seed: 'h', perk: null, areas: KITCHEN.areas, pool: [], big: 'kitchen:counter', only: true, plans: ['a'], turned: true, turnedSet: TURNED_SET, sorting: true };
  it('Deep clean makes the Kitchen harder for its workload', () => {
    const t = (trinkets: string[]) => Run.start({ ...base, trinkets }).profileFor().t;
    expect(t(['deep_clean']) - t([])).toBeCloseTo(DEEP_CLEAN_HARDER);
  });

  it('Look-alikes adds its point of workload now that it adds lookalikes', () => {
    expect(Run.start({ ...base, trinkets: ['look_alikes'] }).heat).toBe(1);
  });
});

describe('categories that fit the kawaii pictures', () => {
  it('sorts the layer cake, berry pie and jellies with the cakes, the boiled egg with the eggs, and the colander with the tools', () => {
    for (const k of ['cake_stand', 'pie_dish', 'mould_ring', 'mould_fish', 'mould_castle', 'mould_rabbit']) expect(kitchenCategoryOf(k), k).toBe('cakes');
    expect(kitchenCategoryOf('egg_cup')).toBe('dairy');
    expect(kitchenCategoryOf('colander')).toBe('tools');
    expect(CATALOG.get('cake_stand').name).toBe('Layer cake');
    expect(CATALOG.get('egg_cup').name).toBe('Boiled egg');
  });

  it('a stop saved before the move keeps the categories it began with', () => {
    const stop = buildBigStop('keep-cats', curve.profileAt(0.4), art, { plan: 'a', turned: true, set: TURNED_SET, categories: true });
    const lv = Level.fromSpec({ ...stop.spec, categories: { ...stop.spec.categories, cake_stand: 'plates' } });
    const back = Level.fromState(JSON.parse(JSON.stringify(lv.toState())));
    expect(back.queue.baskets[0]!.categories.cake_stand).toBe('plates');
    expect(new Basket(0, [`${CATEGORY}plates`], undefined, false, back.queue.baskets[0]!.categories).fits('cake_stand')).toBe(true);
  });
});
