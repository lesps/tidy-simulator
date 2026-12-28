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

/** A save with a finished run in it, so the next one is ordinary. */
async function playedStore() {
  const { MemoryStore } = await import('../src/meta/Store');
  const { Meta } = await import('../src/meta/Meta');
  const store = new MemoryStore();
  const meta = new Meta(store);
  meta.data.records.runs = 1;
  meta.save();
  return store;
}

/** A room on screen, a little way in unless `moves` is 0. */
async function room(moves = 0, store?: import('../src/meta/Store').Store) {
  const { app, store: s } = await boot(store);
  app.startRun();
  await settle();
  frame(app, 2);
  for (let i = 0; i < moves; i++) move(app);
  return { app, store: s };
}

function move(app: Any): void {
  const g = app.screen;
  const id = g.session.hint() ?? g.level.pile.freeItems()[0]?.id;
  const d: number[] = g.level.destinations(id);
  g.send(id, () => g.session.place(id, d.length ? { basket: d[0] } : 'tray'));
  frame(app, 6);
}

const tap = (app: Any, x: number, y: number) => {
  app.screen.pointerDown({ x, y });
  app.screen.pointerUp({ x, y });
};
const PAUSE = [32, 668] as const;
const NEW_RUN = [100, 598] as const;
const BACK = [180, 557] as const;
const boardOf = (app: Any) => JSON.stringify(app.screen.session.toState().level);

describe('leaving a run for a new one', () => {
  it('takes two taps, with nothing asked, and the last room comes back exactly as it was', async () => {
    const { app, store } = await room(3);
    const old = app.run;
    const before = boardOf(app);
    tap(app, ...PAUSE);
    expect(app.screen.controls.paused).toBe(true);
    frame(app);
    tap(app, ...NEW_RUN);
    await settle();
    frame(app, 2);
    expect(app.run).not.toBe(old);
    expect(app.run.fresh).toBe(true);
    expect(app.screen.level.partsDone).toBe(0);
    // Nothing is settled while the way back is there.
    expect(app.canGoBack).toBe(true);
    expect(app.meta.data.records.runs).toBe(0);
    expect(store.load('lastrun')).not.toBeNull();
    tap(app, ...BACK);
    await settle();
    frame(app);
    expect(app.run).toBe(old);
    expect(boardOf(app)).toBe(before);
    expect(app.canGoBack).toBe(false);
    expect(store.load('lastrun')).toBeNull();
    expect(app.meta.data.records.runs).toBe(0);
  }, 180000);

  it('counts the run left behind once, and only when something is put away in the new one', async () => {
    const { app, store } = await room(3);
    app.newRun({ x: 32, y: 668 });
    await settle();
    frame(app, 80);
    expect(app.canGoBack).toBe(true);
    expect(app.meta.data.records.runs).toBe(0);
    move(app);
    expect(app.canGoBack).toBe(false);
    expect(app.meta.data.records.runs).toBe(1);
    expect(app.meta.data.records.runsWon).toBe(0);
    expect(store.load('lastrun')).toBeNull();
    move(app);
    expect(app.meta.data.records.runs).toBe(1);
  }, 180000);

  it('swapping an untouched room for another keeps the way back to the room before, and never counts a run', async () => {
    const { app } = await room(3);
    const old = app.run;
    const plans = [app.run.planFor(0)];
    for (let i = 0; i < 2; i++) {
      app.newRun({ x: 32, y: 668 });
      await settle();
      plans.push(app.run.planFor(0));
    }
    expect(new Set(plans).size, 'the three layouts take turns').toBe(3);
    expect(app.meta.data.records.runs).toBe(0);
    app.goBack({ x: 180, y: 598 });
    expect(app.run).toBe(old);
  }, 180000);

  it('keeps the way back when the app is closed and opened again, and in a backup', async () => {
    const { makeBackup, parseBackup, applyBackup } = await import('../src/meta/Backup');
    const { MemoryStore } = await import('../src/meta/Store');
    const { app, store } = await room(3);
    const before = boardOf(app);
    app.newRun({ x: 32, y: 668 });
    await settle();
    const file = parseBackup(JSON.stringify(makeBackup(store, new Date(0))));
    const other = new MemoryStore();
    if (file.ok) applyBackup(other, file.file, 'merge');
    for (const s of [store, other]) {
      const again = await boot(s);
      expect(again.app.canGoBack).toBe(true);
      again.app.goBack({ x: 180, y: 598 });
      expect(boardOf(again.app)).toBe(before);
    }
  }, 180000);

  it('a run saved before this version still counts when it is left', async () => {
    const { app, store } = await room(2);
    const saved = JSON.parse(store.load('run')!);
    delete saved.fresh;
    store.save('run', JSON.stringify(saved));
    const again = await boot(store);
    expect(again.app.run.fresh).toBe(false);
    again.app.newRun({ x: 32, y: 668 });
    expect(again.app.canGoBack).toBe(true);
    void app;
  }, 180000);

  it('holding pause fills a ring and starts a new run; letting go early only pauses, and sliding off does nothing', async () => {
    const { app } = await room(2);
    const old = app.run;
    const c = app.screen.controls;
    app.screen.pointerDown({ x: PAUSE[0], y: PAUSE[1] });
    frame(app, 4, 0.1);
    expect(c.ring).toBeGreaterThan(0.2);
    expect(app.run).toBe(old);
    app.screen.pointerMove({ x: 200, y: 400 });
    frame(app, 10, 0.1);
    app.screen.pointerUp({ x: 200, y: 400 });
    expect(c.paused).toBe(false);
    expect(app.run).toBe(old);
    app.screen.pointerDown({ x: PAUSE[0], y: PAUSE[1] });
    frame(app, 3, 0.1);
    app.screen.pointerUp({ x: PAUSE[0], y: PAUSE[1] });
    expect(c.paused).toBe(true);
    tap(app, 200, 300);
    expect(c.paused).toBe(false);
    app.screen.pointerDown({ x: PAUSE[0], y: PAUSE[1] });
    for (let i = 0; i < 10 && app.run === old; i++) frame(app, 1, 0.1);
    expect(app.run).not.toBe(old);
  }, 180000);
});

describe('the controls over the room', () => {
  it('while paused no tap reaches the room, and only the tools held show', async () => {
    const { app } = await room(1);
    const g = app.screen;
    const before = boardOf(app);
    g.controls.paused = true;
    for (let y = 120; y < 560; y += 40) {
      g.controls.paused = true;
      tap(app, 180, y);
    }
    expect(boardOf(app)).toBe(before);
    expect(g.heldTools()).toEqual([]);
    app.run.state.tools = { peek: 2, magnifier: 1 };
    expect(g.heldTools().map((t: Any) => [t.id, t.left])).toEqual([['magnifier', 1], ['peek', 2]]);
    // A tap on the last tool uses it.
    tap(app, 328, 668);
    expect(app.run.held('peek')).toBe(1);
  }, 180000);

  it('the studs on the tray are the spills left, and the shelf fills as baskets do', async () => {
    // An ordinary run: a first one is a single sitting, with no break to mark on the shelf.
    const { app } = await room(0, await playedStore());
    const g = app.screen;
    expect(g.level.spillsLeft).toBe(3);
    expect(g.board.progress).toBe(0);
    const parts = g.level.parts.map((n: number) => n / g.level.queue.baskets.length);
    expect(parts.length).toBe(2);
    expect(parts[0]).toBeCloseTo(1 / 3, 1);
    // Park things nobody wants until the tray spills.
    for (let i = 0; i < 40 && g.level.spillsLeft === 3; i++) {
      const it = g.level.pile.freeItems().find((x: { id: number }) => !g.level.destinations(x.id).length);
      if (!it) break;
      g.send(it.id, () => g.session.place(it.id, 'tray'));
      frame(app, 2);
    }
    expect(g.level.spillsLeft).toBe(2);
    for (let i = 0; i < 20; i++) move(app);
    expect(g.board.progress).toBeGreaterThan(0);
  }, 180000);

  it('everything a basket wants sits on the solid wall, on screen and apart from its neighbours, at every phone size', async () => {
    const { BoardLayout, bleedOf, fitView, FRAME_H, SHELF_Y } = await import('../src/render/Layout');
    const phones = [
      { w: 375, h: 667, inset: { top: 20, right: 0, bottom: 0, left: 0 } },
      { w: 393, h: 852, inset: { top: 59, right: 0, bottom: 34, left: 0 } },
      { w: 402, h: 874, inset: { top: 62, right: 0, bottom: 34, left: 0 } },
      { w: 440, h: 956, inset: { top: 62, right: 0, bottom: 34, left: 0 } },
    ];
    for (const window of [2, 3, 4]) {
      const L = new BoardLayout().fit(window);
      for (const wanted of [1, 2, 3])
        for (let i = 0; i < wanted; i++) {
          const s = L.wantSpot(i, wanted, 3 - wanted);
          const top = L.basketBaseY + s.y - s.size / 2;
          expect(L.basketBaseY + s.y + s.size / 2).toBeLessThan(SHELF_Y);
          expect(Math.abs(s.x) + s.size / 2).toBeLessThan(L.basketGap / 2);
          expect(L.basketX(0, window) + s.x - s.size / 2).toBeGreaterThan(0);
          for (const p of phones) {
            // Clear of the status bar and the island above the safe area.
            const v = fitView(p.w, p.h, p.inset, FRAME_H);
            expect(v.y + top * v.scale, `${p.w}x${p.h}, ${window} baskets, ${wanted} wanted`).toBeGreaterThanOrEqual(p.inset.top);
            expect(bleedOf(v, p.w, p.h).top * v.scale).toBeCloseTo(v.y);
          }
        }
    }
  });

  it('an arrow points to a wanted thing only when none is on screen, after a while with no move', async () => {
    const { app } = await room(1);
    const g = app.screen;
    expect(g.board.edges()).toEqual([]);
    frame(app, 120, 0.1);
    expect(g.board.guide).toBe(true);
    const onScreen = g.level.usefulNow().some((it: { x: number; y: number }) => {
      const c = g.board.itemPoint(it);
      return c.x > 0 && c.x < 360 && c.y > 102 && c.y < 590;
    });
    expect(g.board.edges().length).toBe(onScreen ? 0 : 1);
  }, 180000);

  it('Matching set still sees a basket filled from one family after an undo', async () => {
    const { app } = await room(1);
    const g = app.screen;
    g.session.undos = 1;
    app.run.state.tools.undo = 1;
    g.undo();
    const b = g.level.queue.visible()[0];
    b.got.splice(0, b.got.length, 'bran_muffin', 'lemon_muffin', 'blueberry_muffin');
    expect(g.scorer.rules.isSet(b.id)).toBe(true);
  }, 180000);
});
