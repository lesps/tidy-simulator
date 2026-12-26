import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Item } from '../src/core/Item';
import { Level } from '../src/core/Level';
import { LayeredPile } from '../src/core/Pile';
import { CATALOG } from '../src/data/catalog';
import { KITCHEN_INTENT } from '../src/data/intent';
import { KITCHEN_SET, PLAN_SIZES } from '../src/data/kitchenAngled';
import { BIG_ROOM, buildTargetStop, planArea } from '../src/gen/AngledStop';
import { DifficultyCurve } from '../src/gen/DifficultyCurve';
import { replay } from '../src/gen/RoomRules';

const man = JSON.parse(readFileSync('public/art/manifest.json', 'utf8'));
const art = (k: string) => man.items[k] ?? {};
const curve = new DifficultyCurve();

describe('covering at the angled camera', () => {
  it('blocks only what a thing is heaped with, never what it merely stands in front of', () => {
    const back = Item.from({ id: 1, kind: 'mug', x: 0.5, y: 0.5, z: 0, r: 0.08, rest: [300, 12] });
    const front = Item.from({ id: 2, kind: 'mug', x: 0.5, y: 0.52, z: 1, r: 0.08, rest: [200, 12] });
    const onTop = Item.from({ id: 3, kind: 'mug', x: 0.5, y: 0.49, z: 2, r: 0.08, rest: [305, 12] });
    const pile = new LayeredPile([back, front, onTop]);
    expect(pile.blockersOf(1).map((b) => b.id)).toEqual([3]);
    // Without depth (older rooms) a thing drawn over another still blocks it.
    const plain = new LayeredPile([Item.from({ ...back.toData(), rest: undefined }), Item.from({ ...front.toData(), rest: undefined })]);
    expect(plain.blockersOf(1).map((b) => b.id)).toEqual([2]);
  });
});

describe('the big room, for searching', () => {
  const make = (key: string, t: number) => {
    const { target, art: a } = planArea(KITCHEN_SET, key, ...BIG_ROOM);
    const start = Date.now();
    const stop = buildTargetStop(target, a, CATALOG, curve.profileAt(t), art, `big:${key}:${t}`, { playouts: 40, sizes: PLAN_SIZES, poseOf: (k) => KITCHEN_INTENT.pose[k] });
    return { stop, ms: Date.now() - start };
  };
  const runs = [make('a', 0.2), make('b', 0.8)];

  it('is the whole plan, clears, keeps its search flag through a save, and lands near its band quickly', () => {
    for (const { stop, ms } of runs) {
      expect(stop.spec.items.length).toBeGreaterThan(250);
      expect(replay(stop.spec, stop.witness)).not.toBeNull();
      expect(stop.spec.search).toBe(true);
      const lv = Level.fromSpec(stop.spec);
      expect(Level.fromState(lv.toState()).search).toBe(true);
      expect(lv.below).toBeGreaterThan(200);
      expect(stop.grade.threeStarRate).toBeGreaterThanOrEqual(curve.profileAt(0.2).targetBand[0] - 0.5);
      expect(ms).toBeLessThan(20000);
    }
    const [lo, hi] = curve.profileAt(0.2).targetBand;
    expect(runs[0]!.stop.grade.threeStarRate).toBeGreaterThanOrEqual(lo - 0.08);
    expect(runs[0]!.stop.grade.threeStarRate).toBeLessThanOrEqual(hi + 0.08);
  }, 120000);

  it("spreads each basket's things around the room, after a gentle opener from the first screen", () => {
    const { stop } = runs[0]!;
    const byId = new Map(stop.spec.items.map((it) => [it.id, it]));
    const at = (id: number) => [30 + byId.get(id)!.x * 300, 150 + byId.get(id)!.y * 300] as const;
    // The perfect run takes things in basket order: three at a time fill a basket.
    const w = stop.witness;
    const spreads: number[] = [];
    for (let i = 6; i + 2 < w.length; i += 3) {
      const ps = [at(w[i]!), at(w[i + 1]!), at(w[i + 2]!)];
      spreads.push(Math.max(...ps.flatMap((p) => ps.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])))));
    }
    spreads.sort((a, b) => a - b);
    expect(spreads[Math.floor(spreads.length / 2)]!).toBeGreaterThan(300);
    for (const id of w.slice(0, 6)) expect(at(id)[0]).toBeLessThan(360);
  });
});

describe("a long stop's parts", () => {
  it('breaks into thirds as baskets fill, once each, and keeps count through a save', () => {
    const { target, art: a } = planArea(KITCHEN_SET, 'c', ...BIG_ROOM);
    const stop = buildTargetStop(target, a, CATALOG, curve.profileAt(0.5), art, 'parts', { playouts: 8, sizes: PLAN_SIZES, poseOf: (k) => KITCHEN_INTENT.pose[k] });
    const n = stop.spec.baskets.length;
    expect(stop.spec.parts).toEqual([Math.round(n / 3), Math.round((2 * n) / 3)]);
    let lv = Level.fromSpec(stop.spec);
    const parts: number[] = [];
    stop.witness.forEach((id, i) => {
      const dests = lv.destinations(id);
      for (const e of lv.place(id, dests.length ? { basket: dests[0]! } : 'tray')) if (e.type === 'partDone') parts.push(e.part);
      if (i === 100) lv = Level.fromState(JSON.parse(JSON.stringify(lv.toState())));
    });
    expect(lv.isComplete).toBe(true);
    expect(parts).toEqual([1, 2]);
    expect(lv.partsDone).toBe(2);
  }, 60000);
});

describe('spills in a long stop', () => {
  it('start over at each break for losing, while stars count them all', () => {
    const items = Array.from({ length: 12 }, (_, i) => ({ id: i, kind: i < 6 ? 'apple' : 'pear', x: (i % 6) * 0.15, y: Math.floor(i / 6) * 0.5, z: i, r: 0.04 }));
    const lv = Level.fromSpec({ trayCapacity: 1, window: 1, items, baskets: [['apple', 'apple', 'apple'], ['pear', 'pear', 'pear'], ['apple', 'apple', 'apple'], ['pear', 'pear', 'pear']], parts: [1] });
    // Two spills in the first part: pears into a full tray.
    lv.place(6, 'tray');
    lv.place(7, 'tray');
    lv.place(8, 'tray');
    expect(lv.overflows).toBe(2);
    expect(lv.spillsLeft).toBe(1);
    for (const id of [0, 1, 2]) lv.place(id, { basket: 0 });
    expect(lv.partsDone).toBe(1);
    expect(lv.spillsLeft).toBe(3);
    expect(lv.isFailed).toBe(false);
    expect(Level.fromState(JSON.parse(JSON.stringify(lv.toState()))).spillsLeft).toBe(3);
    expect(lv.stars).toBe(1);
    // Each part's spills are kept, so a spotless part can be rewarded even when its break is picked up later.
    expect(lv.partLog).toEqual([2]);
    expect(Level.fromState(JSON.parse(JSON.stringify(lv.toState()))).partLog).toEqual([2]);
  });

  it('a spare life starts the part over: the tray goes back and its spills are forgiven', () => {
    const items = Array.from({ length: 12 }, (_, i) => ({ id: i, kind: i < 6 ? 'apple' : 'pear', x: (i % 6) * 0.15, y: Math.floor(i / 6) * 0.5, z: i, r: 0.04 }));
    const lv = Level.fromSpec({ trayCapacity: 1, window: 1, items, baskets: [['apple', 'apple', 'apple'], ['pear', 'pear', 'pear'], ['apple', 'apple', 'apple'], ['pear', 'pear', 'pear']], parts: [1] });
    for (const id of [6, 7, 8, 9]) lv.place(id, 'tray');
    expect(lv.isFailed).toBe(true);
    expect(lv.rescue(true).length).toBe(1);
    expect(lv.isFailed).toBe(false);
    expect(lv.spillsLeft).toBe(3);
  });
});
