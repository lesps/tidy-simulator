import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DownloadEnv, filesIn, follow, PATIENCE, STEP } from '../src/ui/Download';
import { Updates } from '../src/ui/Updates';

const SW = 'https://game.test/tidy/sw.js';
const FILES = ['index.html', 'assets/a.js', 'art/one.png', 'art/two.png', 'art/three.png'];
const script = `define(["./workbox-1"],function(e){"use strict";e.precacheAndRoute([${FILES.map((f, i) => `{url:"${f}",revision:${i === 1 ? 'null' : `"r${i}"`}}`).join(',')}],{})});`;
const keys = filesIn(script, SW);

/** A phone's side of a download: what's stored, and a worker whose state the test moves on as time passes. */
function phone(opts: { stored?: string[]; at: (tick: number, stored: Set<string>, worker: { state: string }) => void; text?: () => Promise<string> }) {
  const stored = new Set(opts.stored ?? []);
  const worker = { state: 'installing' };
  let tick = 0;
  const env: DownloadEnv = {
    text: opts.text ?? (async () => script),
    stored: async () => new Set(stored),
    has: async (k) => stored.has(k),
    wait: async () => void opts.at(++tick, stored, worker),
  };
  return { env, worker };
}

/** Follows a download and writes down everything the notice was told. */
async function told(p: ReturnType<typeof phone>) {
  const u = new Updates();
  const seen: (string | number | null)[] = [];
  const note = () => {
    const now = u.phase === 'loading' ? u.progress : u.phase;
    if (seen[seen.length - 1] !== now) seen.push(now);
  };
  u.watch(note);
  const done = await follow(p.worker, u, p.env, SW);
  return { u, seen, done };
}

describe('the list of files in a new version', () => {
  it('is read from its worker script as the names they are stored under', () => {
    expect(keys).toEqual([
      'https://game.test/tidy/index.html?__WB_REVISION__=r0',
      'https://game.test/tidy/assets/a.js',
      'https://game.test/tidy/art/one.png?__WB_REVISION__=r2',
      'https://game.test/tidy/art/two.png?__WB_REVISION__=r3',
      'https://game.test/tidy/art/three.png?__WB_REVISION__=r4',
    ]);
    expect(filesIn('nothing here', SW)).toEqual([]);
  });

  it('is read from what the build really writes', async () => {
    const { generateSW } = await import('workbox-build');
    const dir = mkdtempSync(join(tmpdir(), 'sw-'));
    try {
      writeFileSync(join(dir, 'index.html'), '<p>hi</p>');
      writeFileSync(join(dir, 'pic@4x.png'), 'png');
      writeFileSync(join(dir, 'app-Dwv40Mcv.js'), 'let a = 1;');
      await generateSW({ globDirectory: dir, globPatterns: ['**/*.{html,png,js}'], swDest: join(dir, 'sw.js'), dontCacheBustURLsMatching: /^app-/ });
      const got = filesIn(readFileSync(join(dir, 'sw.js'), 'utf8'), SW).map((k) => k.replace(/=[0-9a-f]{32}$/, '=md5')).sort();
      expect(got).toEqual(['https://game.test/tidy/app-Dwv40Mcv.js', 'https://game.test/tidy/index.html?__WB_REVISION__=md5', 'https://game.test/tidy/pic@4x.png?__WB_REVISION__=md5']);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
});

describe('following a download', () => {
  it('counts only the files this phone lacks, as they arrive, and ends full', async () => {
    const p = phone({
      stored: [keys[2]!],
      at: (t, stored, w) => {
        const next = keys.find((k) => !stored.has(k));
        if (next) stored.add(next);
        else w.state = 'activated';
        void t;
      },
    });
    const { seen, done } = await told(p);
    expect(seen).toEqual([null, 0, 0.25, 0.5, 0.75, 1]);
    expect(done).toBe(true);
  });

  it('never moves unless a file has really arrived', async () => {
    const p = phone({
      at: (t, stored, w) => {
        if (t === 5) stored.add(keys[0]!);
        if (t === 9) w.state = 'activated';
      },
    });
    expect((await told(p)).seen).toEqual([null, 0, 0.2, 1]);
  });

  it('a download that fails goes away, and the next try carries on from the files it kept', async () => {
    const kept: string[] = [];
    const first = phone({
      at: (t, stored, w) => {
        if (t <= 3) {
          stored.add(keys[t - 1]!);
          kept.push(keys[t - 1]!);
        } else w.state = 'redundant';
      },
    });
    const a = await told(first);
    expect(a.done).toBe(false);
    expect(a.seen[a.seen.length - 1]).toBe('none');
    expect(a.u.waiting).toBe(false);
    const second = phone({
      stored: kept,
      at: (_t, stored, w) => {
        const next = keys.find((k) => !stored.has(k));
        if (next) stored.add(next);
        else w.state = 'activated';
      },
    });
    expect((await told(second)).seen).toEqual([null, 0, 0.5, 1]);
  });

  it('one that stands still is not left on screen at a percentage, and shows again when it moves', async () => {
    const still = Math.ceil(PATIENCE / STEP);
    const p = phone({
      at: (t, stored, w) => {
        if (t === 1) stored.add(keys[0]!);
        if (t === still + 5) stored.add(keys[1]!);
        if (t === still + 6) w.state = 'activated';
      },
    });
    expect((await told(p)).seen).toEqual([null, 0, 0.2, 'none', 0.4, 1]);
  });

  it('says a version is coming even when the list can not be read, with no made-up progress', async () => {
    const p = phone({
      text: () => Promise.reject(new Error('offline')),
      at: (t, _s, w) => {
        if (t === 3) w.state = 'activated';
      },
    });
    expect((await told(p)).seen).toEqual([null, 1]);
  });

  it('a version that is thrown away after its download goes away too', async () => {
    const p = phone({
      at: (t, stored, w) => {
        keys.forEach((k) => stored.add(k));
        w.state = t < 3 ? 'installed' : 'redundant';
      },
    });
    const { seen, done } = await told(p);
    expect(seen).toEqual([null, 0, 1, 'none']);
    expect(done).toBe(false);
  });
});
