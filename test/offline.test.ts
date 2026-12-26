import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { minimatch } from 'minimatch';
import { OFFLINE_GLOBS } from '../scripts/offline';

describe('the offline download', () => {
  it('holds every picture the game draws: the sharp copy of each sprite, or the sprite where it has none', () => {
    const man = JSON.parse(readFileSync('public/art/manifest.json', 'utf8')) as Record<'items' | 'ui', Record<string, { file: string; fileHD?: string }>>;
    const kept = (f: string) => OFFLINE_GLOBS.some((g) => minimatch(f, g));
    const missing = [...Object.values(man.items), ...Object.values(man.ui)].map((e) => `art/${e.fileHD ?? e.file}`).filter((f) => !kept(f));
    expect(missing).toEqual([]);
  });
});
