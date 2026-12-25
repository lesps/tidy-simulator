import { describe, it, expect } from 'vitest';
import { Tray } from '../src/core/Tray';
import { Basket } from '../src/core/Basket';
import { BasketQueue } from '../src/core/BasketQueue';
import { Item } from '../src/core/Item';
import { LayeredPile } from '../src/core/Pile';
import { Level } from '../src/core/Level';
import { PlaySession } from '../src/meta/PlaySession';

const item = (id: number, kind: string, x: number, y: number, z: number, r = 0.1) =>
  new Item(id, kind, x, y, z, r);

describe('Tray', () => {
  it('holds up to capacity and reports full', () => {
    const t = new Tray(2);
    t.add(1, 'a');
    expect(t.isFull).toBe(false);
    t.add(2, 'b');
    expect(t.isFull).toBe(true);
  });
  it('gives up the oldest entry first', () => {
    const t = new Tray(3);
    t.add(1, 'a');
    t.add(2, 'b');
    expect(t.shiftOldest()).toEqual({ itemId: 1, kind: 'a' });
    expect(t.size).toBe(1);
  });
});

describe('Basket', () => {
  it('fills matching slots once each and closes when full', () => {
    const b = new Basket(0, ['a', 'a', 'b']);
    expect(b.fill('a')).toBe(0);
    expect(b.fill('a')).toBe(1);
    expect(b.fill('a')).toBe(-1);
    expect(b.isFull).toBe(false);
    expect(b.fill('b')).toBe(2);
    expect(b.isFull).toBe(true);
  });
});

describe('BasketQueue', () => {
  it('shows a window of open baskets and slides the next in when one closes', () => {
    const q = new BasketQueue([new Basket(0, ['a']), new Basket(1, ['b']), new Basket(2, ['c'])], 2);
    expect(q.visible().map((b) => b.id)).toEqual([0, 1]);
    expect(q.wants('c')).toBe(false);
    q.accept('a');
    expect(q.visible().map((b) => b.id)).toEqual([1, 2]);
    expect(q.wants('c')).toBe(true);
  });
});

describe('LayeredPile', () => {
  it('treats an overlapping higher item as a blocker', () => {
    const pile = new LayeredPile([item(1, 'a', 0.5, 0.5, 0), item(2, 'b', 0.55, 0.5, 1), item(3, 'c', 0.9, 0.9, 2)]);
    expect(pile.isFree(1)).toBe(false);
    expect(pile.blockersOf(1).map((i) => i.id)).toEqual([2]);
    expect(pile.isFree(2)).toBe(true);
    pile.remove(2);
    expect(pile.isFree(1)).toBe(true);
  });
  it('computes depth as the longest chain of blockers', () => {
    const pile = new LayeredPile([item(1, 'a', 0.5, 0.5, 0), item(2, 'b', 0.55, 0.5, 1), item(3, 'c', 0.6, 0.5, 2)]);
    expect(pile.depthOf(3)).toBe(0);
    expect(pile.depthOf(1)).toBe(2);
  });
});

function level(items: Item[], baskets: string[][], cap = 2, window = 1) {
  return new Level(new LayeredPile(items), new BasketQueue(baskets.map((w, i) => new Basket(i, w)), window), new Tray(cap));
}

describe('Level', () => {
  it('refuses a blocked item and names its blockers', () => {
    const lv = level([item(1, 'a', 0.5, 0.5, 0), item(2, 'a', 0.52, 0.5, 1)], [['a', 'a']]);
    expect(lv.tap(1)).toEqual([{ type: 'blocked', itemId: 1, blockers: [2] }]);
  });

  it('sends a wanted item to a basket and completes with 3 stars', () => {
    const lv = level([item(1, 'a', 0.1, 0.1, 0)], [['a']]);
    const ev = lv.tap(1);
    expect(ev.map((e) => e.type)).toEqual(['toBasket', 'basketClosed', 'complete']);
    expect(lv.isComplete).toBe(true);
    expect(lv.stars).toBe(3);
  });

  it('parks an unwanted item in the tray and flows it out when its basket arrives', () => {
    const lv = level([item(1, 'b', 0.1, 0.1, 0), item(2, 'a', 0.9, 0.9, 1)], [['a'], ['b']]);
    expect(lv.tap(1).map((e) => e.type)).toEqual(['toTray']);
    expect(lv.tap(2).map((e) => e.type)).toEqual(['toBasket', 'basketClosed', 'trayToBasket', 'basketClosed', 'complete']);
    expect(lv.stars).toBe(3);
  });

  it('on overflow tosses the oldest tray item back on top and drops a star', () => {
    const items = [item(1, 'b', 0.1, 0.1, 0), item(2, 'c', 0.5, 0.1, 1), item(3, 'd', 0.9, 0.1, 2), item(4, 'a', 0.5, 0.9, 3)];
    const lv = level(items, [['a'], ['b'], ['c'], ['d']], 2, 1);
    lv.tap(1);
    lv.tap(2);
    const ev = lv.tap(3);
    expect(ev).toContainEqual({ type: 'overflow', itemId: 1 });
    expect(lv.overflows).toBe(1);
    expect(lv.stars).toBe(2);
    expect(lv.pile.has(1)).toBe(true);
    expect(lv.pile.isFree(1)).toBe(true);
    expect(lv.pile.get(1)!.z).toBeGreaterThan(3);
  });

  it('ends the level on the third overflow', () => {
    const kinds = ['b', 'c', 'd', 'e', 'f'];
    const items = kinds.map((k, i) => item(i + 1, k, 0.1 + i * 0.2, 0.1, i));
    const lv = level([...items, item(9, 'a', 0.5, 0.9, 9)], [['a'], ...kinds.map((k) => [k])], 2, 1);
    for (const id of [1, 2, 3, 4]) lv.tap(id);
    expect(lv.overflows).toBe(2);
    expect(lv.isFailed).toBe(false);
    const ev = lv.tap(5);
    expect(ev.at(-1)).toEqual({ type: 'failed' });
    expect(lv.isFailed).toBe(true);
    expect(lv.stars).toBe(0);
    expect(lv.tap(9)).toEqual([]);
  });

  it('lists every basket on screen with room for an item', () => {
    const lv = level([item(1, 'a', 0.1, 0.1, 0), item(2, 'z', 0.9, 0.9, 1)], [['b'], ['a', 'c'], ['a']], 2, 3);
    expect(lv.destinations(1)).toEqual([1, 2]);
    expect(lv.destinations(2)).toEqual([]);
  });

  it('puts an item in the basket the player picks', () => {
    const lv = level([item(1, 'a', 0.1, 0.1, 0), item(2, 'b', 0.9, 0.9, 1)], [['a', 'b'], ['a']], 2, 2);
    expect(lv.place(1, { basket: 1 })).toEqual([{ type: 'toBasket', itemId: 1, basketId: 1, slot: 0 }, { type: 'basketClosed', basketId: 1 }]);
    expect(lv.queue.baskets[0]!.filled).toEqual([false, false]);
  });

  it('refuses a basket that has no room for the item, or is off screen', () => {
    const lv = level([item(1, 'a', 0.1, 0.1, 0)], [['b'], ['c'], ['a']], 2, 2);
    expect(lv.place(1, { basket: 0 })).toEqual([]);
    expect(lv.place(1, { basket: 2 })).toEqual([]);
    expect(lv.pile.has(1)).toBe(true);
  });

  it('lets the player park a wanted item and send it on from the tray later', () => {
    const lv = level([item(1, 'a', 0.1, 0.1, 0), item(2, 'a', 0.9, 0.9, 1)], [['a', 'a']], 2, 1);
    expect(lv.place(1, 'tray').map((e) => e.type)).toEqual(['toTray']);
    expect(lv.destinations(1)).toEqual([0]);
    expect(lv.place(1, { basket: 0 })).toEqual([{ type: 'trayToBasket', itemId: 1, basketId: 0, slot: 0 }]);
    expect(lv.tray.size).toBe(0);
    expect(lv.place(2, { basket: 0 }).at(-1)).toEqual({ type: 'complete', stars: 3 });
  });

  it('won’t move a covered item or send a tray item back to the tray', () => {
    const lv = level([item(1, 'a', 0.5, 0.5, 0), item(2, 'b', 0.5, 0.5, 1)], [['a'], ['b']], 2, 2);
    expect(lv.place(1, { basket: 0 })[0]?.type).toBe('blocked');
    lv.place(2, 'tray');
    expect(lv.place(2, 'tray')).toEqual([]);
  });

  it('clones independently', () => {
    const lv = level([item(1, 'a', 0.1, 0.1, 0), item(2, 'a', 0.9, 0.9, 1)], [['a', 'a']]);
    const copy = lv.clone();
    copy.tap(1);
    expect(lv.pile.has(1)).toBe(true);
    expect(copy.pile.has(1)).toBe(false);
  });

  it('round-trips through a spec', () => {
    const lv = level([item(1, 'a', 0.1, 0.1, 0)], [['a']]);
    const again = Level.fromSpec(lv.toSpec());
    expect(again.tap(1).at(-1)).toEqual({ type: 'complete', stars: 3 });
  });
});

describe('Wide rooms', () => {
  const spec = {
    trayCapacity: 4,
    window: 3,
    items: [{ id: 0, kind: 'apple', x: 1.6, y: 0.4, z: 0, r: 0.05 }],
    baskets: [['apple']],
    width: 640,
  };

  it('a level keeps its room width through state, clone and spec', () => {
    const level = Level.fromSpec(spec);
    expect(level.width).toBe(640);
    expect(level.toSpec().width).toBe(640);
    expect(Level.fromState(level.toState()).width).toBe(640);
    expect(level.clone().width).toBe(640);
  });

  it('a level without a width is one screen wide, and says nothing about it in its state', () => {
    const level = Level.fromSpec({ ...spec, width: undefined });
    expect(level.width).toBe(360);
    expect('width' in level.toState()).toBe(false);
  });

  it('a session remembers where the view was', () => {
    const s = new PlaySession(Level.fromSpec(spec));
    s.camX = 123;
    const back = PlaySession.fromState(JSON.parse(JSON.stringify(s.toState())));
    expect(back.camX).toBe(123);
    expect(new PlaySession(Level.fromSpec(spec)).camX).toBeUndefined();
  });
});

describe('Size classes', () => {
  it('extra large and extra extra large pieces are bigger than large, in step with their drawn size', async () => {
    const { ItemCatalog } = await import('../src/core/ItemCatalog');
    const cat = new ItemCatalog([
      { id: 'l', name: 'L', size: 'L' },
      { id: 'xl', name: 'XL', size: 'XL' },
      { id: 'xxl', name: 'XXL', size: 'XXL' },
    ]);
    expect(cat.radiusOf("xl")).toBeGreaterThan(cat.radiusOf("l") * 1.15);
    expect(cat.radiusOf("xxl")).toBeGreaterThan(cat.radiusOf("xl") * 1.1);
    expect(cat.radiusOf('xxl')).toBeLessThan(0.2);
  });
});
