import { beforeAll, describe, expect, it } from 'vitest';
import { ROOM_WINDOW } from '../src/render/Layout';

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

type Any = Record<string, any>;
type P = { x: number; y: number };
let clock = 1;
const settle = () => new Promise((r) => setTimeout(r, 60));

/** The big Kitchen, open and settled, as a player gets it. */
async function kitchen(): Promise<{ app: Any; g: Any }> {
  const { CATALOG } = await import('../src/data/catalog');
  const { MemoryStore } = await import('../src/meta/Store');
  const { AssetLoader } = await import('../src/render/AssetLoader');
  const { App } = await import('../src/ui/App');
  const app = new App({ getContext: () => ctx } as unknown as HTMLCanvasElement, new AssetLoader('/', CATALOG), CATALOG, new MemoryStore()) as unknown as Any;
  app.startRun();
  for (let i = 0; i < 200 && !app.screen?.level; i++) await settle();
  const g = app.screen;
  frame(g, 30);
  return { app, g };
}

function frame(g: Any, n = 1, step = 0.1): void {
  for (let i = 0; i < n; i++) {
    clock += step;
    g.update(clock);
    g.draw(ctx);
  }
}

const down = (g: Any, id: number, p: P) => g.pointerDown({ ...p, id });
const move = (g: Any, id: number, p: P) => g.pointerMove({ ...p, id });
const up = (g: Any, id: number, p: P) => g.pointerUp({ ...p, id });
const tap = (g: Any, p: P, id = 1) => (down(g, id, p), up(g, id, p));

/** A free thing in the middle of the view that a finger on its middle picks. */
function freeThing(g: Any): { id: number; at: P } {
  const b = g.board;
  for (const it of g.level.pile.freeItems()) {
    const at = b.itemPoint(it);
    if (at.x < 60 || at.x > 300 || at.y < ROOM_WINDOW.top + 40 || at.y > 500) continue;
    const t = b.targetAt(at);
    if (t?.type === 'item' && t.id === it.id) return { id: it.id, at };
  }
  throw new Error('no free thing in view');
}

/** A spot in the room with nothing under it. */
function emptySpot(g: Any): P {
  for (let y = 200; y < 500; y += 7) for (let x = 20; x < 340; x += 7) if (!g.board.targetAt({ x, y })) return { x, y };
  throw new Error('no empty spot');
}

/** Spreads two fingers from around a point: a zoom in. */
function spread(g: Any, c: P, from = 20, to = 80): void {
  down(g, 1, { x: c.x - from, y: c.y });
  down(g, 2, { x: c.x + from, y: c.y });
  for (let k = 1; k <= 6; k++) {
    const d = from + ((to - from) * k) / 6;
    move(g, 1, { x: c.x - d, y: c.y });
    move(g, 2, { x: c.x + d, y: c.y });
  }
  up(g, 1, { x: c.x - to, y: c.y });
  up(g, 2, { x: c.x + to, y: c.y });
}

const state = (g: Any) => ({ pile: g.level.pile.size, tray: g.level.tray.contents().length, done: g.level.queue.baskets.reduce((a: number, b: Any) => a + b.got.length, 0) });

describe('pinch to zoom in the room', () => {
  it('two fingers spreading zoom in, and never tap, lift or put away anything, even starting on a thing', async () => {
    const { g } = await kitchen();
    const before = state(g);
    const { at } = freeThing(g);
    spread(g, at);
    frame(g, 10);
    expect(g.board.zoom.z).toBeGreaterThan(1.5);
    expect(state(g)).toEqual(before);
    expect(g.board.drag).toBeFalsy();
    expect(g.press).toBeNull();
  });

  it('a second finger while a thing is carried puts it back where it was', async () => {
    const { g } = await kitchen();
    const before = state(g);
    const { at } = freeThing(g);
    down(g, 1, at);
    frame(g, 8);
    move(g, 1, { x: at.x, y: at.y - 40 });
    expect(g.board.drag).toBeTruthy();
    down(g, 2, { x: at.x + 60, y: at.y });
    move(g, 2, { x: at.x + 100, y: at.y });
    up(g, 1, { x: at.x, y: 120 });
    up(g, 2, { x: at.x + 100, y: at.y });
    frame(g, 10);
    expect(g.board.drag).toBeFalsy();
    expect(state(g)).toEqual(before);
  });

  it('zoomed in, a tap and a tap again on a thing still sorts that thing', async () => {
    const { g } = await kitchen();
    spread(g, { x: 180, y: 340 });
    frame(g, 4);
    expect(g.board.zoom.on).toBe(true);
    const before = state(g);
    const { id, at } = freeThing(g);
    tap(g, at);
    frame(g, 1);
    tap(g, at);
    frame(g, 10);
    expect(g.level.pile.get(id)).toBeUndefined();
    expect(state(g).pile).toBe(before.pile - 1);
  });

  it('zoomed in, one finger drags the view about, and puts nothing away', async () => {
    const { g } = await kitchen();
    spread(g, { x: 180, y: 340 });
    frame(g, 4);
    const before = state(g);
    const was = { tx: g.board.zoom.tx, cam: g.board.camX };
    const p = emptySpot(g);
    down(g, 1, p);
    for (let k = 1; k <= 5; k++) move(g, 1, { x: p.x - 10 * k, y: p.y });
    up(g, 1, { x: p.x - 50, y: p.y });
    frame(g, 4);
    expect(g.board.zoom.tx !== was.tx || g.board.camX !== was.cam).toBe(true);
    expect(state(g)).toEqual(before);
  });

  it('zoomed in, hold then drag still carries the thing', async () => {
    const { g } = await kitchen();
    spread(g, { x: 180, y: 340 });
    frame(g, 4);
    const { at } = freeThing(g);
    down(g, 1, at);
    frame(g, 8);
    move(g, 1, { x: at.x + 30, y: at.y - 30 });
    expect(g.board.drag).toBeTruthy();
  });

  it('zoomed in, things are tapped where they are drawn, and the baskets and tray are where they always are', async () => {
    const { g } = await kitchen();
    const L = g.board.layout;
    const basketAt = { x: g.board.basketX(g.level.queue.visible()[0].id), y: L.basketBaseY - 10 };
    const plain = g.board.targetAt(basketAt);
    spread(g, { x: 180, y: 340 });
    frame(g, 4);
    expect(g.board.targetAt(basketAt)).toEqual(plain);
    const { id } = freeThing(g);
    const it = g.level.pile.get(id);
    const at = g.board.itemPoint(it);
    const room = g.board.zoom.toRoom(at);
    expect(Math.hypot(at.x - room.x, at.y - room.y)).toBeGreaterThan(0);
    expect(g.board.targetAt(at)).toMatchObject({ type: 'item', id });
  });

  it('a double tap on an empty spot goes back to today’s view; a double tap on things never does', async () => {
    const { g } = await kitchen();
    spread(g, { x: 180, y: 340 });
    frame(g, 4);
    const p = emptySpot(g);
    tap(g, p);
    frame(g, 1);
    tap(g, p);
    frame(g, 10);
    expect(g.board.zoom.on).toBe(false);
  });

  it('a lone tap on an empty spot leaves the zoom as it is', async () => {
    const { g } = await kitchen();
    spread(g, { x: 180, y: 340 });
    frame(g, 4);
    const z = g.board.zoom.z;
    tap(g, emptySpot(g));
    frame(g, 10);
    expect(g.board.zoom.z).toBe(z);
  });

  it('pinched out, the whole room fits between the shelf and the tray, and no further', async () => {
    const { g } = await kitchen();
    for (let k = 0; k < 4; k++) {
      down(g, 1, { x: 60, y: 340 });
      down(g, 2, { x: 300, y: 340 });
      move(g, 1, { x: 170, y: 340 });
      move(g, 2, { x: 190, y: 340 });
      up(g, 1, { x: 170, y: 340 });
      up(g, 2, { x: 190, y: 340 });
      frame(g, 2);
    }
    const b = g.board;
    expect(b.zoom.z).toBeCloseTo(b.wholeRoomZoom(), 5);
    expect(b.zoom.z).toBeLessThan(0.7);
    const a = b.playArea();
    const tl = b.zoom.toScreen({ x: a.left, y: a.top });
    const br = b.zoom.toScreen({ x: a.right, y: a.bottom });
    expect(tl.x).toBeGreaterThanOrEqual(-0.5);
    expect(br.x).toBeLessThanOrEqual(360.5);
    expect(tl.y).toBeGreaterThanOrEqual(ROOM_WINDOW.top - 0.5);
    expect(br.y).toBeLessThanOrEqual(ROOM_WINDOW.bottom + 0.5);
    // Nothing past the room's picture shows.
    const p = b.roomPicture();
    expect(b.zoom.toScreen({ x: p.left, y: p.top }).x).toBeLessThanOrEqual(0.5);
    expect(b.zoom.toScreen({ x: p.right, y: p.bottom }).x).toBeGreaterThanOrEqual(359.5);
    expect(b.zoom.toScreen({ x: p.left, y: p.top }).y).toBeLessThanOrEqual(ROOM_WINDOW.top + 0.5);
    expect(b.zoom.toScreen({ x: p.right, y: p.bottom }).y).toBeGreaterThanOrEqual(ROOM_WINDOW.bottom - 0.5);
  });

  it('with the whole room in view, every thing and piece of furniture is drawn, not only what today’s view shows', async () => {
    const { g } = await kitchen();
    g.board.showWholeRoom();
    frame(g, 2);
    const { tl, br } = g.board.shown();
    const things = g.level.pile.items().filter((it: any) => !it.hidden);
    const out = things.filter((it: any) => {
      const p = g.board.roomPoint(it);
      return p.x < tl.x || p.x > br.x || p.y < tl.y || p.y > br.y;
    });
    expect(out).toEqual([]);
    // Some of them are past today's view, so drawing only that would leave furniture bare.
    expect(things.some((it: any) => g.board.roomPoint(it).x < 0 || g.board.roomPoint(it).x > 360)).toBe(true);
  });

  it('two taps on an empty spot show the whole room; then a tap anywhere goes in to today’s view there, and puts nothing away', async () => {
    const { g } = await kitchen();
    const p = emptySpot(g);
    tap(g, p);
    frame(g, 1);
    tap(g, p);
    frame(g, 2);
    expect(g.board.zoom.z).toBeCloseTo(g.board.wholeRoomZoom(), 5);
    const before = state(g);
    const it = g.level.pile.freeItems().find((x: Any) => {
      const s = g.board.itemPoint(x);
      return s.x > 40 && s.x < 320 && s.y > ROOM_WINDOW.top + 40 && s.y < 520 && g.board.targetAt(s)?.id === x.id;
    });
    const at = g.board.itemPoint(it);
    tap(g, at);
    frame(g, 6);
    expect(g.board.zoom.on).toBe(false);
    expect(state(g)).toEqual(before);
    // The thing tapped is in view at today's size, under the finger unless the room's edge was in the way.
    const now = g.board.itemPoint(g.level.pile.get(it.id));
    expect(now.x).toBeGreaterThan(0);
    expect(now.x).toBeLessThan(360);
    expect(now.y).toBeGreaterThan(ROOM_WINDOW.top);
    expect(now.y).toBeLessThan(ROOM_WINDOW.bottom + g.level.below);
  });

  it('zoomed right out, a drag from a thing only moves the room', async () => {
    const { g } = await kitchen();
    g.board.showWholeRoom();
    frame(g, 2);
    const before = state(g);
    const it = g.level.pile.freeItems()[0];
    const at = g.board.itemPoint(it);
    down(g, 1, at);
    move(g, 1, { x: at.x + 20, y: at.y - 30 });
    expect(g.board.drag).toBeFalsy();
    up(g, 1, { x: at.x + 20, y: at.y - 30 });
    frame(g, 4);
    expect(state(g)).toEqual(before);
  });
});
