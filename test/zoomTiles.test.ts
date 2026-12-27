import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RELEASE_AFTER, TileBudget, ZOOM_FROM, ZOOM_TILES_MOST, ZoomTiles } from '../src/render/ZoomTiles';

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
let remembered = false;
beforeEach(() => {
  ZoomTiles.from = 0;
  ZoomTiles.off = false;
  remembered = false;
  ZoomTiles.guard = { get: () => remembered, set: (v) => (remembered = v) };
});
afterEach(() => {
  ZoomTiles.on = false;
  ZoomTiles.from = ZOOM_FROM;
  ZoomTiles.off = false;
});

/** One drawn frame zoomed in: the last frame's wants start loading, then this one draws. */
const frame = (draw: () => void) => {
  ZoomTiles.zoomed();
  draw();
};
/** Draws, then lets what that frame wanted start, as the next frame would. */
const drawThenSettle = (draw: () => void) => {
  frame(draw);
  ZoomTiles.zoomed();
};

describe('sharper room tiles for zooming in', () => {
  it('never loads a tile at today’s view, and draws today’s picture as it always did', () => {
    const t = standIns();
    const z = new ZoomTiles('/art/', 'kitchen_plan_a_room', spec, 300, 200, base, 4, t.load, new TileBudget());
    const { ctx, calls } = canvas();
    z.drawSlice(ctx, 0, 0, 300, 200, 0, 0, 300, 200);
    ZoomTiles.zoomed();
    expect(t.asked).toEqual([]);
    expect(calls).toEqual([{ img: 'base', s: [0, 0, 1200, 800], d: [0, 0, 300, 200] }]);
  });

  it('zoomed in, asks only for the tiles in view, named as the art side writes them', () => {
    ZoomTiles.on = true;
    const t = standIns();
    const z = new ZoomTiles('/art/', 'kitchen_plan_a_room', spec, 300, 200, base, 4, t.load, new TileBudget());
    // Twice as close: the 300 device px across show the left 150 of the picture, the top 300 rows all of it.
    drawThenSettle(() => z.drawSlice(canvas(2).ctx, 0, 0, 300, 200, 0, 0, 300, 200));
    expect(t.asked.sort()).toEqual(['/art/turned4/zoom/kitchen_plan_a_room_z0_0.png', '/art/turned4/zoom/kitchen_plan_a_room_z0_1.png', '/art/turned4/zoom/kitchen_plan_a_room_z1_0.png', '/art/turned4/zoom/kitchen_plan_a_room_z1_1.png']);
  });

  it('keeps drawing today’s picture until a tile is in, then draws the tile alone in exactly its place', async () => {
    ZoomTiles.on = true;
    const t = standIns();
    const z = new ZoomTiles('/art/', 'kitchen_plan_a_room', spec, 300, 200, base, 4, t.load, new TileBudget());
    const first = canvas(2);
    drawThenSettle(() => z.drawSlice(first.ctx, 0, 0, 300, 200, 0, 0, 300, 200));
    expect(new Set(first.calls.map((c) => c.img))).toEqual(new Set(['base']));
    t.pending.get('/art/turned4/zoom/kitchen_plan_a_room_z1_0.png')!();
    await tick();
    const next = canvas(2);
    frame(() => z.drawSlice(next.ctx, 0, 0, 300, 200, 0, 0, 300, 200));
    const tile = next.calls.find((c) => c.img.endsWith('z1_0.png'))!;
    // Nothing of today's picture under it: its soft edge would show today's rougher edge through.
    const under = next.calls.filter((c) => c.img === 'base' && c.d[0]! < 256 && c.d[0]! + c.d[2]! > 128 && c.d[1]! < 128);
    expect(under).toEqual([]);
    // Tile (1, 0) is the picture's x 128 to 256 and y 0 to 128, 1024 px of tile each way.
    expect(tile.s).toEqual([0, 0, 1024, 1024]);
    expect(tile.d).toEqual([128, 0, 128, 128]);
  });

  const allIn = async (z: ZoomTiles, t: ReturnType<typeof standIns>, zoom = 1) => {
    drawThenSettle(() => z.drawSlice(canvas(zoom).ctx, 0, 0, 300, 200, 0, 0, 300, 200));
    for (const go of t.pending.values()) go();
    t.pending.clear();
    await tick();
  };

  it('a slice that cuts across tiles draws each tile’s part where that part goes', async () => {
    ZoomTiles.on = true;
    const t = standIns();
    const z = new ZoomTiles('/art/', 'p', spec, 300, 200, base, 4, t.load, new TileBudget({ together: 99 }));
    await allIn(z, t);
    const { ctx, calls } = canvas(1);
    // The picture's x 100 to 200, y 100 to 150, drawn twice as big at (10, 20).
    frame(() => z.drawSlice(ctx, 100, 100, 100, 50, 10, 20, 200, 100));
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
    drawThenSettle(() => z.drawSlice(canvas(zoom, 0.3, 0.6).ctx, 0, 0, 300, 200, 0, 0, 300, 200));
    t.pending.get('/art/turned4/zoom/p_z0_0.png')!();
    await tick();
    const { ctx, calls } = canvas(zoom, 0.3, 0.6);
    frame(() => z.drawSlice(ctx, 0, 0, 300, 200, 0, 0, 300, 200));
    const edges = (c: Call) => [c.d[0]! * zoom + 0.3, (c.d[0]! + c.d[2]!) * zoom + 0.3, c.d[1]! * zoom + 0.6, (c.d[1]! + c.d[3]!) * zoom + 0.6];
    for (const c of calls) for (const e of edges(c)) expect(Math.abs(e - Math.round(e))).toBeLessThan(1e-6);
    const tile = calls.find((c) => c.img.endsWith('z0_0.png'))!;
    const right = calls.find((c) => c.img === 'base' && Math.abs(c.d[0]! - (tile.d[0]! + tile.d[2]!)) < 1e-9 && Math.abs(c.d[1]! - tile.d[1]!) < 1e-9);
    expect(right).toBeTruthy();
  });

  it('a short last row or column is drawn from the part of its tile that exists', async () => {
    ZoomTiles.on = true;
    const t = standIns();
    // 300 wide: the third column is 44 px of picture, 352 px of tile.
    const z = new ZoomTiles('/art/', 'p', spec, 300, 200, base, 4, t.load, new TileBudget({ together: 99 }));
    await allIn(z, t);
    const { ctx, calls } = canvas(1);
    frame(() => z.drawSlice(ctx, 0, 0, 300, 200, 0, 0, 300, 200));
    const corner = calls.find((c) => c.img.endsWith('z2_1.png'))!;
    expect(corner.s).toEqual([0, 0, 352, 576]);
    expect(corner.d).toEqual([256, 128, 44, 72]);
  });

  it('a tile that fails to load turns tiles off for the session, and today’s picture carries on', async () => {
    ZoomTiles.on = true;
    const asked: string[] = [];
    let ok = true;
    const load = (url: string) => (asked.push(url), ok ? Promise.resolve({ id: url } as unknown as CanvasImageSource) : Promise.reject(new Error('offline')));
    const budget = new TileBudget({ together: 99 });
    const z = new ZoomTiles('/art/', 'p', spec, 300, 200, base, 4, load, budget);
    drawThenSettle(() => z.drawSlice(canvas(1).ctx, 0, 0, 128, 128, 0, 0, 128, 128));
    await tick();
    expect(budget.held).toBe(1);
    ok = false;
    drawThenSettle(() => z.drawSlice(canvas(1).ctx, 128, 0, 128, 128, 0, 0, 128, 128));
    await tick();
    expect(ZoomTiles.off).toBe(true);
    expect(budget.held).toBe(0);
    const n = asked.length;
    const after = canvas(1);
    drawThenSettle(() => z.drawSlice(after.ctx, 0, 0, 300, 200, 0, 0, 300, 200));
    expect(after.calls).toEqual([{ img: 'base', s: [0, 0, 1200, 800], d: [0, 0, 300, 200] }]);
    expect(asked.length).toBe(n);
  });

  it('a page that last closed while tiles were held opens without them; one closed after letting go opens with them', async () => {
    ZoomTiles.on = true;
    const t = standIns();
    const budget = new TileBudget({ together: 99 });
    const z = new ZoomTiles('/art/', 'p', spec, 300, 200, base, 4, t.load, budget);
    await allIn(z, t);
    expect(remembered).toBe(true);
    // The page is closed here, while zoomed in, and opened again.
    ZoomTiles.startSession();
    expect(ZoomTiles.off).toBe(true);
    expect(remembered).toBe(false);
    ZoomTiles.off = false;
    await allIn(z, t);
    ZoomTiles.pageHidden();
    expect(remembered).toBe(false);
    expect(budget.held).toBe(0);
    ZoomTiles.startSession();
    expect(ZoomTiles.off).toBe(false);
  });

  it('holds at most ZOOM_TILES_MOST, giving the middle of the screen tiles first', async () => {
    expect(new TileBudget().most).toBe(ZOOM_TILES_MOST);
    expect(ZOOM_TILES_MOST).toBe(48);
    ZoomTiles.on = true;
    const t = standIns();
    const budget = new TileBudget({ most: 2, together: 99 });
    // A 3 x 3 grid of tiles, 128 picture px each, filling a 384 x 384 canvas: the middle one is (1, 1).
    const z = new ZoomTiles('/art/', 'p', { ...spec, cols: 3, rows: 3 }, 384, 384, base, 4, t.load, budget);
    const view = () => {
      const c = canvas(1);
      (c.ctx.canvas as { width: number; height: number }).width = 384;
      (c.ctx.canvas as { width: number; height: number }).height = 384;
      return c;
    };
    drawThenSettle(() => z.drawSlice(view().ctx, 0, 0, 384, 384, 0, 0, 384, 384));
    expect(t.asked[0]).toBe('/art/turned4/zoom/p_z1_1.png');
    expect(t.asked.length).toBe(2);
    for (const go of t.pending.values()) go();
    t.pending.clear();
    await tick();
    // A still view: nothing more loads and nothing lets go, frame after frame.
    for (let i = 0; i < 5; i++) frame(() => z.drawSlice(view().ctx, 0, 0, 384, 384, 0, 0, 384, 384));
    ZoomTiles.zoomed();
    expect(t.asked.length).toBe(2);
    expect(budget.held).toBe(2);
  });

  it('when the view moves, a tile far from the new middle gives way to one at it', async () => {
    ZoomTiles.on = true;
    const t = standIns();
    const budget = new TileBudget({ most: 1, together: 99 });
    const z = new ZoomTiles('/art/', 'p', { ...spec, cols: 3, rows: 1 }, 384, 128, base, 4, t.load, budget);
    const view = (x: number) => {
      const c = canvas(1, -x, 0);
      (c.ctx.canvas as { width: number; height: number }).width = 128;
      (c.ctx.canvas as { width: number; height: number }).height = 128;
      return c;
    };
    // Looking at the left tile.
    drawThenSettle(() => z.drawSlice(view(0).ctx, 0, 0, 384, 128, 0, 0, 384, 128));
    t.pending.get('/art/turned4/zoom/p_z0_0.png')!();
    await tick();
    // Moved to the middle tile: a frame later the left one, out of view, gives way.
    frame(() => z.drawSlice(view(128).ctx, 0, 0, 384, 128, 0, 0, 384, 128));
    drawThenSettle(() => z.drawSlice(view(128).ctx, 0, 0, 384, 128, 0, 0, 384, 128));
    expect(t.asked).toContain('/art/turned4/zoom/p_z1_0.png');
    t.pending.get('/art/turned4/zoom/p_z1_0.png')!();
    await tick();
    expect(budget.held).toBe(1);
    const { ctx, calls } = view(128);
    frame(() => z.drawSlice(ctx, 0, 0, 384, 128, 0, 0, 384, 128));
    expect(calls.map((c) => c.img)).toContain('/art/turned4/zoom/p_z1_0.png');
  });

  it('asks for no tiles until today’s picture would be enlarged by ZOOM_FROM, zoomed out included', () => {
    ZoomTiles.from = ZOOM_FROM;
    ZoomTiles.on = true;
    const t = standIns();
    const z = new ZoomTiles('/art/', 'p', spec, 300, 200, base, 4, t.load, new TileBudget());
    // 4 image pixels to a picture pixel: drawn at 5 screen pixels to one, not enough; at 7, enough.
    const near = canvas(5);
    drawThenSettle(() => z.drawSlice(near.ctx, 0, 0, 300, 200, 0, 0, 300, 200));
    expect(t.asked).toEqual([]);
    expect(near.calls).toEqual([{ img: 'base', s: [0, 0, 1200, 800], d: [0, 0, 300, 200] }]);
    drawThenSettle(() => z.drawSlice(canvas(0.5).ctx, 0, 0, 300, 200, 0, 0, 300, 200));
    expect(t.asked).toEqual([]);
    drawThenSettle(() => z.drawSlice(canvas(7).ctx, 0, 0, 300, 200, 0, 0, 300, 200));
    expect(t.asked.length).toBeGreaterThan(0);
  });

  it('lets every tile go once back at today’s view for a while', async () => {
    ZoomTiles.on = true;
    const t = standIns();
    const budget = new TileBudget({ together: 99 });
    const z = new ZoomTiles('/art/', 'p', spec, 300, 200, base, 4, t.load, budget);
    await allIn(z, t);
    expect(budget.held).toBe(6);
    ZoomTiles.on = false;
    for (let i = 0; i < RELEASE_AFTER - 1; i++) ZoomTiles.atTodaysView();
    expect(budget.held).toBe(6);
    ZoomTiles.atTodaysView();
    expect(budget.held).toBe(0);
    expect(remembered).toBe(false);
  });

  it('asks for no more than a few tiles at a time', () => {
    ZoomTiles.on = true;
    const t = standIns();
    const z = new ZoomTiles('/art/', 'p', { ...spec, cols: 6, rows: 4 }, 768, 512, base, 4, t.load, new TileBudget({ together: 4 }));
    drawThenSettle(() => z.drawSlice(canvas(0.2).ctx, 0, 0, 768, 512, 0, 0, 768, 512));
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
    ZoomTiles.zoomed();
    await tick();
    expect(asked.filter((u) => u.includes('/zoom/')).length).toBeGreaterThan(0);
  });
});
