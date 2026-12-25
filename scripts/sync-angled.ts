// Copies the angled Kitchen into the game: the art's target slots, and the furniture and backdrop that
// export_angled.py rendered into public/art/angled (their layers, places and solid masks), with manifest entries.
// Run: npx vite-node scripts/sync-angled.ts [art folder]
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ART = process.argv[2] ?? '/mnt/project-files/tidy-game/art';
const target = JSON.parse(readFileSync(join(ART, 'angled-kitchen-target.json'), 'utf8'));
writeFileSync('src/data/scenes/kitchen-angled-target.json', JSON.stringify(target) + '\n');
const art = JSON.parse(readFileSync('public/art/angled/angled.json', 'utf8'));
writeFileSync('src/data/scenes/kitchen-angled-art.json', JSON.stringify(art) + '\n');
const manifest = JSON.parse(readFileSync('public/art/manifest.json', 'utf8'));
const bg = art.background;
manifest.ui[bg.id] = { file: bg.file, fileHD: bg.file, hdScale: bg.hdScale, name: 'Kitchen (angled)', w: bg.w, h: bg.h, anchor: [0, 0], view: 'angled', room: 'kitchen' };
for (const p of art.pieces)
  for (const l of p.layers) manifest.ui[l.id] = { file: l.file, fileHD: l.file, hdScale: p.hdScale, name: `${p.name} ${l.layer}`, w: p.w, h: p.hpx, anchor: [0, 0], view: 'angled', room: 'kitchen' };
writeFileSync('public/art/manifest.json', JSON.stringify(manifest));
console.log(`${target.slots.length} slots, ${art.pieces.length} pieces`);
