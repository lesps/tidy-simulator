import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { Rng } from '../src/gen/Rng';
import { DifficultyCurve } from '../src/gen/DifficultyCurve';
import { LevelGenerator } from '../src/gen/LevelGenerator';
import { Level } from '../src/core/Level';
import { KITCHEN } from '../src/data/rooms';
import { CATALOG } from '../src/data/catalog';

const RUNS = Number(process.env.PROP_RUNS ?? 60);
const curve = new DifficultyCurve();
const fastGen = new LevelGenerator(CATALOG, KITCHEN.pool, { playouts: 40 });

const seedAndLevel = fc.tuple(fc.integer({ min: 0, max: 1_000_000 }), fc.integer({ min: 0, max: 35 }));

describe('Rng', () => {
  it('is deterministic per seed string and differs across seeds', () => {
    const a = Rng.fromString('x');
    const b = Rng.fromString('x');
    const c = Rng.fromString('y');
    const seqA = [a.next(), a.next(), a.next()];
    expect([b.next(), b.next(), b.next()]).toEqual(seqA);
    expect(c.next()).not.toBe(seqA[0]);
  });
  it('stays in [0, 1)', () => {
    const r = Rng.fromString('range');
    for (let i = 0; i < 10_000; i++) {
      const v = r.next();
      expect(v >= 0 && v < 1).toBe(true);
    }
  });
});

describe('DifficultyCurve', () => {
  it('gets bigger and digs further ahead as it climbs', () => {
    const lo = curve.profileAt(0.05);
    const hi = curve.profileAt(0.8);
    expect(hi.baskets).toBeGreaterThan(lo.baskets);
    expect(hi.outOfOrder).toBeGreaterThan(lo.outOfOrder);
    expect(hi.targetBand[0]).toBeLessThan(lo.targetBand[0]);
  });
});

describe('LevelGenerator properties', () => {
  it('every level is solved by its own witness with 3 stars, inside the tray budget', () => {
    fc.assert(
      fc.property(seedAndLevel, ([seed, n]) => {
        const profile = curve.profileAt(n / 35);
        const { spec, witness } = fastGen.generate(`t:${seed}`, profile);
        const lv = Level.fromSpec(spec);
        let peak = 0;
        for (const id of witness) {
          const events = lv.tap(id);
          if (events[0]?.type === 'blocked') return false;
          peak = Math.max(peak, lv.tray.size);
        }
        return lv.isComplete && lv.overflows === 0 && peak <= spec.trayCapacity - profile.traySlack;
      }),
      { numRuns: RUNS },
    );
  });

  it('every pile item fills exactly one basket slot', () => {
    fc.assert(
      fc.property(seedAndLevel, ([seed, n]) => {
        const { spec } = fastGen.generate(`t:${seed}`, curve.profileAt(n / 35));
        const wanted = spec.baskets.flat().sort();
        const have = spec.items.map((i) => i.kind).sort();
        return JSON.stringify(wanted) === JSON.stringify(have) && spec.items.length === spec.baskets.length * 3;
      }),
      { numRuns: RUNS },
    );
  });

  it('no item starts deeper than the depth cap', () => {
    fc.assert(
      fc.property(seedAndLevel, ([seed, n]) => {
        const profile = curve.profileAt(n / 35);
        const { spec } = fastGen.generate(`t:${seed}`, profile);
        const lv = Level.fromSpec(spec);
        return spec.items.every((i) => lv.pile.depthOf(i.id) <= profile.depthCap);
      }),
      { numRuns: RUNS },
    );
  });

  it('same seed and version give identical JSON', () => {
    fc.assert(
      fc.property(seedAndLevel, ([seed, n]) => {
        const a = fastGen.generate(`t:${seed}`, curve.profileAt(n / 35));
        const b = fastGen.generate(`t:${seed}`, curve.profileAt(n / 35));
        return JSON.stringify(a) === JSON.stringify(b);
      }),
      { numRuns: Math.min(RUNS, 40) },
    );
  });

  it('actually layers items: early levels have some covered items, late ones more', () => {
    const covered = (n: number) => {
      let total = 0;
      for (let s = 0; s < 10; s++) {
        const { spec } = fastGen.generate(`c:${s}`, curve.profileAt(n / 35));
        const lv = Level.fromSpec(spec);
        total += spec.items.filter((i) => !lv.pile.isFree(i.id)).length / spec.items.length;
      }
      return total / 10;
    };
    expect(covered(0)).toBeGreaterThan(0.1);
    expect(covered(11)).toBeGreaterThan(covered(0));
  });
});

describe('Grading', () => {
  const gen = new LevelGenerator(CATALOG, KITCHEN.kinds);
  it('accepted levels sit inside their target band, and most seeds are accepted', () => {
    for (const n of [0, 5, 11]) {
      let accepted = 0;
      for (let s = 0; s < 24; s++) {
        const profile = curve.profileAt(n / 35);
        const g = gen.generate(`g:${n}:${s}`, profile);
        if (g.inBand) {
          accepted++;
          expect(g.grade.threeStarRate).toBeGreaterThanOrEqual(profile.targetBand[0]);
          expect(g.grade.threeStarRate).toBeLessThanOrEqual(profile.targetBand[1]);
        }
      }
      expect(accepted).toBeGreaterThanOrEqual(12);
    }
  }, 60000);
  it('harder levels grade lower for the simulated player', () => {
    const rate = (n: number) => {
      let sum = 0;
      for (let s = 0; s < 8; s++) sum += gen.generate(`h:${n}:${s}`, curve.profileAt(n / 35)).grade.threeStarRate;
      return sum / 8;
    };
    expect(rate(11)).toBeLessThan(rate(0));
  });
});

describe('Varieties and stacks', () => {
  it('stacks are columns of mixed items, each sitting on the one below', () => {
    fc.assert(
      fc.property(seedAndLevel, ([seed, n]) => {
        const { spec } = fastGen.generate(`s:${seed}`, curve.profileAt(n / 35));
        const byId = new Map(spec.items.map((i) => [i.id, i]));
        const lv = Level.fromSpec(spec);
        return spec.stacks.every((ids) => {
          if (ids.length < 2) return false;
          const items = ids.map((id) => byId.get(id)!);
          return items.every((it, k) => k === 0 || (it.z > items[k - 1]!.z && lv.pile.blockersOf(items[k - 1]!.id).some((b) => b.id === it.id)));
        });
      }),
      { numRuns: RUNS },
    );
  });

  it('stacks show up once a room is under way and get taller later', () => {
    const tallest = (n: number) => {
      let withStacks = 0;
      let height = 0;
      for (let s = 0; s < 20; s++) {
        const { spec } = fastGen.generate(`st:${n}:${s}`, curve.profileAt(n / 35));
        if (spec.stacks.length > 0) withStacks++;
        height += Math.max(0, ...spec.stacks.map((st) => st.length));
      }
      return { withStacks, height: height / 20 };
    };
    const mid = tallest(6);
    expect(mid.withStacks).toBeGreaterThanOrEqual(12);
    expect(tallest(11).height).toBeGreaterThan(tallest(1).height);
  });

  it('stacks never exceed the depth cap', () => {
    fc.assert(
      fc.property(seedAndLevel, ([seed, n]) => {
        const profile = curve.profileAt(n / 35);
        const { spec } = fastGen.generate(`sd:${seed}`, profile);
        return spec.stacks.every((st) => st.length <= profile.depthCap + 1);
      }),
      { numRuns: RUNS },
    );
  });

  it('later levels ask for more varieties from the same family', () => {
    const share = (n: number) => {
      let sum = 0;
      for (let s = 0; s < 15; s++) {
        const kinds = new Set(fastGen.generate(`v:${s}`, curve.profileAt(n / 35)).spec.baskets.flat());
        const inFamily = [...kinds].filter((k) => CATALOG.siblings(k, [...kinds]).length > 0).length;
        sum += inFamily / kinds.size;
      }
      return sum / 15;
    };
    expect(share(8)).toBeGreaterThan(share(0));
    expect(share(8)).toBeGreaterThan(0.3);
  });
  it('most baskets share a kind with another basket on screen, so where an item goes is a choice', () => {
    const shared = (n: number) => {
      let hits = 0;
      let total = 0;
      for (let s = 0; s < 20; s++) {
        const { spec } = fastGen.generate(`sh:${n}:${s}`, curve.profileAt(n / 35));
        spec.baskets.forEach((b, i) => {
          if (i === 0) return;
          const recent = new Set(spec.baskets.slice(Math.max(0, i - spec.window + 1), i).flat());
          total++;
          if (b.some((k) => recent.has(k))) hits++;
        });
      }
      return hits / total;
    };
    expect(shared(0)).toBeGreaterThan(0.5);
    expect(shared(11)).toBeGreaterThan(0.5);
  });

  it('the curve ramps to a tighter tray and a harder target', () => {
    expect(curve.profileAt(0).trayCapacity).toBe(5);
    expect(curve.profileAt(0.4).trayCapacity).toBe(4);
    expect(curve.profileAt(0.4).targetBand[1]).toBeLessThanOrEqual(0.65);
  });
});

describe('placing on furniture surfaces', () => {
  it('still makes a level when the furniture is too small for the pile, as a free heap', () => {
    const curve = new DifficultyCurve();
    const tiny = [{ x0: 0.4, y0: 0.4, x1: 0.42, y1: 0.4 }];
    const g = new LevelGenerator(CATALOG, KITCHEN.pool, { playouts: 10, surfaces: tiny }).generate('tiny', curve.profileAt(1));
    expect(g.spec.items.length).toBeGreaterThan(20);
  });
});

describe('Statement pieces', () => {
  it('a piece bigger than large turns up at most once in a stop', () => {
    const pool = [...KITCHEN.pool];
    const big = pool.filter((k) => CATALOG.radiusOf(k) > 0.11);
    expect(big.length).toBeGreaterThan(0);
    const g = new LevelGenerator(CATALOG, pool, { playouts: 8 });
    for (let s = 0; s < 6; s++) {
      const baskets = g.fillBaskets({ ...new DifficultyCurve().profileAt(0.6), kinds: pool.length } as never, Rng.fromString(`big:${s}`));
      const all = baskets.flat();
      for (const k of big) expect(all.filter((x) => x === k).length, k).toBeLessThanOrEqual(1);
    }
  });
});
