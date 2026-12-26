import { afterEach, beforeAll, describe, expect, it } from 'vitest';

/**
 * Draws every screen into a canvas that only records where text lands, then checks that no
 * words run off the side of the screen or sit on top of other words. Widths are measured a
 * little generously (wider than SF Pro Rounded), so text that passes here fits on an iPhone.
 */
type Box = { text: string; x0: number; y0: number; x1: number; y1: number };
type Rect = { x0: number; y0: number; x1: number; y1: number };
type M = [number, number, number, number, number, number];
const mul = (m: M, n: M): M => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];

// Inter, close to SF Pro Rounded, averages about 0.51 of the font size per letter in these strings.
const WIDTH_PER_PX = 0.55;
let boxes: Box[] = [];
const state = { font: '16px x', textAlign: 'left' as CanvasTextAlign, globalAlpha: 1, m: [1, 0, 0, 1, 0, 0] as M, clip: null as Rect | null };
let lastRect: Rect | null = null;
const stack: (typeof state)[] = [];
const sizeOf = (font: string) => Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 16);
const widthOf = (s: string, font: string) => String(s).length * sizeOf(font) * WIDTH_PER_PX;

const ctx: Record<string | symbol, unknown> = new Proxy(
  {},
  {
    get(t: Record<string | symbol, unknown>, k) {
      switch (k) {
        case 'font':
        case 'textAlign':
        case 'globalAlpha':
          return state[k];
        case 'save':
          return () => stack.push({ ...state, m: [...state.m] as M });
        case 'restore':
          return () => Object.assign(state, stack.pop() ?? {});
        case 'translate':
          return (x: number, y: number) => (state.m = mul(state.m, [1, 0, 0, 1, x, y]));
        case 'scale':
          return (x: number, y: number) => (state.m = mul(state.m, [x, 0, 0, y, 0, 0]));
        case 'rotate':
          return (a: number) => (state.m = mul(state.m, [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]));
        case 'transform':
          return (a: number, b: number, c: number, d: number, e: number, f: number) => (state.m = mul(state.m, [a, b, c, d, e, f]));
        case 'setTransform':
          return (a = 1, b = 0, c = 0, d = 1, e = 0, f = 0) => (state.m = [a, b, c, d, e, f]);
        case 'resetTransform':
          return () => (state.m = [1, 0, 0, 1, 0, 0]);
        case 'getTransform':
          return () => {
            const [a, b, c, d, e, f] = state.m;
            return { a, b, c, d, e, f };
          };
        case 'rect':
          return (x: number, y: number, w: number, h: number) => {
            const [a, , , d, e, f] = state.m;
            lastRect = { x0: a * x + e, y0: d * y + f, x1: a * (x + w) + e, y1: d * (y + h) + f };
          };
        case 'clip':
          return () => {
            const r = lastRect;
            const c = state.clip;
            if (r) state.clip = c ? { x0: Math.max(r.x0, c.x0), y0: Math.max(r.y0, c.y0), x1: Math.min(r.x1, c.x1), y1: Math.min(r.y1, c.y1) } : r;
          };
        case 'beginPath':
          return () => (lastRect = null);
        case 'measureText':
          return (s: string) => ({ width: widthOf(s, state.font) });
        case 'fillText':
          return (s: string, x: number, y: number) => {
            if (state.globalAlpha < 0.5 || !String(s).trim()) return;
            const w = widthOf(s, state.font);
            const h = sizeOf(state.font);
            const al = state.textAlign;
            const x0 = al === 'center' ? x - w / 2 : al === 'right' || al === 'end' ? x - w : x;
            const [a, b, c, d, e, f] = state.m;
            const px = [x0, x0 + w].flatMap((xx) => [y - h * 0.4, y + h * 0.4].map((yy) => ({ x: a * xx + c * yy + e, y: b * xx + d * yy + f })));
            const box = {
              text: String(s),
              x0: Math.min(...px.map((p) => p.x)),
              x1: Math.max(...px.map((p) => p.x)),
              y0: Math.min(...px.map((p) => p.y)),
              y1: Math.max(...px.map((p) => p.y)),
            };
            // What a clip hides doesn't count; a scrolling list is checked whole, below.
            const cl = state.clip;
            if (cl) {
              if (box.y1 <= cl.y0 || box.y0 >= cl.y1) return;
              box.y0 = Math.max(box.y0, cl.y0);
              box.y1 = Math.min(box.y1, cl.y1);
            }
            boxes.push(box);
          };
      }
      if (k in t) return t[k];
      if (k === 'getImageData') return (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) });
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} });
      return () => {};
    },
    set(t, k, v) {
      if (k === 'font' || k === 'textAlign' || k === 'globalAlpha') (state as Record<string, unknown>)[k] = v;
      else t[k] = v;
      return true;
    },
  },
);

beforeAll(() => {
  const el = () => ({ style: {}, width: 0, height: 0, getContext: () => ctx, click() {}, remove() {}, addEventListener() {} });
  Object.assign(globalThis, {
    document: { createElement: el, addEventListener() {}, visibilityState: 'visible', body: { append() {} } },
    matchMedia: () => ({ matches: false }),
  });
});

afterEach(() => {
  delete (globalThis as Record<string, unknown>).location;
});

type AnyScreen = Record<string, any>;
let clock = 1;
const settle = () => new Promise((r) => setTimeout(r, 60));

function check(seen: Box[], all: Box[]): string[] {
  const out: string[] = [];
  const say = (b: Box) => `"${b.text}" (${b.x0.toFixed(0)}–${b.x1.toFixed(0)}, ${b.y0.toFixed(0)})`;
  for (const b of seen) if (b.x0 < 3 || b.x1 > 357) out.push(`off the side: ${say(b)}`);
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i]!;
      const b = all[j]!;
      if (a.text === b.text && Math.abs(a.x0 - b.x0) < 1 && Math.abs(a.y0 - b.y0) < 1) continue;
      const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
      const oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
      if (ox > 1 && oy > 1) out.push(`overlap: ${say(a)} and ${say(b)}`);
    }
  return out;
}

/** Draws the current screen and returns what is wrong with where its text landed. */
function problems(app: { screen: AnyScreen }, frames = 3): string[] {
  const reset = () => {
    boxes = [];
    stack.length = 0;
    state.m = [1, 0, 0, 1, 0, 0];
    state.clip = null;
    state.globalAlpha = 1;
  };
  for (let i = 0; i < frames; i++) {
    clock += 0.1;
    reset();
    app.screen.update(clock);
    app.screen.draw(ctx);
  }
  const out = check(boxes.filter((b) => b.y1 > 0 && b.y0 < (app.screen.tall ? 690 : 640)), boxes);
  // A scrolling list: every row, as if the screen were tall enough to show them all.
  const sc = app.screen;
  if (typeof sc.drawContent === 'function') {
    reset();
    state.m = [1, 0, 0, 1, 0, 70];
    sc.drawContent(ctx);
    sc.rows.draw(ctx);
    out.push(...check(boxes, boxes).map((p) => `in the list: ${p}`));
  }
  return [...new Set(out)];
}

async function boot() {
  const { CATALOG } = await import('../src/data/catalog');
  const { MemoryStore } = await import('../src/meta/Store');
  const { AssetLoader } = await import('../src/render/AssetLoader');
  const { App } = await import('../src/ui/App');
  const app = new App({ getContext: () => ctx } as unknown as HTMLCanvasElement, new AssetLoader('/', CATALOG), CATALOG, new MemoryStore());
  return app as unknown as AnyScreen & { screen: AnyScreen };
}

function move(game: AnyScreen): void {
  const id = game.session.hint() ?? game.level.pile.freeItems()[0]?.id;
  if (id === undefined) return;
  const d: number[] = game.level.destinations(id);
  game.send(id, () => game.session.place(id, d.length ? { basket: d[0] } : 'tray'));
}

function play(app: AnyScreen, until: (g: AnyScreen) => boolean, pick: (g: AnyScreen) => void = move): void {
  const g = app.screen;
  for (let i = 0; i < 500 && !until(g); i++) {
    pick(g);
    for (let k = 0; k < 6; k++) {
      clock += 0.1;
      g.update(clock);
      g.draw(ctx);
    }
  }
}

describe('fitting the game to a phone', () => {
  it('shrinks a line only as much as it needs, and not past 70%', async () => {
    const { Text } = await import('../src/ui/Text');
    const c = ctx as unknown as CanvasRenderingContext2D;
    expect(Text.fitSize(c, 'short', 16, 300)).toBe(16);
    const w = Text.width(c, 'a much longer line of text', 16);
    const fit = Text.fitSize(c, 'a much longer line of text', 16, w * 0.8);
    expect(fit).toBeLessThan(16);
    expect(Text.width(c, 'a much longer line of text', fit)).toBeLessThanOrEqual(w * 0.8);
    expect(Text.fitSize(c, 'a much longer line of text', 16, 10)).toBeCloseTo(16 * 0.7);
  });

  it('keeps the whole game inside the safe area on iPhones, centred', async () => {
    const { fitView, VIEW_W, VIEW_H } = await import('../src/render/Layout');
    const phones = [
      { w: 375, h: 667, inset: { top: 20, right: 0, bottom: 0, left: 0 } },
      { w: 393, h: 852, inset: { top: 59, right: 0, bottom: 34, left: 0 } },
      { w: 430, h: 932, inset: { top: 59, right: 0, bottom: 34, left: 0 } },
      { w: 852, h: 393, inset: { top: 0, right: 59, bottom: 21, left: 59 } },
    ];
    for (const p of phones) {
      const v = fitView(p.w, p.h, p.inset);
      expect(v.x).toBeGreaterThanOrEqual(p.inset.left);
      expect(v.y).toBeGreaterThanOrEqual(p.inset.top);
      expect(v.x + VIEW_W * v.scale).toBeLessThanOrEqual(p.w - p.inset.right + 1e-9);
      expect(v.y + VIEW_H * v.scale).toBeLessThanOrEqual(p.h - p.inset.bottom + 1e-9);
      // It fills one side of the safe area.
      const full = Math.min((p.w - p.inset.left - p.inset.right) / VIEW_W, (p.h - p.inset.top - p.inset.bottom) / VIEW_H);
      expect(v.scale).toBeCloseTo(full);
    }
  });
});

describe('the room fills the screen', () => {
  it('a play screen is a 360 by FRAME_H frame that fills a current iPhone, with menus centred in it at 640', async () => {
    const { fitView, frameOffset, FRAME_H, VIEW_W, VIEW_H } = await import('../src/render/Layout');
    expect(FRAME_H).toBeGreaterThan(VIEW_H);
    // iPhone 15 Pro and Pro Max: the frame fills the safe area's width and nearly all its height.
    for (const p of [
      { w: 393, h: 852, inset: { top: 59, right: 0, bottom: 34, left: 0 } },
      { w: 430, h: 932, inset: { top: 59, right: 0, bottom: 34, left: 0 } },
    ]) {
      const v = fitView(p.w, p.h, p.inset, FRAME_H);
      expect(v.scale).toBeCloseTo((p.w - p.inset.left - p.inset.right) / VIEW_W);
      expect(p.h - p.inset.top - p.inset.bottom - FRAME_H * v.scale).toBeLessThan(15);
    }
    // A 640-tall screen sits in the middle of the frame.
    expect(frameOffset(false)).toBe((FRAME_H - VIEW_H) / 2);
    expect(frameOffset(true)).toBe(0);
  });

  it('a play screen draws its room out to the screen edges, and its tray and buttons move down with the room', async () => {
    const { BAR_Y, bleedOf, BoardLayout, FRAME_H, ROOM_WINDOW, SHELF_H, SHELF_Y, TRAY_H, TRAY_TOP, VIEW_W } = await import('../src/render/Layout');
    const L = new BoardLayout();
    // The room shows from under the shelf to the top of the tray.
    expect(ROOM_WINDOW).toEqual({ top: SHELF_Y + SHELF_H, bottom: TRAY_TOP });
    expect(L.trayY).toBe(TRAY_TOP + TRAY_H / 2);
    // The tray ends above the row of buttons, and the buttons inside the frame.
    expect(TRAY_TOP + TRAY_H + 4).toBeLessThan(BAR_Y - 20);
    expect(BAR_Y + 20).toBeLessThanOrEqual(FRAME_H + 1);
    const b = bleedOf({ scale: 1.0917, x: 0, y: 92 }, 393, 852);
    expect(b.top).toBeCloseTo(92 / 1.0917);
    expect(b.bottom).toBeCloseTo((852 - 92 - FRAME_H * 1.0917) / 1.0917);
    expect(b.left).toBeCloseTo(0);
    expect(b.right).toBeCloseTo(393 / 1.0917 - VIEW_W);
  });
});

describe('text fits on an iPhone screen', () => {
  it('menus and lists, fresh and with everything to show', async () => {
    const app = await boot();
    const report: Record<string, string[]> = {};
    const look = (name: string) => {
      const p = problems(app);
      if (p.length) report[name] = p;
    };
    // What covers another screen has its words checked on its own.
    const over = (name: string, o: { update(t: number): void; draw(c: unknown): void }) => {
      const p = problems({ screen: { tall: true, update: (t: number) => o.update(t), draw: (c: unknown) => o.draw(c) } }, 6);
      if (p.length) report[name] = p;
    };
    const drawer = (name: string, about?: unknown) => {
      app.openSetup();
      const d = app.screen.doors.drawer;
      if (about) d.about = about;
      over(name, d);
    };
    const sheet = (name: string, open: 'openBox' | 'openSettings', change?: (s: Record<string, unknown>) => void) => {
      app.home();
      app[open]();
      change?.(app.screen.sheet);
      over(name, app.screen.sheet);
    };
    const house = (name: string) => {
      app.home();
      app.openPlan();
      look(name);
    };
    app.home();
    look('home, first time');
    drawer('the charm drawer');
    house('house');
    sheet('recipe box', 'openBox');
    sheet('settings', 'openSettings');
    sheet('settings, a backup that won\'t load', 'openSettings', (s) => (s.message = "That file isn't a Tidy Simulator backup."));
    const { makeBackup } = await import('../src/meta/Backup');
    sheet('settings, a backup to load', 'openSettings', (s) => (s.loaded = makeBackup(app.store, new Date())));
    // Plenty of keepsakes, a room and a slot bought, trinkets worn: every row state shows.
    app.meta.data.bonusKeepsakes = 40;
    app.meta.buy('slot_2');
    app.meta.buy('room_living_room');
    app.meta.toggleTrinket('long_lease');
    app.meta.toggleTrinket('small_tray');
    app.startRun();
    app.home();
    look('home, run going');
    drawer('the charm drawer, charms worn');
    const { TRINKETS } = await import('../src/data/trinkets');
    const { PERKS } = await import('../src/data/perks');
    for (const [type, id] of [...TRINKETS.map((t) => ['charm', t.id]), ...PERKS.map((p) => ['perk', p.id]), ['slot'], ['more']]) drawer(`the charm drawer on ${id ?? type}`, { type, id });
    house('house, some bought');
    const yard = app.screen.yard;
    const { PLAN } = await import('../src/data/plan');
    const { RUN_ROOMS } = await import('../src/data/rooms');
    app.meta.data.bought.push('style_living_room_b');
    // The bubble covers the house and the stall, so only what's in it is measured.
    for (const pick of [...PLAN.filter((n) => n.unlock.type === 'tool').map((node) => ({ type: 'tool', node })), ...RUN_ROOMS.map((room) => ({ type: 'room', room }))])
      over(`the bubble for ${'node' in pick ? pick.node.name : pick.room.name}`, { update: () => {}, draw: (c) => yard.drawBubble(c, pick) });
    app.openRun();
    look('run map');
    expect(report).toEqual({});
  });

  it('the house pages that runs of short stops still use', async () => {
    (globalThis as Record<string, unknown>).location = { search: '?flat' };
    const app = await boot();
    const report: Record<string, string[]> = {};
    const look = (name: string) => {
      const p = problems(app);
      if (p.length) report[name] = p;
    };
    const { KITCHEN } = await import('../src/data/rooms');
    const pages = (when: string) => {
      app.openPlan();
      look(`house plan, ${when}`);
      app.openHouse();
      look(`house, ${when}`);
      app.openFurnish(KITCHEN);
      look(`furnish, ${when}`);
    };
    pages('fresh');
    app.meta.data.bonusKeepsakes = 40;
    app.meta.buy('slot_2');
    app.meta.buy('room_living_room');
    app.meta.data.bought.push('style_kitchen_b', 'style_kitchen_c');
    pages('some bought');
    expect(report).toEqual({});
  });

  it('a run stop: the HUD, a win, the shop, a loss and the run end', async () => {
    // Runs of short stops, with their map and shops between stops: `?flat` in the address.
    (globalThis as Record<string, unknown>).location = { search: '?flat' };
    const app = await boot();
    const report: Record<string, string[]> = {};
    const look = (name: string, frames = 3) => {
      const p = problems(app, frames);
      if (p.length) report[name] = p;
    };
    // Hint-led play usually tidies a stop; when it spills out, start over until a stop is won.
    for (let attempt = 0; attempt < 6; attempt++) {
      app.startRun();
      app.playStop();
      await settle();
      look('first stop');
      play(app, (g) => g.end);
      if (!app.screen.lost) break;
      look('stop lost', 12);
    }
    expect(app.screen.lost).toBeFalsy();
    look('stop won', 12);
    app.screen.ending.run({ x: 180, y: 654 });
    await settle();
    app.run.state.coins += 40;
    app.openRun();
    look('shop');
    app.run.leaveShop();
    app.playStop();
    await settle();
    play(app, (g) => g.end, (g) => {
      const free = g.level.pile.freeItems();
      const id = (free.find((x: { id: number }) => !g.level.destinations(x.id).length) ?? free[0])?.id;
      if (id !== undefined) g.send(id, () => g.session.place(id, 'tray'));
    });
    look('stop lost', 12);
    expect(report).toEqual({});
  });

  it('the big Kitchen run: the room from Play, its tools, and paused', async () => {
    const app = await boot();
    const report: Record<string, string[]> = {};
    const look = (name: string, frames = 3) => {
      const p = problems(app, frames);
      if (p.length) report[name] = p;
    };
    app.startRun();
    await settle();
    look('the room');
    app.screen.controls.paused = true;
    // Everything a run can carry at once: four rules, a head start and every lasting tool.
    const { TOOLS } = await import('../src/data/tools');
    Object.assign(app.run.state, { trinkets: ['long_lease', 'small_tray', 'look_alikes', 'bargain_hunter'], perk: 'toolbelt' });
    for (const t of TOOLS) app.run.state.tools[t.id] = 1;
    look('paused, with everything');
    app.screen.controls.paused = false;
    look('every tool held');
    expect(report).toEqual({});
  });

  it('the stall, with every tool on it, three to five at a time', async () => {
    const app = await boot();
    const { TOOLS } = await import('../src/data/tools');
    const report: Record<string, string[]> = {};
    app.startRun();
    await settle();
    problems(app, 2);
    app.screen.takeBreak(1);
    problems(app, 12);
    const s = app.run.state;
    s.trinkets = ['look_alikes', 'small_tray'];
    for (const n of [3, 4, 5])
      for (let i = 0; i < TOOLS.length; i++) {
        s.coins = 128;
        s.offers = Array.from({ length: n }, (_, k) => ({ toolId: TOOLS[(i + k) % TOOLS.length]!.id, price: k === 0 ? 0 : 9 + k, sold: k === 1 }));
        const p = problems(app, 3);
        if (p.length) report[`${n} from ${TOOLS[i]!.id}`] = p;
      }
    for (const t of TOOLS) s.tools[t.id] = 2;
    s.freebie = true;
    const p = problems(app, 3);
    if (p.length) report['all held, one free'] = p;
    expect(report).toEqual({});
  });

  it('the run map, with every badge on its stops', async () => {
    // Runs of short stops, with their map and shops between stops: `?flat` in the address.
    (globalThis as Record<string, unknown>).location = { search: '?flat' };
    const { STOP_TAGS } = await import('../src/data/route');
    const app = await boot();
    const report: Record<string, string[]> = {};
    app.startRun();
    for (const tag of STOP_TAGS) {
      for (const node of app.run.state.route[0]) node.tag = tag.id;
      app.openRun();
      const p = problems(app);
      if (p.length) report[tag.id] = p;
    }
    expect(report).toEqual({});
  });

  it('every room, with the longest stop title', async () => {
    const { RUN_ROOMS } = await import('../src/data/rooms');
    const app = await boot();
    const report: Record<string, string[]> = {};
    for (const room of RUN_ROOMS) {
      for (const area of room.areas) {
        app.startRun();
        const s = app.run.state;
        s.stop = s.areas.length - 2;
        s.areas[s.stop] = area.id;
        app.playStop();
        await settle();
        if (!app.screen.level) continue;
        for (let i = 0; i < 4; i++) {
          move(app.screen);
          for (let k = 0; k < 15; k++) {
            app.screen.update((clock += 0.1));
            app.screen.draw(ctx);
          }
        }
        const p = problems(app);
        if (p.length) report[`${room.name} · ${area.name}`] = p;
      }
    }
    expect(report).toEqual({});
  });
});

describe('covered things', () => {
  it('are drawn a little darker and with less colour, so they keep their look but read as not yet free', async () => {
    const { shadeCovered } = await import('../src/render/AssetLoader');
    const lum = (c: number[]) => 0.3 * c[0]! + 0.59 * c[1]! + 0.11 * c[2]!;
    const spread = (c: number[]) => Math.max(...c) - Math.min(...c);
    for (const c of [[220, 60, 50], [70, 140, 220], [240, 200, 90], [120, 90, 60]]) {
      const s = shadeCovered(c[0]!, c[1]!, c[2]!);
      expect(lum(s) / lum(c)).toBeCloseTo(0.9, 2);
      // A third of the colour goes: the spread between channels shrinks to 0.7 of 0.9 of it.
      expect(spread(s) / spread(c)).toBeCloseTo(0.63, 2);
      // The strongest channel stays the strongest, so a red thing still reads red.
      expect(s.indexOf(Math.max(...s))).toBe(c.indexOf(Math.max(...c)));
    }
  });
});
