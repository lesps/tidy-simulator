import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { CATALOG } from '../src/data/catalog';
import { kitchenCategoryOf } from '../src/data/categories';
import { LOOKALIKE_CATEGORIES, LOOKALIKES, lookalikesFor } from '../src/data/lookalikes';
import { buildBigStop } from '../src/gen/BigStop';
import { DifficultyCurve } from '../src/gen/DifficultyCurve';
import { Level } from '../src/core/Level';
import { PlayerModel } from '../src/gen/PlayerModel';
import { Rng } from '../src/gen/Rng';
import { KITCHEN } from '../src/data/rooms';
import { TURNED_SET } from '../src/data/kitchenAngled';
import { Run } from '../src/run/Run';
import { LOOKALIKE_BASE, LOOKALIKE_MOST, LOOKALIKE_PER_WORKLOAD } from '../src/run/Modifier';
import { faceCastOf } from '../src/render/Faces';
import { SIGN_SHAKE, signShakeAt } from '../src/render/BoardView';

const man = JSON.parse(readFileSync('public/art/manifest.json', 'utf8'));
const art = (k: string) => man.items[k] ?? {};
const curve = new DifficultyCurve();

describe('the Kitchen lookalikes', () => {
  it('each passes for a kind of another sorting category, and belongs to one of its own', () => {
    expect(LOOKALIKES.length).toBeGreaterThanOrEqual(10);
    expect(LOOKALIKES).toContainEqual({ id: 'coloured_pencil', twin: 'birthday_candles' });
    for (const l of LOOKALIKES) {
      expect(CATALOG.get(l.id).imitates).toBe(l.twin);
      const own = kitchenCategoryOf(l.id);
      const looks = kitchenCategoryOf(l.twin);
      expect(own, l.id).toBeDefined();
      expect(looks, l.twin).toBeDefined();
      expect(own).not.toBe(looks);
    }
  });

  it('wears its twin’s face, at the same odds', () => {
    const info = (id: string) => man.items[id];
    for (const l of LOOKALIKES) {
      const mine = faceCastOf(l.id, info, l.id, CATALOG.get(l.id).imitates);
      const theirs = faceCastOf(l.twin, info);
      expect(mine === undefined, l.id).toBe(theirs === undefined);
      if (theirs) expect(mine![3], l.id).toBe(theirs[3]);
    }
    // Where the art drew the lookalike's own face (the button, the ping-pong ball), it sits there.
    expect(faceCastOf('ping_pong_ball', info, 'ping_pong_ball', 'egg')![0]).toBeCloseTo(faceCastOf('ping_pong_ball', info)![0]!);
  });
});

describe('lookalikes in a sorting stop', () => {
  const p = { ...curve.profileAt(0.5), lookalikes: 0.08 };
  const stop = buildBigStop('la-a', p, art, { plan: 'a', turned: true, set: TURNED_SET, categories: true });
  const fakes = stop.spec.items.filter((it) => CATALOG.get(it.kind).imitates);

  it('turns about the asked share of the room into lookalikes, each where its twin was and drawn like it until its art is in', () => {
    const share = fakes.length / stop.spec.items.length;
    expect(share).toBeGreaterThan(0.05);
    expect(share).toBeLessThan(0.11);
    // The plans place the pencil and the party blowers in places of their own; the rest are drawn as themselves.
    for (const it of fakes) expect(it.look === undefined || it.look === it.kind || it.look === `turned_${it.kind}`, it.kind).toBe(true);
    expect(fakes.some((it) => it.kind === 'coloured_pencil')).toBe(true);
  });

  it('still ends spotless, with baskets for the lookalikes’ own categories', () => {
    const lv = Level.fromSpec(stop.spec);
    for (const s of stop.witness) lv.step(s);
    expect(lv.isComplete).toBe(true);
    const cats = new Set(stop.spec.baskets.map((b) => b[0]!.slice(4)));
    for (const it of fakes) expect(cats.has(kitchenCategoryOf(it.kind)!)).toBe(true);
  });

  it('spreads the lookalikes’ own new categories through the room from soon after the start', () => {
    const own = new Set<string>(LOOKALIKE_CATEGORIES);
    const sizes = stop.spec.baskets.map((b) => b.length);
    const all = sizes.reduce((a, b) => a + b, 0);
    const first = stop.spec.baskets.findIndex((b) => own.has(b[0]!.slice(4)));
    const before = sizes.slice(0, first).reduce((a, b) => a + b, 0) / all;
    expect(before).toBeGreaterThan(0.03);
    expect(before).toBeLessThan(0.3);
  });

  it('mostly keeps a lookalike’s own basket off the shelf while its twin’s is up, so a guess by looks goes to the tray', () => {
    const cats = stop.spec.baskets.map((b) => b[0]!.slice(4));
    const pairs = new Set(fakes.map((it) => `${kitchenCategoryOf(it.kind)}|${kitchenCategoryOf(CATALOG.get(it.kind).imitates!)}`));
    let together = 0;
    let windows = 0;
    for (let i = 0; i + 3 <= cats.length; i++) {
      const w = new Set(cats.slice(i, i + 3));
      windows++;
      for (const pr of pairs) if (pr.split('|').every((c) => w.has(c))) together++;
    }
    expect(together / windows).toBeLessThan(0.15);
  });

  it('without the rule asking, only the ones the plans place themselves (the pencils and party blowers)', () => {
    const plain = buildBigStop('la-a', { ...p, lookalikes: 0 }, art, { plan: 'a', turned: true, set: TURNED_SET, categories: true });
    const kinds = new Set(plain.spec.items.filter((it) => CATALOG.get(it.kind).imitates).map((it) => it.kind));
    expect([...kinds].sort()).toEqual(['coloured_pencil', 'party_blower']);
  });

  it('fools the simulated player at the rate asked, never with the rate at 0', () => {
    const play = (fooled: number) => {
      const lv = Level.fromSpec(stop.spec);
      const m = new PlayerModel(undefined, undefined, undefined, undefined, fooled);
      const rng = Rng.fromString('fool');
      let wrong = 0;
      for (let i = 0; i < 400 && !lv.isOver; i++) {
        const mv = m.move(lv, rng);
        const it = lv.pile.get(mv.itemId);
        const ev = lv.place(mv.itemId, mv.dest);
        if (it && CATALOG.get(it.kind).imitates && ev.some((e) => e.type === 'toTray') && m.fooledBy(it.id, lv)) wrong++;
      }
      return wrong;
    };
    expect(play(0)).toBe(0);
    expect(play(1)).toBeGreaterThan(0);
  });

  it('fools her once per lookalike: after it has been in the tray she knows it, even when a spill puts it back', () => {
    const lv = Level.fromSpec(stop.spec);
    const m = new PlayerModel(undefined, undefined, undefined, undefined, 1);
    const fake = lv.pile.items().find((it) => CATALOG.get(it.kind).imitates)!;
    expect(m.fooledBy(fake.id, lv)).toBe(true);
    lv.tray.add(fake.id, fake.kind);
    m.choose(lv, Rng.fromString('seen'));
    lv.tray.remove(fake.id);
    expect(m.fooledBy(fake.id, lv)).toBe(false);
  });
});

describe('how many lookalikes a run asks for', () => {
  const base = { seed: 'w', perk: null, areas: KITCHEN.areas, pool: [], big: 'kitchen:counter', only: true, plans: ['a'], turned: true, turnedSet: TURNED_SET, sorting: true };
  it('a few at workload 0, more with each point of workload, more with Look-alikes, never past the most', () => {
    const at = (trinkets: string[], spring = 0) => Run.start({ ...base, trinkets, spring }).profileFor().lookalikes!;
    expect(at([])).toBeCloseTo(LOOKALIKE_BASE);
    expect(at(['small_tray'])).toBeCloseTo(LOOKALIKE_BASE + 2 * LOOKALIKE_PER_WORKLOAD);
    expect(at(['look_alikes'])).toBeGreaterThan(at(['deep_clean']));
    expect(at(['small_tray', 'narrow_counter', 'quick_tidy', 'deep_clean', 'look_alikes'], 12)).toBeLessThanOrEqual(LOOKALIKE_MOST + 1e-9);
    expect(Run.start({ ...base, trinkets: ['look_alikes'] }).heat).toBe(1);
  });

  it('none for runs that sort by kinds', () => {
    expect(lookalikesFor(false, 0.08)).toBe(0);
  });
});

describe('a lookalike in the tray', () => {
  it('makes the basket it passed for shake its sign, left and right, then settle', () => {
    const at = Array.from({ length: 20 }, (_, i) => signShakeAt((i / 20) * SIGN_SHAKE));
    expect(Math.min(...at)).toBeLessThan(-1);
    expect(Math.max(...at)).toBeGreaterThan(1);
    expect(signShakeAt(SIGN_SHAKE + 0.01)).toBe(0);
    expect(signShakeAt(-1)).toBe(0);
  });

});
