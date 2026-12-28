import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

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
beforeEach(() => {
  (globalThis as Record<string, unknown>).location = { search: '' };
});

type Any = Record<string, any>;
let clock = 1;
const settle = () => new Promise((r) => setTimeout(r, 60));

async function boot(store?: import('../src/meta/Store').Store) {
  const { CATALOG } = await import('../src/data/catalog');
  const { MemoryStore } = await import('../src/meta/Store');
  const { AssetLoader } = await import('../src/render/AssetLoader');
  const { App } = await import('../src/ui/App');
  const s = store ?? new MemoryStore();
  const app = new App({ getContext: () => ctx } as unknown as HTMLCanvasElement, new AssetLoader('/', CATALOG), CATALOG, s);
  return { app: app as unknown as Any, store: s };
}

function frame(app: Any, n = 1, step = 0.1): void {
  for (let i = 0; i < n; i++) {
    clock += step;
    app.screen.update(clock);
    app.screen.draw(ctx);
  }
}

const press = (app: Any, x: number, y: number) => {
  app.screen.pointerDown({ x, y });
  app.screen.pointerUp({ x, y });
};

/** The house under its upgrade tree, with keepsakes to spend. */
async function house(points = 20) {
  const { app, store } = await boot();
  app.meta.data.bonusKeepsakes = points;
  app.home();
  frame(app, 2);
  app.openPlan();
  frame(app, 8);
  return { app, store, home: app.screen as Any, tree: app.screen.tree as Any };
}

const branch = async (id: string) => (await import('../src/data/tree')).treeById(id)!;
const bubble = (tree: Any) => {
  const b = tree.bubble(tree.picked);
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
};

describe('the house under its tree', () => {
  it('is the title with the camera further back, one tap there and one back, with no new page', async () => {
    const { app } = await boot();
    app.home();
    frame(app, 2);
    const title = app.screen;
    press(app, 317, 654);
    frame(app, 8);
    expect(app.screen).toBe(title);
    expect(title.view).toBe('house');
    expect(app.resume.load()).toEqual({ screen: 'house' });
    press(app, 43, 667);
    frame(app, 8);
    expect(app.screen).toBe(title);
    expect(title.view).toBe('title');
  });

  it('starts a run from there too', async () => {
    const { app } = await house();
    press(app, 180, 667);
    await settle();
    expect(app.run).not.toBeNull();
  });

  it('opens with a tap on the tree over the roof, or on the house', async () => {
    for (const [x, y] of [[100, 120], [166, 300]] as const) {
      const { app } = await boot();
      app.home();
      frame(app, 2);
      press(app, x, y);
      frame(app, 8);
      expect(app.screen.view).toBe('house');
    }
  });

  it('a tap on a branch says what it gives and buys nothing; a tap on the bubble buys it, one level at a time', async () => {
    const { app, tree } = await house(8);
    const undo = await branch('undo');
    press(app, undo.x, undo.y);
    frame(app, 3);
    expect(tree.picked.node.id).toBe('undo');
    expect(app.meta.level('undo')).toBe(0);
    const at = bubble(tree);
    press(app, at.x, at.y);
    expect(app.meta.level('undo')).toBe(1);
    expect(app.meta.points).toBe(7);
    press(app, at.x, at.y);
    expect(app.meta.level('undo')).toBe(2);
    expect(app.meta.points).toBe(2);
    // Nothing left for the next level: the tap buys nothing.
    press(app, at.x, at.y);
    expect(app.meta.level('undo')).toBe(2);
    expect(app.meta.points).toBe(2);
    frame(app, 3);
  });

  it('buys nothing there are no keepsakes for, and shows no branch whose own is still to be had', async () => {
    const poor = await house(0);
    const [undo, magnifier] = [await branch('undo'), await branch('magnifier')];
    press(poor.app, undo.x, undo.y);
    const at = bubble(poor.tree);
    press(poor.app, at.x, at.y);
    expect(poor.app.meta.data.tree).toEqual({});
    const { app, tree } = await house();
    press(app, magnifier.x, magnifier.y);
    expect(tree.picked).toBeNull();
    const { treeScene } = await import('../src/ui/TreeView');
    expect(treeScene(app.meta).branches.map((b) => b.id)).not.toContain('magnifier');
    app.meta.grow('undo');
    expect(treeScene(app.meta).branches.map((b) => b.id)).toContain('magnifier');
  });

  it('prices only what can be had now, and grows from a sapling to a whole tree', async () => {
    const { app } = await house(4);
    const { treeScene } = await import('../src/ui/TreeView');
    const { TREE } = await import('../src/data/tree');
    const priced = () => treeScene(app.meta).branches.filter((b) => b.price !== undefined).map((b) => b.id);
    expect(treeScene(app.meta).grown).toBe(0);
    expect(priced()).toEqual(['undo']);
    app.meta.data.bonusKeepsakes = 8;
    expect(priced()).toEqual(['undo', 'tray', 'hooks', 'deep_clean']);
    app.meta.data.bonusKeepsakes = 1000;
    for (let i = 0; i < 200; i++) if (!TREE.some((n) => app.meta.grow(n.id))) break;
    expect(treeScene(app.meta).grown).toBe(1);
    expect(priced()).toEqual([]);
  });

  it('an owned charm goes on its hook and comes off it from its branch', async () => {
    const { app, tree } = await house(0);
    const small = await branch('small_tray');
    press(app, small.x, small.y);
    frame(app, 3);
    const at = bubble(tree);
    press(app, at.x, at.y);
    expect(app.meta.data.equipped).toEqual(['small_tray']);
    press(app, at.x, at.y);
    expect(app.meta.data.equipped).toEqual([]);
  });

  it('every bubble stays on screen and clear of its branch', async () => {
    const { app, tree } = await house(0);
    const { TREE } = await import('../src/data/tree');
    app.meta.data.tree = Object.fromEntries(TREE.map((n) => [n.id, n.levels.length]));
    for (const n of TREE) {
      tree.picked = null;
      press(app, n.x, n.y);
      expect(tree.picked?.node?.id, n.id).toBe(n.id);
      const b = tree.bubble(tree.picked);
      expect(b.x).toBeGreaterThanOrEqual(10);
      expect(b.x + b.w).toBeLessThanOrEqual(350);
      expect(b.y).toBeGreaterThanOrEqual(40);
      expect(b.y + b.h <= n.y - 20 || b.y >= n.y + 20, n.id).toBe(true);
    }
  });

  it('sells no rooms and no furniture while the Kitchen is the only room to play', async () => {
    const { app, tree } = await house(200);
    const { RUN_ROOMS } = await import('../src/data/rooms');
    for (const room of RUN_ROOMS) {
      tree.picked = { room };
      const at = bubble(tree);
      press(app, at.x, at.y);
    }
    expect(app.meta.data.bought).toEqual([]);
  });

  it('a tap on a window says which room it is, on a card that stays on screen and clear of the window', async () => {
    const { app, tree } = await house();
    const { openingOf, TREE_VIEW } = await import('../src/render/Cottage');
    const { RUN_ROOMS } = await import('../src/data/rooms');
    app.meta.roomReady = () => true;
    app.meta.data.bought.push(...RUN_ROOMS.map((r) => `room_${r.id}`));
    for (const room of RUN_ROOMS) {
      tree.picked = null;
      const o = openingOf(room.id, TREE_VIEW)!;
      press(app, o.x + o.w / 2, o.y + o.h / 2);
      frame(app, 3);
      expect(tree.picked?.room.id).toBe(room.id);
      const b = tree.bubble(tree.picked);
      expect(b.x).toBeGreaterThanOrEqual(10);
      expect(b.x + b.w).toBeLessThanOrEqual(350);
      expect(b.y).toBeGreaterThanOrEqual(40);
      expect(b.y + b.h <= o.y || b.y >= o.y + o.h).toBe(true);
    }
  });

  it('a room with a second look already owned still changes to it with a tap', async () => {
    const { app, tree } = await house();
    const { RUN_ROOMS } = await import('../src/data/rooms');
    // Its art isn't loaded here, which would keep it shut.
    app.meta.roomReady = () => true;
    app.meta.data.bought.push('room_living_room', 'style_living_room_b');
    const was = app.meta.styleFor('living_room');
    tree.picked = { room: RUN_ROOMS.find((r) => r.id === 'living_room') };
    const at = bubble(tree);
    press(app, at.x, at.y);
    expect(app.meta.styleFor('living_room')).not.toBe(was);
    press(app, at.x, at.y);
    expect(app.meta.styleFor('living_room')).toBe(was);
  });
});

describe('the sheets', () => {
  it('settings comes up over the title, and a tap above it puts it away', async () => {
    const { app } = await boot();
    app.home();
    frame(app, 2);
    press(app, 330, 20);
    frame(app, 5);
    expect(app.screen.sheet.constructor.name).toBe('SettingsSheet');
    expect(app.resume.load()).toEqual({ screen: 'settings' });
    const sound = app.meta.data.sound;
    press(app, 305, app.screen.sheet.top + 46);
    expect(app.meta.data.sound).toBe(!sound);
    press(app, 180, 100);
    frame(app, 5);
    expect(app.screen.sheet).toBeNull();
    expect(app.screen.constructor.name).toBe('HomeScreen');
    expect(app.resume.load()).toEqual({ screen: 'home' });
  });

  it('Movement is always in settings, picks one of three with a tap, and an egg and a basket act it out', async () => {
    const { app } = await boot();
    app.home();
    app.openSettings();
    frame(app, 5);
    const sheet = app.screen.sheet;
    const pick = (label: string) => {
      const b = sheet.pills.find((q: { label: string }) => q.label === label);
      press(app, b.x + b.w / 2, sheet.top + b.y + b.h / 2);
      frame(app, 1, 0.05);
    };
    const kinds = () => ['basket', 'egg'].filter((k) => sheet.faces.moving(sheet.faces.get(k === 'basket' ? 0 : 1, k)));
    expect(kinds()).toEqual(['basket', 'egg']);
    pick('Some');
    expect(app.meta.data.movement).toBe('some');
    expect(kinds()).toEqual(['basket']);
    pick('None');
    expect(app.meta.data.movement).toBe('none');
    expect(kinds()).toEqual([]);
    expect(app.screen.sheet).toBe(sheet);
  });

  it('a pull down puts a sheet away, and a short one springs back', async () => {
    const { app } = await boot();
    app.home();
    app.openSettings();
    frame(app, 5);
    const s = app.screen;
    const y = s.sheet.top + 10;
    s.pointerDown({ x: 180, y });
    s.pointerMove({ x: 180, y: y + 30 });
    s.pointerUp({ x: 180, y: y + 30 });
    frame(app, 5);
    expect(s.sheet).not.toBeNull();
    s.pointerDown({ x: 180, y });
    s.pointerMove({ x: 180, y: y + 120 });
    s.pointerUp({ x: 180, y: y + 120 });
    frame(app, 5);
    expect(s.sheet).toBeNull();
  });

  it('a backup asks to merge or replace, and replacing takes a second tap', async () => {
    const { app, store } = await boot();
    let reloads = 0;
    (globalThis as Record<string, unknown>).location = { search: '', reload: () => reloads++ };
    const { makeBackup } = await import('../src/meta/Backup');
    app.meta.data.bonusKeepsakes = 3;
    app.home();
    app.openSettings();
    frame(app, 5);
    const sheet = app.screen.sheet;
    sheet.loaded = makeBackup(store, new Date());
    const tap = (label: string) => {
      const b = sheet.pills.find((q: { label: string }) => q.label === label);
      expect(b, label).toBeTruthy();
      press(app, b.x + b.w / 2, sheet.top + b.y + b.h / 2);
    };
    tap('Replace everything');
    expect(reloads).toBe(0);
    tap('Tap again to replace');
    expect(reloads).toBe(1);
    sheet.armed = false;
    tap('Merge');
    expect(reloads).toBe(2);
  });

  it('the recipe box opens from the house, scrolls, and names what is touched', async () => {
    const { app } = await house();
    press(app, 288, 20);
    frame(app, 5);
    const s = app.screen;
    expect(s.sheet.constructor.name).toBe('BoxSheet');
    const y = s.sheet.top + 300;
    s.pointerDown({ x: 180, y });
    s.pointerMove({ x: 180, y: y - 150 });
    s.pointerUp({ x: 180, y: y - 150 });
    expect(s.sheet.scroll).toBe(150);
    expect(s.sheet.picked).toBeNull();
    press(app, 180, y);
    expect(s.sheet.picked).not.toBeNull();
    press(app, 180, 20);
    frame(app, 5);
    expect(s.sheet).toBeNull();
    expect(s.view).toBe('house');
  });

  it('opens where it was left: the house, the recipe box or settings', async () => {
    for (const [screen, view, sheet] of [
      ['house', 'house', null],
      ['plan', 'house', null],
      ['box', 'house', 'BoxSheet'],
      ['settings', 'title', 'SettingsSheet'],
    ] as const) {
      const { app } = await boot();
      app.pickUp({ screen });
      expect(app.screen.view, screen).toBe(view);
      expect(app.screen.sheet?.constructor.name ?? null, screen).toBe(sheet);
    }
  });
});
