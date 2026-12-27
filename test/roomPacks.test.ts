import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

/**
 * The seven rooms on hold aren't in the first download: their items, backdrops and furniture (a room's
 * pack) load only when something needs them, which today is only an old run in one of those rooms.
 */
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
afterEach(() => vi.useRealTimers());

type Any = Record<string, any>;
const tick = () => new Promise((r) => setImmediate(r));
const pic = (file: string, room?: string) => ({ file, w: 10, h: 10, anchor: [5, 5], ...(room ? { room } : {}) });

async function boot(offline = () => false) {
  const { CATALOG } = await import('../src/data/catalog');
  const { MemoryStore } = await import('../src/meta/Store');
  const { AssetLoader, neededFirst } = await import('../src/render/AssetLoader');
  const { App } = await import('../src/ui/App');
  const asked: string[] = [];
  class StandIn extends AssetLoader {
    protected override async fetchManifest() {
      return {
        items: { cookie: pic('items/cookie.png', 'kitchen'), alarm_clock: pic('items/alarm_clock.png', 'bedroom') },
        ui: { ui_keepsake: pic('ui/keepsake.png'), bg_bedroom: pic('rooms/bg_bedroom.png', 'bedroom'), furn_bed_a: pic('furniture/furn_bed_a.png', 'bedroom') },
      } as never;
    }
    protected override loadImage(url: string) {
      asked.push(url);
      return offline() ? Promise.reject(new Error('offline')) : Promise.resolve({ naturalWidth: 10 } as HTMLImageElement);
    }
  }
  const assets = new StandIn('/', CATALOG);
  await assets.load(neededFirst);
  await assets.whenAll();
  const app = new App({ getContext: () => ctx } as unknown as HTMLCanvasElement, assets, CATALOG, new MemoryStore()) as unknown as Any;
  return { app, assets, asked };
}

describe('the rooms on hold load only when needed', () => {
  it('nothing from a room on hold loads at the start, the Kitchen and menus do', async () => {
    const { assets, asked } = await boot();
    expect(asked.sort()).toEqual(['/items/cookie.png', '/ui/keepsake.png']);
    expect(assets.has('alarm_clock')).toBe(false);
    expect(assets.packIds('bedroom').sort()).toEqual(['alarm_clock', 'bg_bedroom', 'furn_bed_a']);
  });

  it('a room on hold reads as not ready, so the house and the yard show it closed, until its pack is in', async () => {
    const { app, assets } = await boot();
    expect(app.roomReady('bedroom')).toBe(false);
    await assets.loadPack('bedroom');
    expect(assets.has('alarm_clock') && assets.has('bg_bedroom') && assets.has('furn_bed_a')).toBe(true);
  });

  it('an old run in a room on hold fetches that room’s pack before it opens', async () => {
    const { app, asked } = await boot();
    const run = { onlyBig: false, state: { areas: ['bedroom:Bed'] } };
    app.run = run;
    const go = vi.fn();
    expect(app.withArt(run, go)).toBe(true);
    while (!go.mock.calls.length) await tick();
    expect(asked).toContain('/items/alarm_clock.png');
    expect(asked).toContain('/rooms/bg_bedroom.png');
  });

  it('offline, an old run in a room on hold is left as it is and the game goes Home', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    let off = false;
    const { app } = await boot(() => off);
    off = true;
    const run = { onlyBig: false, state: { areas: ['bedroom:Bed'] } };
    app.run = run;
    const go = vi.fn();
    app.withArt(run, go);
    for (let i = 0; i < 8; i++) await tick();
    await vi.advanceTimersByTimeAsync(3000);
    expect(go).not.toHaveBeenCalled();
    expect(app.screen.constructor.name).toBe('HomeScreen');
    expect(app.run).toBe(run);
  });
});

describe('the offline download leaves the rooms on hold out', () => {
  it('lists every item, backdrop and furniture picture of the seven rooms, and nothing the Kitchen uses', async () => {
    const { packFiles } = await import('../scripts/offline');
    const man = JSON.parse(readFileSync('public/art/manifest.json', 'utf8'));
    const files = new Set(packFiles(man));
    const other = Object.values(man.items as Record<string, { file: string; fileHD?: string; room?: string }>).filter((v) => v.room && v.room !== 'kitchen');
    expect(other.length).toBeGreaterThan(400);
    for (const v of other) {
      expect(files.has(v.file)).toBe(true);
      if (v.fileHD) expect(files.has(v.fileHD)).toBe(true);
    }
    const kitchen = Object.values({ ...man.items, ...man.ui } as Record<string, { file: string; fileHD?: string; room?: string }>).filter((v) => !v.room || v.room === 'kitchen');
    for (const v of kitchen) expect(files.has(v.file)).toBe(false);
  });
});
