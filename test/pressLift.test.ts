import { beforeAll, describe, expect, it } from 'vitest';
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
async function kitchen(charms: string[] = []): Promise<{ app: Any; g: Any }> {
  const { CATALOG } = await import('../src/data/catalog');
  const { MemoryStore } = await import('../src/meta/Store');
  const { AssetLoader } = await import('../src/render/AssetLoader');
  const { App } = await import('../src/ui/App');
  const app = new App({ getContext: () => ctx } as unknown as HTMLCanvasElement, new AssetLoader('/', CATALOG), CATALOG, new MemoryStore()) as unknown as Any;
  app.meta.data.equipped = charms;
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

/** Holds the finger still for this long (seconds, in frames of 0.05). */
function hold(g: Any, seconds: number): void {
  frame(g, Math.round(seconds / 0.05), 0.05);
}

describe('a short press lifts a free thing; moving first moves the room', () => {
  it('a still press of LIFT_PRESS lifts the thing and it follows the finger', async () => {
    const { LIFT_PRESS } = await import('../src/ui/GameScreen');
    expect(LIFT_PRESS).toBeGreaterThanOrEqual(0.1);
    expect(LIFT_PRESS).toBeLessThanOrEqual(0.3);
    const { g } = await kitchen();
    const { id, at } = freeThing(g);
    down(g, 1, at);
    frame(g, 1, 0.05);
    expect(g.board.drag).toBeFalsy();
    hold(g, LIFT_PRESS + 0.05);
    expect(g.board.drag).toBeTruthy();
    expect(g.board.lift.id).toBe(id);
    expect(g.board.lift.held).toBe(true);
    move(g, 1, { x: at.x + 60, y: at.y - 80 });
    expect(g.board.drag.at).toEqual({ x: at.x + 60, y: at.y - 80 });
  });

  it('moving before the lift moves the room, even from a free thing, and nothing lifts later', async () => {
    const { g } = await kitchen();
    const before = state(g);
    const { at } = freeThing(g);
    const was = { x: g.board.camX, y: g.board.camY };
    down(g, 1, at);
    for (let k = 1; k <= 5; k++) move(g, 1, { x: at.x - 12 * k, y: at.y - 6 * k });
    hold(g, 0.5);
    expect(g.board.drag).toBeFalsy();
    up(g, 1, { x: at.x - 60, y: at.y - 30 });
    frame(g, 8);
    expect(g.board.camX !== was.x || g.board.camY !== was.y).toBe(true);
    expect(state(g)).toEqual(before);
  });

  it('a little jitter during the press still lifts', async () => {
    const { g } = await kitchen();
    const { at } = freeThing(g);
    down(g, 1, at);
    move(g, 1, { x: at.x + 3, y: at.y + 2 });
    hold(g, 0.3);
    expect(g.board.drag).toBeTruthy();
  });

  it('lifted and let go where it was, it was a slow tap: off it goes', async () => {
    const { LIFT_PRESS } = await import('../src/ui/GameScreen');
    const { g } = await kitchen();
    const before = state(g);
    const { id, at } = freeThing(g);
    down(g, 1, at);
    hold(g, LIFT_PRESS + 0.05);
    up(g, 1, at);
    frame(g, 10);
    expect(g.board.lifted).toBeNull();
    expect(g.level.pile.get(id)).toBeUndefined();
    expect(state(g).pile).toBe(before.pile - 1);
  });

  it('held until its name shows, then let go in place, it was only looked at: it goes back', async () => {
    const { g } = await kitchen();
    const before = state(g);
    const { at } = freeThing(g);
    down(g, 1, at);
    hold(g, 0.7);
    expect(g.label?.text).toBeTruthy();
    up(g, 1, at);
    frame(g, 4);
    expect(g.board.lifted).toBeNull();
    expect(g.board.lift.id).toBeNull();
    expect(state(g)).toEqual(before);
  });

  it('a slow tap just under the shelf is a tap too, not a drop on the basket above', async () => {
    const { g } = await kitchen();
    const { at, id } = freeThing(g);
    const it = g.level.pile.get(id);
    // Scrolled so that it lies right under the shelf.
    g.board.camY += at.y - (ROOM_WINDOW.top + 14);
    frame(g, 1, 0.02);
    const now = g.board.itemPoint(it);
    const want = g.level.clone();
    want.tap(id);
    down(g, 1, now);
    hold(g, 0.25);
    up(g, 1, now);
    frame(g, 10);
    expect(g.level.tray.contents().map((e: Any) => e.itemId)).toEqual(want.tray.contents().map((e: Any) => e.itemId));
  });

  it('lifted, carried about and let go over the room, it goes back down; its name never shows once it has moved', async () => {
    const { g } = await kitchen();
    const before = state(g);
    const { at } = freeThing(g);
    down(g, 1, at);
    hold(g, 0.2);
    for (let k = 1; k <= 6; k++) move(g, 1, { x: at.x + 10 * k, y: at.y + 5 * k });
    hold(g, 0.6);
    expect(g.label).toBeFalsy();
    up(g, 1, { x: at.x + 60, y: at.y + 30 });
    frame(g, 6);
    expect(g.board.lifted).toBeNull();
    expect(g.board.lift.id).toBeNull();
    expect(state(g)).toEqual(before);
  });

  it('lifted, then carried to the tray, it goes in the tray', async () => {
    const { g } = await kitchen();
    const { id, at } = freeThing(g);
    down(g, 1, at);
    hold(g, 0.3);
    move(g, 1, { x: at.x, y: at.y + 40 });
    const strip = { x: 340, y: TRAY_TOP + 30 };
    move(g, 1, strip);
    up(g, 1, strip);
    frame(g, 10);
    expect(g.level.tray.contents().some((e: Any) => e.itemId === id)).toBe(true);
  });

  it('a covered thing never lifts, however long it is held', async () => {
    const { g } = await kitchen();
    const { at } = coveredThing(g);
    down(g, 1, at);
    hold(g, 1);
    expect(g.board.drag).toBeFalsy();
    up(g, 1, at);
  });

  it('a second finger during the press makes a pinch and nothing lifts', async () => {
    const { g } = await kitchen();
    const before = state(g);
    const { at } = freeThing(g);
    down(g, 1, at);
    frame(g, 1, 0.05);
    down(g, 2, { x: at.x + 60, y: at.y });
    hold(g, 0.4);
    expect(g.board.drag).toBeFalsy();
    move(g, 1, { x: at.x - 40, y: at.y });
    move(g, 2, { x: at.x + 110, y: at.y });
    up(g, 1, { x: at.x - 40, y: at.y });
    up(g, 2, { x: at.x + 110, y: at.y });
    frame(g, 8);
    expect(g.board.zoom.on).toBe(true);
    expect(state(g)).toEqual(before);
  });

  it('a press the browser cancels never lifts afterwards', async () => {
    const { g } = await kitchen();
    const before = state(g);
    const { at } = freeThing(g);
    down(g, 1, at);
    frame(g, 1, 0.05);
    g.pointerMove({ x: -1e4, y: -1e4, id: 1 });
    hold(g, 0.5);
    expect(g.board.drag).toBeFalsy();
    expect(state(g)).toEqual(before);
  });
});

describe('one tap sends a thing', () => {
  const tap = (g: Any, at: P) => {
    down(g, 1, at);
    frame(g, 1, 0.05);
    up(g, 1, at);
    frame(g, 1, 0.05);
  };

  it('to its basket if one on show wants it, or to the tray', async () => {
    const { g } = await kitchen();
    for (let i = 0; i < 3; i++) {
      const before = state(g);
      const { id, at } = freeThing(g);
      const want = g.level.clone();
      want.tap(id);
      tap(g, at);
      expect(g.board.lifted).toBeNull();
      expect(g.level.pile.get(id)).toBeUndefined();
      expect(state(g).pile).toBe(before.pile - 1);
      expect(g.level.tray.contents()).toEqual(want.tray.contents());
      frame(g, 10);
    }
  });

  it('with a quick hop off its spot first, and none with movement off', async () => {
    const { HOP, LIFT } = await import('../src/render/Lift');
    const { g } = await kitchen();
    const { id, at } = freeThing(g);
    const size = g.board.itemSize(g.level.pile.get(id)) * g.board.zoom.z;
    down(g, 1, at);
    up(g, 1, at);
    const f = g.board.animator.all()[0];
    const top = f.position(clock + HOP);
    expect(top.p.x).toBeCloseTo(at.x, 3);
    expect(at.y - top.p.y).toBeCloseTo(LIFT.up, 3);
    expect(top.size).toBeCloseTo(size * LIFT.size, 3);
    expect(f.duration).toBeLessThan(0.45);
    const end = f.position(clock + f.duration);
    expect(end.p.x).toBeCloseTo(f.to().x, 6);
    expect(end.p.y).toBeCloseTo(f.to().y, 6);
    frame(g, 10);
    g.board.still = true;
    const next = freeThing(g);
    down(g, 1, next.at);
    up(g, 1, next.at);
    expect(g.board.animator.all()[0].hop).toBe(0);
  });

  it('a double tap sends exactly the thing tapped, never what lies under it, and a moment later that goes too', async () => {
    const { g } = await kitchen();
    const before = state(g);
    // A free thing lying on another: the one under it must stay.
    let pick: { id: number; at: P; under: number } | null = null;
    for (const it of g.level.pile.freeItems()) {
      const under = g.level.pile.items().find((o: Any) => o.id !== it.id && g.level.pile.blockersOf(o.id).some((b: Any) => b.id === it.id));
      if (!under) continue;
      const at = g.board.itemPoint(it);
      const t = g.board.targetAt(at);
      if (at.y > ROOM_WINDOW.top + 30 && at.y < 520 && at.x > 20 && at.x < 340 && t?.type === 'item' && t.id === it.id) {
        pick = { id: it.id, at, under: under.id };
        break;
      }
    }
    expect(pick).not.toBeNull();
    down(g, 1, pick!.at);
    up(g, 1, pick!.at);
    frame(g, 1, 0.02);
    // The same tap twice.
    down(g, 1, pick!.at);
    up(g, 1, pick!.at);
    frame(g, 1, 0.02);
    expect(g.level.pile.get(pick!.id)).toBeUndefined();
    expect(state(g).pile).toBe(before.pile - 1);
    frame(g, 12);
    const next = g.board.targetAt(pick!.at);
    if (next?.type === 'item' && g.level.pile.isFree(next.id)) {
      tap(g, pick!.at);
      expect(g.level.pile.get(next.id)).toBeUndefined();
    }
  });

  it('a covered thing still says what lies on it', async () => {
    const { g } = await kitchen();
    const before = state(g);
    tap(g, coveredThing(g).at);
    frame(g, 4);
    expect(state(g)).toEqual(before);
  });
});

describe('with Second look, a tap floats a thing until it is confirmed', () => {
  const tap = (g: Any, at: P) => {
    down(g, 1, at);
    frame(g, 1, 0.05);
    up(g, 1, at);
    frame(g, 1, 0.05);
  };

  it('a tap floats the thing and sorts nothing', async () => {
    const { g } = await kitchen(['second_look']);
    const before = state(g);
    const { id, at } = freeThing(g);
    tap(g, at);
    expect(g.board.lifted).toBe(id);
    hold(g, 2);
    expect(g.board.lifted).toBe(id);
    expect(state(g)).toEqual(before);
  });

  it('tapping it again sends it', async () => {
    const { g } = await kitchen(['second_look']);
    const before = state(g);
    const { id, at } = freeThing(g);
    tap(g, at);
    tap(g, g.board.floatPoint());
    frame(g, 10);
    expect(g.level.pile.get(id)).toBeUndefined();
    expect(g.board.lifted).toBeNull();
    expect(state(g).pile).toBe(before.pile - 1);
  });

  it('tapping the room elsewhere puts it back for free', async () => {
    const { g } = await kitchen(['second_look']);
    const before = state(g);
    const { at } = freeThing(g);
    tap(g, at);
    let empty: P | null = null;
    for (let y = ROOM_WINDOW.top + 30; y < TRAY_TOP - 30 && !empty; y += 6) for (let x = 20; x < 340 && !empty; x += 6) if (!g.board.targetAt({ x, y }) && !g.board.onFloat({ x, y })) empty = { x, y };
    tap(g, empty!);
    frame(g, 5);
    expect(g.board.lifted).toBeNull();
    expect(state(g)).toEqual(before);
  });

  it('tapping another free thing floats that one instead', async () => {
    const { g } = await kitchen(['second_look']);
    const before = state(g);
    const { id, at } = freeThing(g);
    tap(g, at);
    let other: { id: number; at: P } | null = null;
    for (const it of g.level.pile.freeItems()) {
      if (it.id === id) continue;
      const p = g.board.itemPoint(it);
      const t = g.board.targetAt(p);
      if (Math.hypot(p.x - at.x, p.y - at.y) < 70) continue;
      if (p.y > ROOM_WINDOW.top + 30 && p.y < 520 && p.x > 20 && p.x < 340 && t?.type === 'item' && t.id === it.id) {
        other = { id: it.id, at: p };
        break;
      }
    }
    tap(g, other!.at);
    expect(g.board.lifted).toBe(other!.id);
    expect(state(g)).toEqual(before);
  });

  it('two fingers move and zoom the room while it floats, and it still floats after', async () => {
    const { g } = await kitchen(['second_look']);
    const { id, at } = freeThing(g);
    tap(g, at);
    const c = g.board.floatPoint();
    const l = { x: c.x - 30, y: c.y + 50 };
    const r = { x: c.x + 30, y: c.y + 50 };
    down(g, 1, l);
    down(g, 2, r);
    move(g, 1, { x: l.x - 15, y: l.y });
    move(g, 2, { x: r.x + 15, y: r.y });
    up(g, 1, { x: l.x - 15, y: l.y });
    up(g, 2, { x: r.x + 15, y: r.y });
    frame(g, 4);
    expect(g.board.zoom.on).toBe(true);
    expect(g.board.lifted).toBe(id);
  });

  it('a floating or carried thing is still in the room after the game is closed and opened again', async () => {
    const { CATALOG } = await import('../src/data/catalog');
    const { MemoryStore } = await import('../src/meta/Store');
    const { AssetLoader } = await import('../src/render/AssetLoader');
    const { App } = await import('../src/ui/App');
    const { app, g } = await kitchen(['second_look']);
    const a = freeThing(g);
    tap(g, a.at);
    expect(g.board.lifted).toBe(a.id);
    let b: { id: number; at: P } | null = null;
    for (const it of g.level.pile.freeItems()) {
      if (it.id === a.id) continue;
      const p = g.board.itemPoint(it);
      const t = g.board.targetAt(p);
      if (p.y > ROOM_WINDOW.top + 30 && p.y < 520 && p.x > 20 && p.x < 340 && t?.type === 'item' && t.id === it.id && !g.board.onFloat(p)) {
        b = { id: it.id, at: p };
        break;
      }
    }
    down(g, 1, b!.at);
    hold(g, 0.3);
    move(g, 1, { x: b!.at.x + 30, y: b!.at.y - 50 });
    expect(g.board.drag).toBeTruthy();
    g.persist();
    const raw = app.store.load('run');
    const store = new MemoryStore();
    store.save('run', raw);
    for (const k of ['meta', 'settings']) if (app.store.load(k)) store.save(k, app.store.load(k));
    const again = new App({ getContext: () => ctx } as unknown as HTMLCanvasElement, new AssetLoader('/', CATALOG), CATALOG, store) as unknown as Any;
    again.enter({ x: 0, y: 0 });
    for (let i = 0; i < 200 && !again.screen?.level; i++) await settle();
    const h = again.screen;
    expect(h.level.pile.get(a.id)).toBeTruthy();
    expect(h.level.pile.get(b!.id)).toBeTruthy();
    expect(h.level.pile.size).toBe(g.level.pile.size);
    expect(h.board.lifted).toBeNull();
  });

  it('a slow tap floats it too, and one held until its name shows stays up', async () => {
    for (const seconds of [0.2, 0.7]) {
      const { g } = await kitchen(['second_look']);
      const before = state(g);
      const { id, at } = freeThing(g);
      down(g, 1, at);
      hold(g, seconds);
      up(g, 1, at);
      frame(g, 4);
      expect(g.board.lifted).toBe(id);
      expect(g.board.lift.held).toBe(false);
      expect(state(g)).toEqual(before);
    }
  });

  it('tap-tap sends exactly the thing tapped, never what lies under it, even tapped again while still rising', async () => {
    const { g } = await kitchen(['second_look']);
    const before = state(g);
    // A free thing lying on another: the one under it must stay.
    let pick: { id: number; at: P; under: number } | null = null;
    for (const it of g.level.pile.freeItems()) {
      const under = g.level.pile.items().find((o: Any) => o.id !== it.id && g.level.pile.blockersOf(o.id).some((b: Any) => b.id === it.id));
      if (!under) continue;
      const at = g.board.itemPoint(it);
      const t = g.board.targetAt(at);
      if (at.y > ROOM_WINDOW.top + 30 && at.y < 520 && at.x > 20 && at.x < 340 && t?.type === 'item' && t.id === it.id) {
        pick = { id: it.id, at, under: under.id };
        break;
      }
    }
    expect(pick).not.toBeNull();
    down(g, 1, pick!.at);
    up(g, 1, pick!.at);
    frame(g, 1, 0.02);
    // Still rising: the second tap on its spot sends it.
    down(g, 1, pick!.at);
    up(g, 1, pick!.at);
    frame(g, 12);
    expect(g.level.pile.get(pick!.id)).toBeUndefined();
    expect(g.level.pile.get(pick!.under)).toBeTruthy();
    expect(state(g).pile).toBe(before.pile - 1);
    expect(g.board.lifted).toBeNull();
  });

  it('a pan that starts on a free thing never lifts it, however long the finger rests after', async () => {
    const { g } = await kitchen(['second_look']);
    const before = state(g);
    const { at } = freeThing(g);
    down(g, 1, at);
    frame(g, 1, 0.05);
    move(g, 1, { x: at.x + 11, y: at.y + 2 });
    hold(g, 1);
    move(g, 1, { x: at.x + 40, y: at.y + 10 });
    hold(g, 1);
    expect(g.board.drag).toBeFalsy();
    expect(g.board.lift.id).toBeNull();
    up(g, 1, { x: at.x + 40, y: at.y + 10 });
    frame(g, 6);
    expect(g.board.lifted).toBeNull();
    expect(state(g)).toEqual(before);
  });

  it('a touch that only stops a gliding room neither lifts nor taps', async () => {
    const { g } = await kitchen(['second_look']);
    const before = state(g);
    const { at } = freeThing(g);
    g.board.fling(900, 0);
    down(g, 1, at);
    hold(g, 0.4);
    up(g, 1, at);
    frame(g, 4);
    expect(g.board.lift.id).toBeNull();
    expect(g.board.lifted).toBeNull();
    expect(state(g)).toEqual(before);
  });

  it('once its spot is moved off screen, a floating thing lands', async () => {
    const { g } = await kitchen(['second_look']);
    const { at } = freeThing(g);
    tap(g, at);
    g.board.camX = g.board.camX + 2000;
    frame(g, 2);
    expect(g.board.lift.id).toBeNull();
    expect(g.board.lifted).toBeNull();
  });

  it('movement None: a floating thing is simply up, with no bob', async () => {
    const { g } = await kitchen(['second_look']);
    g.board.still = true;
    const { at } = freeThing(g);
    tap(g, at);
    const a = g.board.floatPoint();
    hold(g, 0.9);
    const b = g.board.floatPoint();
    expect(a).toEqual(b);
    expect(at.y - a.y).toBeCloseTo(24, 0);
  });
});

