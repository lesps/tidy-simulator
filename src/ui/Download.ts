import type { Updates } from './Updates';

/** How often the download is looked at, in ms. */
export const STEP = 300;
/** A download with no new file for this long, in ms, is no longer shown. */
export const PATIENCE = 20_000;
/** After a failed one, how long until the next look for a new version, in ms. */
export const RETRY = 5 * 60_000;

/** The parts of the phone a download is watched through. */
export interface DownloadEnv {
  text(url: string): Promise<string>;
  /** Every file stored now, by the name it's stored under. */
  stored(): Promise<Set<string>>;
  has(key: string): Promise<boolean>;
  wait(ms: number): Promise<void>;
}

/**
 * The files a version is made of, read from its service worker's script (`{url:"…",revision:"…"}`), as
 * the names Workbox stores them under and in the order it fetches them: one at a time, from the top.
 */
export function filesIn(script: string, sw: string): string[] {
  const list = script.matchAll(/\{\s*"?url"?:\s*"([^"]+)",\s*"?revision"?:\s*(?:"([^"]+)"|null)\s*\}/g);
  return [...list].map(([, url, revision]) => {
    const u = new URL(url!, sw);
    if (revision) u.searchParams.set('__WB_REVISION__', revision);
    return u.href;
  });
}

/**
 * Follows a new version's download to its end and tells `u` how much of it is in: files that have really
 * been stored, out of those this phone didn't have when it began. True once the version has taken over,
 * false if it failed. Files a failed try stored are kept, so the next one carries on from there.
 */
export async function follow(worker: { readonly state: string }, u: Updates, env: DownloadEnv, sw: string): Promise<boolean> {
  u.found();
  let need: string[] = [];
  try {
    const stored = await env.stored();
    need = filesIn(await env.text(sw), sw).filter((k) => !stored.has(k));
  } catch {
    // The list can't be read: it's still coming, only how far along is not known.
  }
  let n = 0;
  if (need.length) u.at(0);
  for (let still = 0; worker.state === 'installing'; ) {
    await env.wait(STEP);
    const was = n;
    while (n < need.length && (await env.has(need[n]!))) n++;
    if (n > was) {
      still = 0;
      u.at(n / need.length);
    } else if ((still += STEP) >= PATIENCE) u.gone();
  }
  if (worker.state !== 'redundant') u.at(1);
  while (worker.state === 'installed' || worker.state === 'activating') await env.wait(STEP);
  if (worker.state === 'activated') return true;
  u.gone();
  return false;
}

/** The game's own offline copy, as Workbox keeps it. */
export function phoneEnv(scope: string): DownloadEnv {
  let cache: Cache | null = null;
  const open = async () => {
    const name = cache ? null : (await caches.keys()).find((k) => k.includes('-precache-') && k.endsWith(scope));
    if (name) cache = await caches.open(name);
    return cache;
  };
  return {
    text: async (url) => {
      const r = await fetch(url, { cache: 'no-store' });
      if (!r.ok) throw new Error(`${r.status}`);
      return r.text();
    },
    stored: async () => new Set(((await (await open())?.keys()) ?? []).map((r) => r.url)),
    has: async (key) => !!(await (await open())?.match(key)),
    wait: (ms) => new Promise((r) => setTimeout(r, ms)),
  };
}

/**
 * Watches for new versions for as long as the page lives. `reload` loads the page into one that has
 * arrived. A failed download is looked for again after a while, and as soon as the phone is back online.
 */
export function watchDownloads(reg: ServiceWorkerRegistration, u: Updates, reload: () => void, check: () => void, env = phoneEnv(reg.scope)): void {
  let last: ServiceWorker | null = null;
  const look = () => {
    const w = reg.installing;
    // The very first download is the offline copy of the version on screen, not news.
    if (!w || w === last || !reg.active) return;
    last = w;
    void follow(w, u, env, w.scriptURL).then((ok) => (ok ? u.ready(reload) : void setTimeout(check, RETRY)));
  };
  reg.addEventListener('updatefound', look);
  addEventListener('online', check);
  look();
}
