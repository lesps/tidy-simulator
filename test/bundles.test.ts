import { describe, expect, it } from 'vitest';
import { Level } from '../src/core/Level';
import type { ItemData } from '../src/core/Item';

const far = (id: number, kind: string, extra: Partial<ItemData> = {}): ItemData => ({ id, kind, x: 0.1 + id * 0.3, y: 0.5, z: id, r: 0.04, ...extra });

describe('bundles: a stack picked up as one thing', () => {
  it('fills as many slots as it holds in one move, and closes the basket', () => {
    const lv = Level.fromSpec({ trayCapacity: 4, window: 2, items: [far(0, 'plate', { count: 3 }), far(1, 'mug'), far(2, 'mug'), far(3, 'mug')], baskets: [['plate', 'plate', 'plate'], ['mug', 'mug', 'mug']] });
    const ev = lv.place(0, { basket: 0 });
    expect(ev.map((e) => e.type)).toEqual(['toBasket', 'basketClosed']);
    expect(lv.queue.baskets[0]!.isFull).toBe(true);
  });

  it('only goes where there is room for all of it', () => {
    const lv = Level.fromSpec({ trayCapacity: 4, window: 2, items: [far(0, 'plate', { count: 2 }), far(1, 'plate'), far(2, 'plate'), far(3, 'plate')], baskets: [['plate', 'mug', 'mug'], ['plate', 'plate', 'plate']] });
    expect(lv.destinations(0)).toEqual([1]);
    expect(lv.place(0, { basket: 0 })).toEqual([]);
  });

  it('takes one tray slot, and leaves the tray once a basket has room for all of it', () => {
    const lv = Level.fromSpec({ trayCapacity: 4, window: 1, items: [far(0, 'plate', { count: 2 }), far(1, 'mug'), far(2, 'mug'), far(3, 'mug'), far(4, 'plate')], baskets: [['mug', 'mug', 'mug'], ['plate', 'plate', 'plate']] });
    lv.place(0, 'tray');
    expect(lv.tray.size).toBe(1);
    lv.place(1, { basket: 0 });
    lv.place(2, { basket: 0 });
    const ev = lv.place(3, { basket: 0 });
    expect(ev.some((e) => e.type === 'trayToBasket' && e.itemId === 0)).toBe(true);
    expect(lv.tray.size).toBe(0);
    expect(lv.queue.baskets[1]!.filled.filter(Boolean).length).toBe(2);
  });

  it('splits across the baskets on show when none has room for all of it, so loose ones never strand it', () => {
    // Loose plates took one slot in each basket: the stack of three can't go whole anywhere now.
    const lv = Level.fromSpec({
      trayCapacity: 4,
      window: 3,
      items: [far(0, 'plate', { count: 3 }), far(1, 'plate'), far(2, 'plate'), far(3, 'plate'), far(4, 'mug'), far(5, 'mug'), far(6, 'mug')],
      baskets: [['plate', 'plate', 'mug'], ['plate', 'plate', 'mug'], ['plate', 'plate', 'mug']],
    });
    for (const [id, b] of [[1, 0], [2, 1], [3, 2]] as const) lv.place(id, { basket: b });
    lv.place(0, 'tray');
    expect(lv.destinations(0)).toEqual([0, 1, 2]);
    const ev = lv.place(0, { basket: 1 });
    const into = ev.find((e) => e.type === 'trayToBasket')!;
    expect(into).toMatchObject({ basketId: 1, count: 1 });
    expect((into as { spread?: unknown[] }).spread).toHaveLength(2);
    expect(lv.queue.baskets.map((b) => b.room('plate'))).toEqual([0, 0, 0]);
    expect(lv.tray.size).toBe(0);
    // And from the tray by itself, once a basket closes.
    const lv2 = Level.fromSpec({
      trayCapacity: 4,
      window: 3,
      items: [far(0, 'plate', { count: 2 }), far(1, 'plate'), ...[2, 3, 4, 5, 6, 7].map((id) => far(id, 'mug'))],
      baskets: [['plate', 'plate', 'mug'], ['plate', 'mug', 'mug'], ['mug', 'mug', 'mug']],
    });
    lv2.place(0, 'tray');
    lv2.place(1, { basket: 0 });
    for (const id of [2, 3]) lv2.place(id, { basket: 2 });
    const closing = lv2.place(4, { basket: 2 });
    expect(closing.some((e) => e.type === 'trayToBasket' && e.itemId === 0)).toBe(true);
    expect(lv2.tray.size).toBe(0);
    for (const [id, bk] of [[5, 0], [6, 1], [7, 1]] as const) lv2.place(id, { basket: bk });
    expect(lv2.isComplete).toBe(true);
  });

  it('keeps its count through a save', () => {
    const lv = Level.fromSpec({ trayCapacity: 4, window: 1, items: [far(0, 'plate', { count: 3 })], baskets: [['plate', 'plate', 'plate']] });
    lv.place(0, 'tray');
    const back = Level.fromState(JSON.parse(JSON.stringify(lv.toState())));
    expect(back.tray.contents()[0]!.count).toBe(3);
  });
});

describe('stops with bundles', () => {
  it('writes baskets a bundle fits in whole, and still always clears', async () => {
    const { readFileSync } = await import('node:fs');
    const { CATALOG } = await import('../src/data/catalog');
    const { DifficultyCurve } = await import('../src/gen/DifficultyCurve');
    const { buildSceneStop } = await import('../src/gen/SceneStop');
    const { targetComposition } = await import('../src/gen/AngledStop');
    const { KITCHEN_TARGET, KITCHEN_ANGLED_ART } = await import('../src/data/kitchenAngled');
    const { replay } = await import('../src/gen/RoomRules');
    const manifest = JSON.parse(readFileSync('public/art/manifest.json', 'utf8'));
    const c = targetComposition(KITCHEN_TARGET, KITCHEN_ANGLED_ART);
    // Every saucer and cutting board stands in for a bundle of two.
    const slots = c.slots.map((s) => (s.kinds.some((k) => k === 'saucer' || k === 'cutting_board') ? { ...s, kinds: [s.kinds[0]!], count: 2 } : s));
    for (const t of [0.3, 0.8]) {
      const stop = buildSceneStop({ area: 'k', furniture: [], scenes: [{ scene: 't', host: 'm', story: [], slots }] }, CATALOG, new DifficultyCurve().profileAt(t), (k) => manifest.items[k], `bundle:${t}`, { playouts: 16, angled: c.furniture, width: 640 });
      const bundles = stop.spec.items.filter((it) => it.count === 2);
      expect(bundles.length).toBeGreaterThan(0);
      const units = stop.spec.items.reduce((a, it) => a + (it.count ?? 1), 0);
      expect(stop.spec.baskets.flat().length).toBe(units);
      expect(replay(stop.spec, stop.witness)).not.toBeNull();
    }
  }, 120000);
});

describe('bundles and the run tools', () => {
  it('counts every sweet in a bundle for Sweet tooth, and one closed basket for the streak', async () => {
    const { Scorer } = await import('../src/run/Scorer');
    const s = new Scorer(() => 'sugar_cookie');
    s.record([{ type: 'toBasket', itemId: 0, basketId: 0, slot: 0, count: 3 }, { type: 'basketClosed', basketId: 0 }]);
    expect(s.result().sweets).toBe(3);
    expect(s.result().bestStreak).toBe(1);
  });
});
