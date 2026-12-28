import { describe, it, expect } from 'vitest';
import { Level, MAX_OVERFLOWS } from '../src/core/Level';
import { Item } from '../src/core/Item';
import { LayeredPile } from '../src/core/Pile';
import { BasketQueue } from '../src/core/BasketQueue';
import { Basket } from '../src/core/Basket';
import { Tray } from '../src/core/Tray';
import { PlaySession } from '../src/meta/PlaySession';
import { MemoryStore } from '../src/meta/Store';
import { Meta } from '../src/meta/Meta';
import { oldStars } from '../src/meta/Legacy';
import { applyBackup, makeBackup, parseBackup, summarize } from '../src/meta/Backup';
import { Resume } from '../src/meta/Resume';
import { CATALOG } from '../src/data/catalog';
import { KITCHEN } from '../src/data/rooms';
import { DifficultyCurve } from '../src/gen/DifficultyCurve';
import { LevelGenerator } from '../src/gen/LevelGenerator';

const gen = new LevelGenerator(CATALOG, KITCHEN.pool, { playouts: 10 });
const kitchen = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6].map((t, i) => gen.generate(`save:${i}`, new DifficultyCurve().profileAt(t)).spec);

/** An old save with stars from the fixed Kitchen levels earlier versions had. */
const oldProgress = (stars: number[]) => JSON.stringify({ version: 1, stars: { kitchen: stars }, endless: { kitchen: 4 } });

/** A level where every move parks, so spills come quickly. */
function spiller() {
  const items = [1, 2, 3, 4, 5].map((id) => new Item(id, `k${id}`, id * 0.15, 0.5, 0, 0.05));
  return new Level(new LayeredPile(items), new BasketQueue([new Basket(0, ['zz'])], 1), new Tray(1));
}

describe('saving a level mid-play', () => {
  it('rebuilds an equal level from its saved state, after moves and a spill', () => {
    const spec = kitchen[5]!;
    const lv = Level.fromSpec(spec);
    for (let i = 0; i < 25 && !lv.isOver; i++) {
      const free = lv.pile.freeItems();
      const useful = lv.usefulNow()[0] ?? free[i % free.length]!;
      const d = lv.destinations(useful.id);
      lv.place(useful.id, d.length ? { basket: d[d.length - 1]! } : 'tray');
    }
    const copy = Level.fromState(JSON.parse(JSON.stringify(lv.toState())));
    expect(copy.toState()).toEqual(lv.toState());
    expect(copy.pile.freeItems().map((i) => i.id)).toEqual(lv.pile.freeItems().map((i) => i.id));
    expect(copy.stars).toBe(lv.stars);
  });

  it('keeps blocking right for tray items that a later spill puts back', () => {
    const a = new Item(1, 'a', 0.5, 0.5, 0, 0.1);
    const b = new Item(2, 'b', 0.52, 0.5, 1, 0.1);
    const c = new Item(3, 'c', 0.1, 0.1, 0, 0.05);
    const lv = new Level(new LayeredPile([a, b, c]), new BasketQueue([new Basket(0, ['a'])], 1), new Tray(1));
    lv.place(2, 'tray');
    const copy = Level.fromState(lv.toState());
    expect(copy.pile.isFree(1)).toBe(true);
    // Parking c spills b back onto the pile, on top of a.
    copy.place(3, 'tray');
    expect(copy.pile.has(2)).toBe(true);
    expect(copy.pile.isFree(1)).toBe(false);
  });

  it('restores a session with its undos', () => {
    const s = new PlaySession(Level.fromSpec(kitchen[0]!), 3);
    s.tap(s.hint()!);
    const back = PlaySession.fromState(JSON.parse(JSON.stringify(s.toState())));
    expect(back.undos).toBe(3);
    expect(back.level.toState()).toEqual(s.level.toState());
  });
});

describe('Second chance', () => {
  it('puts the tray back on the pile and plays on one spill from losing, for no stars', () => {
    const lv = spiller();
    for (const id of [1, 2, 3, 4]) lv.place(id, 'tray');
    expect(lv.isFailed).toBe(true);
    const back = lv.rescue();
    expect(back).toEqual([4]);
    expect(lv.isFailed).toBe(false);
    expect(lv.overflows).toBe(MAX_OVERFLOWS - 1);
    expect(lv.tray.size).toBe(0);
    expect(lv.pile.has(4)).toBe(true);
    expect(lv.stars).toBe(0);
    expect(lv.rescued).toBe(true);
    expect(lv.clone().rescued).toBe(true);
  });

  it('does nothing unless the level was lost', () => {
    const lv = spiller();
    lv.place(1, 'tray');
    expect(lv.rescue()).toEqual([]);
    expect(lv.rescued).toBe(false);
  });

  it('clears undo history so the rescue sticks', () => {
    const s = new PlaySession(spiller(), 5);
    for (const id of [1, 2, 3, 4]) s.place(id, 'tray');
    s.rescue();
    expect(s.canUndo).toBe(false);
  });
});

describe('progress saves', () => {
  it('turns stars from the old fixed levels into keepsakes once, and only ever adds', () => {
    const store = new MemoryStore();
    store.save('progress', oldProgress([3, 3, 3, 3, 2, 1]));
    expect(oldStars(JSON.parse(store.load('progress')!))).toBe(15);
    const m = new Meta(store);
    expect(m.absorbStars(15)).toBe(3);
    expect(m.points).toBe(3);
    expect(new Meta(store).absorbStars(15)).toBe(0);
    expect(new Meta(store).points).toBe(3);
    expect(new Meta(store).absorbStars(18)).toBe(0);
    expect(new Meta(store).absorbStars(19)).toBe(1);
  });

  it('reads old stars from broken or missing saves as none', () => {
    expect(oldStars(null)).toBe(0);
    expect(oldStars('{not json')).toBe(0);
    expect(oldStars({ stars: { kitchen: [9, 'x', -1, 2] } })).toBe(5);
  });

  it('meta drops ids this version does not know and keeps the rest', () => {
    const store = new MemoryStore();
    store.save('meta', JSON.stringify({ version: 1, bought: ['room_living_room', 'from_the_future'], found: ['apple', 'apple'], keepsakes: ['kitchen:counter@0'], sound: false }));
    const m = new Meta(store);
    expect(m.data.bought).toEqual(['room_living_room']);
    expect(m.data.found).toEqual(['apple']);
    expect(m.data.sound).toBe(false);
  });
});

describe('backups', () => {
  function filled() {
    const store = new MemoryStore();
    store.save('progress', oldProgress([3]));
    const m = new Meta(store);
    m.find(['apple', 'teapot']);
    m.awardKeepsakes('kitchen:counter', 3, 0);
    new Resume(store).save({ screen: 'plan' });
    return store;
  }

  it('exports everything and reads it back', () => {
    const file = makeBackup(filled(), new Date('2026-12-18T12:00:00Z'));
    const parsed = parseBackup(JSON.stringify(file));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(summarize(parsed.file)).toMatchObject({ found: 2, keepsakes: 2, runInProgress: false });
  });

  it('rejects files that are not backups, or are from a newer version', () => {
    expect(parseBackup('nope').ok).toBe(false);
    expect(parseBackup('{"format":"banana-log","version":1}').ok).toBe(false);
    expect(parseBackup('{"format":"tidy-save","version":99}').ok).toBe(false);
  });

  it('merging keeps the best of both and never loses anything', () => {
    const file = makeBackup(filled(), new Date());
    const store = new MemoryStore();
    store.save('progress', oldProgress([1]));
    new Meta(store).find(['banana']);
    applyBackup(store, file, 'merge');
    expect(oldStars(JSON.parse(store.load('progress')!))).toBe(3);
    expect(new Meta(store).data.found.sort()).toEqual(['apple', 'banana', 'teapot']);
    expect(new Resume(store).load()).toEqual({ screen: 'plan' });
    applyBackup(store, file, 'merge');
    expect(new Meta(store).data.found.length).toBe(3);
  });

  it('replacing makes this device exactly the file', () => {
    const file = makeBackup(filled(), new Date());
    const store = new MemoryStore();
    store.save('progress', oldProgress([3, 3, 3]));
    applyBackup(store, file, 'replace');
    expect(oldStars(JSON.parse(store.load('progress')!))).toBe(3);
    expect(store.load('run')).toBeNull();
  });
});

describe('resume point', () => {
  it('falls back to home when nothing or something broken is saved', () => {
    const store = new MemoryStore();
    expect(new Resume(store).load()).toEqual({ screen: 'home' });
    store.save('resume', '{"screen":"level"}');
    expect(new Resume(store).load()).toEqual({ screen: 'home' });
    // A place left in the old fixed levels opens at home too.
    store.save('resume', JSON.stringify({ screen: 'level', mode: 'campaign', room: 'kitchen', index: 2, session: { level: {}, undos: 1 } }));
    expect(new Resume(store).load()).toEqual({ screen: 'home' });
  });
});
