// Brings the art side's angled areas in on their own (npm run art does it too).
// Run: npx vite-node scripts/sync-angled.ts [art folder]
import { resolve } from 'node:path';
import { syncAngled } from './angled';

console.log(`${syncAngled(resolve(process.argv[2] ?? process.env.ART_DIR ?? '/mnt/project-files/tidy-game/art'))} angled pieces`);
