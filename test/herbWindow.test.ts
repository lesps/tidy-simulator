import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/data/catalog';
import { KITCHEN_CATEGORIES, kitchenCategoryOf } from '../src/data/categories';
import { FURNISHINGS } from '../src/data/furnishings';
import { HERB_WINDOW } from '../src/data/herbWindow';
import { TURNED_SIZES } from '../src/data/kitchenAngled';
import { KITCHEN_DECK } from '../src/data/kitchenDeck';
import { treeById } from '../src/data/tree';
import { type Ask, Dealer } from '../src/gen/deal/Dealer';
import { Kinds } from '../src/gen/deal/Kinds';

const man = JSON.parse(readFileSync('public/art/manifest.json', 'utf8'));
const dealer = new Dealer(KITCHEN_DECK, new Kinds(KITCHEN_DECK.set, TURNED_SIZES, (k: string) => man.items[k] ?? {}));
const GARDEN = KITCHEN_CATEGORIES.find((c) => c.id === 'garden')!;
const deal = (seed: string, o: Partial<Ask> = {}) => dealer.deal({ seed, mess: 0.6, layout: 'a', owns: ['herbs'], ...o });
const rooms = ['a', 'b', 'c'].flatMap((layout) => Array.from({ length: 12 }, (_, i) => deal(`herb${i}`, { layout })));

describe('the Herb window', () => {
  it('hangs on the back wall of every room, clear of the shelves, with the floor free under it', () => {
    for (const d of rooms) {
      const w = d.room.pieces.get('herbwindow')!;
      expect(w.hung).toBe(true);
      expect(d.room.blocks().some(([x, y]) => x === w.x && y === w.y)).toBe(false);
      for (const p of d.room.pieces.values()) {
        if (p === w || !p.hung) continue;
        const apart = p.x >= w.x + w.w || p.x + p.w <= w.x || p.h > w.h;
        expect(apart, `${p.name} in ${d.ask.layout}`).toBe(true);
      }
    }
  });

  it('has a shelf make way for it only where it hangs', () => {
    expect(deal('x', { layout: 'c' }).room.pieces.has('wallshelf3')).toBe(false);
    expect(deal('x', { layout: 'c', owns: [] }).room.pieces.has('wallshelf3')).toBe(true);
    expect(deal('x', { layout: 'c', owns: ['cat'] }).room.pieces.has('wallshelf3')).toBe(true);
  });

  it('always has something on its sill, and enough of its own things for baskets', () => {
    for (const d of rooms) {
      expect(d.things.filter((t) => t.piece === 'herbwindow').length, `${d.ask.layout} ${d.ask.seed}`).toBeGreaterThanOrEqual(1);
      const n = d.things.filter((t) => kitchenCategoryOf(t.kind) === 'garden').length;
      expect(n, `${d.ask.layout} ${d.ask.seed}`).toBeGreaterThanOrEqual(4);
      expect(n / d.things.length).toBeLessThan(0.22);
    }
  });

  it('stands with the Cat corner without either running short, or filling the room', () => {
    for (const layout of ['a', 'b', 'c'])
      for (let i = 0; i < 8; i++) {
        const both = deal(`both${i}`, { layout, owns: ['cat', 'herbs'] });
        const plain = deal(`both${i}`, { layout, owns: [] });
        for (const c of ['cat', 'garden']) expect(both.things.filter((t) => kitchenCategoryOf(t.kind) === c).length, `${c} in ${layout}${i}`).toBeGreaterThanOrEqual(3);
        expect(both.things.length / plain.things.length).toBeLessThan(1.15);
      }
  });

  it('puts nothing else out of the house, so the lookalikes keep their pairs', () => {
    expect(HERB_WINDOW.clashes).toEqual([]);
  });

  it('is on the tree after the Cat corner, with every kind it has drawn, named and sized', () => {
    expect(treeById('herbs')!.from).toBe('cat');
    expect(treeById('herbs')!.levels[0]!.cost).toBeGreaterThan(treeById('cat')!.levels[0]!.cost);
    expect(FURNISHINGS).toContain(HERB_WINDOW);
    expect(Object.keys(HERB_WINDOW.things).sort()).toEqual([...GARDEN.kinds].sort());
    for (const k of GARDEN.kinds) {
      expect(CATALOG.has(k), k).toBe(true);
      expect(man.items[k], k).toBeDefined();
      expect(TURNED_SIZES[k], k).toBeGreaterThanOrEqual(24);
    }
    for (const s of HERB_WINDOW.scenes) for (const q of s.at(3)) expect(CATALOG.has(q.kind), `${s.id}: ${q.kind}`).toBe(true);
  });
});
