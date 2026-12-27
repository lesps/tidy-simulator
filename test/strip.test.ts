import { beforeAll, describe, expect, it } from 'vitest';
import { Level } from '../src/core/Level';

const ctx: Record<string | symbol, unknown> = new Proxy({}, { get: (t: Record<string | symbol, unknown>, k) => (k in t ? t[k] : () => ({ data: new Uint8ClampedArray(4), width: 20, addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
beforeAll(() => {
  const el = () => ({ style: {}, width: 0, height: 0, getContext: () => ctx });
  Object.assign(globalThis, { document: { createElement: el, addEventListener() {}, visibilityState: 'visible', body: { append() {} } }, matchMedia: () => ({ matches: false }), window: globalThis, location: { search: '' } });
});

/** A room that runs on 120 px under the tray, with one thing in the band and one under the tray. */
const level = () =>
  Level.fromSpec({
    trayCapacity: 5,
    window: 2,
    items: [
      { id: 0, kind: 'apple', x: 0.5, y: 0.5, z: 0, r: 0.05 },
      { id: 1, kind: 'pear', x: 0.5, y: (650 - 150) / 300, z: 1, r: 0.05 },
      { id: 2, kind: 'lemon', x: 0.2, y: 0.5, z: 2, r: 0.05 },
    ],
    baskets: [['apple', 'pear', 'lemon']],
    width: 360,
    below: 120,
  });

describe('a room that runs on under the tray', () => {
  it('keeps how far it runs on in its saves', () => {
    const lv = level();
    expect(Level.fromState(JSON.parse(JSON.stringify(lv.toState()))).below).toBe(120);
    expect(Level.fromSpec({ ...lv.toSpec(), below: undefined }).below).toBe(0);
  });

  it('counts what is under the tray, shows an arrow to it while peeking, and drags no further than the strip', async () => {
    const { BoardView } = await import('../src/render/BoardView');
    const { AssetLoader } = await import('../src/render/AssetLoader');
    const { CATALOG } = await import('../src/data/catalog');
    const b = new BoardView(new AssetLoader('/', CATALOG), level());
    expect(b.offscreen().down).toBe(1);
    expect(b.edges()).toEqual([]);
    b.peekUntil = 9;
    b.update(1);
    expect(b.edges().map((e) => e.side)).toEqual(['down']);
    expect(b.edgeAt(b.edges()[0]!)).toBe('down');
    b.camY = 999;
    expect(b.camY).toBe(120);
    expect(b.itemPoint({ x: 0.5, y: (650 - 150) / 300 }).y).toBe(530);
    expect(b.offscreen().down).toBe(0);
    b.camY = -5;
    expect(b.camY).toBe(0);
  });
});

describe('dragging a room that runs on under the tray', () => {
  async function game() {
    const { CATALOG } = await import('../src/data/catalog');
    const { MemoryStore } = await import('../src/meta/Store');
    const { AssetLoader } = await import('../src/render/AssetLoader');
    const { App } = await import('../src/ui/App');
    const { GameScreen } = await import('../src/ui/GameScreen');
    const { DemoMode } = await import('../src/ui/PlayMode');
    const { PlaySession } = await import('../src/meta/PlaySession');
    const { RUN_ROOMS } = await import('../src/data/rooms');
    const app = new App({ getContext: () => ctx } as unknown as HTMLCanvasElement, new AssetLoader('/', CATALOG), CATALOG, new MemoryStore());
    const g = new GameScreen(app, new DemoMode(app, RUN_ROOMS[0]!), new PlaySession(level()));
    for (let t = 1; t < 3; t += 0.1) g.update(t);
    return g as unknown as { board: { camY: number; drag: unknown }; pointerDown(p: object): void; pointerMove(p: object): void; pointerUp(p: object): void; update(t: number): void };
  }

  it('drags up and down from an empty spot, and carries a free thing pressed and then dragged up', async () => {
    const g = await game();
    g.pointerDown({ x: 300, y: 420 });
    g.pointerMove({ x: 300, y: 360 });
    g.pointerMove({ x: 300, y: 320 });
    // From where the finger was once it was clearly a drag (420 to 360), so the room moves 40.
    expect(g.board.camY).toBe(40);
    g.pointerUp({ x: 300, y: 320 });
    g.board.camY = 0;
    // The apple, free in the middle: pressed, it lifts; then up carries it toward the baskets, and the room stays put.
    g.pointerDown({ x: 180, y: 300 });
    for (let k = 0, t = 3; k < 4; k++) g.update((t += 0.05));
    g.pointerMove({ x: 180, y: 250 });
    expect(g.board.camY).toBe(0);
    expect(g.board.drag).not.toBeNull();
  });
});

describe('the shelf', () => {
  it('shows the sorting baskets the rules have open: one that waits for its own category stays off it', async () => {
    const { BoardView } = await import('../src/render/BoardView');
    const { AssetLoader } = await import('../src/render/AssetLoader');
    const { CATALOG } = await import('../src/data/catalog');
    const kinds = ['apple', 'pear', 'plum', 'fork', 'spoon', 'bread', 'bread_bagel'];
    const lv = Level.fromSpec({
      trayCapacity: 5,
      window: 2,
      items: kinds.map((kind, id) => ({ id, kind, x: 0.1 + (id % 3) * 0.4, y: 0.3 + Math.floor(id / 3) * 0.4, z: id, r: 0.04 })),
      categories: { apple: 'fruit', pear: 'fruit', plum: 'fruit', fork: 'cutlery', spoon: 'cutlery', bread: 'bread', bread_bagel: 'bread' },
      baskets: [['cat:fruit', 'cat:fruit'], ['cat:fruit'], ['cat:cutlery', 'cat:cutlery'], ['cat:bread', 'cat:bread']],
    });
    const b = new BoardView(new AssetLoader('/', CATALOG), lv);
    const row = () => [...new Set(b.shelfIcons().map((i) => i.basket))];
    b.update(1);
    expect(row()).toEqual([0, 2]);
    expect(row()).toEqual(lv.queue.visible().map((q) => q.id));
    // As the first closes, it keeps its place and the cutlery stays put; then the second fruit basket comes on.
    lv.place(0, { basket: 0 });
    expect(lv.place(1, { basket: 0 }).length).toBeGreaterThan(0);
    b.closeBasket(0, 0);
    b.update(1.05);
    expect(row()).toEqual([0, 2]);
    b.update(4);
    expect(row()).toEqual([1, 2]);
  });

  it('puts signs only on baskets that have a sign word: others show what they want as pictures', async () => {
    const { BoardView } = await import('../src/render/BoardView');
    const { AssetLoader } = await import('../src/render/AssetLoader');
    const { CATALOG } = await import('../src/data/catalog');
    const signs = (cat: string) => {
      const lv = Level.fromSpec({ trayCapacity: 5, window: 1, items: [{ id: 0, kind: 'apple', x: 0.5, y: 0.5, z: 0, r: 0.05 }], categories: { apple: cat }, baskets: [[`cat:${cat}`]] });
      const b = new BoardView(new AssetLoader('/', CATALOG), lv);
      const words: string[] = [];
      b.drawSign = (_c, word) => void words.push(word);
      b.update(1);
      b.draw(ctx as unknown as CanvasRenderingContext2D);
      return words;
    };
    expect(signs('fruit')).toEqual(['Fruit']);
    // The Living room's own groups have only a long name.
    expect(signs('play')).toEqual([]);
  });
});
