import { beforeAll, describe, expect, it, vi } from 'vitest';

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
    // Runs of short stops, as before the big Kitchen; its own test below plays it.
    location: { search: '?flat' },
  });
});

async function boot(store?: import('../src/meta/Store').Store) {
  const { CATALOG } = await import('../src/data/catalog');
  const { MemoryStore } = await import('../src/meta/Store');
  const { AssetLoader } = await import('../src/render/AssetLoader');
  const { App } = await import('../src/ui/App');
  const s = store ?? new MemoryStore();
  const app = new App(
    { getContext: () => ctx } as unknown as HTMLCanvasElement,
    new AssetLoader('/', CATALOG),
    CATALOG,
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

/** A tap on a spot. */
function press(s: any, x: number, y: number): void {
  (globalThis as Record<string, unknown>).window ??= {};
  s.pointerDown({ x, y });
  s.pointerUp({ x, y });
}

function pressLabel(group: { buttons: { label: string; enabled: boolean; onClick(): void }[] }, label: RegExp): boolean {
  const b = group.buttons.find((x) => label.test(x.label) && x.enabled);
  b?.onClick();
  return !!b;
}

describe('screens', () => {
  it('a stop is furnished for its area, and nothing on the board is scenery', async () => {
    const { app } = await boot();
    app.startRun();
    app.playStop();
    await settle();
    const g = screenOf(app);
    const area = app.run!.area;
    const { AREA_FURNITURE } = await import('../src/data/furniture');
    expect(g.level.furniture.map((f: { sprite: string }) => f.sprite)).toEqual(AREA_FURNITURE[area]!.map((f) => `furn_${f.piece}_a`));
    expect('decor' in g.level).toBe(false);
    frame(app, 2);
  });

  it('a tidied stop shows the empty room for a moment before its card', async () => {
    const { app } = await boot();
    app.startRun();
    app.playStop();
    await settle();
    const g = screenOf(app);
    for (let i = 0; i < 400 && !g.doneAt; i++) {
      move(g);
      frame(app, 6);
    }
    if (g.lost) return;
    expect(g.level.pile.size).toBe(0);
    for (let i = 0; i < 60 && g.revealAt === null; i++) frame(app);
    expect(g.revealAt).not.toBeNull();
    expect(g.end).toBeNull();
    frame(app, 20);
    expect(g.end).not.toBeNull();
  });

  it('a room furnished in another style plays in it; the furnish screen picks it', async () => {
    const { app } = await boot();
    const { KITCHEN } = await import('../src/data/rooms');
    app.meta.data.bought.push('style_kitchen_b');
    app.openHouse();
    frame(app);
    app.openFurnish(KITCHEN);
    frame(app);
    expect(pressLabel(screenOf(app).rows, /^Use$/)).toBe(true);
    expect(app.meta.styleFor('kitchen')).toBe('b');
    frame(app);
    app.startRun();
    app.playStop();
    await settle();
    expect(screenOf(app).level.furniture.every((f: { sprite: string }) => f.sprite.endsWith('_b'))).toBe(true);
  });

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
    // The charm drawer: the first charm goes on the rail, and Play starts the run.
    const peg = screenOf(app).doors.drawer.peg(0);
    press(screenOf(app), peg.x, peg.y);
    frame(app);
    expect(app.meta.data.equipped.length).toBe(1);
    press(screenOf(app), 150, 654);
    expect(screenOf(app).constructor.name).toBe('RunScreen');
    frame(app);

    let resumedOnce = false;
    for (let guard = 0; guard < 40 && app.run; guard++) {
      const s = screenOf(app);
      if (s.constructor.name === 'RunScreen') {
        frame(app);
        pressLabel(s.footer, /Start stop/);
        await settle();
        continue;
      }
      if (s.constructor.name === 'StallScreen') {
        frame(app, 5);
        const can = app.run.state.offers.findIndex((_: unknown, i: number) => app.run!.canBuy(i));
        if (can >= 0) {
          press(s, (360 / app.run.state.offers.length) * (can + 0.5), 400);
          expect(app.run.state.offers[can]!.sold).toBe(true);
        }
        press(s, 220, 660);
        await settle();
        continue;
      }
      expect(s.constructor.name).toBe('GameScreen');
      for (let m = 0; m < 400 && !s.end; m++) {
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
      expect(s.end).toBeTruthy();
      const save = s.lost ? s.end.host.saves.find((e: { label: string }) => e.label === 'Second chance') : undefined;
      if (save) save.run();
      else if (!s.ending.over) s.ending.run({ x: 180, y: 654 });
      else if (app.run) {
        // Lost with an Undo in hand: nothing more to do here than give the run up.
        app.giveUpRun();
      }
      await settle();
      frame(app);
    }
    expect(app.run).toBeNull();
    frame(app, 2);
    expect(app.meta.data.records.runs).toBe(1);
    expect(store.load('run')).toBeNull();
    expect(app.meta.data.found.length).toBeGreaterThan(0);
  });

  it('turns old Kitchen stars into keepsakes and starts a gentle first run from home', async () => {
    const { MemoryStore } = await import('../src/meta/Store');
    const store = new MemoryStore();
    store.save('progress', JSON.stringify({ version: 1, stars: { kitchen: [3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3] }, endless: {} }));
    store.save('resume', JSON.stringify({ screen: 'level', mode: 'campaign', room: 'kitchen', index: 4, session: { level: {}, undos: 1 } }));
    const { app } = await boot(store);
    expect(app.meta.points).toBe(6);
    (app as unknown as { pickUp(p: unknown): void }).pickUp(app.resume.load());
    expect(screenOf(app).constructor.name).toBe('HomeScreen');
    expect(app.firstRun).toBe(true);
    app.startRun();
    expect(app.run!.state.gentle).toBe(true);
    app.playStop();
    await settle();
    frame(app, 2);
    expect(screenOf(app).toast?.text).toMatch(/Tap a thing to pick it up/);
  });

  for (const version of ['0.3.0', '0.10.1']) {
    it(`a run left mid-stop in version ${version} picks up, its stop laid out afresh, and plays on`, async () => {
      const { readFileSync } = await import('node:fs');
      const { MemoryStore } = await import('../src/meta/Store');
      const saved = JSON.parse(readFileSync(new URL(`./fixtures/run-${version}.json`, import.meta.url), 'utf8'));
      const store = new MemoryStore();
      store.save('run', JSON.stringify(saved.run));
      store.save('resume', JSON.stringify(saved.resume));
      const { app } = await boot(store);
      expect(app.run).not.toBeNull();
      const coins = app.run!.state.coins;
      const { GENERATOR_VERSION } = await import('../src/gen/LevelGenerator');
      (app as unknown as { pickUp(p: unknown): void }).pickUp(app.resume.load());
      await settle();
      const g = screenOf(app);
      expect(g.constructor.name).toBe('GameScreen');
      // The stop was laid out by an older version, so it starts again with today's layout: same
      // stop of the same run, nothing else lost.
      expect(app.run!.state.layout).toBe(GENERATOR_VERSION);
      expect(app.run!.state.stop).toBe(saved.run.stop);
      expect(app.run!.state.coins).toBe(coins);
      expect(g.level.pile.items().every((it: { ground?: number }) => it.ground !== undefined)).toBe(true);
      // And picks up exactly from here next time.
      const before = JSON.stringify(g.session.toState().level);
      g.persist();
      const again = await boot(store);
      (again.app as unknown as { pickUp(p: unknown): void }).pickUp(again.app.resume.load());
      expect(JSON.stringify(screenOf(again.app).session.toState().level)).toBe(before);
      for (let m = 0; m < 400 && !g.end; m++) {
        move(g);
        frame(app, 4);
      }
      frame(app, 20);
      expect(g.end).toBeTruthy();
      // Won or lost, the stop settles into the run the same way.
      const run = app.run!;
      if (g.ending.over) expect(run.isOver || app.run === run).toBe(true);
      else {
        g.ending.run({ x: 180, y: 654 });
        await settle();
        expect(run.state.results.length).toBe(1);
      }
    });
  }

  it('a saved run the game can no longer read is erased, and keepsakes and unlocks stay', async () => {
    const { MemoryStore } = await import('../src/meta/Store');
    const first = await boot();
    first.app.meta.awardKeepsakes('kitchen:counter', 3, 0);
    first.app.meta.buy('slot_2');
    const meta = first.store.load('meta');
    const store = new MemoryStore();
    store.save('meta', meta!);
    store.save('run', JSON.stringify({ version: 0, seed: 'x', areas: ['kitchen:counter'], stop: 0, status: 'map' }));
    store.save('resume', JSON.stringify({ screen: 'run' }));
    const { app } = await boot(store);
    expect(app.run).toBeNull();
    expect(store.load('run')).toBeNull();
    expect(store.load('meta')).toBe(meta);
    expect(app.meta.points).toBe(first.app.meta.points);
    (app as unknown as { pickUp(p: unknown): void }).pickUp(app.resume.load());
    expect(screenOf(app).constructor.name).toBe('HomeScreen');
  });

  it('gives up a run from the run screen with a second tap, keeping what was found', async () => {
    const { app, store } = await boot();
    app.meta.awardKeepsakes('kitchen:counter', 3, 0);
    const points = app.meta.points;
    app.startRun();
    const s = screenOf(app);
    expect(s.constructor.name).toBe('RunScreen');
    frame(app);
    const found = app.meta.data.found.length;
    expect(pressLabel(s.rows, /^Give up this run$/)).toBe(true);
    expect(app.run).not.toBeNull();
    expect(pressLabel(s.rows, /Tap again to give up/)).toBe(true);
    expect(app.run).toBeNull();
    expect(store.load('run')).toBeNull();
    expect(screenOf(app).constructor.name).toBe('HomeScreen');
    frame(app, 2);
    expect(app.meta.data.records.runs).toBe(1);
    expect(app.meta.data.records.runsWon).toBe(0);
    expect(app.meta.data.found.length).toBe(found);
    expect(app.meta.points).toBe(points);
  });

  it('a new version waits while a stop is on screen, and loads once she is between stops', async () => {
    const { Updates } = await import('../src/ui/Updates');
    const { app } = await boot();
    app.startRun();
    app.playStop();
    await settle();
    expect(screenOf(app).constructor.name).toBe('GameScreen');
    const u = new Updates();
    app.watchUpdates(u);
    let loads = 0;
    u.ready(() => loads++);
    frame(app, 3);
    expect(loads).toBe(0);
    app.home();
    expect(loads).toBe(1);
  });

  it('a new version loads at once off a stop, and mid-stop when the app is put away', async () => {
    const { Updates } = await import('../src/ui/Updates');
    const { app, store } = await boot();
    app.home();
    const u = new Updates();
    app.watchUpdates(u);
    let loads = 0;
    u.ready(() => loads++);
    expect(loads).toBe(1);
    app.startRun();
    app.playStop();
    await settle();
    const g = screenOf(app);
    move(g);
    frame(app, 4);
    u.ready(() => loads++);
    expect(loads).toBe(1);
    app.putAway();
    expect(loads).toBe(2);
    // Saved before it reloads: the pile comes back exactly as it was.
    expect(JSON.parse(store.load('run')!).level).toEqual(JSON.parse(JSON.stringify(g.session.toState())));
  });

  it('an area whose backdrop is drawn from above plays from above: overhead furniture and more, smaller clutter', async () => {
    const { app } = await boot();
    app.startRun();
    const area = app.run!.area;
    const bg = app.area(area)!.background;
    const side = app.viewOf(area);
    expect(side).toBe('side');
    (app.assets as unknown as { infos: Map<string, unknown> }).infos.set(bg, { view: 'top' });
    expect(app.viewOf(area)).toBe('top');
    app.playStop();
    await settle();
    const g = screenOf(app);
    expect(g.constructor.name).toBe('GameScreen');
    expect(g.level.furniture.every((f: { top?: boolean }) => f.top)).toBe(true);
    expect(g.level.pile.items().every((it: { surface?: number }) => it.surface !== undefined)).toBe(true);
  });

  it('a tap counts for an item within a comfortable finger reach, and goes to the uncovered item nearby', async () => {
    const { app } = await boot();
    app.startRun();
    app.playStop();
    await settle();
    const g = screenOf(app);
    frame(app, 30);
    const board = g.board;
    const pile = g.level.pile;
    const free = pile.freeItems();
    // A finger about 44 points across: a tap up to 20 view pixels from an uncovered item's middle picks it,
    // when no other item's picture is there.
    const lone = free.find((it: { id: number; x: number; y: number }) => {
      const c = board.itemPoint(it);
      return pile.items().every((o: { id: number }) => o.id === it.id || Math.hypot(board.itemPoint(o).x - (c.x + 20), board.itemPoint(o).y - c.y) > 60);
    });
    if (lone) {
      const c = board.itemPoint(lone);
      expect(board.targetAt({ x: c.x + 19, y: c.y })?.id).toBe(lone.id);
    }
    // Where a covered item and an uncovered one are both in reach, the uncovered one wins.
    for (const it of free) {
      const c = board.itemPoint(it);
      const under = pile.items().find((o: { id: number }) => !pile.isFree(o.id) && Math.hypot(board.itemPoint(o).x - c.x, board.itemPoint(o).y - c.y) < 18);
      if (!under) continue;
      const u = board.itemPoint(under);
      const mid = { x: (c.x + u.x) / 2, y: (c.y + u.y) / 2 };
      const got = board.targetAt(mid);
      expect(got && pile.isFree(got.id), `tap between ${it.id} and ${under.id}`).toBe(true);
    }
  });
  it('when two baskets want an item, the choice pops up right beside it, within a short thumb reach', async () => {
    (globalThis as Record<string, unknown>).window ??= {};
    const { app } = await boot();
    // A fixed run, so the stop surely has an item two baskets want.
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_766_000_000_000);
    const rnd = vi.spyOn(Math, 'random').mockReturnValue(0.42);
    app.startRun();
    now.mockRestore();
    rnd.mockRestore();
    app.playStop();
    await settle();
    const g = screenOf(app);
    frame(app, 30);
    const board = g.board;
    // A thing in front may be drawn over the middle of a free thing behind it, and a tap lifts the picture on top: tap one whose middle is its own.
    const twoWay = () => g.level.pile.freeItems().find((it: { id: number }) => g.level.destinations(it.id).length >= 2 && board.targetAt(board.itemPoint(it))?.id === it.id);
    for (let i = 0; i < 60 && !twoWay() && !g.level.isComplete; i++) {
      move(g);
      frame(app, 12);
    }
    const it = twoWay();
    expect(it, 'a stop with an item two baskets want').toBeDefined();
    const dests: number[] = g.level.destinations(it.id);
    const c = board.itemPoint(it);
    const tap = (p: { x: number; y: number }) => {
      g.pointerDown(p);
      g.pointerUp(p);
    };
    tap(c);
    expect(board.lifted).toBe(it.id);
    const spots: { basket: number; x: number; y: number; w: number; h: number }[] = board.pickerSpots();
    expect(spots.map((s) => s.basket).sort()).toEqual([...dests].sort());
    for (const s of spots) {
      // Close to the finger, well below the basket row, on screen, and big enough for a thumb.
      expect(Math.hypot(s.x - c.x, s.y - c.y), `basket ${s.basket}`).toBeLessThan(140);
      expect(s.y).toBeGreaterThan(board.layout.basketBaseY + 40);
      expect(s.x - s.w / 2).toBeGreaterThanOrEqual(0);
      expect(s.x + s.w / 2).toBeLessThanOrEqual(360);
      expect(Math.min(s.w, s.h)).toBeGreaterThanOrEqual(40);
    }
    const pick = spots.find((s) => s.basket === dests[1])!;
    const before = g.level.queue.visible().find((b: { id: number }) => b.id === dests[1]).filled.filter(Boolean).length;
    tap({ x: pick.x, y: pick.y });
    frame(app, 10);
    expect(g.level.pile.get(it.id)).toBeUndefined();
    const basket = g.level.queue.all?.().find?.((b: { id: number }) => b.id === dests[1]) ?? g.level.queue.visible().find((b: { id: number }) => b.id === dests[1]);
    if (basket) expect(basket.filled.filter(Boolean).length).toBe(before + 1);
    expect(board.lifted).toBeNull();
    expect(board.pickerSpots()).toEqual([]);
  });
  it('a wide room scrolls sideways: a sideways drag off the free things pans without moving anything, a drag from one carries it', async () => {
    (globalThis as Record<string, unknown>).window ??= {};
    const { app, store } = await boot();
    app.startRun();
    const area = app.run!.area;
    const bg = app.area(area)!.background;
    (app.assets as unknown as { infos: Map<string, unknown> }).infos.set(bg, { view: 'top', w: 640, h: 640 });
    expect(app.widthOf(area)).toBe(640);
    app.playStop();
    await settle();
    const g = screenOf(app);
    frame(app, 30);
    const board = g.board;
    expect(g.level.width).toBe(640);
    expect(board.maxCam).toBe(280);
    // Some of the mess is out of sight, and the view says how much on each side.
    const off = board.offscreen();
    expect(off.left + off.right).toBeGreaterThan(0);
    const before = JSON.stringify(g.level.toState());
    const cam0 = board.camX;
    // A sideways drag starting where no free thing is pans the room; nothing is picked up or moved.
    let start = { x: 180, y: 360 };
    find: for (let y = 230; y < 470; y += 5)
      for (let x = 120; x < 240; x += 5) {
        const t = board.targetAt({ x, y });
        if (!t || (t.type === 'item' && !g.level.pile.isFree(t.id))) {
          start = { x, y };
          break find;
        }
      }
    const dir = cam0 > 140 ? 1 : -1;
    g.pointerDown(start);
    for (let k = 1; k <= 8; k++) g.pointerMove({ x: start.x + dir * k * 12, y: start.y + k });
    g.pointerUp({ x: start.x + dir * 96, y: start.y + 8 });
    frame(app, 3);
    // The pan starts from where the finger is once it's clearly a drag (12 in), so the room moves 84.
    expect(board.camX).toBeCloseTo(Math.min(280, Math.max(0, cam0 - dir * 84)), -1);
    expect(board.drag).toBeNull();
    expect(JSON.stringify(g.level.toState())).toBe(before);
    // Items move with the room on screen.
    const it = g.level.pile.freeItems()[0];
    board.camX = 100;
    const at = board.itemPoint(it);
    board.camX = 150;
    expect(board.itemPoint(it).x).toBeCloseTo(at.x - 50, 5);
    expect(board.itemPoint(it).y).toBeCloseTo(at.y, 5);
    // A short press on an item on screen picks it up, then it goes with the finger.
    const onScreen = g.level.pile.freeItems().find((x: { x: number; y: number }) => {
      const c = board.itemPoint(x);
      return c.x > 40 && c.x < 320 && c.y > 220 && c.y < 470;
    });
    expect(onScreen).toBeDefined();
    const c = board.itemPoint(onScreen);
    g.pointerDown(c);
    frame(app, 3);
    g.pointerMove({ x: c.x + 3, y: c.y - 30 });
    expect(board.drag).not.toBeNull();
    g.pointerMove({ x: -1e4, y: -1e4 });
    // Tapping an edge arrow scrolls toward what's wanted there.
    board.camX = 0;
    frame(app, 2);
    expect(board.offscreen().right).toBeGreaterThan(0);
    // The arrows only show while peeking (or as a guide), at the room's edges.
    expect(board.edges()).toEqual([]);
    g.board.peekUntil = clock + 5;
    frame(app);
    const arrow = board.edges().find((e: { side: string }) => e.side === 'right');
    expect(arrow, 'something wanted lies to the right').toBeDefined();
    expect(board.edgeAt(arrow)).toBe('right');
    g.pointerDown(arrow);
    g.pointerUp(arrow);
    frame(app, 12);
    expect(board.camX).toBeGreaterThan(100);
    // A hint brings what it points at into view.
    board.camX = 0;
    const hinted = g.session.hint();
    if (hinted !== null) {
      g.showHint(false);
      frame(app, 12);
      const hp = board.itemPoint(g.level.pile.get(hinted));
      expect(hp.x).toBeGreaterThan(0);
      expect(hp.x).toBeLessThan(360);
    }
    // Where the view was is saved with the stop, and comes back with it.
    board.camX = 177;
    g.persist();
    const saved = JSON.parse(String(store.load('run'))).level.camX;
    expect(saved).toBe(177);
  });
  it('the run screen shows the stops the route reaches next; tapping one picks it, and the shop leads back to the choice', async () => {
    const { app } = await boot();
    app.startRun();
    const run = app.run!;
    app.openRun();
    frame(app);
    const g = screenOf(app);
    expect(g.constructor.name).toBe('RunScreen');
    const cards = g.rows.buttons.filter((b: { label: string; h: number }) => b.label === '' && b.h === 70);
    expect(cards.length).toBe(run.choicesAt().length);
    const last = cards[cards.length - 1]!;
    const tap = { x: last.x + 20, y: last.y + 20 };
    last.down(tap);
    last.up(tap);
    expect(run.area).toBe(run.state.route![0]![run.choicesAt()[run.choicesAt().length - 1]!]!.area);
    app.playStop();
    await settle();
    const game = screenOf(app);
    while (!game.level.isOver) move(game);
    frame(app, 40);
    if (run.state.status === 'shop') {
      app.openRun();
      frame(app, 5);
      expect(screenOf(app).constructor.name).toBe('StallScreen');
      press(screenOf(app), 220, 660);
      if (run.choicesAt().length > 1) expect(screenOf(app).constructor.name).toBe('RunScreen');
      expect(run.state.status).toBe('map');
    }
  });
});


describe('the big Kitchen on screen', () => {
  const angled = async <T>(body: () => Promise<T>) => {
    (globalThis as Record<string, unknown>).location = { search: '' };
    try {
      return await body();
    } finally {
      (globalThis as Record<string, unknown>).location = { search: '?flat' };
    }
  };

  it('opens straight into the big Kitchen from Play, with no map before it, and takes the next plan each run', () =>
    angled(async () => {
      const { app } = await boot();
      app.home();
      press(screenOf(app), 180, 654);
      await settle();
      frame(app, 2);
      const g = screenOf(app);
      expect(g.constructor.name).toBe('GameScreen');
      expect(g.level.search).toBe(true);
      expect(app.run!.onlyBig).toBe(true);
      expect(app.run!.stopCount).toBe(1);
      const first = app.run!.planFor();
      app.startRun();
      expect(app.run!.planFor()).not.toBe(first);
    }), 180000);

  it('breaks for the shop a third of the way in, and goes back into the room where it was left', () =>
    angled(async () => {
      const { app } = await boot();
      const { Run } = await import('../src/run/Run');
      const { KITCHEN } = await import('../src/data/rooms');
      // A fixed run, so the stop's own perfect run can be rebuilt from its seed.
      const run = Run.start({ seed: 'ui-big', trinkets: [], perk: null, areas: KITCHEN.areas, pool: [], big: 'kitchen:counter', only: true, plans: ['a', 'b', 'c'] });
      (app as unknown as { run: unknown }).run = run;
      app.playStop();
      await settle();
      frame(app, 2);
      const g = screenOf(app);
      expect(g.level.search).toBe(true);
      expect(g.level.parts.length).toBe(2);
      // It never spills, so the first break always comes.
      const { buildBigStop } = await import('../src/gen/BigStop');
      const witness = buildBigStop(run.seedFor(), run.profileFor(), (k) => app.assets.info(k) ?? {}, { plan: 'a' }).witness;
      for (let m = 0; m < witness.length && !g.stall; m++) {
        const id = witness[m]!;
        const dests: number[] = g.level.destinations(id);
        g.send(id, () => g.session.place(id, dests.length ? { basket: dests[0] } : 'tray'));
        frame(app, 3);
        if (run.state.midway) frame(app, 12);
      }
      expect(g.stall).toBeTruthy();
      expect(g.lost).toBeFalsy();
      expect(g.level.partsDone).toBe(1);
      expect(run.state.midway).toBe(true);
      frame(app, 6);
      press(g, 220, 660);
      frame(app, 6);
      expect(screenOf(app)).toBe(g);
      expect(g.stall).toBeNull();
      expect(run.state.status).toBe('playing');
      expect(g.level.partsDone).toBe(1);
      expect(g.end).toBeFalsy();
    }), 180000);

  it('lifts a thing held until its name shows, carries it to a basket or the tray, and puts it back if let go over the room', () =>
    angled(async () => {
      const { app } = await boot();
      const { Run } = await import('../src/run/Run');
      const { KITCHEN } = await import('../src/data/rooms');
      const { TURNED_SET } = await import('../src/data/kitchenAngled');
      const { ROOM_WINDOW, TRAY_TOP } = await import('../src/render/Layout');
      (globalThis as Record<string, unknown>).window ??= {};
      const run = Run.start({ seed: 'ui-carry', trinkets: [], perk: null, areas: KITCHEN.areas, pool: [], big: 'kitchen:counter', only: true, plans: ['a'], turned: true, turnedSet: TURNED_SET, sorting: true });
      (app as unknown as { run: unknown }).run = run;
      app.playStop();
      await settle();
      for (let k = 0; k < 600 && !screenOf(app)?.level; k++) await settle();
      frame(app, 30);
      const g = screenOf(app);
      const onScreen = () =>
        g.level.pile.freeItems().filter((it: { id: number }) => {
          const p = g.board.itemPoint(it);
          return p.x > 40 && p.x < 320 && p.y > ROOM_WINDOW.top + 40 && p.y < TRAY_TOP - 40 && g.board.targetAt(p)?.id === it.id;
        });
      const it = onScreen()[0];
      const at = g.board.itemPoint(it);
      const before = g.level.pile.size;
      // A drag off the free things only looks around.
      const cam = [g.board.camX, g.board.camY];
      let off = { x: 180, y: 360 };
      find: for (let y = ROOM_WINDOW.top + 40; y < TRAY_TOP - 40; y += 5)
        for (let x = 60; x < 300; x += 5) {
          const t = g.board.targetAt({ x, y });
          if (!t || (t.type === 'item' && !g.level.pile.isFree(t.id))) {
            off = { x, y };
            break find;
          }
        }
      void at;
      g.pointerDown(off);
      g.pointerMove({ x: off.x - 20, y: off.y });
      g.pointerMove({ x: off.x - 40, y: off.y });
      g.pointerUp({ x: off.x - 40, y: off.y });
      frame(app, 2);
      expect(g.board.drag).toBeNull();
      expect([g.board.camX, g.board.camY]).not.toEqual(cam);
      expect(g.level.pile.size).toBe(before);
      // Held until its name shows, then moved: it's carried. Let go over the room, it goes back.
      const it2 = onScreen()[0];
      const at2 = g.board.itemPoint(it2);
      g.pointerDown(at2);
      frame(app, 6);
      g.pointerMove({ x: at2.x + 30, y: at2.y + 10 });
      expect(g.board.drag).not.toBeNull();
      g.pointerUp({ x: at2.x + 30, y: at2.y + 10 });
      frame(app, 8);
      expect(g.level.pile.has(it2.id)).toBe(true);
      expect(g.level.tray.size).toBe(0);
      // Held and carried onto the tray, it goes in the tray.
      g.pointerDown(at2);
      frame(app, 6);
      g.pointerMove({ x: 180, y: TRAY_TOP + 20 });
      g.pointerUp({ x: 180, y: TRAY_TOP + 20 });
      frame(app, 2);
      expect(g.level.pile.has(it2.id)).toBe(false);
      expect(g.level.tray.size).toBe(1);
      // Carried onto the basket for its category, it goes in; onto another basket, in the tray.
      frame(app, 8);
      const shown = g.level.queue.visible();
      const wanted = onScreen().find((x: { kind: string }) => shown.some((b: { fits(k: string): boolean }) => b.fits(x.kind)));
      const other = onScreen().find((x: { kind: string; id: number }) => x.id !== wanted?.id && !shown.some((b: { fits(k: string): boolean }) => b.fits(x.kind)));
      const carry = (x: { id: number; kind: string }, basket: number) => {
        const p = g.board.itemPoint(x);
        g.pointerDown(p);
        frame(app, 6);
        const to = { x: g.board.basketX(basket), y: g.board.layout.basketBaseY - 10 };
        g.pointerMove(to);
        g.pointerUp(to);
        frame(app, 8);
      };
      if (wanted) {
        const b = shown.find((k: { fits(k: string): boolean }) => k.fits(wanted.kind));
        const open = b.wants.filter((_: string, i: number) => !b.filled[i]).length;
        carry(wanted, b.id);
        expect(g.level.pile.has(wanted.id)).toBe(false);
        // One fewer wanted, or more if the thing in the tray is of the same category and follows it in.
        expect(b.wants.filter((_: string, i: number) => !b.filled[i]).length).toBeLessThanOrEqual(open - 1);
      }
      if (other) {
        const trayed = g.level.tray.size;
        carry(other, shown[0].id);
        expect(g.level.tray.size).toBe(trayed + 1);
      }
      expect(wanted || other).toBeTruthy();
    }), 180000);
});
