import { beforeAll, describe, expect, it } from 'vitest';

// A canvas that draws nothing, so screens can run in tests without a browser.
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
    set(t, k, v) {
      t[k] = v;
      return true;
    },
  },
);

beforeAll(() => {
  const el = () => ({ style: {}, width: 0, height: 0, getContext: () => ctx, click() {}, remove() {}, addEventListener() {} });
  Object.assign(globalThis, {
    document: { createElement: el, addEventListener() {}, visibilityState: 'visible', body: { append() {} } },
    matchMedia: () => ({ matches: false }),
  });
});

async function boot(store?: import('../src/meta/Store').Store) {
  const { CATALOG } = await import('../src/data/catalog');
  const { ROOMS } = await import('../src/data/rooms');
  const levels = (await import('../src/data/levels.json')).default;
  const { LevelSource } = await import('../src/levels/LevelSource');
  const { Progression } = await import('../src/meta/Progression');
  const { MemoryStore } = await import('../src/meta/Store');
  const { AssetLoader } = await import('../src/render/AssetLoader');
  const { App } = await import('../src/ui/App');
  const s = store ?? new MemoryStore();
  const app = new App(
    { getContext: () => ctx } as unknown as HTMLCanvasElement,
    new AssetLoader('/', CATALOG),
    CATALOG,
    new Progression(ROOMS, s),
    new LevelSource(levels as never, ROOMS),
    ROOMS,
    s,
  );
  return { app, store: s };
}

type AnyScreen = Record<string, any>;
const screenOf = (app: unknown) => (app as { screen: AnyScreen }).screen;
const settle = () => new Promise((r) => setTimeout(r, 60));
let clock = 1;

function frame(app: unknown, n = 1): void {
  for (let i = 0; i < n; i++) {
    clock += 0.1;
    const s = screenOf(app);
    s.update(clock);
    s.draw(ctx);
  }
}

/** Plays one move the way a tap would: an item that fits a basket, or else into the tray. */
function move(game: AnyScreen): void {
  const level = game.level;
  const id = game.session.hint() ?? level.pile.freeItems()[0]?.id;
  if (id === undefined) return;
  const dests: number[] = level.destinations(id);
  game.send(id, () => game.session.place(id, dests.length ? { basket: dests[0] } : 'tray'));
}

function pressLabel(group: { buttons: { label: string; enabled: boolean; onClick(): void }[] }, label: RegExp): boolean {
  const b = group.buttons.find((x) => label.test(x.label) && x.enabled);
  b?.onClick();
  return !!b;
}

describe('screens', () => {
  it('home, plan, recipe box and settings draw without errors', async () => {
    const { app } = await boot();
    for (const open of ['home', 'openPlan', 'openHouse', 'openBox', 'openSettings', 'openSetup'] as const) {
      (app as unknown as Record<string, () => void>)[open]!();
      frame(app, 3);
    }
  });

  it('plays a whole run through the screens, and the level picks up where it was left', async () => {
    const { app, store } = await boot();
    app.openSetup();
    frame(app);
    expect(pressLabel(screenOf(app).rows, /^Wear$/)).toBe(true);
    frame(app);
    expect(app.meta.data.equipped.length).toBe(1);
    pressLabel(screenOf(app).footer, /Start the run/);
    expect(screenOf(app).constructor.name).toBe('RunScreen');
    frame(app);

    let resumedOnce = false;
    for (let guard = 0; guard < 40 && app.run; guard++) {
      const s = screenOf(app);
      if (s.constructor.name === 'RunScreen') {
        frame(app);
        pressLabel(s.rows, /^Buy/);
        pressLabel(s.footer, /Start stop|On to stop/);
        await settle();
        continue;
      }
      expect(s.constructor.name).toBe('GameScreen');
      for (let m = 0; m < 400 && !s.overlay; m++) {
        move(s);
        frame(app, 4);
        if (!resumedOnce && m === 3) {
          // Close and reopen the app mid-level: the pile comes back exactly as it was.
          resumedOnce = true;
          const before = JSON.stringify(s.session.toState().level);
          s.persist();
          const again = await boot(store);
          (again.app as unknown as { pickUp(p: unknown): void }).pickUp(again.app.resume.load());
          const g = screenOf(again.app);
          expect(g.constructor.name).toBe('GameScreen');
          expect(JSON.stringify(g.session.toState().level)).toBe(before);
          expect(g.mode.constructor.name).toBe('RunMode');
        }
      }
      frame(app, 20);
      expect(s.overlay).toBeTruthy();
      if (s.rescueOffered) pressLabel(s.overlay, /Second chance/);
      else s.ending.actions[0].run();
      await settle();
      frame(app);
    }
    expect(app.run).toBeNull();
    expect(screenOf(app).constructor.name).toBe('RunEndScreen');
    frame(app, 2);
    expect(app.meta.data.records.runs).toBe(1);
    expect(store.load('run')).toBeNull();
    expect(app.meta.data.found.length).toBeGreaterThan(0);
  });

  it('a campaign level reopens mid-level', async () => {
    const { app, store } = await boot();
    app.playCampaign(app.rooms[0]!, 0);
    await settle();
    const g = screenOf(app);
    move(g);
    move(g);
    frame(app, 4);
    const before = JSON.stringify(g.session.toState());
    const again = await boot(store);
    (again.app as unknown as { pickUp(p: unknown): void }).pickUp(again.app.resume.load());
    expect(JSON.stringify(screenOf(again.app).session.toState())).toBe(before);
  });
});
