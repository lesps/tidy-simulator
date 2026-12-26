// Brings the art side's angled areas in on their own (npm run art does it too).
// Run: npx vite-node scripts/sync-angled.ts [art folder]
import { resolve } from 'node:path';
import { syncAngled, syncAngledSet, syncTurnedSet } from './angled';

const src = resolve(process.argv[2] ?? process.env.ART_DIR ?? '/mnt/project-files/tidy-game/art');
console.log(`${syncAngled(src)} angled pieces, ${syncAngledSet(src)} room plans, ${syncTurnedSet(src)} turned plans`);
