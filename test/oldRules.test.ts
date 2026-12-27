import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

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
type Saved = { run: Any; level: Any };
const fixture = (v: string): Saved => (JSON.parse(readFileSync(`test/fixtures/runs-${v}.json`, 'utf8')) as Saved[])[0]!;

/** A big Kitchen run as each version saved it: 0.27 and 0.28 had no category baskets and the first plans. */
function savedBy(v: '0.27' | '0.28' | '0.29' | '0.31' | '0.32' | '0.33', midRun: boolean): Any {
  const s = fixture(v === '0.33' ? '0.33' : '0.32');
  const run = JSON.parse(JSON.stringify(s.run));
  if (v === '0.27' || v === '0.28') delete run.sorting;
  if (v !== '0.32' && v !== '0.33') delete run.turnedSet;
  if (midRun) {
    run.fresh = false;
    run.status = 'playing';
    run.level = { level: s.level, undos: 0 };
    run.fitted = { tray: 0, window: 0 };
    run.scorer = { points: 0, streak: 0 };
  } else {
    run.fresh = true;
    run.level = null;
  }
  return run;
}

async function boot(saved: Any) {
  const { CATALOG } = await import('../src/data/catalog');
  const { MemoryStore } = await import('../src/meta/Store');
  const { AssetLoader } = await import('../src/render/AssetLoader');
  const { App } = await import('../src/ui/App');
  const store = new MemoryStore();
  store.save('run', JSON.stringify(saved));
  return new App({ getContext: () => ctx } as unknown as HTMLCanvasElement, new AssetLoader('/', CATALOG), CATALOG, store) as unknown as Any;
}

const versions = ['0.27', '0.28', '0.29', '0.31', '0.32', '0.33'] as const;

describe('a new run is always a category run, whatever an earlier version saved', async () => {
  const { TURNED_SET } = await import('../src/data/kitchenAngled');
  for (const v of versions) {
    it(`${v}, saved untouched: Play gives today's run, with category baskets and today's plans`, async () => {
      const app = await boot(savedBy(v, false));
      app.enter({ x: 0, y: 0 });
      expect(app.run.state.sorting).toBe(true);
      expect(app.run.state.turnedSet ?? 1).toBe(TURNED_SET);
    });

    it(`${v}, saved mid-run: Play goes on with it as it was; New run (pause or home) gives category baskets`, async () => {
      const saved = savedBy(v, true);
      const app = await boot(saved);
      app.enter({ x: 0, y: 0 });
      expect(app.run.state.seed).toBe(saved.seed);
      expect(!!app.run.state.sorting).toBe(!!saved.sorting);
      app.newRun({ x: 0, y: 0 });
      expect(app.run.state.sorting).toBe(true);
      expect(app.run.state.turnedSet ?? 1).toBe(TURNED_SET);
      const again = await boot(saved);
      again.enter({ x: 0, y: 0 }, true);
      expect(again.run.state.sorting).toBe(true);
    });
  }
});
