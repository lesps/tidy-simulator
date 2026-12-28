import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

const ctx: Record<string | symbol, unknown> = new Proxy(
  {},
  {
    get(t: Record<string | symbol, unknown>, k) {
      if (k in t) return t[k];
      if (k === 'measureText') return (s: string) => ({ width: String(s).length * 7 });
      if (k === 'getImageData') return (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) });
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} });
      return () => {};
    },
    set: (t, k, v) => ((t[k] = v), true),
  },
);

beforeAll(() => {
  const el = () => ({ style: {}, width: 0, height: 0, getContext: () => ctx, click() {}, remove() {}, addEventListener() {} });
  Object.assign(globalThis, {
    document: { createElement: el, addEventListener() {}, visibilityState: 'visible', body: { append() {} } },
    matchMedia: () => ({ matches: false }),
    location: { search: '' },
  });
  (globalThis as Record<string, unknown>).window ??= {};
});
beforeEach(() => {
  (globalThis as Record<string, unknown>).location = { search: '' };
});

type Any = Record<string, any>;
let clock = 1;
const settle = () => new Promise((r) => setTimeout(r, 60));

async function boot(store?: import('../src/meta/Store').Store) {
  const { CATALOG } = await import('../src/data/catalog');
  const { MemoryStore } = await import('../src/meta/Store');
  const { AssetLoader } = await import('../src/render/AssetLoader');
  const { App } = await import('../src/ui/App');
  const s = store ?? new MemoryStore();
  const app = new App({ getContext: () => ctx } as unknown as HTMLCanvasElement, new AssetLoader('/', CATALOG), CATALOG, s);
  return { app: app as unknown as Any, store: s };
}

function frame(app: Any, n = 1, step = 0.1): void {
  for (let i = 0; i < n; i++) {
    clock += step;
    app.screen.update(clock);
    app.screen.draw(ctx);
  }
}

/** A room on screen, a little way in unless `moves` is 0. */
async function room(moves = 0, store?: import('../src/meta/Store').Store) {
  const { app, store: s } = await boot(store);
  app.startRun();
  await settle();
  // As 0.44 made it.
  const { SHOP_STOCK } = await import('../src/data/tools');
  delete app.run.state.flows;
  app.run.state.pool = [...SHOP_STOCK];
  frame(app, 2);
  void moves;
  return { app, store: s };
}

/** A room whose first part has just been tidied, with the stall up. */
async function atStall(store?: import('../src/meta/Store').Store) {
  const { app, store: s } = await room(0, store);
  app.run.state.coins = 100;
  app.run.begin();
  app.screen.takeBreak(1);
  frame(app, 12);
  return { app, store: s };
}

const tap = (app: Any, x: number, y: number) => {
  app.screen.pointerDown({ x, y });
  app.screen.pointerUp({ x, y });
  frame(app);
};
/** The i-th thing on the shelf. */
const thing = (app: Any, i: number) => tap(app, (360 / app.run.state.offers.length) * (i + 0.5), 390);
const go = (app: Any) => tap(app, 220, 660);

/** The shop there was partway through a run until 0.45: a run begun with it keeps it to the end. */
describe('the stall', () => {
  it('rolls up over the room at a break, and one tap goes back to tidying', async () => {
    const { app } = await atStall();
    const g = app.screen;
    expect(g.constructor.name).toBe('GameScreen');
    expect(g.stall).toBeTruthy();
    expect(g.end).toBeNull();
    const left = g.level.pile.size;
    go(app);
    expect(app.screen).toBe(g);
    expect(app.run.state.status).toBe('playing');
    frame(app, 4);
    expect(g.stall).toBeNull();
    expect(g.level.pile.size).toBe(left);
  }, 60000);

  it('buys with one tap, and a tap on the empty place gives it back for what it cost', async () => {
    const { app, store } = await atStall();
    const s = app.run.state;
    const price = s.offers[0].price;
    const coins = s.coins;
    const id = s.offers[0].toolId;
    thing(app, 0);
    expect(s.tools[id]).toBe(1);
    expect(s.coins).toBe(coins - price);
    expect(JSON.parse(store.load('run')!).tools[id]).toBe(1);
    thing(app, 0);
    expect(s.tools[id]).toBeUndefined();
    expect(s.coins).toBe(coins);
    expect(JSON.parse(store.load('run')!).coins).toBe(coins);
  }, 60000);

  it('does nothing for a thing that costs too much', async () => {
    const { app } = await atStall();
    const s = app.run.state;
    s.coins = 0;
    delete s.freebie;
    s.offers[0].price = 5;
    thing(app, 0);
    expect(s.offers[0].sold).toBe(false);
    expect(s.tools).toEqual({});
  }, 60000);

  it('what was bought is in the room at once', async () => {
    const { app } = await atStall();
    const g = app.screen;
    const slots = g.level.tray.capacity;
    app.run.state.offers[0] = { toolId: 'bigger_tray', price: 5, sold: false };
    app.run.state.offers[1] = { toolId: 'sorting_tray', price: 5, sold: false };
    app.run.state.offers[2] = { toolId: 'undo', price: 5, sold: false };
    for (const i of [0, 1, 2]) thing(app, i);
    go(app);
    expect(g.level.tray.capacity).toBe(slots + 1);
    expect(g.session.undos).toBe(1);
    expect(g.scorer.rules.parkKeepsStreak).toBe(true);
    expect(g.heldTools().map((t: { id: string }) => t.id)).toEqual(['undo']);
  }, 60000);

  it('opens again as it was after the app is closed, and things can still be given back', async () => {
    const { app, store } = await atStall();
    const coins = app.run.state.coins;
    thing(app, 0);
    const offers = JSON.stringify(app.run.state.offers);
    const again = await boot(store);
    again.app.openRun();
    frame(again.app, 6);
    expect(again.app.screen.stall).toBeTruthy();
    expect(JSON.stringify(again.app.run.state.offers)).toBe(offers);
    thing(again.app, 0);
    expect(again.app.run.state.coins).toBe(coins);
    go(again.app);
    expect(again.app.run.state.status).toBe('playing');
  }, 60000);

  it('a press just before it comes up moves nothing', async () => {
    const { app } = await room(0);
    const g = app.screen;
    g.takeBreak(1);
    const before = JSON.stringify(g.level.toState());
    for (const it of g.level.pile.freeItems().slice(0, 20)) {
      const c = g.board.itemPoint(it);
      g.pointerDown(c);
      g.pointerUp(c);
    }
    expect(JSON.stringify(g.level.toState())).toBe(before);
  }, 60000);

  it('a run left at the stall comes back to the stall', async () => {
    const { app } = await atStall();
    const run = app.run;
    app.newRun({ x: 32, y: 660 });
    await settle();
    frame(app, 3);
    expect(app.run).not.toBe(run);
    app.goBack({ x: 180, y: 598 });
    await settle();
    frame(app, 6);
    expect(app.run).toBe(run);
    expect(app.screen.stall).toBeTruthy();
  }, 60000);

  it('pause works there too, level with the button', async () => {
    const { app } = await atStall();
    tap(app, 32, 660);
    expect(app.screen.controls.paused).toBe(true);
    tap(app, 200, 300);
    expect(app.screen.controls.paused).toBe(false);
    go(app);
    tap(app, 32, 668);
    expect(app.screen.controls.paused).toBe(true);
  }, 60000);
});
