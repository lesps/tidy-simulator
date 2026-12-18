/** Generates the campaign levels into src/data/levels.json. Run after changing the generator. */
import { writeFileSync } from 'node:fs';
import { CATALOG } from '../src/data/catalog';
import { ROOMS } from '../src/data/rooms';
import { DifficultyCurve } from '../src/gen/DifficultyCurve';
import { LevelGenerator, LevelSpec } from '../src/gen/LevelGenerator';
import { campaignSeed } from '../src/levels/LevelSource';

const curve = new DifficultyCurve();
const out: Record<string, LevelSpec[]> = {};
ROOMS.forEach((room, r) => {
  const gen = new LevelGenerator(CATALOG, room.kinds, { playouts: 400 });
  out[room.id] = [];
  for (let n = 0; n < room.levelCount; n++) {
    const profile = curve.forLevel(r * room.levelCount + n);
    // Re-roll the seed a few times so every campaign level lands in its difficulty band.
    let g = gen.generate(campaignSeed(room, n), profile);
    for (let k = 1; !g.inBand && k <= 16; k++) g = gen.generate(`${campaignSeed(room, n)}#${k}`, profile);
    out[room.id]!.push(g.spec);
    const band = profile.targetBand;
    console.log(
      `${room.id} ${String(n + 1).padStart(2)}: ${g.spec.items.length} items, ${g.spec.baskets.length} baskets, ` +
        `3-star ${g.grade.threeStarRate.toFixed(2)} (band ${band.map((b) => b.toFixed(2)).join('-')})${g.inBand ? '' : ' OUT OF BAND'}`,
    );
  }
});
writeFileSync('src/data/levels.json', JSON.stringify(out));
