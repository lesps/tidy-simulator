import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/data/catalog';
import { KITCHEN_CATEGORIES, kitchenCategoryOf } from '../src/data/categories';
import { FURNISHINGS } from '../src/data/furnishings';
import { TURNED_SIZES } from '../src/data/kitchenAngled';
import { KITCHEN_DECK } from '../src/data/kitchenDeck';
import { LETTER_RACK } from '../src/data/letterRack';
import { treeById } from '../src/data/tree';
import { type Ask, Dealer } from '../src/gen/deal/Dealer';
import { Kinds } from '../src/gen/deal/Kinds';

const man = JSON.parse(readFileSync('public/art/manifest.json', 'utf8'));
const dealer = new Dealer(KITCHEN_DECK, new Kinds(KITCHEN_DECK.set, TURNED_SIZES, (k: string) => man.items[k] ?? {}));
const MAIL = KITCHEN_CATEGORIES.find((c) => c.id === 'mail')!;
const deal = (seed: string, o: Partial<Ask> = {}) => dealer.deal({ seed, mess: 0.6, layout: 'a', owns: ['letters'], ...o });
const rooms = ['a', 'b', 'c'].flatMap((layout) => Array.from({ length: 12 }, (_, i) => deal(`mail${i}`, { layout })));

describe('the Letter rack', () => {
  it('stands on the floor of every room, clear of the rest of the furniture', () => {
    for (const layout of ['a', 'b', 'c']) {
      const { pieces } = deal('stand', { layout, owns: ['cat', 'herbs', 'letters'] }).room;
      const r = pieces.get('letterrack')!;
      expect(r.hung).toBeFalsy();
      for (const p of pieces.values()) {
        if (p === r || p.hung || p.h < 5) continue;
        const apart = p.x >= r.x + r.w || p.x + p.w <= r.x || p.y >= r.y + r.d || p.y + p.d <= r.y;
        expect(apart, `${p.name} in ${layout}`).toBe(true);
      }
    }
  });

  it('always has mail in it, and enough of its own things for baskets', () => {
    for (const d of rooms) {
      expect(d.things.filter((t) => t.piece === 'letterrack').length, `${d.ask.layout} ${d.ask.seed}`).toBeGreaterThanOrEqual(2);
      const n = d.things.filter((t) => kitchenCategoryOf(t.kind) === 'mail').length;
      expect(n, `${d.ask.layout} ${d.ask.seed}`).toBeGreaterThanOrEqual(4);
      expect(n / d.things.length).toBeLessThan(0.22);
    }
  });

  it('stands with the other furniture without any running short, or filling the room', () => {
    for (const layout of ['a', 'b', 'c'])
      for (let i = 0; i < 8; i++) {
        const all = deal(`all${i}`, { layout, owns: ['cat', 'herbs', 'letters'] });
        const plain = deal(`all${i}`, { layout, owns: [] });
        for (const c of ['cat', 'garden', 'mail']) expect(all.things.filter((t) => kitchenCategoryOf(t.kind) === c).length, `${c} in ${layout}${i}`).toBeGreaterThanOrEqual(3);
        expect(all.things.length / plain.things.length).toBeLessThan(1.2);
      }
  });

  it('puts nothing else out of the house, so the lookalikes keep their pairs', () => {
    expect(LETTER_RACK.clashes).toEqual([]);
  });

  it('is on the tree after the Herb window, with every kind it has drawn, named and sized', () => {
    expect(treeById('letters')!.from).toBe('herbs');
    expect(treeById('letters')!.levels[0]!.cost).toBeGreaterThan(treeById('herbs')!.levels[0]!.cost);
    expect(FURNISHINGS).toContain(LETTER_RACK);
    expect(Object.keys(LETTER_RACK.things).sort()).toEqual([...MAIL.kinds].sort());
    for (const k of MAIL.kinds) {
      expect(CATALOG.has(k), k).toBe(true);
      expect(man.items[k], k).toBeDefined();
      expect(TURNED_SIZES[k], k).toBeGreaterThanOrEqual(24);
    }
    for (const s of LETTER_RACK.scenes) for (const q of s.at(3)) expect(CATALOG.has(q.kind), `${s.id}: ${q.kind}`).toBe(true);
  });
});
