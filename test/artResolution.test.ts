import { describe, expect, it } from 'vitest';
import { ART_SHARP, PHONE_PX, shortOfPixels } from '../scripts/artCheck';
import { KITCHEN_TURNED } from '../src/data/kitchenAngled';

describe("the Kitchen's item art, on a phone", () => {
  it('finds a drawing with fewer pixels than it covers, and passes one with enough', () => {
    const s = Object.values(KITCHEN_TURNED.slots).flat().find((x) => !x.look)!;
    const covered = Math.ceil(s.px * 1.12 * PHONE_PX);
    const art = (px: number) => ({ items: { [s.id]: { w: px / 4, h: px / 4, fileHD: 'x', hdScale: 4 } } });
    expect(shortOfPixels(art(covered * 0.5)).map((x) => x.id)).toContain(s.id);
    expect(shortOfPixels(art(covered * 2)).map((x) => x.id)).not.toContain(s.id);
  });

  it('has as many pixels as each drawing covers, once the sharper art is in (until then, lists what falls short)', () => {
    const short = shortOfPixels();
    if (ART_SHARP) expect(short.map((x) => `${x.id} ${x.has}/${x.needs}`)).toEqual([]);
    else console.info(`${short.length} Kitchen drawings short of a phone's pixels; worst: ${short.slice(0, 5).map((x) => `${x.id} ${(x.needs / x.has).toFixed(1)}x`).join(', ')}`);
  });
});
