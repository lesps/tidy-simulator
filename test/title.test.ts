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
  frame(app, 2);
  void moves;
  return { app, store: s };
}

const tap = (app: Any, x: number, y: number) => {
  app.screen.pointerDown({ x, y });
  app.screen.pointerUp({ x, y });
  frame(app);
};
const go = (app: Any) => tap(app, 180, 654);

async function title(bonus = 0) {
  const { app, store } = await boot();
  app.meta.data.bonusKeepsakes = bonus;
  app.home();
  frame(app, 2);
  return { app, store };
}

/** Ends the room on screen, won or lost, and waits for what shows after it. */
function end(app: Any, how: 'won' | 'lost', stars = 3): void {
  if (how === 'won') app.screen.finish(stars);
  else app.screen.lose();
  frame(app, 30);
}

describe('the title', () => {
  it('is one tap from the room', async () => {
    const { app } = await title();
    go(app);
    await settle();
    expect(app.screen.constructor.name).toBe('GameScreen');
  }, 60000);

  it('carries on a run in progress, or leaves it for a new one that can still be gone back from', async () => {
    const { app } = await room(0);
    const run = app.run;
    app.firstMove();
    app.home();
    frame(app, 2);
    go(app);
    expect(app.run).toBe(run);
    expect(app.screen.constructor.name).toBe('GameScreen');
    app.home();
    frame(app, 2);
    tap(app, 180, 590);
    await settle();
    expect(app.run).not.toBe(run);
    expect(app.canGoBack).toBe(true);
  }, 60000);

  it('plays by the rules hung since an untouched room was made', async () => {
    const { app } = await room(0);
    app.home();
    app.meta.wear('small_tray');
    frame(app, 2);
    go(app);
    await settle();
    expect(app.run.state.trinkets).toEqual(['small_tray']);
  }, 60000);
});

describe('the charm drawer', () => {
  const open = async (bonus = 0) => {
    const { app, store } = await title(bonus);
    tap(app, 43, 654);
    frame(app, 5);
    return { app, store, d: () => app.screen.doors.drawer };
  };
  // Pegs run three to a row, in the order of the rules: Long lease, Quick tidy, Second look, Small tray.
  const peg = (app: Any, i: number) => {
    const at = app.screen.doors.drawer.peg(i);
    tap(app, at.x, at.y);
  };

  it('hangs a charm with a tap, takes it off with another, and swaps when the rail is full', async () => {
    const { app } = await open();
    peg(app, 0);
    expect(app.meta.data.equipped).toEqual(['long_lease']);
    peg(app, 3);
    expect(app.meta.data.equipped).toEqual(['small_tray']);
    peg(app, 3);
    expect(app.meta.data.equipped).toEqual([]);
  });

  it('holds the charms owned and nothing for sale: more grow on the upgrade tree', async () => {
    const { app, d } = await open(30);
    expect(d().charms).toEqual(['long_lease', 'quick_tidy', 'second_look', 'small_tray']);
    expect(d().hooks).toBe(1);
    app.meta.grow('deep_clean');
    app.meta.grow('hooks');
    frame(app);
    expect(d().charms).toContain('deep_clean');
    expect(d().hooks).toBe(2);
    const spent = app.meta.spent;
    for (let i = 0; i < 5; i++) peg(app, i);
    expect(app.meta.spent).toBe(spent);
  });

  it('room for every charm and hook there can be, a finger apart', async () => {
    const { app, d } = await open();
    const { TREE } = await import('../src/data/tree');
    app.meta.data.tree = Object.fromEntries(TREE.map((n) => [n.id, n.levels.length]));
    frame(app);
    const at = d().charms.map((_: string, i: number) => d().peg(i));
    expect(at.length).toBe(8);
    for (const a of at) for (const b of at) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(80);
    for (let i = 0; i < 8; i++) peg(app, i);
    expect(app.meta.data.equipped.length).toBe(5);
    for (let i = 1; i < 5; i++) expect(d().hookX(i) - d().hookX(i - 1)).toBeGreaterThanOrEqual(47);
  });

  it('closes on a tap outside it, and opens again after the app is closed on it', async () => {
    const { app, store, d } = await open();
    const again = await boot(store);
    again.app.pickUp(again.app.resume.load());
    frame(again.app, 3);
    expect(again.app.screen.doors.drawer).toBeTruthy();
    tap(app, 340, 300);
    frame(app, 4);
    expect(d()).toBeNull();
    expect(app.screen.constructor.name).toBe('HomeScreen');
  });

  it('starts the next run from its own button', async () => {
    const { app } = await open();
    peg(app, 3);
    tap(app, 153, 654);
    await settle();
    expect(app.screen.constructor.name).toBe('GameScreen');
    expect(app.run.state.trinkets).toEqual(['small_tray']);
  }, 60000);
});

describe('how a run ends', () => {
  it('a tidy room is settled once, its keepsakes go to the house, and the next room is one tap away', async () => {
    const { app, store } = await room(0);
    const before = app.meta.points;
    end(app, 'won');
    expect(app.screen.end.doors).toBeTruthy();
    expect(app.run).toBeNull();
    expect(store.load('run')).toBeNull();
    expect(app.meta.data.records).toMatchObject({ runs: 1, runsWon: 1 });
    expect(app.meta.points - before).toBe(app.screen.ending.keepsakes);
    // Nothing was played here, so only the last part counts.
    expect(app.screen.ending.keepsakes).toBe(1);
    go(app);
    await settle();
    expect(app.run).toBeTruthy();
    expect(app.screen.end).toBeNull();
    expect(app.meta.data.records.runs).toBe(1);
  }, 60000);

  it('one star smiles over a tidy room, and things in the room have faces too now', async () => {
    const { app } = await room(0);
    expect(app.screen.board.faces.has(7, 'kettle')).toBe(true);
    app.meta.setMovement('lots');
    end(app, 'won');
    const { faces } = app.screen.end;
    expect(faces.get(0, 'star').v.beam).toBeGreaterThan(0.8);
  }, 60000);

  it('a lost room with nothing to save it is over at once', async () => {
    const { app } = await room(0);
    app.firstMove();
    end(app, 'lost');
    expect(app.run).toBeNull();
    expect(app.meta.data.records).toMatchObject({ runs: 1, runsWon: 0 });
    go(app);
    await settle();
    expect(app.canGoBack).toBe(false);
  }, 60000);

  it('a lost room still pays for its parts, and says so', async () => {
    const { app } = await room(0);
    app.firstMove();
    app.run.state.parts = 2;
    end(app, 'lost');
    expect(app.meta.points).toBe(2);
    expect(app.screen.ending.keepsakes).toBe(2);
  }, 60000);

  it('a lost room with the Broom waits for it, once', async () => {
    const { app } = await room(0);
    app.firstMove();
    app.run.state.tree = { broom: 1 };
    app.run.state.lives = 1;
    end(app, 'lost');
    const [save] = app.screen.end.host.saves;
    expect(save.label).toBe('Broom');
    save.run();
    expect(app.run.state.lives).toBe(0);
    expect(app.screen.end).toBeNull();
  }, 60000);

  it('a lost room with a Second chance in hand waits for it, even after New run', async () => {
    const { app } = await room(0);
    app.firstMove();
    const run = app.run;
    run.state.tools.second_chance = 1;
    end(app, 'lost');
    expect(app.run).toBe(run);
    expect(app.screen.end.host.saves.map((e: { label: string }) => e.label)).toEqual(['Second chance']);
    go(app);
    await settle();
    expect(app.run).not.toBe(run);
    expect(app.canGoBack).toBe(true);
    expect(app.meta.data.records.runs).toBe(0);
    app.goBack({ x: 180, y: 598 });
    expect(app.run).toBe(run);
  }, 60000);
});
