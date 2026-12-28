import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { KITCHEN } from '../src/data/rooms';
import { emptyMeta, Meta } from '../src/meta/Meta';
import { MemoryStore, type Store } from '../src/meta/Store';
import { Rng } from '../src/gen/Rng';
import { Run } from '../src/run/Run';

/** Runs from 0.45 on: no shop, no coins, one basket for each thing. */

const ctx: Record<string | symbol, unknown> = new Proxy(
  {},
  {
    get(t: Record<string | symbol, unknown>, k) {
      if (k in t) return t[k];
      if (k === 'measureText') return (s: string) => ({ width: String(s).length * 7 });
      if (k === 'getImageData') return (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) });
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (k === 'fillText') return (s: string) => void words.push(s);
      return () => {};
    },
    set: (t, k, v) => ((t[k] = v), true),
  },
);
const words: string[] = [];

beforeAll(() => {
  const el = () => ({ style: {}, width: 0, height: 0, getContext: () => ctx, click() {}, remove() {}, addEventListener() {} });
  Object.assign(globalThis, {
    document: { createElement: el, addEventListener() {}, visibilityState: 'visible', body: { append() {} } },
    matchMedia: () => ({ matches: false }),
    location: { search: '' },
  });
  (globalThis as Record<string, unknown>).window ??= {};
});

type Any = Record<string, any>;
const areas = KITCHEN.areas;
const known = new Set(areas.map((a) => a.id));
const start = (trinkets: string[] = [], tree: Record<string, number> = {}) =>
  Run.start({ seed: 'flow', trinkets, perk: null, areas, pool: [], big: 'kitchen:counter', only: true, plans: ['a', 'b', 'c'], turned: true, turnedSet: 4, sorting: true, singles: true, eye: true, dealt: true, flows: true, tree });
const again = (r: Run) => Run.fromState(JSON.parse(JSON.stringify(r.toState())), known)!;
const tally = (o: object = {}) => ({ stars: 0, combos: 4, bestStreak: 3, parks: 0, sweets: 3, kinds: [], ...o });
const level = { level: { trayCapacity: 5, window: 3 }, undos: 0 } as never;

describe('a run that flows', () => {
  it('counts each part as it is done, and nothing stops for it', () => {
    let r = start();
    r.beginStop(level);
    expect(r.passPart(1, tally())).toBe(true);
    expect(r.state.status).toBe('playing');
    r = again(r);
    expect(r.flows).toBe(true);
    r.saveLevel(level, { ...tally(), streak: 0 });
    // Undone and done again, a part counts once.
    expect(r.passPart(1, tally())).toBe(false);
    expect(r.passPart(2, tally({ bestStreak: 7 }))).toBe(true);
    r.finishStop(tally({ stars: 3 }));
    expect(r.state.status).toBe('won');
    expect(r.pay).toMatchObject({ parts: 3, total: 3 });
    expect(r.state.bestStreak).toBe(7);
  });

  it('has no coins and nothing to buy', () => {
    const r = start(['deep_clean'], { haggler: 2, jar: 2 });
    r.beginStop(level);
    r.passPart(1, tally());
    r.finishStop(tally({ stars: 3 }));
    expect(r.state.coins).toBe(0);
    expect(r.totals.coins).toBe(0);
    expect(r.state.offers).toEqual([]);
    expect(r.pay!.jar).toBe(0);
  });

  it('goes straight on from the first Kitchen of a Long lease to the second, and pays for both', () => {
    const r = start(['long_lease', 'deep_clean'], { undo: 2 });
    r.beginStop(level);
    r.passPart(3, tally());
    r.use('undo');
    r.finishStop(tally());
    expect(r.state.status).toBe('map');
    expect(r.state.stop).toBe(1);
    expect(r.held('undo')).toBe(1);
    r.beginStop(level);
    expect(r.passPart(1, tally())).toBe(true);
    r.finishStop(tally());
    expect(r.state.status).toBe('won');
    expect(r.pay).toEqual({ parts: 6, workload: 4, jar: 0, total: 10 });
  });

  it('keeps the parts done in a lost run, and pays once for a Kitchen started over', () => {
    const lost = start();
    lost.beginStop(level);
    lost.passPart(2, tally());
    lost.loseStop();
    expect(lost.pay!.total).toBe(2);
    const over = start();
    over.beginStop(level);
    over.passPart(2, tally());
    over.restartStop();
    over.beginStop(level);
    over.passPart(1, tally());
    over.finishStop(tally());
    expect(over.pay!.parts).toBe(2);
  });

  it('Second look eases a run, and takes a little off what other charms pay', () => {
    expect(start(['second_look']).config.confirm).toBe(true);
    expect(start().config.confirm).toBe(false);
    expect(start(['second_look']).workload).toBe(0);
    expect(start(['small_tray', 'second_look']).workload).toBe(1);
    expect(new Meta(new MemoryStore()).trinkets).toContain('second_look');
  });
});

describe('what the tree sold for the shop', () => {
  it('comes back in full, whether bought on the tree or before it', () => {
    const paid = { undo: 1, haggler: 13, jar: 20 };
    const m = Meta.clean({ ...emptyMeta(), tree: { undo: 1, haggler: 2, jar: 2 }, paid, bonusKeepsakes: 34 });
    const store = new MemoryStore();
    store.save('meta', JSON.stringify(m));
    const meta = new Meta(store);
    expect(meta.points).toBe(33);
    expect(meta.helpers).toEqual({ undo: 1 });
  });

  it('still works in a run begun with it, shop and all', () => {
    const r = Run.start({ seed: 'was', trinkets: [], perk: null, areas, pool: ['undo', 'magnifier', 'peek', 'second_chance', 'bigger_tray'], big: 'kitchen:counter', only: true, turned: true, tree: { haggler: 2, jar: 1 } });
    const back = again(r);
    expect(back.flows).toBe(false);
    expect(back.config).toMatchObject({ freeRerolls: 1, shopOffers: 4, jar: 10 });
    back.beginStop(level);
    expect(back.breakStop(tally())).toBeGreaterThan(0);
    expect(back.state.status).toBe('shop');
    expect(back.state.offers.length).toBe(4);
  });
});

// ---- on screen ----

let clock = 1;
const settle = () => new Promise((r) => setTimeout(r, 60));

async function kitchen(o: { store?: Store; charms?: string[]; tree?: Record<string, number> } = {}): Promise<{ app: Any; store: Store }> {
  const { CATALOG } = await import('../src/data/catalog');
  const { AssetLoader } = await import('../src/render/AssetLoader');
  const { App } = await import('../src/ui/App');
  const store = o.store ?? new MemoryStore();
  const app = new App({ getContext: () => ctx } as unknown as HTMLCanvasElement, new AssetLoader('/', CATALOG), CATALOG, store) as unknown as Any;
  if (o.store) app.openRun();
  else {
    // Not a first run, whose Kitchen is one part.
    app.meta.data.records.runs = 9;
    app.meta.data.equipped = o.charms ?? [];
    app.meta.data.tree = o.tree ?? {};
    app.startRun();
  }
  for (let i = 0; i < 200 && !app.screen?.level; i++) await settle();
  frame(app, 30);
  return { app, store };
}

function frame(app: Any, n = 1, step = 0.1): void {
  for (let i = 0; i < n; i++) {
    clock += step;
    app.screen.update(clock);
    app.screen.draw(ctx);
  }
}

/** Plays on well until `done`, a frame between moves. */
async function play(app: Any, done: (g: Any) => boolean): Promise<void> {
  const { PlayerModel } = await import('../src/gen/PlayerModel');
  const g = app.screen;
  const pm = new PlayerModel(1, 0, 0, 1, 0);
  const rng = Rng.fromString('flow');
  for (let i = 0; i < 1000 && !done(g) && !g.level.isComplete && !g.level.isFailed; i++) {
    const m = pm.move(g.level, rng);
    g.send(m.itemId, () => g.session.place(m.itemId, m.dest));
    frame(app, 1, 0.02);
  }
}

describe('a Kitchen on screen', () => {
  it('goes from start to end with no shop, no coins and no choice of basket; each part lights a keepsake', async () => {
    const { app } = await kitchen({ tree: { shelf: 1, tray: 2 } });
    const g = app.screen;
    const parts = g.level.parts.length;
    expect(parts).toBeGreaterThan(1);
    expect(g.level.toState().also).toBeUndefined();
    expect(g.board.keepsakes).toBe(true);
    words.length = 0;
    for (let k = 1; k <= parts; k++) {
      await play(app, (x) => x.level.partsDone >= k);
      expect(app.run.state.parts).toBe(k);
      expect(app.run.state.status).toBe('playing');
      expect(g.doneAt).toBeNull();
      frame(app, 10);
      expect([...g.board.lit.keys()]).toEqual(Array.from({ length: k }, (_, i) => i));
    }
    const run = app.run;
    await play(app, () => false);
    expect(g.level.isComplete).toBe(true);
    frame(app, 40);
    expect(run.pay.total).toBe(parts + 1);
    expect(app.meta.points).toBe(parts + 1);
    expect(words.join(' ')).not.toMatch(/coin|shop|combo/i);
  }, 60000);

  it('undoing the move that finished a part, and doing it again, pays once', async () => {
    const { app } = await kitchen({ tree: { undo: 1 } });
    const g = app.screen;
    await play(app, (x) => x.level.partsDone >= 1);
    g.undo();
    expect(g.level.partsDone).toBe(0);
    await play(app, (x) => x.level.partsDone >= 1);
    expect(app.run.state.parts).toBe(1);
  }, 60000);

  it('opens again partway through as it was, with its parts counted', async () => {
    const { app, store } = await kitchen();
    await play(app, (x) => x.level.partsDone >= 1);
    app.screen.persist();
    const { app: later } = await kitchen({ store });
    expect(later.run.state.parts).toBe(1);
    expect(later.run.flows).toBe(true);
    expect(later.screen.level.partsDone).toBe(1);
    expect(later.screen.level.pile.size).toBe(app.screen.level.pile.size);
  }, 60000);
});

describe('a run of 0.44, begun with a shop, coins and things that fit two baskets', () => {
  const was = JSON.parse(readFileSync('test/fixtures/runs-0.44.json', 'utf8')) as { meta: Any; midPart: Any; atShop: Any };
  const open = async (run: Any) => {
    const store = new MemoryStore();
    store.save('meta', JSON.stringify(was.meta));
    store.save('run', JSON.stringify(run));
    return (await kitchen({ store })).app;
  };

  it('opens at its shop as it was, sells, and goes on to the end; it pays its Cookie jar', async () => {
    const app = await open(was.atShop);
    const g = app.screen;
    const run = app.run;
    expect(g.stall).toBeTruthy();
    expect(run.state.offers).toEqual(was.atShop.offers);
    expect(run.buy(0)).toBe(true);
    for (let k = 0; k < 6 && !g.level.isComplete; k++) {
      if (g.stall) g.keepTidying();
      frame(app, 12);
      await play(app, () => g.earned !== null);
      frame(app, 14);
    }
    expect(g.level.isComplete).toBe(true);
    frame(app, 40);
    expect(run.pay.parts).toBe(3);
    expect(run.pay.jar).toBe(Math.min(3, Math.floor(run.state.coins / 10)));
    // The keepsakes the Haggler and the jar cost are back as well.
    expect(app.meta.points).toBe(was.meta.bonusKeepsakes - 6 + run.pay.total);
  }, 60000);

  it('picked up in the middle of a part, its things still fit two baskets and one tap sends them', async () => {
    const app = await open(was.midPart);
    const g = app.screen;
    expect(g.stall).toBeNull();
    expect(g.board.keepsakes).toBe(false);
    expect(g.level.toState().also).toBeTruthy();
    const it = g.level.pile.freeItems()[0];
    g.tapItem(it.id);
    expect(g.level.pile.get(it.id)).toBeUndefined();
    await play(app, () => g.earned !== null);
    frame(app, 14);
    expect(g.stall).toBeTruthy();
  }, 60000);
});
