/**
 * Copies the sprites listed in an art manifest into public/art.
 * Usage: npm run art -- <art folder>   (defaults to ART_DIR or ../art)
 */
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { syncAngled, syncAngledSet } from './angled';

const src = resolve(process.argv[2] ?? process.env.ART_DIR ?? '../art');
const dest = resolve('public/art');
const manifest = JSON.parse(readFileSync(join(src, 'manifest.json'), 'utf8')) as {
  items: Record<string, { file: string; fileHD?: string }>;
  ui: Record<string, { file: string; fileHD?: string }>;
};

rmSync(dest, { recursive: true, force: true });
let count = 0;
for (const section of [manifest.items, manifest.ui]) {
  for (const entry of Object.values(section)) {
    for (const file of [entry.file, entry.fileHD]) {
      if (!file) continue;
      const to = join(dest, file);
      mkdirSync(dirname(to), { recursive: true });
      copyFileSync(join(src, file), to);
    }
    count++;
  }
}
writeFileSync(join(dest, 'manifest.json'), JSON.stringify(manifest));
console.log(`copied ${count} sprites from ${src}`);
console.log(`${syncAngled(src, dest)} angled pieces, ${syncAngledSet(src, dest)} room plans`);
