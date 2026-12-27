import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { minimatch } from 'minimatch';
import { OFFLINE_GLOBS, packFiles } from '../scripts/offline';

describe('the offline download', () => {
  it('holds every picture the game draws, as the build ships it in WebP: the sharp copy of each sprite, or the sprite where it has none; the rooms on hold come later', () => {
    const man = JSON.parse(readFileSync('public/art/manifest.json', 'utf8')) as Record<'items' | 'ui', Record<string, { file: string; fileHD?: string }>>;
    const kept = (f: string) => OFFLINE_GLOBS.some((g) => minimatch(f, g));
    const later = new Set(packFiles(man as never));
    const missing = [...Object.values(man.items), ...Object.values(man.ui)]
      .filter((e) => !later.has(e.fileHD ?? e.file))
      .map((e) => `art/${(e.fileHD ?? e.file).replace(/\.png$/, '.webp')}`)
      .filter((f) => !kept(f));
    expect(missing).toEqual([]);
  });
});
