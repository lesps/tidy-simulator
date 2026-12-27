import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { decodePng } from '../scripts/png';
import { cachedSqueeze, pngsUnder } from '../scripts/squeeze';

/**
 * Every picture the site ships is the art's PNG as the build squeezes it: each must decode to exactly the
 * art's pixels, every value of every pixel, clear ones and soft edges included. Every file, not a sample.
 */
describe('the squeezed pictures are the art’s PNGs, pixel for pixel', () => {
  it('every picture under public/art, and about a third smaller', async () => {
    const files = pngsUnder('public/art');
    expect(files.length).toBeGreaterThan(2000);
    const bad: string[] = [];
    let before = 0;
    let after = 0;
    let i = 0;
    const next = async () => {
      while (i < files.length) {
        const f = files[i++]!;
        const buf = readFileSync(f);
        // Our own decoder for the RGBA PNGs; the few others (no alpha, palette) through sharp, made opaque.
        let want: Uint8Array;
        try {
          want = decodePng(buf).px;
        } catch {
          want = new Uint8Array(await sharp(buf).ensureAlpha().raw().toBuffer());
        }
        const out = await cachedSqueeze(buf);
        const got = await sharp(out).ensureAlpha().raw().toBuffer();
        before += buf.length;
        after += out.length;
        if (Buffer.compare(got, Buffer.from(want)) !== 0) bad.push(f);
      }
    };
    await Promise.all(Array.from({ length: 8 }, next));
    expect(bad).toEqual([]);
    expect(after / before).toBeLessThan(0.8);
  }, 1_200_000);
});
