import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/data/catalog';
import { ALSO_FITS, KITCHEN_CATEGORIES, kitchenCategoryOf } from '../src/data/categories';
import { CAT_CORNER, FURNISHINGS, furnishingsIn } from '../src/data/furnishings';
import { KITCHEN_DECK } from '../src/data/kitchenDeck';
import { TURNED_SIZES } from '../src/data/kitchenAngled';
import { treeById } from '../src/data/tree';
import { type Ask, Dealer } from '../src/gen/deal/Dealer';
import { Kinds } from '../src/gen/deal/Kinds';
import { buildBigStop } from '../src/gen/BigStop';
import { Run } from '../src/run/Run';
import { KITCHEN } from '../src/data/rooms';
import { SHOP_STOCK } from '../src/data/tools';

const man = JSON.parse(readFileSync('public/art/manifest.json', 'utf8'));
const artOf = (k: string) => man.items[k] ?? {};
const dealer = new Dealer(KITCHEN_DECK, new Kinds(KITCHEN_DECK.set, TURNED_SIZES, artOf));
const CAT = KITCHEN_CATEGORIES.find((c) => c.id === 'cat')!;
const deal = (seed: string, o: Partial<Ask> = {}) => dealer.deal({ seed, mess: 0.6, layout: 'a', owns: ['cat'], ...o });
const rooms = ['a', 'b', 'c'].flatMap((layout) => Array.from({ length: 12 }, (_, i) => deal(`cat${i}`, { layout })));

describe('the Cat corner', () => {
  it('stands in every room once it is bought, clear of the other furniture', () => {
    for (const d of rooms) {
      const post = d.room.pieces.get(CAT_CORNER.piece)!;
      expect(post).toBeDefined();
      for (const p of d.room.pieces.values()) {
        if (p === post || p.rug || p.hung) continue;
        const apart = p.x >= post.x + post.w || p.x + p.w <= post.x || p.y >= post.y + post.d || p.y + p.d <= post.y;
        expect(apart, `${p.name} in ${d.ask.layout}`).toBe(true);
      }
    }
  });

  it('brings enough of its own things for baskets, and not a room full', () => {
    for (const d of rooms) {
      const n = d.things.filter((t) => kitchenCategoryOf(t.kind) === 'cat').length;
      expect(n, `${d.ask.layout} ${d.ask.seed}`).toBeGreaterThanOrEqual(5);
      expect(n / d.things.length).toBeLessThan(0.22);
    }
  });

  it('leaves a room dealt without it exactly as it was', () => {
    for (const layout of ['a', 'b', 'c']) {
      const plain = dealer.deal({ seed: 'same', mess: 0.6, layout });
      const none = dealer.deal({ seed: 'same', mess: 0.6, layout, owns: [] });
      expect(none.things.map((t) => [t.kind, t.x, t.y])).toEqual(plain.things.map((t) => [t.kind, t.x, t.y]));
      expect(plain.room.pieces.has(CAT_CORNER.piece)).toBe(false);
      expect(plain.things.some((t) => kitchenCategoryOf(t.kind) === 'cat')).toBe(false);
    }
  });

  it('has nothing in the room that would fit its basket as honestly but belongs to another', () => {
    for (const k of ['ping_pong_ball', 'yo_yo', 'bouncy_ball', 'felt_cupcake', 'yarn_ball']) expect(CAT_CORNER.clashes).toContain(k);
    for (const k of CAT.kinds) expect(ALSO_FITS[k]).toBeUndefined();
    for (let i = 0; i < 6; i++) {
      const r = run(['look_alikes'], { cat: 1 }, `clash${i}`);
      const kinds = stop(r).spec.items.map((it) => it.kind);
      expect(kinds.some((k) => kitchenCategoryOf(k) === 'cat')).toBe(true);
      expect(kinds.filter((k) => CAT_CORNER.clashes.includes(k))).toEqual([]);
    }
  });

  it('is sorted into Cat baskets that a perfect run fills', () => {
    const s = stop(run([], { cat: 1 }, 'baskets'));
    const things = s.spec.items.filter((it) => kitchenCategoryOf(it.kind) === 'cat').length;
    const wants = s.spec.baskets.flat().filter((w) => w === 'cat:cat').length;
    expect(wants).toBe(things);
  });

  it('comes with a run that started with it, and not with one that started before', () => {
    expect(run([], { cat: 1 }, 'x').bigShape().deal!.owns).toEqual(['cat']);
    expect(run([], {}, 'x').bigShape().deal!.owns ?? []).toEqual([]);
    expect(furnishingsIn({ cat: 1, undo: 2 })).toEqual(['cat']);
  });

  it('can be bought on the tree, and every kind it has is drawn, named and sized', () => {
    const n = treeById('cat')!;
    expect(n.later).toBeUndefined();
    expect(n.levels).toHaveLength(1);
    for (const f of FURNISHINGS) expect(treeById(f.id), f.id).toBeDefined();
    for (const k of CAT.kinds) {
      expect(CATALOG.has(k), k).toBe(true);
      expect(man.items[k], k).toBeDefined();
      expect(TURNED_SIZES[k], k).toBeGreaterThanOrEqual(24);
    }
    for (const s of CAT_CORNER.scenes) for (const q of s.at(3)) expect(CATALOG.has(q.kind), `${s.id}: ${q.kind}`).toBe(true);
  });
});

function run(trinkets: string[], tree: Record<string, number>, seed: string): Run {
  return Run.start({ seed, trinkets, perk: null, areas: KITCHEN.areas, pool: SHOP_STOCK, tree, big: 'kitchen:counter', only: true, plans: ['a'], turned: true, turnedSet: 4, sorting: true, singles: true, eye: true, two: true, dealt: true });
}
function stop(r: Run) {
  return buildBigStop(r.seedFor(), r.profileFor(), artOf, r.bigShape());
}
