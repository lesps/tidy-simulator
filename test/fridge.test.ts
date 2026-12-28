import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/data/catalog';
import { KITCHEN_CATEGORIES, kitchenCategoryOf } from '../src/data/categories';
import { FURNISHINGS } from '../src/data/furnishings';
import { TURNED_SIZES } from '../src/data/kitchenAngled';
import { KITCHEN_DECK } from '../src/data/kitchenDeck';
import { FRIDGE } from '../src/data/fridge';
import { treeById } from '../src/data/tree';
import { type Ask, Dealer } from '../src/gen/deal/Dealer';
import { Kinds } from '../src/gen/deal/Kinds';

const man = JSON.parse(readFileSync('public/art/manifest.json', 'utf8'));
const dealer = new Dealer(KITCHEN_DECK, new Kinds(KITCHEN_DECK.set, TURNED_SIZES, (k: string) => man.items[k] ?? {}));
const FROZEN = KITCHEN_CATEGORIES.find((c) => c.id === 'frozen')!;
const deal = (seed: string, o: Partial<Ask> = {}) => dealer.deal({ seed, mess: 0.6, layout: 'a', owns: ['fridge'], ...o });
const rooms = ['a', 'b', 'c'].flatMap((layout) => Array.from({ length: 12 }, (_, i) => deal(`ice${i}`, { layout })));

describe('the Fridge', () => {
  it('takes the place of the cart, only in a room that has it', () => {
    for (const layout of ['a', 'b', 'c']) {
      expect(deal('x', { layout }).room.pieces.has('cart')).toBe(false);
      expect(deal('x', { layout, owns: ['cat', 'herbs', 'letters'] }).room.pieces.has('cart')).toBe(true);
    }
  });

  it('stands on the floor of every room, clear of the rest of the furniture', () => {
    for (const layout of ['a', 'b', 'c']) {
      const { pieces } = deal('stand', { layout, owns: ['cat', 'herbs', 'letters', 'fridge'] }).room;
      const r = pieces.get('fridge')!;
      expect(r.hung).toBeFalsy();
      for (const p of pieces.values()) {
        if (p === r || p.hung || p.h < 5) continue;
        const apart = p.x >= r.x + r.w || p.x + p.w <= r.x || p.y >= r.y + r.d || p.y + p.d <= r.y;
        expect(apart, `${p.name} in ${layout}`).toBe(true);
      }
    }
  });

  it('always has something cold in it, and enough of its own things for baskets', () => {
    for (const d of rooms) {
      expect(d.things.filter((t) => t.piece === 'fridge').length, `${d.ask.layout} ${d.ask.seed}`).toBeGreaterThanOrEqual(2);
      const n = d.things.filter((t) => kitchenCategoryOf(t.kind) === 'frozen').length;
      expect(n, `${d.ask.layout} ${d.ask.seed}`).toBeGreaterThanOrEqual(4);
      expect(n / d.things.length).toBeLessThan(0.22);
    }
  });

  it('stands with the other furniture without any running short, or filling the room', () => {
    for (const layout of ['a', 'b', 'c'])
      for (let i = 0; i < 8; i++) {
        const all = deal(`all${i}`, { layout, owns: ['cat', 'herbs', 'letters', 'fridge'] });
        const plain = deal(`all${i}`, { layout, owns: [] });
        for (const c of ['cat', 'garden', 'mail', 'frozen']) expect(all.things.filter((t) => kitchenCategoryOf(t.kind) === c).length, `${c} in ${layout}${i}`).toBeGreaterThanOrEqual(3);
        expect(all.things.length / plain.things.length).toBeLessThan(1.2);
      }
  });

  it('puts nothing else out of the house, so the lookalikes keep their pairs', () => {
    expect(FRIDGE.clashes).toEqual([]);
  });

  it('is on the tree after the Letter rack, with every kind it has drawn, named and sized', () => {
    expect(treeById('fridge')!.from).toBe('letters');
    expect(treeById('fridge')!.levels[0]!.cost).toBeGreaterThan(treeById('letters')!.levels[0]!.cost);
    expect(FURNISHINGS).toContain(FRIDGE);
    expect(Object.keys(FRIDGE.things).sort()).toEqual([...FROZEN.kinds].sort());
    for (const k of FROZEN.kinds) {
      expect(CATALOG.has(k), k).toBe(true);
      expect(man.items[k], k).toBeDefined();
      expect(TURNED_SIZES[k], k).toBeGreaterThanOrEqual(24);
    }
    for (const s of FRIDGE.scenes) for (const q of s.at(3)) expect(CATALOG.has(q.kind), `${s.id}: ${q.kind}`).toBe(true);
  });
});
