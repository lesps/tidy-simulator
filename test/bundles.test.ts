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
    const { KITCHEN_TARGET, KITCHEN_ANGLED_ART, ANGLED_SIZES } = await import('../src/data/kitchenAngled');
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
