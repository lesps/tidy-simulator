/**
 * Copies the sprites listed in an art manifest into public/art.
 * Usage: npm run art -- <art folder>   (defaults to ART_DIR or ../art)
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { syncAngled, syncAngledSet, syncTurnedSet } from './angled';

const src = resolve(process.argv[2] ?? process.env.ART_DIR ?? '../art');
const dest = resolve('public/art');
interface Entry {
  file: string;
  fileHD?: string;
  /** Made here, not in the art folder. */
  local?: boolean;
  /** Made here by a script of its own (scripts/cat-corner.cjs). */
  made?: string;
  zoom?: { dir: string };
}
const manifest = JSON.parse(readFileSync(join(src, 'manifest.json'), 'utf8')) as { items: Record<string, Entry>; ui: Record<string, Entry> };

// Pictures made here (the Kitchen seen through the house's window, the small icons of scripts/icons.cjs) aren't in the art folder: keep them.
const own: { section: 'items' | 'ui'; id: string; entry: Entry; files: [string, Buffer][] }[] = [];
if (existsSync(join(dest, 'manifest.json'))) {
  const was = JSON.parse(readFileSync(join(dest, 'manifest.json'), 'utf8')) as { items: Record<string, Entry>; ui: Record<string, Entry> };
  for (const section of ['items', 'ui'] as const)
    for (const [id, entry] of Object.entries(was[section]))
      if (entry.local || entry.made) {
        const tiles = entry.made && entry.zoom ? readdirSync(join(dest, entry.zoom.dir)).filter((f) => f.startsWith(`${basename(entry.file, '.png')}_z`)).map((f) => `${entry.zoom!.dir}${f}`) : [];
        own.push({ section, id, entry, files: [entry.file, entry.fileHD, ...tiles].flatMap((f) => (f ? [[f, readFileSync(join(dest, f))] as [string, Buffer]] : [])) });
      }
}

// Every picture the manifest lists must be there before anything here is removed (the art may be mid-save).
const missing = [manifest.items, manifest.ui].flatMap((section) => Object.values(section).flatMap((e) => [e.file, e.fileHD].filter((f): f is string => !!f && !existsSync(join(src, f)))));
if (missing.length) {
  console.error(`not syncing: ${missing.length} pictures the art manifest lists are missing, such as ${missing.slice(0, 3).join(', ')}`);
  process.exit(1);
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
for (const { section, id, entry, files } of own) {
  // What's made here wins, until the art folder's own is meant to take over (drop its `local` mark then).
  manifest[section][id] = entry;
  for (const [file, bytes] of files) {
    // An earlier set's folder may be gone from the art folder: make it again.
    mkdirSync(dirname(join(dest, file)), { recursive: true });
    writeFileSync(join(dest, file), bytes);
  }
}
writeFileSync(join(dest, 'manifest.json'), JSON.stringify(manifest));
console.log(`copied ${count} sprites from ${src}`);
console.log(`${syncAngled(src, dest)} angled pieces, ${syncAngledSet(src, dest)} room plans, ${syncTurnedSet(src, dest, undefined, process.env.TURNED_PLANS)} turned plans`);
