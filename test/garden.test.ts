import { beforeAll, describe, expect, it } from 'vitest';
import { GARDEN_KINDS, plotsFor, priceOf, seedById, SEEDS, seedsOpen } from '../src/data/garden';
import { TREE } from '../src/data/tree';
import { Meta } from '../src/meta/Meta';
import { MemoryStore } from '../src/meta/Store';
import { PATH_HALF, pathAt, ROW_PITCH, spotOf } from '../src/render/Garden';
import { PIECE } from '../src/render/GardenArt';
import { VIEW_W } from '../src/render/Layout';

const words: string[] = [];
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
const FULL = Object.fromEntries(TREE.map((n) => [n.id, n.levels.length]));
const withTree = (have = 0, more: object = {}) => {
  const store = new MemoryStore();
  store.save('meta', JSON.stringify({ version: 2, tree: FULL, bonusKeepsakes: have, ...more }));
  return { store, meta: new Meta(store) };
};

describe('what the garden costs and holds', () => {
  it('starts at 8 keepsakes and goes up by one with every second piece', () => {
    expect([0, 1, 2, 3, 10].map(priceOf)).toEqual([8, 8, 9, 9, 13]);
    const all = (n: number) => Array.from({ length: n }, (_, i) => priceOf(i)).reduce((a, b) => a + b, 0);
    expect([8, 24, 50].map(all)).toEqual([76, 324, 1000]);
  });

  it('has six kinds at first, one more with every second piece, then all of them in new colours', () => {
    expect([0, 1, 2, 16].map(seedsOpen)).toEqual([6, 6, 7, GARDEN_KINDS.length]);
    expect(SEEDS.slice(0, GARDEN_KINDS.length).every((s) => s.tint === 0)).toBe(true);
    expect(SEEDS[seedsOpen(18) - 1]).toMatchObject({ kind: 'tulips', tint: 1 });
    expect(seedsOpen(9999)).toBe(SEEDS.length);
    for (const s of SEEDS) expect(seedById(s.id)).toBe(s);
  });

  it('never fills: a full row brings the next', () => {
    expect([0, 3, 4, 7, 8, 400].map(plotsFor)).toEqual([4, 4, 8, 8, 12, 404]);
  });
});

describe('room for every piece', () => {
  it('the tallest piece never reaches the one behind it, and none stands on the path or off the screen', () => {
    for (let i = 0; i < 60; i++) {
      const at = spotOf(i);
      expect(at.x - PIECE.side, `${i}`).toBeGreaterThanOrEqual(-2);
      expect(at.x + PIECE.side, `${i}`).toBeLessThanOrEqual(VIEW_W + 2);
      for (let y = at.y - 20; y <= at.y + PIECE.foot; y += 4) expect(Math.abs(at.x - pathAt(y)) - 30, `${i}`).toBeGreaterThan(PATH_HALF - 3);
      expect(spotOf(i + 4).y - at.y).toBeCloseTo(ROW_PITCH, 6);
      if (i % 4 < 3 && i % 4 !== 1) expect(spotOf(i + 1).x - at.x).toBeGreaterThan(PIECE.side * 2 - 2);
    }
    expect(ROW_PITCH - PIECE.top - PIECE.foot).toBeGreaterThanOrEqual(4);
  });
});

describe('planting', () => {
  it('opens when the last helper or charm is bought, and not before', () => {
    const store = new MemoryStore();
    store.save('meta', JSON.stringify({ version: 2, tree: { ...FULL, undo: 2 }, bonusKeepsakes: 100 }));
    const m = new Meta(store);
    expect(m.gardenOpen).toBe(false);
    expect(m.plant(0, 'tulips')).toBe(false);
    expect(m.grow('undo')).toBe(true);
    expect(m.gardenOpen).toBe(true);
    expect(new Meta(store).gardenOpen).toBe(true);
  });

  it('waits for every helper and charm, and not for the furniture', () => {
    const wants = TREE.filter((n) => n.bough !== 'kitchen').map((n) => n.id);
    expect(TREE.some((n) => n.bough === 'kitchen')).toBe(true);
    const bare = Object.fromEntries(wants.map((id) => [id, FULL[id]!]));
    const open = (tree: Record<string, number>) => {
      const store = new MemoryStore();
      store.save('meta', JSON.stringify({ version: 2, tree }));
      return new Meta(store);
    };
    expect(open(bare).gardenOpen).toBe(true);
    expect(open(bare).treeDone).toBe(false);
    for (const id of wants) if (!TREE.find((n) => n.id === id)!.free) expect(open({ ...FULL, [id]: FULL[id]! - 1 }).gardenOpen, id).toBe(false);
  });

  it('is open for a tree that was done before there was a garden, and stays open when more joins the tree', () => {
    const { store, meta } = withTree(10);
    expect(meta.gardenOpen).toBe(true);
    expect(meta.plant(0, 'tulips')).toBe(true);
    const later = JSON.parse(store.load('meta')!);
    later.tree.undo = 1;
    store.save('meta', JSON.stringify(later));
    const m = new Meta(store);
    expect(m.treeDone).toBe(false);
    expect(m.gardenOpen).toBe(true);
  });

  it('spends the price once, swaps for nothing, and keeps it all', () => {
    const { store, meta } = withTree(20);
    expect(meta.plant(2, 'roses')).toBe(true);
    expect([meta.points, meta.planted, meta.nextPlot]).toEqual([12, 1, 0]);
    expect(meta.plant(2, 'lantern')).toBe(true);
    expect([meta.points, meta.planted]).toEqual([12, 1]);
    expect(meta.plant(0, 'tulips')).toBe(true);
    expect(meta.points).toBe(4);
    expect(meta.plant(1, 'tulips')).toBe(false);
    const m = new Meta(store);
    expect(m.data.garden).toEqual({ 0: 'tulips', 2: 'lantern' });
    expect(m.points).toBe(4);
  });

  it('takes only what has arrived, on a patch that is there', () => {
    const { meta } = withTree(500);
    expect(meta.plant(0, 'pond')).toBe(false);
    expect(meta.plant(0, 'gnome')).toBe(false);
    expect(meta.plant(4, 'tulips')).toBe(false);
    expect(meta.plant(-1, 'tulips')).toBe(false);
    for (let i = 0; i < 4; i++) expect(meta.plant(i, 'tulips')).toBe(true);
    expect(meta.plant(7, 'birdbath')).toBe(true);
    expect(meta.nextPlot).toBe(4);
  });

  it('reads a damaged garden as far as it can, and a merge keeps the fuller one with what it cost', () => {
    const d = Meta.clean({ garden: { 0: 'tulips', 1: 'gnome', 99: 'roses', x: 'roses' }, gardenPaid: 8 });
    expect(d.garden).toEqual({ 0: 'tulips' });
    expect(Meta.clean({ garden: [], gardenPaid: 50 }).gardenPaid).toBe(0);
    const a = Meta.clean({ garden: { 0: 'tulips' }, gardenPaid: 8 });
    const b = Meta.clean({ garden: { 0: 'roses', 1: 'lantern' }, gardenPaid: 16, gate: true });
    for (const m of [Meta.merge(a, b), Meta.merge(b, a)]) {
      expect(m.garden).toEqual(b.garden);
      expect(m.gardenPaid).toBe(16);
      expect(m.gate).toBe(true);
    }
  });
});

describe('the garden on screen', () => {
  let clock = 1;
  const frame = (app: Any, n = 1, step = 0.05) => {
    for (let i = 0; i < n; i++) {
      clock += step;
      app.screen.update(clock);
      app.screen.draw(ctx);
    }
  };
  const tap = (app: Any, x: number, y: number) => {
    app.screen.pointerDown({ x, y });
    frame(app);
    app.screen.pointerUp({ x, y });
    frame(app, 14);
  };
  async function boot(have: number, more: object = {}, tree: object = FULL) {
    const { CATALOG } = await import('../src/data/catalog');
    const { AssetLoader } = await import('../src/render/AssetLoader');
    const { App } = await import('../src/ui/App');
    const store = new MemoryStore();
    store.save('meta', JSON.stringify({ version: 2, tree, bonusKeepsakes: have, ...more }));
    const app = new App({ getContext: () => ctx } as unknown as HTMLCanvasElement, new AssetLoader('/', CATALOG), CATALOG, store) as unknown as Any;
    app.home();
    frame(app, 3);
    return app;
  }
  const patch = (app: Any, i: number) => {
    const p = spotOf(i);
    return [p.x, p.y - app.screen.garden.up - 4] as const;
  };

  it('is where the house door leads once the tree is done, two taps from a planted piece', async () => {
    const app = await boot(9);
    tap(app, 317, 654);
    expect(app.screen.view).toBe('garden');
    expect(app.resume.load()).toEqual({ screen: 'garden' });
    tap(app, ...patch(app, 1));
    // The second piece in the box.
    tap(app, 48 + 66, 424 + 66 - 14);
    expect(app.meta.data.garden).toEqual({ 1: SEEDS[1]!.id });
    expect(app.meta.points).toBe(1);
    // Another can't be paid for yet: the box stays, and nothing is planted.
    tap(app, ...patch(app, 0));
    tap(app, 48, 424 + 66 - 14);
    expect(app.meta.planted).toBe(1);
    // A tap outside closes the box, and the arrow leads back.
    tap(app, 180, 200);
    tap(app, 43, 667);
    expect(app.screen.view).toBe('title');
  });

  it('is down the path from the title too, and the house still leads to its tree', async () => {
    const app = await boot(0);
    tap(app, 60, 570);
    expect(app.screen.view).toBe('garden');
    app.home();
    frame(app, 3);
    tap(app, 166, 300);
    expect(app.screen.view).toBe('house');
    const shut = await boot(0, {}, { undo: 1 });
    tap(shut, 60, 570);
    expect(shut.screen.view).toBe('title');
    shut.openGarden();
    expect(shut.screen.view).toBe('house');
  });

  it('opens by itself after the last helper or charm', async () => {
    const app = await boot(50, {}, { ...FULL, undo: 2 });
    app.openPlan();
    frame(app, 10);
    expect(app.screen.view).toBe('house');
    const n = TREE.find((t) => t.id === 'undo')!;
    tap(app, n.x, n.y);
    const b = app.screen.tree.bubble(app.screen.tree.picked);
    tap(app, b.x + b.w / 2, b.y + b.h / 2);
    expect(app.meta.gardenOpen).toBe(true);
    frame(app, 40);
    expect(app.screen.view).toBe('garden');
  });

  it('scrolls under a finger without planting, and comes in where the next piece goes', async () => {
    const garden = Object.fromEntries(Array.from({ length: 33 }, (_, i) => [i, 'tulips']));
    const app = await boot(100, { garden, gardenPaid: 0 });
    app.openPlan();
    frame(app, 14);
    const g = app.screen.garden;
    const [, y] = patch(app, 33);
    expect(y).toBeGreaterThan(100);
    expect(y).toBeLessThan(610);
    const was = g.up;
    app.screen.pointerDown({ x: 60, y: 300 });
    for (let i = 1; i <= 10; i++) {
      app.screen.pointerMove({ x: 60, y: 300 + i * 20 });
      frame(app, 1, 0.016);
    }
    frame(app, 6);
    app.screen.pointerUp({ x: 60, y: 500 });
    frame(app, 20);
    expect(was - g.up).toBeGreaterThan(150);
    expect(app.meta.planted).toBe(33);
    expect(g.picking).toBeNull();
    // Far past the top it comes back to it.
    app.screen.pointerDown({ x: 60, y: 100 });
    for (let i = 1; i <= 40; i++) app.screen.pointerMove({ x: 60, y: 100 + i * 100 });
    app.screen.pointerUp({ x: 60, y: 4100 });
    frame(app, 60);
    expect(g.up).toBe(0);
  });

  it('shows a picked patch over the box however low it stands, and swaps for nothing', async () => {
    const garden = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i, 'tulips']));
    const app = await boot(0, { garden, gardenPaid: 0 });
    app.openPlan();
    frame(app, 14);
    tap(app, ...patch(app, 8));
    const g = app.screen.garden;
    expect(g.picking).toBe(8);
    expect(patch(app, 8)[1]).toBeLessThan(424);
    tap(app, 48 + 66, g.boxTop + 66 - 14);
    expect(app.meta.data.garden[8]).toBe(SEEDS[1]!.id);
    expect(app.meta.points).toBe(0);
  });

  it('opens again where it was left', async () => {
    const app = await boot(0);
    app.pickUp({ screen: 'garden' });
    expect(app.screen.view).toBe('garden');
  });

  it('says a score at the end of a run, with the garden in it', async () => {
    const { EndView } = await import('../src/ui/EndView');
    const app = await boot(0, { garden: { 0: 'tulips' }, gardenPaid: 8 });
    const score = { total: 1020, best: 2040, record: false, baskets: 850, parts: 150, workload: 1, garden: 1.02 };
    const ending = { go: 'Play again', run() {}, over: true, score };
    const show = (o: object) => {
      const v = new EndView({ app, ending: { ...ending, score: { ...score, ...o } }, lost: false, stars: 3, left: 0, saves: [] } as never);
      v.update(1);
      v.update(9);
      words.length = 0;
      v.draw(ctx as never);
      return words.join('|');
    };
    expect(show({})).toMatch(/1,020.*2,040.*850.*150.*×1\.02/);
    expect(show({ record: true })).toContain('New best!');
    expect(show({ garden: 1 })).not.toContain('×');
  });
});
