import { beforeAll, describe, expect, it } from 'vitest';
import { CoverSign, SIGN } from '../src/render/CoverSign';
import { distances, GLOW, glowLayers, glowWidth, HINT_EDGE, type Layer, ON_IT, underlay } from '../src/render/Glow';
import { ROOM_WINDOW } from '../src/render/Layout';

/** Counts what a frame costs: pictures drawn, and canvases made for baking. */
const spent = { images: 0, canvases: 0 };
const alphas: number[] = [];
const ctx: Record<string | symbol, unknown> = new Proxy(
  {},
  {
    get(t: Record<string | symbol, unknown>, k) {
      if (k in t) return t[k];
      if (k === 'measureText') return (s: string) => ({ width: String(s).length * 7 });
      if (k === 'getImageData') return (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) });
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (k === 'drawImage') return () => (spent.images++, alphas.push(Number(t.globalAlpha ?? 1)));
      return () => {};
    },
    set: (t, k, v) => ((t[k] = v), true),
  },
);

beforeAll(() => {
  const el = () => (spent.canvases++, { style: {}, width: 0, height: 0, getContext: () => ctx, click() {}, remove() {}, addEventListener() {} });
  Object.assign(globalThis, {
    document: { createElement: el, addEventListener() {}, visibilityState: 'visible', body: { append() {} } },
    matchMedia: () => ({ matches: false }),
    location: { search: '' },
  });
  (globalThis as Record<string, unknown>).window ??= {};
});

type Any = Record<string, any>;
let clock = 1;
async function kitchen(): Promise<Any> {
  const { CATALOG } = await import('../src/data/catalog');
  const { MemoryStore } = await import('../src/meta/Store');
  const { AssetLoader } = await import('../src/render/AssetLoader');
  const { App } = await import('../src/ui/App');
  const app = new App({ getContext: () => ctx } as unknown as HTMLCanvasElement, new AssetLoader('/', CATALOG), CATALOG, new MemoryStore()) as unknown as Any;
  app.startRun();
  for (let i = 0; i < 200 && !app.screen?.level; i++) await new Promise((r) => setTimeout(r, 60));
  frame(app.screen, 30);
  return app.screen;
}
function frame(g: Any, n = 1, step = 0.1): void {
  for (let i = 0; i < n; i++) {
    clock += step;
    g.update(clock);
    g.draw(ctx);
  }
}
/** A covered thing in reach of a finger, and where a tap lands on it. A calm room may have none where it opens: then the view moves along to one. */
function covered(g: Any): { id: number; at: { x: number; y: number }; on: number[] } {
  const { camX, camY } = g.board;
  for (const [x, y] of [[camX, camY], ...[0, 0.5, 1].flatMap((fy) => [0, 0.25, 0.5, 0.75, 1].map((fx) => [fx * g.board.maxCam, fy * g.board.maxCamY]))]) {
    g.board.camX = x;
    g.board.camY = y;
    const hit = coveredHere(g);
    if (hit) return hit;
  }
  throw new Error('nothing covered in reach');
}
function coveredHere(g: Any): { id: number; at: { x: number; y: number }; on: number[] } | null {
  for (const it of g.level.pile.items()) {
    if (it.hidden || g.level.pile.isFree(it.id)) continue;
    const at = g.board.itemPoint(it);
    if (at.x < 20 || at.x > 340 || at.y < ROOM_WINDOW.top + 20 || at.y > ROOM_WINDOW.bottom - 20) continue;
    const t = g.board.targetAt(at);
    if (t?.type === 'item' && t.id === it.id) return { id: it.id, at, on: g.level.pile.blockersOf(it.id).map((b: Any) => b.id) };
  }
  return null;
}

describe('the glow round free things', () => {
  it('is measured from the picture: 0 on it, then the true distance to it', () => {
    const w = 9;
    const solid = new Uint8Array(w * w);
    solid[4 * w + 4] = 255;
    const d = distances(solid, w, w);
    expect(d[4 * w + 4]).toBe(0);
    expect(d[4 * w + 7]).toBeCloseTo(3, 5);
    expect(d[1 * w + 0]).toBeCloseTo(5, 5);
  });

  it('is even and soft: it only ever fades going out, and is gone a few points from the thing', () => {
    const w = 60;
    const solid = new Uint8Array(w * 3);
    for (let y = 0; y < 3; y++) for (let x = 0; x < 10; x++) solid[y * w + x] = 255;
    const px = underlay(distances(solid, w, 3), 3, glowLayers());
    const a = Array.from({ length: 50 }, (_, i) => px[(w + 10 + i) * 4 + 3]!);
    for (let i = 1; i < a.length; i++) expect(a[i]).toBeLessThanOrEqual(a[i - 1]!);
    expect(a[2]).toBeGreaterThan(130);
    expect(a[Math.ceil(glowWidth(glowLayers()) * 3)] ?? 0).toBeLessThan(6);
  });

  it('has one number for its strength', () => {
    expect(GLOW).toBe(1);
    const [slight, more] = [glowLayers(1), glowLayers(1.6)];
    more.forEach((l, i) => {
      expect(l.grow).toBeGreaterThan(slight[i]!.grow);
      expect(l.blur).toBeGreaterThan(slight[i]!.blur);
      expect(l.alpha).toBeGreaterThan(slight[i]!.alpha);
      expect(l.alpha).toBeLessThanOrEqual(1);
    });
  });

  it("can't be taken for what lies on a thing, or for the hint: those have hard edges, and colours of their own", () => {
    const soft = Math.min(...glowLayers().map((l) => l.blur));
    const ring = (ls: readonly Layer[]) => ls.filter((l) => l.blur < soft / 3).sort((x, y) => Math.max(...y.rgb) - Math.min(...y.rgb) - Math.max(...x.rgb) + Math.min(...x.rgb))[0]!;
    const far = (a: readonly number[], b: readonly number[]) => Math.hypot(...a.map((v, i) => v - b[i]!));
    expect(far(ring(ON_IT).rgb, glowLayers()[0]!.rgb)).toBeGreaterThan(60);
    expect(far(ring(ON_IT).rgb, ring(HINT_EDGE).rgb)).toBeGreaterThan(100);
    // The hint is the broadest of the three.
    expect(ring(HINT_EDGE).grow).toBeGreaterThan(ring(ON_IT).grow * 1.8);
    expect(glowWidth(HINT_EDGE)).toBeGreaterThan(glowWidth(glowLayers()) * 1.5);
  });
});

describe('covered things', () => {
  it('fade: paler and greyer for every colour, dark or light, but still their own colour', async () => {
    const { shadeCovered } = await import('../src/render/AssetLoader');
    const spread = (c: number[]) => Math.max(...c) - Math.min(...c);
    for (const c of [[220, 60, 50], [70, 140, 220], [240, 200, 90], [120, 90, 60], [60, 66, 92]]) {
      const s = shadeCovered(c[0]!, c[1]!, c[2]!);
      expect(spread(s) / spread(c)).toBeLessThan(0.55);
      expect(s.indexOf(Math.max(...s))).toBe(c.indexOf(Math.max(...c)));
      expect(Math.hypot(...s.map((v, i) => v - c[i]!))).toBeGreaterThan(25);
    }
  });
});

describe("the sign for what's on a covered thing", () => {
  const on = [7, 8];
  it('comes up under a resting finger, not under a flick', () => {
    const s = new CoverSign();
    s.press(3, on, 10);
    expect(s.edge(7, 10 + SIGN.wait / 2)).toBe(0);
    expect(s.edge(7, 10.3)).toBe(1);
    expect(s.edge(9, 10.3)).toBe(0);
    s.press(3, on, 20);
    s.drag(20 + SIGN.wait / 2);
    for (const t of [20.1, 20.3, 21]) expect(s.edge(7, t)).toBe(0);
  });

  it('stays a moment as the room starts to move, then goes', () => {
    const s = new CoverSign();
    s.press(3, on, 10);
    s.drag(10.2);
    expect(s.edge(7, 10.3)).toBe(1);
    expect(s.edge(7, 10.2 + SIGN.dragHold + SIGN.fade + 0.01)).toBe(0);
  });

  it('after a tap it holds, the things on top hop once, and then it goes by itself', () => {
    const s = new CoverSign();
    s.press(3, on, 10);
    s.tap(3, on, 10.05);
    expect(s.edge(8, 10.1)).toBe(1);
    expect(s.hop(8, 10.05 + SIGN.hop / 2)).toBeCloseTo(1, 1);
    expect(s.hop(8, 10.05 + SIGN.hop + 0.01)).toBe(0);
    expect(s.hop(3, 10.2)).toBe(0);
    expect(s.shiver(3, 10.1)).not.toBe(0);
    expect(s.edge(8, 10.05 + SIGN.tapHold)).toBe(1);
    expect(s.edge(8, 10.05 + SIGN.tapHold + SIGN.fade + 0.01)).toBe(0);
  });

  it('a finger that lifts without tapping, or is taken away, leaves nothing behind', () => {
    const s = new CoverSign();
    s.press(3, on, 10);
    s.release(10.5);
    expect(s.edge(7, 10.5 + SIGN.fade + 0.01)).toBe(0);
    s.press(3, on, 20);
    s.clear();
    expect(s.edge(7, 20.5)).toBe(0);
  });
});

describe('in the room', () => {
  it('a frame draws each thing once and bakes nothing new, whatever its state', async () => {
    const g = await kitchen();
    // Things out of view are baked a few a frame, so the room can move without waiting.
    let made = 0;
    for (let i = 0; i < 400 && made !== spent.canvases; i++) (made = spent.canvases), frame(g);
    made = spent.canvases;
    g.board.camX += 150;
    frame(g, 2);
    expect(spent.canvases).toBe(made);
    frame(g, 3);
    expect(spent.canvases).toBe(made);
    // One picture for each thing: its glow or its fading is part of it.
    const only = g.board.assets.get('red_mug');
    only.drawState(ctx, 1, 'free');
    only.drawState(ctx, 1, 'covered');
    spent.images = 0;
    only.drawState(ctx, 1, 'free');
    only.drawState(ctx, 1, 'free', 1.08);
    only.drawState(ctx, 1, 'covered');
    expect(spent.images).toBe(3);
  });

  it("a finger on a covered thing shows what's on it, and a tap makes those hop", async () => {
    const g = await kitchen();
    const c = covered(g);
    g.pointerDown(c.at);
    frame(g, 3, 0.05);
    for (const id of c.on) expect(g.board.sign.edge(id, clock)).toBe(1);
    g.pointerUp(c.at);
    frame(g, 1, 0.05);
    expect(g.level.pile.has(c.id)).toBe(true);
    for (const id of c.on) expect(g.board.sign.hop(id, clock + 0.05)).toBeGreaterThan(0);
    frame(g, 20);
    for (const id of c.on) expect(g.board.sign.edge(id, clock)).toBe(0);
  });

  it('a drag from a covered thing still moves the room, with the sign riding along for a moment', async () => {
    const g = await kitchen();
    const c = covered(g);
    const cam = g.board.camX;
    g.pointerDown(c.at);
    frame(g, 3, 0.05);
    g.pointerMove({ x: c.at.x - 15, y: c.at.y });
    g.pointerMove({ x: c.at.x - 30, y: c.at.y });
    frame(g, 1, 0.05);
    expect(g.board.camX).not.toBe(cam);
    for (const id of c.on) expect(g.board.sign.edge(id, clock)).toBe(1);
    g.pointerUp({ x: c.at.x - 30, y: c.at.y });
    frame(g, 20);
    for (const id of c.on) expect(g.board.sign.edge(id, clock)).toBe(0);
  });

  it('a pinch, a lost finger or a hidden app clears it', async () => {
    const g = await kitchen();
    const c = covered(g);
    g.pointerDown({ ...c.at, id: 1 });
    frame(g, 3, 0.05);
    g.pointerDown({ x: 180, y: 300, id: 2 });
    expect(g.board.sign.edge(c.on[0]!, clock)).toBe(0);
    g.resetGestures();
    g.pointerDown({ ...c.at, id: 1 });
    frame(g, 3, 0.05);
    g.pointerMove({ x: -1e4, y: -1e4, id: 1 });
    expect(g.board.sign.edge(c.on[0]!, clock)).toBe(0);
    g.pointerDown({ ...c.at, id: 1 });
    frame(g, 3, 0.05);
    g.resetGestures();
    expect(g.board.sign.edge(c.on[0]!, clock)).toBe(0);
  });

  it('with movement at None nothing hops or shivers, and the edges still show', async () => {
    const g = await kitchen();
    g.board.still = true;
    const c = covered(g);
    const turned: number[] = [];
    g.pointerDown(c.at);
    g.pointerUp(c.at);
    const rotate = ctx.translate;
    ctx.translate = (x: number, y: number) => void turned.push(x, y);
    frame(g, 1, 0.1);
    const a = turned.splice(0);
    frame(g, 1, 0.05);
    expect(turned).toEqual(a);
    ctx.translate = rotate;
    expect(g.board.sign.edge(c.on[0]!, clock)).toBe(1);
  });

  it('a hinted thing shows its own colours, never the faded or glowing picture', async () => {
    const g = await kitchen();
    const it = g.level.pile.items().find((i: Any) => {
      const at = g.board.itemPoint(i);
      return !i.hidden && g.level.pile.isFree(i.id) && at.x > 30 && at.x < 330 && at.y > ROOM_WINDOW.top && at.y < ROOM_WINDOW.bottom;
    });
    const sprite = g.board.assets.get(it.look ?? it.kind);
    const [drawn, edged]: [string[], string[]] = [[], []];
    const proto = Object.getPrototypeOf(sprite);
    const { drawState, drawEdge } = proto;
    sprite.drawState = (...a: unknown[]) => (drawn.push(String(a[2])), drawState.apply(sprite, a));
    sprite.drawEdge = (...a: unknown[]) => (edged.push(String(a[2])), drawEdge.apply(sprite, a));
    const others = g.level.pile.items().filter((i: Any) => i.id !== it.id && (i.look ?? i.kind) === (it.look ?? it.kind));
    for (const o of others) g.board.hidden.add(`p${o.id}`);
    g.board.hintId = it.id;
    g.board.draw(ctx);
    expect(edged).toContain('hint');
    expect(drawn).toEqual([]);
    delete sprite.drawState;
    delete sprite.drawEdge;
  });

  it('each shadow lies at the foot of the picture drawn, not below or beside it', async () => {
    const g = await kitchen();
    for (const it of g.level.pile.items()) {
      const f = g.board.footOf(it);
      const r = g.board.layout.radiusPx(it.r);
      expect(f.half).toBeGreaterThan(0);
      expect(f.half).toBeLessThanOrEqual(r * 1.45); // These stand-in pictures are solid boxes, corners included.
      expect(Math.abs(f.dx)).toBeLessThan(r * 1.1);
      expect(f.dy).toBeGreaterThan(-r * 0.2);
      expect(f.dy).toBeLessThan(r * 1.45);
    }
  });

  it('a thing that lies flat has a shadow of its own shape, and one that stands has a pool no wider than its foot', async () => {
    const g = await kitchen();
    const it = { ...g.level.pile.items()[0], tilt: 0, squash: undefined, flip: false };
    const sprite = g.board.assets.get(it.look ?? it.kind);
    const foot = (id: number, rim: number[]) => {
      sprite.outline = () => rim;
      const f = g.board.footOf({ ...it, id });
      delete sprite.outline;
      return f;
    };
    // A tray seen from its corner, then a bowl on a narrow foot.
    expect(foot(-1, [-1, -5, 1, -5, -20, 0, 20, 0, -1, 5, 1, 5]).flat).toBe(true);
    const bowl = foot(-2, [-20, -14, 20, -14, -16, 0, 16, 0, -6, 13, 6, 13, -6, 15, 6, 15]);
    expect(bowl.flat).toBe(false);
    expect(bowl.half).toBeCloseTo(6 * g.board.itemScale(it), 5);
  });
});
