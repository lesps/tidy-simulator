import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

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
const info = { file: 'x.png', w: 10, h: 10, anchor: [5, 5] };
const tick = () => new Promise((r) => setImmediate(r));

/** An App whose one later picture, `old_room`, comes in only when the test says so. */
async function boot() {
  const { CATALOG } = await import('../src/data/catalog');
  const { MemoryStore } = await import('../src/meta/Store');
  const { AssetLoader } = await import('../src/render/AssetLoader');
  const { App } = await import('../src/ui/App');
  const pending: { ok: () => void; fail: () => void }[] = [];
  class Slow extends AssetLoader {
    protected override async fetchManifest() {
      return { items: {}, ui: { now_thing: info, old_room: info } } as never;
    }
    protected override loadImage(url: string) {
      if (!url.includes('x.png')) return Promise.reject(new Error('?'));
      return new Promise<HTMLImageElement>((resolve, reject) =>
        pending.push({ ok: () => resolve({ naturalWidth: 10 } as HTMLImageElement), fail: () => reject(new Error('offline')) }),
      );
    }
  }
  const assets = new Slow('/', CATALOG);
  const loaded = assets.load((id) => id === 'now_thing');
  while (!pending.length) await tick();
  pending.shift()!.ok();
  await loaded;
  while (!pending.length) await tick();
  const app = new App({ getContext: () => ctx } as unknown as HTMLCanvasElement, assets, CATALOG, new MemoryStore()) as unknown as Any;
  // A run from before the big Kitchen draws every later picture.
  const run = { onlyBig: false, state: {} };
  app.run = run;
  const go = vi.fn();
  const open = () => app.withArt(run, go) as boolean;
  return { app, assets, pending, go, open, run };
}

describe('an older run waits for its pictures', () => {
  it('holds the run behind the loading line, then opens it once the pictures are in', async () => {
    const { app, pending, go, open } = await boot();
    expect(open()).toBe(true);
    expect(app.loading).toBeTruthy();
    await tick();
    expect(go).not.toHaveBeenCalled();
    pending.shift()!.ok();
    await tick();
    await tick();
    expect(go).toHaveBeenCalledTimes(1);
    expect(app.loading).toBeNull();
  });

  it('opens at once when nothing it draws is still on its way', async () => {
    const { pending, go, open } = await boot();
    pending.shift()!.ok();
    await tick();
    expect(open()).toBe(false);
    expect(go).not.toHaveBeenCalled();
  });

  it('tries a picture that failed once more, and opens when the second try works', async () => {
    const { app, pending, go, open } = await boot();
    open();
    pending.shift()!.fail();
    await tick();
    await tick();
    pending.shift()!.ok();
    await tick();
    await tick();
    expect(go).toHaveBeenCalledTimes(1);
    expect(app.loading).toBeNull();
  });

  it('offline: says so, goes Home with the run kept, never opening it with a picture missing; Play later works', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const { ART_SORRY } = await import('../src/ui/App');
    const { app, assets, pending, go, open, run } = await boot();
    open();
    pending.shift()!.fail();
    await tick();
    await tick();
    pending.shift()!.fail();
    await tick();
    await tick();
    expect(go).not.toHaveBeenCalled();
    expect(app.loading).toBe(ART_SORRY);
    await vi.advanceTimersByTimeAsync(3000);
    expect(app.loading).toBeNull();
    expect(app.screen.constructor.name).toBe('HomeScreen');
    expect(app.run).toBe(run);
    expect(assets.failed.has('old_room')).toBe(true);
    // Back online, Play again.
    expect(open()).toBe(true);
    while (!pending.length) await tick();
    pending.shift()!.ok();
    await tick();
    await tick();
    expect(go).toHaveBeenCalledTimes(1);
  });

  it('a download that never ends: goes Home after the wait instead of hanging', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const { ART_WAIT } = await import('../src/ui/App');
    const { app, go, open } = await boot();
    open();
    await vi.advanceTimersByTimeAsync(ART_WAIT * 1000 + 3000);
    expect(go).not.toHaveBeenCalled();
    expect(app.loading).toBeNull();
    expect(app.screen.constructor.name).toBe('HomeScreen');
  });

  it('a run left meanwhile is not opened behind the player’s back', async () => {
    const { app, pending, go, open } = await boot();
    open();
    app.run = null;
    pending.shift()!.ok();
    await tick();
    await tick();
    expect(go).not.toHaveBeenCalled();
  });
});
