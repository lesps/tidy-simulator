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

async function kitchen(): Promise<Any> {
  const { CATALOG } = await import('../src/data/catalog');
  const { MemoryStore } = await import('../src/meta/Store');
  const { AssetLoader } = await import('../src/render/AssetLoader');
  const { App } = await import('../src/ui/App');
  const app = new App({ getContext: () => ctx } as unknown as HTMLCanvasElement, new AssetLoader('/', CATALOG), CATALOG, new MemoryStore()) as unknown as Any;
  app.startRun();
  for (let i = 0; i < 200 && !app.screen?.level; i++) await settle();
  frame(app.screen, 30);
  return app.screen;
}

function frame(g: Any, n = 1): void {
  for (let i = 0; i < n; i++) {
    clock += 0.1;
    g.update(clock);
    g.draw(ctx);
  }
}

/** As the App hands them on: each point with its finger, the first finger of a touch marked primary. */
const down = (g: Any, id: number, p: P, primary = false) => g.pointerDown({ ...p, id, primary });
const move = (g: Any, id: number, p: P) => g.pointerMove({ ...p, id });
const up = (g: Any, id: number, p: P) => g.pointerUp({ ...p, id });
/** The browser took the finger away (an edge swipe, a notification, a third finger). */
const cancel = (g: Any, id: number) => g.pointerMove({ x: -1e4, y: -1e4, id });

/** A free thing in view, one a basket wants first, so a tap on it never fills the tray and ends the stop. */
function freeThing(g: Any): { id: number; at: P } {
  const thing = thingInView(g);
  if (!thing) throw new Error('no free thing in view');
  return thing;
}

/** Random swipes can leave the view over bare floor, which a room may have: then it goes back to the middle of the room. */
function backToThings(g: Any): void {
  if (thingInView(g)) return;
  g.board.camX = g.board.maxCam / 2;
  g.board.camY = 46;
}

function thingInView(g: Any): { id: number; at: P } | null {
  const free = g.level.pile.freeItems();
  const wanted = (it: Any) => g.level.queue.wants(it.kind, it.count ?? 1);
  for (const it of [...free.filter(wanted), ...free.filter((it: Any) => !wanted(it))]) {
    const at = g.board.itemPoint(it);
    if (at.x < 60 || at.x > 300 || at.y < ROOM_WINDOW.top + 40 || at.y > 500) continue;
    const t = g.board.targetAt(at);
    if (t?.type === 'item' && t.id === it.id) return { id: it.id, at };
  }
  return null;
}

/** A fresh tap and a tap again sort a thing, a hold and drag carries one, and a pinch zooms: each starting from no finger down. */
function stillWorks(g: Any, nextId: () => number): void {
  g.board.zoom.reset();
  backToThings(g);
  const { id, at } = freeThing(g);
  const a = nextId();
  down(g, a, at, true);
  up(g, a, at);
  frame(g, 1);
  const a2 = nextId();
  down(g, a2, at, true);
  up(g, a2, at);
  frame(g, 8);
  expect(g.level.pile.get(id), 'a tap and a tap again sorts').toBeUndefined();
  backToThings(g);
  const t2 = freeThing(g);
  const b = nextId();
  down(g, b, t2.at, true);
  frame(g, 8);
  move(g, b, { x: t2.at.x + 20, y: t2.at.y - 40 });
  expect(g.board.drag, 'a hold and drag carries').toBeTruthy();
  up(g, b, { x: t2.at.x + 20, y: t2.at.y - 40 });
  frame(g, 6);
  const c = nextId();
  const d = nextId();
  down(g, c, { x: 160, y: 340 }, true);
  down(g, d, { x: 200, y: 340 });
  move(g, c, { x: 100, y: 340 });
  move(g, d, { x: 260, y: 340 });
  up(g, c, { x: 100, y: 340 });
  up(g, d, { x: 260, y: 340 });
  expect(g.board.zoom.on, 'a pinch zooms').toBe(true);
  g.board.zoom.reset();
}

describe('drag and zoom never stop answering', () => {
  it('after the browser takes a finger away, the next tap still sorts', async () => {
    const g = await kitchen();
    const { id, at } = freeThing(g);
    down(g, 1, { x: 180, y: 300 }, true);
    cancel(g, 1);
    down(g, 2, at, true);
    up(g, 2, at);
    frame(g, 1);
    down(g, 3, at, true);
    up(g, 3, at);
    frame(g, 8);
    expect(g.level.pile.get(id)).toBeUndefined();
  });

  it('a touch taken away during the press, while carrying or while something floats leaves nothing lost and the next touches work', async () => {
    const g = await kitchen();
    const size = g.level.pile.size;
    const a = freeThing(g);
    // During the press.
    down(g, 1, a.at, true);
    frame(g, 1);
    cancel(g, 1);
    frame(g, 6);
    expect(g.board.lift.id).toBeNull();
    // While carrying: it goes back to its spot.
    down(g, 2, a.at, true);
    frame(g, 4);
    move(g, 2, { x: a.at.x + 30, y: a.at.y - 40 });
    expect(g.board.drag).toBeTruthy();
    cancel(g, 2);
    frame(g, 6);
    expect(g.board.drag).toBeFalsy();
    expect(g.level.pile.get(a.id)).toBeTruthy();
    g.confirms = true;
    // While it floats (with Second look), a touch elsewhere that is taken away.
    down(g, 3, a.at, true);
    up(g, 3, a.at);
    frame(g, 1);
    expect(g.board.lifted).toBe(a.id);
    down(g, 4, { x: 60, y: 300 }, true);
    cancel(g, 4);
    frame(g, 4);
    expect(g.level.pile.size).toBe(size);
    expect(g.level.tray.size).toBe(0);
    let n = 10;
    stillWorks(g, () => n++);
  });

  it('after a pinch where one finger was taken away, the next drag and pinch still work', async () => {
    const g = await kitchen();
    down(g, 1, { x: 160, y: 340 }, true);
    down(g, 2, { x: 200, y: 340 });
    move(g, 1, { x: 120, y: 340 });
    cancel(g, 2);
    up(g, 1, { x: 120, y: 340 });
    let n = 10;
    stillWorks(g, () => n++);
  });

  it('after a finger whose lift never arrived, the next touch starts afresh', async () => {
    const g = await kitchen();
    down(g, 1, { x: 180, y: 300 }, true);
    let n = 10;
    stillWorks(g, () => n++);
  });

  it('after the app was put away mid-gesture, everything works when it comes back', async () => {
    const g = await kitchen();
    down(g, 1, { x: 160, y: 340 }, true);
    down(g, 2, { x: 200, y: 340 });
    g.resetGestures?.();
    let n = 10;
    stillWorks(g, () => n++);
  });

  it('survives long random runs of touches, cancels, lost lifts and up to five fingers', async () => {
    const g = await kitchen();
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    let next = 100;
    for (let round = 0; round < 12; round++) {
      const live = new Map<number, P>();
      for (let step = 0; step < 120; step++) {
        const r = rnd();
        const at = { x: 10 + rnd() * 340, y: 40 + rnd() * 640 };
        if ((r < 0.3 && live.size < 5) || live.size === 0) {
          const id = next++;
          down(g, id, at, live.size === 0);
          live.set(id, at);
        } else {
          const ids = [...live.keys()];
          const id = ids[Math.floor(rnd() * ids.length)]!;
          if (r < 0.65) move(g, id, at);
          else if (r < 0.85) (up(g, id, at), live.delete(id));
          else if (r < 0.93) (cancel(g, id), live.delete(id));
          else live.delete(id); // its lift never arrives
        }
        if (rnd() < 0.2) frame(g, 1 + Math.floor(rnd() * 6));
      }
      // Stop before the random taps could end the stop: a tap below then might fill the tray and lose it.
      if (g.level.pile.freeItems().length < 30 || g.end || g.lost || g.level.tray.size >= g.level.tray.capacity - 1) break;
      stillWorks(g, () => next++);
    }
  });
});
