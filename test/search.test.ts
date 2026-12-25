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
      expect(stop.spec.items.length).toBeGreaterThan(330);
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
