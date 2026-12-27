import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RELEASE_AFTER, TileBudget, ZOOM_FROM, ZoomTiles } from '../src/render/ZoomTiles';

type Call = { img: string; s: number[]; d: number[] };
/** A canvas that records what was drawn, seen through `zoom` at a 300 x 600 device size. */
function canvas(zoom = 1, tx = 0, ty = 0) {
  const calls: Call[] = [];
  const ctx = {
    canvas: { width: 300, height: 600 },
    imageSmoothingEnabled: false,
    getTransform: () => ({ a: zoom, b: 0, c: 0, d: zoom, e: tx, f: ty }),
    drawImage: (img: { id: string }, ...n: number[]) => calls.push({ img: img.id, s: n.slice(0, 4), d: n.slice(4) }),
  } as unknown as CanvasRenderingContext2D;
  return { ctx, calls };
}

/** Tiles that come in only when the test says so. */
function standIns() {
  const asked: string[] = [];
  const pending = new Map<string, () => void>();
  const load = (url: string) =>
    new Promise<CanvasImageSource>((resolve) => {
      asked.push(url);
      pending.set(url, () => resolve({ id: url } as unknown as CanvasImageSource));
    });
  return { asked, pending, load };
}

const spec = { scale: 8, tile: 1024, cols: 3, rows: 2, dir: 'turned4/zoom/' };
const base = { id: 'base' } as unknown as CanvasImageSource;
const tick = () => new Promise((r) => setTimeout(r, 0));

// These cases draw small, so every zoom counts as enlarging; the threshold has cases of its own.
beforeEach(() => (ZoomTiles.from = 0));
afterEach(() => {
  ZoomTiles.on = false;
  ZoomTiles.from = ZOOM_FROM;
});

describe('sharper room tiles for zooming in', () => {
  it('never loads a tile at today’s view, and draws today’s picture as it always did', () => {
    const t = standIns();
    const z = new ZoomTiles('/art/', 'kitchen_plan_a_room', spec, 300, 200, base, 4, t.load, new TileBudget());
    const { ctx, calls } = canvas();
    z.drawSlice(ctx, 0, 0, 300, 200, 0, 0, 300, 200);
    expect(t.asked).toEqual([]);
    expect(calls).toEqual([{ img: 'base', s: [0, 0, 1200, 800], d: [0, 0, 300, 200] }]);
  });

  it('zoomed in, asks only for the tiles in view, named as the art side writes them', () => {
    ZoomTiles.on = true;
    const t = standIns();
    const z = new ZoomTiles('/art/', 'kitchen_plan_a_room', spec, 300, 200, base, 4, t.load, new TileBudget());
    // Twice as close: the 300 device px across show the left 150 of the picture, the top 300 rows all of it.
    const { ctx } = canvas(2);
    z.drawSlice(ctx, 0, 0, 300, 200, 0, 0, 300, 200);
    expect(t.asked.sort()).toEqual(['/art/turned4/zoom/kitchen_plan_a_room_z0_0.png', '/art/turned4/zoom/kitchen_plan_a_room_z0_1.png', '/art/turned4/zoom/kitchen_plan_a_room_z1_0.png', '/art/turned4/zoom/kitchen_plan_a_room_z1_1.png']);
  });

  it('keeps drawing today’s picture until a tile is in, then draws the tile alone in exactly its place', async () => {
    ZoomTiles.on = true;
    const t = standIns();
    const z = new ZoomTiles('/art/', 'kitchen_plan_a_room', spec, 300, 200, base, 4, t.load, new TileBudget());
    const first = canvas(2);
    z.drawSlice(first.ctx, 0, 0, 300, 200, 0, 0, 300, 200);
    expect(new Set(first.calls.map((c) => c.img))).toEqual(new Set(['base']));
    t.pending.get('/art/turned4/zoom/kitchen_plan_a_room_z1_0.png')!();
    await tick();
    const next = canvas(2);
    z.drawSlice(next.ctx, 0, 0, 300, 200, 0, 0, 300, 200);
    const tile = next.calls.find((c) => c.img.endsWith('z1_0.png'))!;
    // Nothing of today's picture under it: its soft edge would show today's rougher edge through.
    const under = next.calls.filter((c) => c.img === 'base' && c.d[0]! < 256 && c.d[0]! + c.d[2]! > 128 && c.d[1]! < 128);
    expect(under).toEqual([]);
    // Tile (1, 0) is the picture's x 128 to 256 and y 0 to 128, 1024 px of tile each way.
    expect(tile.s).toEqual([0, 0, 1024, 1024]);
    expect(tile.d).toEqual([128, 0, 128, 128]);
  });

  it('a slice that cuts across tiles draws each tile’s part where that part goes', async () => {
    ZoomTiles.on = true;
    const t = standIns();
    const z = new ZoomTiles('/art/', 'p', spec, 300, 200, base, 4, t.load, new TileBudget({ together: 99 }));
    z.drawSlice(canvas(1).ctx, 0, 0, 300, 200, 0, 0, 300, 200);
    for (const go of t.pending.values()) go();
    await tick();
    const { ctx, calls } = canvas(1);
    // The picture's x 100 to 200, y 100 to 150, drawn twice as big at (10, 20).
    z.drawSlice(ctx, 100, 100, 100, 50, 10, 20, 200, 100);
    const parts = calls.filter((c) => c.img !== 'base');
    expect(parts.map((c) => c.img.replace(/.*_z/, 'z'))).toEqual(['z0_0.png', 'z1_0.png', 'z0_1.png', 'z1_1.png']);
    const area = parts.reduce((a, c) => a + c.d[2]! * c.d[3]!, 0);
    expect(area).toBeCloseTo(200 * 100);
    expect(parts[0]!.s).toEqual([800, 800, 224, 224]);
    expect(parts[0]!.d).toEqual([10, 20, 56, 56]);
  });

  it('zoomed by a fraction, the parts meet on whole screen pixels, so no seam shows between tiles', async () => {
    ZoomTiles.on = true;
    const t = standIns();
    const z = new ZoomTiles('/art/', 'p', spec, 300, 200, base, 4, t.load, new TileBudget({ together: 99 }));
    const zoom = 1.37;
    z.drawSlice(canvas(zoom, 0.3, 0.6).ctx, 0, 0, 300, 200, 0, 0, 300, 200);
    t.pending.get('/art/turned4/zoom/p_z0_0.png')!();
    await tick();
    const { ctx, calls } = canvas(zoom, 0.3, 0.6);
    z.drawSlice(ctx, 0, 0, 300, 200, 0, 0, 300, 200);
    const edges = (c: Call) => [c.d[0]! * zoom + 0.3, (c.d[0]! + c.d[2]!) * zoom + 0.3, c.d[1]! * zoom + 0.6, (c.d[1]! + c.d[3]!) * zoom + 0.6];
    for (const c of calls) for (const e of edges(c)) expect(Math.abs(e - Math.round(e))).toBeLessThan(1e-6);
    // The loaded tile and today's picture beside it share an edge exactly.
    const tile = calls.find((c) => c.img.endsWith('z0_0.png'))!;
    const right = calls.find((c) => c.img === 'base' && Math.abs(c.d[0]! - (tile.d[0]! + tile.d[2]!)) < 1e-9 && Math.abs(c.d[1]! - tile.d[1]!) < 1e-9);
    expect(right).toBeTruthy();
  });

  it('a short last row or column is drawn from the part of its tile that exists', async () => {
    ZoomTiles.on = true;
    const t = standIns();
    // 300 wide: the third column is 44 px of picture, 352 px of tile.
    const z = new ZoomTiles('/art/', 'p', spec, 300, 200, base, 4, t.load, new TileBudget({ together: 99 }));
    z.drawSlice(canvas(1).ctx, 0, 0, 300, 200, 0, 0, 300, 200);
    for (const go of t.pending.values()) go();
    await tick();
    const { ctx, calls } = canvas(1);
    z.drawSlice(ctx, 0, 0, 300, 200, 0, 0, 300, 200);
    const corner = calls.find((c) => c.img.endsWith('z2_1.png'))!;
    expect(corner.s).toEqual([0, 0, 352, 576]);
    expect(corner.d).toEqual([256, 128, 44, 72]);
  });

  it('a tile that fails to load is tried again later, and today’s picture stands in for it meanwhile', async () => {
    ZoomTiles.on = true;
    let fail = true;
    const asked: string[] = [];
    const load = (url: string) => (asked.push(url), fail ? Promise.reject(new Error('offline')) : Promise.resolve({ id: url } as unknown as CanvasImageSource));
    const budget = new TileBudget({ retryAfter: 0 });
    const z = new ZoomTiles('/art/', 'p', { ...spec, cols: 1, rows: 1 }, 100, 100, base, 4, load, budget);
    z.drawSlice(canvas(1).ctx, 0, 0, 100, 100, 0, 0, 100, 100);
    await tick();
    const { ctx, calls } = canvas(1);
    z.drawSlice(ctx, 0, 0, 100, 100, 0, 0, 100, 100);
    expect(calls.map((c) => c.img)).toEqual(['base']);
    fail = false;
    await tick();
    z.drawSlice(canvas(1).ctx, 0, 0, 100, 100, 0, 0, 100, 100);
    await tick();
    const after = canvas(1);
    z.drawSlice(after.ctx, 0, 0, 100, 100, 0, 0, 100, 100);
    expect(after.calls.map((c) => c.img)).toEqual(['/art/turned4/zoom/p_z0_0.png']);
    expect(asked.length).toBeGreaterThanOrEqual(2);
  });

  it('holds only so many tiles at once: the ones least lately drawn give way', async () => {
    ZoomTiles.on = true;
    const t = standIns();
    const budget = new TileBudget({ most: 2, together: 99 });
    const z = new ZoomTiles('/art/', 'p', spec, 300, 200, base, 4, t.load, budget);
    z.drawSlice(canvas(1).ctx, 0, 0, 300, 200, 0, 0, 300, 200);
    for (const go of t.pending.values()) go();
    await tick();
    expect(budget.held).toBeLessThanOrEqual(2);
  });

  it('never lets go of a tile drawn a moment ago: past the limit it stops asking, so tiles don’t load over and over', async () => {
    ZoomTiles.on = true;
    const t = standIns();
    const budget = new TileBudget({ most: 2, together: 99 });
    const z = new ZoomTiles('/art/', 'p', spec, 300, 200, base, 4, t.load, budget);
    for (let frame = 0; frame < 6; frame++) {
      ZoomTiles.frame++;
      z.drawSlice(canvas(1).ctx, 0, 0, 300, 200, 0, 0, 300, 200);
      for (const go of t.pending.values()) go();
      t.pending.clear();
      await tick();
    }
    expect(budget.held).toBe(2);
    expect(t.asked.length).toBe(2);
  });

  it('a tile not drawn for a while gives way to one in view', async () => {
    ZoomTiles.on = true;
    const t = standIns();
    const budget = new TileBudget({ most: 1, together: 99 });
    const z = new ZoomTiles('/art/', 'p', { ...spec, cols: 2, rows: 1 }, 256, 128, base, 4, t.load, budget);
    const left = () => z.drawSlice(canvas(1).ctx, 0, 0, 128, 128, 0, 0, 128, 128);
    const right = () => z.drawSlice(canvas(1).ctx, 128, 0, 128, 128, 0, 0, 128, 128);
    ZoomTiles.frame++;
    left();
    t.pending.get('/art/turned4/zoom/p_z0_0.png')!();
    await tick();
    ZoomTiles.frame += 3;
    right();
    t.pending.get('/art/turned4/zoom/p_z1_0.png')!();
    await tick();
    expect(budget.held).toBe(1);
    const { ctx, calls } = canvas(1);
    z.drawSlice(ctx, 128, 0, 128, 128, 0, 0, 128, 128);
    expect(calls.map((c) => c.img)).toEqual(['/art/turned4/zoom/p_z1_0.png']);
  });

  it('asks for no tiles until today’s picture would be enlarged by ZOOM_FROM, zoomed out included', () => {
    ZoomTiles.from = ZOOM_FROM;
    ZoomTiles.on = true;
    const t = standIns();
    const z = new ZoomTiles('/art/', 'p', spec, 300, 200, base, 4, t.load, new TileBudget());
    // 4 image pixels to a picture pixel: drawn at 5 screen pixels to one, not enough; at 7, enough.
    const near = canvas(5);
    z.drawSlice(near.ctx, 0, 0, 300, 200, 0, 0, 300, 200);
    expect(t.asked).toEqual([]);
    expect(near.calls).toEqual([{ img: 'base', s: [0, 0, 1200, 800], d: [0, 0, 300, 200] }]);
    z.drawSlice(canvas(0.5).ctx, 0, 0, 300, 200, 0, 0, 300, 200);
    expect(t.asked).toEqual([]);
    z.drawSlice(canvas(7).ctx, 0, 0, 300, 200, 0, 0, 300, 200);
    expect(t.asked.length).toBeGreaterThan(0);
  });

  it('holds enough tiles for the busiest view zoomed in, and lets them all go once back at today’s view', async () => {
    expect(new TileBudget().most).toBeGreaterThanOrEqual(64);
    ZoomTiles.on = true;
    const t = standIns();
    const budget = new TileBudget({ together: 99 });
    const z = new ZoomTiles('/art/', 'p', spec, 300, 200, base, 4, t.load, budget);
    ZoomTiles.frame++;
    z.drawSlice(canvas(1).ctx, 0, 0, 300, 200, 0, 0, 300, 200);
    for (const go of t.pending.values()) go();
    await tick();
    expect(budget.held).toBe(6);
    ZoomTiles.on = false;
    for (let i = 0; i < RELEASE_AFTER - 1; i++) ZoomTiles.atTodaysView();
    expect(budget.held).toBe(6);
    ZoomTiles.atTodaysView();
    expect(budget.held).toBe(0);
  });

  it('asks for no more than a few tiles at a time', () => {
    ZoomTiles.on = true;
    const t = standIns();
    const z = new ZoomTiles('/art/', 'p', { ...spec, cols: 6, rows: 4 }, 768, 512, base, 4, t.load, new TileBudget({ together: 4 }));
    z.drawSlice(canvas(0.2).ctx, 0, 0, 768, 512, 0, 0, 768, 512);
    expect(t.asked.length).toBe(4);
  });
});

describe('the loader and the sharper tiles', () => {
  it('gives a picture with a zoom entry its tiles, named from its file, and loads none until zoomed in', async () => {
    (globalThis as Record<string, unknown>).document ??= { createElement: () => ({ getContext: () => null }) };
    const { AssetLoader } = await import('../src/render/AssetLoader');
    const { CATALOG } = await import('../src/data/catalog');
    const asked: string[] = [];
    class StandIn extends AssetLoader {
      protected override async fetchManifest() {
        return { items: {}, ui: { room: { file: 'turned4/kitchen_plan_a_room.png', fileHD: 'turned4/kitchen_plan_a_room.png', hdScale: 4, w: 300, h: 200, anchor: [0, 0], zoom: spec }, plain: { file: 'x.png', w: 10, h: 10, anchor: [0, 0] } } } as never;
      }
      protected override loadImage(url: string) {
        asked.push(url);
        return Promise.resolve({ id: url, naturalWidth: 1200, decode: () => Promise.resolve() } as unknown as HTMLImageElement);
      }
    }
    const a = new StandIn('/art/', CATALOG);
    await a.load();
    expect(a.get('plain').tiles).toBeNull();
    const room = a.get('room');
    expect(room.tiles!.url(1, 0)).toBe('/art/turned4/zoom/kitchen_plan_a_room_z1_0.png');
    room.drawSlice(canvas(2).ctx, 0, 0, 300, 200, 0, 0, 300, 200);
    expect(asked.some((u) => u.includes('/zoom/'))).toBe(false);
    ZoomTiles.on = true;
    room.drawSlice(canvas(2).ctx, 0, 0, 300, 200, 0, 0, 300, 200);
    await tick();
    expect(asked.filter((u) => u.includes('/zoom/')).length).toBeGreaterThan(0);
  });
});
