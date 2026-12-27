import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Updates } from '../src/ui/Updates';

/** Every word drawn since it was last emptied. */
let words: string[] = [];
const ctx: Record<string | symbol, unknown> = new Proxy(
  {},
  {
    get(t: Record<string | symbol, unknown>, k) {
      if (k in t) return t[k];
      if (k === 'fillText') return (s: string) => void words.push(s);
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
  words = [];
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
  const app = new App({ getContext: () => ctx } as unknown as HTMLCanvasElement, new AssetLoader('/', CATALOG), CATALOG, s) as unknown as Any;
  const u = new Updates();
  let loads = 0;
  app.watchUpdates(u);
  return { app, store: s, u, load: () => void loads++, loads: () => loads };
}

/** Lets `sec` seconds pass on screen. */
function pass(app: Any, sec: number, step = 0.05): void {
  for (let t = 0; t < sec; t += step) {
    clock += step;
    app.tick(clock);
    app.screen.update(clock);
    words = [];
    app.screen.draw(ctx);
  }
}

const tap = (app: Any, x: number, y: number) => {
  app.screen.pointerDown({ x, y });
  app.screen.pointerUp({ x, y });
};
const PAUSE = [32, 668] as const;
/** On the notice, beside the pause button. */
const TAG = [100, 668] as const;

async function room(moves = 0) {
  const b = await boot();
  b.app.startRun();
  await settle();
  pass(b.app, 0.3);
  const g = b.app.screen;
  for (let i = 0; i < moves; i++) {
    const id = g.session.hint() ?? g.level.pile.freeItems()[0]?.id;
    const d: number[] = g.level.destinations(id);
    g.send(id, () => g.session.place(id, d.length ? { basket: d[0] } : 'tray'));
    pass(b.app, 0.6);
  }
  return { ...b, g };
}
const stateOf = (g: Any) => JSON.stringify(g.session.toState());

describe('a new version while on the title', () => {
  it('says so by the letterbox, fills with what is really in, and loads once the bar has been seen full', async () => {
    const { app, u, load, loads } = await boot();
    app.home();
    pass(app, 0.3);
    expect(words).not.toContain('New version');
    u.found();
    u.at(0.4);
    pass(app, 2);
    expect(words).toContain('New version');
    expect(app.notice.shown).toBeCloseTo(0.4, 2);
    u.at(1);
    u.ready(load);
    expect(loads()).toBe(0);
    pass(app, 0.3);
    expect(loads()).toBe(0);
    pass(app, 2.5);
    expect(loads()).toBe(1);
  });

  it('the bar never runs ahead of the download', async () => {
    const { app, u } = await boot();
    app.home();
    u.found();
    for (const k of [0, 0.1, 0.35, 0.36, 0.9]) {
      u.at(k);
      for (let i = 0; i < 10; i++) {
        pass(app, 0.05);
        expect(app.notice.shown).toBeLessThanOrEqual(k + 1e-9);
      }
    }
  });

  it('waits while the charms or a sheet are open, and never loads under a finger', async () => {
    const { app, u, load, loads } = await boot();
    app.home();
    app.screen.openSettings();
    pass(app, 0.5);
    u.found();
    u.at(1);
    u.ready(load);
    pass(app, 4);
    expect(loads()).toBe(0);
    // Settings shows it too, on its last line.
    expect(words).toContain('Update');
    app.screen.sheet = null;
    app.screen.pointerDown({ x: 180, y: 560 });
    pass(app, 1);
    expect(loads()).toBe(0);
    app.screen.pointerUp({ x: -1e4, y: -1e4 });
    pass(app, 0.2);
    expect(loads()).toBe(1);
  });

  it('a failed download takes the notice away', async () => {
    const { app, u, loads } = await boot();
    app.home();
    u.found();
    u.at(0.6);
    pass(app, 1);
    expect(words).toContain('New version');
    u.gone();
    pass(app, 1);
    expect(words).not.toContain('New version');
    expect(loads()).toBe(0);
  });
});

describe('a new version during a run', () => {
  it('speaks up beside pause for a moment, then keeps to the pause button', async () => {
    const { app, u } = await room(1);
    u.found();
    u.at(0.3);
    pass(app, 1);
    expect(words).toContain('New version');
    pass(app, 4);
    expect(words).not.toContain('New version');
    // Pausing shows it for as long as the pause lasts.
    tap(app, ...PAUSE);
    pass(app, 6);
    expect(words).toContain('New version');
  });

  it('is never in the way while it downloads: a tap on it reaches the room, and a move goes on', async () => {
    const { app, u, g } = await room(1);
    u.found();
    u.at(0.3);
    pass(app, 1);
    expect(g.controls.down({ x: TAG[0], y: TAG[1] })).toBe(false);
    const before = g.level.pile.items().length;
    const id = g.session.hint() ?? g.level.pile.freeItems()[0].id;
    const d: number[] = g.level.destinations(id);
    g.send(id, () => g.session.place(id, d.length ? { basket: d[0] } : 'tray'));
    u.at(0.7);
    pass(app, 1);
    expect(g.level.pile.items().length).toBe(before - 1);
  });

  it('stays clear of the baskets, the tray and the tools', async () => {
    const { TAG_BOX } = await import('../src/ui/UpdateNotice');
    const { TRAY_TOP, TRAY_H, BAR_Y, VIEW_W } = await import('../src/render/Layout');
    expect(BAR_Y - TAG_BOX.h / 2).toBeGreaterThanOrEqual(TRAY_TOP + TRAY_H);
    // Three tools, the most there can be, stand 50 apart from the right.
    expect(TAG_BOX.x + TAG_BOX.w).toBeLessThanOrEqual(VIEW_W - 32 - 2 * 50 - 20);
  });

  it('once it is in, one tap updates, and the room comes back exactly as it was', async () => {
    const { app, store, u, load, loads, g } = await room(3);
    g.board.camX = 120;
    u.found();
    u.at(1);
    u.ready(load);
    // Not the instant it appears: that tap was meant for the room.
    pass(app, 0.1);
    expect(g.controls.down({ x: TAG[0], y: TAG[1] })).toBe(false);
    pass(app, 1);
    expect(loads()).toBe(0);
    expect(words).toContain('Update');
    tap(app, ...TAG);
    expect(loads()).toBe(1);
    const before = stateOf(g);
    const again = await boot(store);
    again.app.openRun();
    await settle();
    expect(again.app.screen.constructor.name).toBe('GameScreen');
    expect(stateOf(again.app.screen)).toBe(before);
    expect(JSON.parse(before).camX).toBe(120);
  });

  it('shows on the ending too, and loads on the way into the next run', async () => {
    const { app, u, load, loads, g } = await room(1);
    g.lose();
    u.found();
    u.at(0.5);
    pass(app, 1.5);
    expect(words).toContain('New version');
    u.at(1);
    u.ready(load);
    pass(app, 3);
    expect(loads()).toBe(0);
    app.newRun();
    await settle();
    expect(loads()).toBe(1);
  });

  it('left alone it tucks away, waits in pause, and loads by itself between runs', async () => {
    const { app, u, load, loads, g } = await room(2);
    u.found();
    u.at(1);
    u.ready(load);
    pass(app, 12);
    expect(words).not.toContain('Update');
    expect(g.controls.down({ x: TAG[0], y: TAG[1] })).toBe(false);
    expect(loads()).toBe(0);
    tap(app, ...PAUSE);
    pass(app, 0.3);
    expect(words).toContain('Update');
    app.newRun();
    await settle();
    expect(loads()).toBe(1);
  });
});

describe('with movement off', () => {
  it('the bar goes straight to where the download is, and nothing slides or hops', async () => {
    const { app, u } = await boot();
    app.meta.data.movement = 'none';
    app.home();
    u.found();
    u.at(0.5);
    pass(app, 0.05);
    expect(app.notice.shown).toBe(0.5);
    expect(app.notice.still).toBe(true);
  });
});

describe('a new version while the room is zoomed in', () => {
  /** Two fingers spreading in the room. */
  const zoomIn = (g: Any) => {
    g.pointerDown({ x: 160, y: 340, id: 1 });
    g.pointerDown({ x: 200, y: 340, id: 2 });
    g.pointerMove({ x: 100, y: 340, id: 1 });
    g.pointerMove({ x: 260, y: 340, id: 2 });
    g.pointerUp({ x: 100, y: 340, id: 1 });
    g.pointerUp({ x: 260, y: 340, id: 2 });
  };

  it('shows beside pause, keeps to the pause button, and one tap on Update loads it, all zoomed in', async () => {
    const { app, u, load, loads, g } = await room(1);
    zoomIn(g);
    expect(g.board.zoom.on).toBe(true);
    u.found();
    u.at(0.3);
    pass(app, 1);
    expect(words).toContain('New version');
    pass(app, 4);
    expect(words).not.toContain('New version');
    tap(app, ...PAUSE);
    pass(app, 1);
    expect(words).toContain('New version');
    tap(app, ...PAUSE);
    pass(app, 0.5);
    expect(g.board.zoom.on).toBe(true);
    u.at(1);
    u.ready(load);
    pass(app, 1.2);
    expect(words).toContain('Update');
    tap(app, ...TAG);
    expect(loads()).toBe(1);
  });
});
