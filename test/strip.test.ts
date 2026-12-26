import { beforeAll, describe, expect, it } from 'vitest';
import { Level } from '../src/core/Level';

const ctx: Record<string | symbol, unknown> = new Proxy({}, { get: (t: Record<string | symbol, unknown>, k) => (k in t ? t[k] : () => ({ data: new Uint8ClampedArray(4) })), set: (t, k, v) => ((t[k] = v), true) });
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
    return g as unknown as { board: { camY: number; drag: unknown }; pointerDown(p: object): void; pointerMove(p: object): void; pointerUp(p: object): void };
  }

  it('drags up and down from an empty spot, and carries a free thing dragged up from it instead', async () => {
    const g = await game();
    g.pointerDown({ x: 300, y: 420 });
    g.pointerMove({ x: 300, y: 360 });
    g.pointerMove({ x: 300, y: 320 });
    expect(g.board.camY).toBe(100);
    g.pointerUp({ x: 300, y: 320 });
    g.board.camY = 0;
    // The apple, free in the middle: up carries it toward the baskets, and the room stays put.
    g.pointerDown({ x: 180, y: 300 });
    g.pointerMove({ x: 180, y: 250 });
    expect(g.board.camY).toBe(0);
    expect(g.board.drag).not.toBeNull();
  });
});
