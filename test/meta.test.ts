import { describe, it, expect } from 'vitest';
import { Progression } from '../src/meta/Progression';
import { MemoryStore } from '../src/meta/Store';
import { PlaySession } from '../src/meta/PlaySession';
import { Room } from '../src/meta/Room';
import { Level } from '../src/core/Level';
import { LayeredPile } from '../src/core/Pile';
import { BasketQueue } from '../src/core/BasketQueue';
import { Basket } from '../src/core/Basket';
import { Tray } from '../src/core/Tray';
import { Item } from '../src/core/Item';

const rooms = [new Room('kitchen', 'Kitchen', ['a'], 12), new Room('living', 'Living room', ['b'], 12)];

describe('Progression', () => {
  it('keeps the best stars per level and survives a reload', () => {
    const store = new MemoryStore();
    const p = new Progression(rooms, store);
    p.record('kitchen', 0, 2);
    p.record('kitchen', 0, 1);
    expect(p.starsFor('kitchen', 0)).toBe(2);
    expect(new Progression(rooms, store).starsFor('kitchen', 0)).toBe(2);
  });

  it('opens levels in order and the next room at 24 stars', () => {
    const p = new Progression(rooms, new MemoryStore());
    expect(p.isLevelUnlocked('kitchen', 0)).toBe(true);
    expect(p.isLevelUnlocked('kitchen', 1)).toBe(false);
    p.record('kitchen', 0, 1);
    expect(p.isLevelUnlocked('kitchen', 1)).toBe(true);
    expect(p.isRoomUnlocked('kitchen')).toBe(true);
    expect(p.isRoomUnlocked('living')).toBe(false);
    for (let n = 0; n < 12; n++) p.record('kitchen', n, 2);
    expect(p.roomStars('kitchen')).toBe(24);
    expect(p.isRoomUnlocked('living')).toBe(true);
  });

  it('tracks endless levels played', () => {
    const p = new Progression(rooms, new MemoryStore());
    expect(p.endlessCounter('kitchen')).toBe(0);
    p.bumpEndless('kitchen');
    expect(p.endlessCounter('kitchen')).toBe(1);
  });
});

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
});
