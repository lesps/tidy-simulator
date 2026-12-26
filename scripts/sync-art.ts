/**
 * Copies the sprites listed in an art manifest into public/art.
 * Usage: npm run art -- <art folder>   (defaults to ART_DIR or ../art)
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { syncAngled, syncAngledSet, syncTurnedSet } from './angled';

const src = resolve(process.argv[2] ?? process.env.ART_DIR ?? '../art');
const dest = resolve('public/art');
interface Entry {
  file: string;
  fileHD?: string;
  /** Made here, not in the art folder. */
  local?: boolean;
}
const manifest = JSON.parse(readFileSync(join(src, 'manifest.json'), 'utf8')) as { items: Record<string, Entry>; ui: Record<string, Entry> };

// Pictures made here (the Kitchen seen through the house's window, the small icons of scripts/icons.cjs) aren't in the art folder: keep them.
const own: Record<string, { entry: Entry; files: [string, Buffer][] }> = {};
if (existsSync(join(dest, 'manifest.json'))) {
  const was = JSON.parse(readFileSync(join(dest, 'manifest.json'), 'utf8')) as { ui: Record<string, Entry> };
  for (const [id, entry] of Object.entries(was.ui)) if (entry.local) own[id] = { entry, files: [entry.file, entry.fileHD].flatMap((f) => (f ? [[f, readFileSync(join(dest, f))] as [string, Buffer]] : [])) };
}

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
for (const [id, { entry, files }] of Object.entries(own)) {
  // What's made here wins, until the art folder's own is meant to take over (drop its `local` mark then).
  manifest.ui[id] = entry;
  for (const [file, bytes] of files) writeFileSync(join(dest, file), bytes);
}
writeFileSync(join(dest, 'manifest.json'), JSON.stringify(manifest));
console.log(`copied ${count} sprites from ${src}`);
console.log(`${syncAngled(src, dest)} angled pieces, ${syncAngledSet(src, dest)} room plans, ${syncTurnedSet(src, dest)} turned plans`);
