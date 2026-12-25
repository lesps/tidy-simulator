// Copies the art side's composed Kitchen area into the game: the target picture's slots in room px, with
// what only the per-scene files carry (inside, on, maxPx, required, twin) merged in slot by slot, and the
// one px size per kind. Run: npx vite-node scripts/sync-scenes.ts [art folder]
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ART = process.argv[2] ?? '/mnt/project-files/tidy-game/art';
const OUT = 'src/data/scenes';
const target = JSON.parse(readFileSync(join(ART, 'kitchen-target.json'), 'utf8'));
const dir = join(ART, 'scenes', 'kitchen');
const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
const EXTRA = ['inside', 'on', 'maxPx', 'required', 'twin'] as const;
// The per-scene file's own slot id, which a twin names.
const ID = 'id';

// A scene's slots in the per-scene files, in order: the dresser's boards come one file each.
const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
for (const scene of target.scenes) {
  const key = slug(scene.scene.replace(':', ''));
  const mine = files.filter((f) => f.startsWith(key.split('_')[0]!) && key.split('_').slice(1, 3).every((w: string) => f.includes(w)));
  const slots = mine.flatMap((f) => {
    const j = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    return [...j.slots, ...(j.spill?.slots ?? [])];
  });
  if (slots.length !== scene.slots.length) {
    console.warn(`${scene.scene}: ${slots.length} slots in ${mine.join(', ') || 'no file'} against ${scene.slots.length}; extras skipped`);
    continue;
  }
  scene.slots.forEach((s: Record<string, unknown>, i: number) => {
    for (const k of EXTRA) if (slots[i][k] !== undefined) s[k] = slots[i][k];
    s.slot = slots[i][ID];
  });
}
writeFileSync(join(OUT, 'kitchen-counter-target.json'), JSON.stringify(target, null, 1) + '\n');
const sizes = JSON.parse(readFileSync(join(ART, 'scenes', 'kitchen-sizes.json'), 'utf8'));
writeFileSync(join(OUT, 'kitchen-sizes.json'), JSON.stringify(sizes.px, null, 1) + '\n');
console.log(`${target.scenes.length} scenes, ${target.scenes.reduce((a: number, s: { slots: unknown[] }) => a + s.slots.length, 0)} slots`);
// The scenes themselves, each relative to its own surface, for building angled stops from stories.
writeFileSync(join(OUT, 'kitchen-scenes.json'), JSON.stringify(files.map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8'))), null, 1) + '\n');
