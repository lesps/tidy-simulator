import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { decodePng } from '../scripts/png';
import { cachedWebp, pngsUnder } from '../scripts/webp';

/**
 * Every picture the site ships is the WebP the build makes from the art's PNG: each must decode to exactly
 * the PNG's pixels, every file, not a sample. Exactly means the same alpha everywhere and the same colour
 * wherever a pixel shows at all, soft edges included. A fully clear pixel's colour can't be drawn (a browser
 * keeps pictures premultiplied, so it reads back as 0, 0, 0, 0 either way), and libwebp stores it as it
 * packs best, so it isn't compared.
 */
const same = (a: Uint8Array, b: Uint8Array) => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 4) {
    if (a[i + 3] !== b[i + 3]) return false;
    if (a[i + 3] !== 0 && (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2])) return false;
  }
  return true;
};

describe('the WebP pictures are the PNGs, pixel for pixel', () => {
  it('every picture under public/art', async () => {
    const files = pngsUnder('public/art');
    expect(files.length).toBeGreaterThan(2000);
    const bad: string[] = [];
    let png = 0;
    let webp = 0;
    let i = 0;
    const next = async () => {
      while (i < files.length) {
        const f = files[i++]!;
        const buf = readFileSync(f);
        // Our own decoder for the RGBA PNGs; the few others (no alpha, palette) through sharp, made opaque.
        let want: { w: number; h: number; px: Uint8Array };
        try {
          want = decodePng(buf);
        } catch {
          const r = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
          want = { w: r.info.width, h: r.info.height, px: new Uint8Array(r.data) };
        }
        const out = await cachedWebp(buf);
        const got = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        png += buf.length;
        webp += out.length;
        if (got.info.width !== want.w || got.info.height !== want.h || !same(want.px, got.data)) bad.push(f);
      }
    };
    await Promise.all(Array.from({ length: 8 }, next));
    expect(bad).toEqual([]);
    expect(webp / png).toBeLessThan(0.6);
  }, 1_200_000);
});
