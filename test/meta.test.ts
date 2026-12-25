import { describe, it, expect } from 'vitest';
import { PlaySession } from '../src/meta/PlaySession';
import { Level } from '../src/core/Level';
import { LayeredPile } from '../src/core/Pile';
import { BasketQueue } from '../src/core/BasketQueue';
import { Basket } from '../src/core/Basket';
import { Tray } from '../src/core/Tray';
import { Item } from '../src/core/Item';

function session() {
  const items = [new Item(1, 'b', 0.1, 0.1, 0, 0.1), new Item(2, 'a', 0.9, 0.9, 1, 0.1)];
  const lv = new Level(new LayeredPile(items), new BasketQueue([new Basket(0, ['a']), new Basket(1, ['b'])], 1), new Tray(2));
  return new PlaySession(lv, 1);
}

describe('PlaySession', () => {
  it('undoes the last tap while undos remain', () => {
    const s = session();
    s.tap(1);
    expect(s.level.tray.size).toBe(1);
    expect(s.undo()).toBe(true);
    expect(s.level.tray.size).toBe(0);
    expect(s.level.pile.has(1)).toBe(true);
    s.tap(1);
    expect(s.undo()).toBe(false);
  });

  it('does not spend an undo or record history on a blocked tap', () => {
    const items = [new Item(1, 'a', 0.5, 0.5, 0, 0.1), new Item(2, 'a', 0.52, 0.5, 1, 0.1)];
    const lv = new Level(new LayeredPile(items), new BasketQueue([new Basket(0, ['a', 'a'])], 1), new Tray(2));
    const s = new PlaySession(lv, 1);
    s.tap(1);
    expect(s.canUndo).toBe(false);
  });

  it('records a chosen placement so it can be undone', () => {
    const s = session();
    s.place(2, 'tray');
    expect(s.level.tray.size).toBe(1);
    expect(s.undo()).toBe(true);
    expect(s.level.tray.size).toBe(0);
  });

  it('can undo the move that lost the level', () => {
    const kinds = ['b', 'c', 'd', 'e', 'f'];
    const items = kinds.map((k, i) => new Item(i + 1, k, 0.1 + i * 0.2, 0.1, i, 0.05));
    const lv = new Level(new LayeredPile(items), new BasketQueue([['a'], ...kinds.map((k) => [k])].map((w, i) => new Basket(i, w)), 1), new Tray(2));
    const s = new PlaySession(lv, 1);
    for (const id of [1, 2, 3, 4, 5]) s.tap(id);
    expect(s.level.isFailed).toBe(true);
    expect(s.canUndo).toBe(true);
    s.undo();
    expect(s.level.isFailed).toBe(false);
  });

  it('hints at a free item a visible basket wants', () => {
    const s = session();
    expect(s.hint()).toBe(2);
  });

  it("hints at the wanted thing that shows most, not one standing almost wholly behind another", () => {
    // Two mugs a basket wants, both free (at the angled camera standing in front doesn't block):
    // one is drawn behind a plate that hides nearly all of it.
    const s = new PlaySession(
      Level.fromSpec({
        trayCapacity: 4,
        window: 1,
        items: [
          { id: 0, kind: 'red_mug', x: 0.3, y: 0.5, z: 0, r: 0.05, rest: [300, 5] },
          { id: 1, kind: 'plate', x: 0.3, y: 0.5, z: 1, r: 0.09, rest: [200, 5] },
          { id: 2, kind: 'red_mug', x: 0.8, y: 0.5, z: 2, r: 0.05, rest: [300, 5] },
        ],
        baskets: [['red_mug', 'red_mug', 'teacup'], ['plate', 'plate', 'plate']],
      }),
    );
    expect(s.level.pile.isFree(0)).toBe(true);
    expect(s.hint()).toBe(2);
  });
});
