import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createContext, runInContext } from 'node:vm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { phoneEnv, watchDownloads } from '../src/ui/Download';
import { Updates } from '../src/ui/Updates';

/**
 * The whole swap from one build to the next, with the service worker the build really writes (Workbox's,
 * run as it is) in a small stand-in for the phone around it: its cache, its network and the worker's life.
 * What it can't show is a phone's own browser doing the same.
 */

const SITE = 'https://game.test/tidy/';
const PICTURES = 12;

type Any = Record<string, any>;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** What's on the server now: one of the two builds. */
let dir = '';
const dirs: string[] = [];
/** The phone's connection: how many more files get through before it drops. */
let signal = Infinity;
/** Every file asked of the server, in order. */
let asked: string[] = [];

async function network(input: unknown): Promise<Response> {
  const url = new URL(typeof input === 'string' ? input : (input as Request).url);
  const path = url.href.replace(SITE, '').split('?')[0]!;
  await wait(4);
  if (path !== 'sw.js' && --signal < 0) throw new TypeError('offline');
  asked.push(path);
  return new Response(readFileSync(join(dir, path)), { status: 200, headers: { 'content-type': 'text/plain' } });
}

class FakeCache {
  readonly files = new Map<string, Response>();
  private key = (r: unknown) => (typeof r === 'string' ? new URL(r, SITE).href : (r as Request).url);
  match = async (r: unknown) => this.files.get(this.key(r))?.clone();
  put = async (r: unknown, res: Response) => void this.files.set(this.key(r), res);
  delete = async (r: unknown) => this.files.delete(this.key(r));
  keys = async () => [...this.files.keys()].map((url) => new Request(url));
}
const stores = new Map<string, FakeCache>();
const phoneCaches = {
  open: async (name: string) => stores.get(name) ?? (stores.set(name, new FakeCache()), stores.get(name)!),
  keys: async () => [...stores.keys()],
  has: async (name: string) => stores.has(name),
  delete: async (name: string) => stores.delete(name),
  match: async (r: unknown) => {
    for (const c of stores.values()) {
      const hit = await c.match(r);
      if (hit) return hit;
    }
    return undefined;
  },
};

/** One service worker: the build's own script, run through install and activate as a phone would. */
class FakeWorker {
  state = 'installing';
  readonly scriptURL = `${SITE}sw.js`;
  private readonly heard = new Map<string, ((e: Any) => void)[]>();
  private readonly world: Any;

  constructor(
    readonly script: string,
    reg: Any,
  ) {
    const from = dir;
    class ExtendableEvent {
      work: Promise<unknown>[] = [];
      constructor(readonly type: string) {}
      waitUntil(p: Promise<unknown>): void {
        this.work.push(p);
      }
    }
    class FetchEvent extends ExtendableEvent {
      answer?: Promise<Response>;
      constructor(readonly request: Request) {
        super('fetch');
      }
      respondWith(p: Promise<Response>): void {
        this.answer = p;
      }
    }
    const world: Any = {
      ExtendableEvent, FetchEvent, Request, Response, Headers, URL, URLSearchParams, Promise, console, setTimeout, clearTimeout, performance,
      caches: phoneCaches,
      fetch: network,
      registration: reg,
      location: new URL(this.scriptURL),
      skipWaiting: async () => {},
      clients: { claim: async () => {}, matchAll: async () => [] },
      addEventListener: (type: string, fn: (e: Any) => void) => void this.heard.set(type, [...(this.heard.get(type) ?? []), fn]),
      importScripts: (...urls: string[]) => urls.forEach((u) => runInContext(readFileSync(join(from, new URL(u, SITE).href.replace(SITE, '')), 'utf8'), world)),
    };
    world.self = world;
    this.world = createContext(world);
    runInContext(script, this.world);
  }

  private async fire(type: string): Promise<void> {
    // Workbox takes its place once its modules are in.
    await wait(5);
    const e = new this.world.ExtendableEvent(type);
    this.heard.get(type)?.forEach((fn) => fn(e));
    await Promise.all(e.work);
  }

  /** Installs and takes over, as `skipWaiting` has it do. False when it fails. */
  async live(): Promise<boolean> {
    try {
      await this.fire('install');
    } catch {
      this.state = 'redundant';
      return false;
    }
    this.state = 'activating';
    await this.fire('activate');
    this.state = 'activated';
    return true;
  }

  /** What a page gets for a file. */
  async serve(path: string): Promise<string> {
    const e = new this.world.FetchEvent(new Request(SITE + path));
    for (const fn of this.heard.get('fetch') ?? []) if (!e.answer) fn(e);
    expect(e.answer, `${path} comes from the phone, not the network`).toBeDefined();
    return (await e.answer!).text();
  }
}

/** The phone's record of the game: which worker runs it, and a look for a newer one. */
class FakeRegistration {
  readonly scope = SITE;
  installing: FakeWorker | null = null;
  active: FakeWorker | null = null;
  private listeners: (() => void)[] = [];
  addEventListener(_type: 'updatefound', fn: () => void): void {
    this.listeners.push(fn);
  }
  async update(): Promise<void> {
    const script = await (await network(`${SITE}sw.js`)).text();
    if (script === this.active?.script || this.installing) return;
    const w = (this.installing = new FakeWorker(script, this));
    this.listeners.forEach((fn) => fn());
    const ok = await w.live();
    this.installing = null;
    if (ok) this.active = w;
  }
}

/** A build of the game: its page, its code, and pictures of which the newer one redraws all but four. */
async function build(version: string): Promise<string> {
  const { generateSW } = await import('workbox-build');
  const d = mkdtempSync(join(tmpdir(), `tidy-${version}-`));
  dirs.push(d);
  mkdirSync(join(d, 'art'));
  writeFileSync(join(d, 'index.html'), `<title>${version}</title>`);
  for (let i = 0; i < PICTURES; i++) writeFileSync(join(d, 'art', `p${i}@4x.png`), i < 4 ? `same ${i}` : `${version} ${i}`);
  await generateSW({ globDirectory: d, globPatterns: ['**/*.{html,png}'], swDest: join(d, 'sw.js'), skipWaiting: true, clientsClaim: true, sourcemap: false });
  return d;
}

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

let builds: string[] = [];
beforeAll(async () => {
  // Before the page's stand-ins are in place: the build tools look at them too.
  builds = [await build('old'), await build('new')];
  const el = () => ({ style: {}, width: 0, height: 0, getContext: () => ctx, click() {}, remove() {}, addEventListener() {} });
  Object.assign(globalThis, {
    document: { createElement: el, addEventListener() {}, visibilityState: 'visible', body: { append() {} } },
    matchMedia: () => ({ matches: false }),
    location: { search: '' },
    caches: phoneCaches,
    fetch: network,
    addEventListener() {},
  });
  (globalThis as Record<string, unknown>).window ??= {};
});
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

let clock = 1;
function pass(app: Any, sec: number): void {
  for (let t = 0; t < sec; t += 0.05) {
    clock += 0.05;
    app.tick(clock);
    app.screen.update(clock);
    app.screen.draw(ctx);
  }
}

async function boot(store?: import('../src/meta/Store').Store) {
  const { CATALOG } = await import('../src/data/catalog');
  const { MemoryStore } = await import('../src/meta/Store');
  const { AssetLoader } = await import('../src/render/AssetLoader');
  const { App } = await import('../src/ui/App');
  const s = store ?? new MemoryStore();
  return { app: new App({ getContext: () => ctx } as unknown as HTMLCanvasElement, new AssetLoader('/', CATALOG), CATALOG, s) as unknown as Any, store: s };
}

function move(app: Any): void {
  const g = app.screen;
  const id = g.session.hint() ?? g.level.pile.freeItems()[0].id;
  const d: number[] = g.level.destinations(id);
  g.send(id, () => g.session.place(id, d.length ? { basket: d[0] } : 'tray'));
  pass(app, 0.6);
}

describe('from an old build to a new one, in the middle of a run', () => {
  it('finds it, loses the connection, carries on, and one tap opens the same room at the same move in the new build', async () => {
    const [old, next] = builds as [string, string];
    const reg = new FakeRegistration();
    dir = old;
    await reg.update();
    expect(await reg.active!.serve('index.html')).toContain('old');

    // A run a few moves in, on the old build.
    const { app, store } = await boot();
    app.startRun();
    await wait(80);
    pass(app, 0.3);
    for (let i = 0; i < 3; i++) move(app);
    const u = new Updates();
    app.watchUpdates(u);
    let page = 'old';
    let opened: Any | null = null;
    const env = { ...phoneEnv(SITE), wait: async () => void (await wait(2)) };
    watchDownloads(reg as unknown as ServiceWorkerRegistration, u, () => void (page = 'reloading'), () => void reg.update(), env);

    // The new build goes out. The phone finds it, and drops off the network five files in.
    dir = next;
    signal = 5;
    asked = [];
    const bars: number[] = [];
    const look = () => {
      pass(app, 0.05);
      if (u.phase === 'loading' && u.progress !== null && u.progress !== bars[bars.length - 1]) bars.push(u.progress);
    };
    const first = reg.update();
    let gone = false;
    void first.then(() => (gone = true));
    while (!gone) look(), await wait(1);
    await wait(10);
    look();
    expect(bars.length).toBeGreaterThan(2);
    expect(Math.max(...bars)).toBeLessThan(1);
    expect(u.phase).toBe('none');
    // Nothing is lost: the old build still runs the game, and play goes on.
    expect(await reg.active!.serve('index.html')).toContain('old');
    move(app);

    // Back online, it fetches only what is still missing.
    signal = Infinity;
    asked = [];
    const second = reg.update();
    let done = false;
    void second.then(() => (done = true));
    while (!done) look(), await wait(1);
    await wait(20);
    const files = asked.filter((f) => f !== 'sw.js');
    expect(files.length).toBe(1 + (PICTURES - 4) - 5);
    expect(u.phase).toBe('ready');

    // Ready, but nothing reloads until it's asked to.
    move(app);
    pass(app, 1);
    expect(page).toBe('old');
    const before = JSON.stringify(app.screen.session.toState());
    const { TAG_BOX } = await import('../src/ui/UpdateNotice');
    const at = { x: TAG_BOX.x + 40, y: TAG_BOX.y + TAG_BOX.h / 2 };
    app.screen.pointerDown(at);
    app.screen.pointerUp(at);
    expect(page).toBe('reloading');

    // The page that opens is the new build, whole, from the phone's own copy.
    signal = 0;
    expect(await reg.active!.serve('index.html')).toContain('new');
    for (let i = 0; i < PICTURES; i++) expect(await reg.active!.serve(`art/p${i}@4x.png`)).toBe(i < 4 ? `same ${i}` : `new ${i}`);
    opened = (await boot(store)).app;
    opened!.pickUp(opened!.resume.load());
    await wait(80);
    pass(opened!, 0.2);
    expect(opened!.screen.constructor.name).toBe('GameScreen');
    expect(JSON.stringify(opened!.screen.session.toState())).toBe(before);
    expect(opened!.notice.on).toBe(false);
  });
});
