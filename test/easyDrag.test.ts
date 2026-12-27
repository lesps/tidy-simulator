import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { outside } from '../src/core/outside';
import { TRAY_TOP } from '../src/render/Layout';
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

let now = 1;
afterEach(() => {
  outside.clock = () => 1;
  now = 1;
});
/** The finger's clock, moved on by hand. */
const runClock = () => (outside.clock = () => now);

/** A covered thing a finger lands on: the room under the finger says so. */
function coveredThing(g: Any): { id: number; at: P } {
  for (let y = ROOM_WINDOW.top + 30; y < 520; y += 4)
    for (let x = 30; x < 330; x += 4) {
      const t = g.board.targetAt({ x, y });
      if (t?.type === 'item' && !g.level.pile.isFree(t.id)) return { id: t.id, at: { x, y } };
    }
  throw new Error('no covered thing in view');
}

const state = (g: Any) => ({ pile: g.level.pile.size, tray: g.level.tray.contents().length });

describe('carrying a thing is easy', () => {
  it('a free thing lifts the moment it is touched', async () => {
    const { g } = await kitchen();
    const { id, at } = freeThing(g);
    down(g, 1, at);
    expect(g.board.pressedId).toBe(id);
  });

  it('a short press picks it up and then it follows the finger', async () => {
    const { g } = await kitchen();
    const { at } = freeThing(g);
    down(g, 1, at);
    frame(g, 4, 0.05);
    move(g, 1, { x: at.x + 9, y: at.y });
    expect(g.board.drag).toBeTruthy();
    move(g, 1, { x: at.x + 60, y: at.y - 80 });
    expect(g.board.drag.at).toEqual({ x: at.x + 60, y: at.y - 80 });
  });

  it('rides a little above the finger, so the finger never hides it', async () => {
    const { g } = await kitchen();
    const { at } = freeThing(g);
    down(g, 1, at);
    frame(g, 4, 0.05);
    move(g, 1, { x: at.x + 20, y: at.y });
    expect(g.board.drag.lift).toBeGreaterThanOrEqual(20);
  });

  it('a sloppy tap that slid a little still lifts the thing, and a tap again puts it away', async () => {
    const { g } = await kitchen();
    const { id, at } = freeThing(g);
    down(g, 1, at);
    move(g, 1, { x: at.x + 8, y: at.y + 4 });
    up(g, 1, { x: at.x + 8, y: at.y + 4 });
    frame(g, 1);
    expect(g.board.lifted).toBe(id);
    down(g, 1, at);
    move(g, 1, { x: at.x + 6, y: at.y + 4 });
    up(g, 1, { x: at.x + 6, y: at.y + 4 });
    frame(g, 8);
    expect(g.level.pile.get(id)).toBeUndefined();
  });

  it('carried and let go over the room, it goes back where it was, for free', async () => {
    const { g } = await kitchen();
    const before = state(g);
    const { id, at } = freeThing(g);
    down(g, 1, at);
    frame(g, 4, 0.05);
    move(g, 1, { x: at.x + 40, y: at.y });
    expect(g.board.drag).toBeTruthy();
    move(g, 1, { x: at.x + 80, y: at.y + 30 });
    up(g, 1, { x: at.x + 80, y: at.y + 30 });
    frame(g, 8);
    expect(state(g)).toEqual(before);
    expect(g.level.pile.get(id)).toBeTruthy();
  });

  it('a drag from a covered thing moves the room and gives the covered sign a call', async () => {
    const { g } = await kitchen();
    const before = state(g);
    const seen: number[] = [];
    g.onCovered = (id: number) => seen.push(id);
    const { id, at } = coveredThing(g);
    const was = { x: g.board.camX, y: g.board.camY };
    down(g, 1, at);
    for (let k = 1; k <= 5; k++) move(g, 1, { x: at.x - 12 * k, y: at.y - 6 * k });
    up(g, 1, { x: at.x - 60, y: at.y - 30 });
    expect(g.board.drag).toBeFalsy();
    expect(g.board.camX !== was.x || g.board.camY !== was.y).toBe(true);
    expect(seen).toEqual([id]);
    expect(state(g)).toEqual(before);
  });

  it('dropped anywhere over the shelf, it goes to the basket nearest the finger', async () => {
    const { g } = await kitchen();
    const before = state(g);
    const { id, at } = freeThing(g);
    down(g, 1, at);
    frame(g, 4, 0.05);
    move(g, 1, { x: at.x + 20, y: at.y - 40 });
    // Out at the shelf's left end, well away from any basket's own outline (the thing rides above the finger).
    const over = { x: 6, y: ROOM_WINDOW.top + 20 };
    move(g, 1, over);
    expect(g.board.dropTarget).not.toBeNull();
    up(g, 1, over);
    frame(g, 10);
    expect(g.level.pile.get(id)).toBeUndefined();
    expect(state(g).pile).toBe(before.pile - 1);
  });

  it('anywhere on the tray strip counts as the tray, and the tray lights up while the thing is over it', async () => {
    const { g } = await kitchen();
    const { id, at } = freeThing(g);
    down(g, 1, at);
    frame(g, 4, 0.05);
    move(g, 1, { x: at.x, y: at.y + 40 });
    const strip = { x: 340, y: TRAY_TOP + 30 };
    move(g, 1, strip);
    expect(g.board.dropTarget).toBe('tray');
    up(g, 1, strip);
    frame(g, 10);
    expect(g.level.pile.get(id)).toBeUndefined();
    expect(g.level.tray.contents().some((e: Any) => e.itemId === id)).toBe(true);
  });

  it('a flick that only passes over the tray puts the thing back, not away', async () => {
    const { g } = await kitchen();
    runClock();
    const before = state(g);
    const { at } = freeThing(g);
    down(g, 1, at);
    frame(g, 4, 0.05);
    now += 0.016;
    move(g, 1, { x: at.x, y: at.y + 40 });
    expect(g.board.drag).toBeTruthy();
    now += 0.016;
    const strip = { x: 200, y: TRAY_TOP + 30 };
    move(g, 1, strip);
    up(g, 1, strip);
    frame(g, 10);
    expect(state(g)).toEqual(before);
  });

  it('two fingers move and zoom the room even when they land on free things, and drop a lift just begun', async () => {
    const { g } = await kitchen();
    const before = state(g);
    const { at } = freeThing(g);
    down(g, 1, at);
    move(g, 1, { x: at.x + 9, y: at.y });
    down(g, 2, { x: at.x + 60, y: at.y });
    move(g, 1, { x: at.x - 40, y: at.y });
    move(g, 2, { x: at.x + 110, y: at.y });
    up(g, 1, { x: at.x - 40, y: at.y });
    up(g, 2, { x: at.x + 110, y: at.y });
    frame(g, 8);
    expect(g.board.zoom.on).toBe(true);
    expect(g.board.drag).toBeFalsy();
    expect(state(g)).toEqual(before);
  });
});
