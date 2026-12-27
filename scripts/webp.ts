import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

/**
 * The pictures ship as lossless WebP, made from the art's PNGs when the site is built, so the art folder
 * stays PNG. Lossless: every pixel decodes to the same alpha, and the same colour wherever it shows at all
 * (`test/webpArt.test.ts` checks every file; a fully clear pixel's colour can't be drawn). About 40% of
 * the PNG's size.
 */
export async function toWebp(png: Buffer): Promise<Buffer> {
  return sharp(png).webp({ lossless: true, effort: 6 }).toBuffer();
}

const CACHE = 'node_modules/.cache/tidy-webp';

/** `toWebp`, kept by the PNG's hash so a second build converts only what changed. */
export async function cachedWebp(png: Buffer): Promise<Buffer> {
  const key = createHash('sha1').update(png).digest('hex');
  const file = join(CACHE, `${key}.webp`);
  if (existsSync(file)) return readFileSync(file);
  const out = await toWebp(png);
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(file, out);
  return out;
}

export function pngsUnder(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...pngsUnder(p));
    else if (name.endsWith('.png')) out.push(p);
  }
  return out;
}

/** Turns every PNG under `dir` into WebP beside it and removes the PNG, a few at a time. */
export async function convertTree(dir: string, together = 8): Promise<{ files: number; png: number; webp: number }> {
  const files = pngsUnder(dir);
  let png = 0;
  let webp = 0;
  let next = 0;
  const worker = async () => {
    while (next < files.length) {
      const f = files[next++]!;
      const buf = readFileSync(f);
      const out = await cachedWebp(buf);
      writeFileSync(f.replace(/\.png$/, '.webp'), out);
      unlinkSync(f);
      png += buf.length;
      webp += out.length;
    }
  };
  await Promise.all(Array.from({ length: together }, worker));
  return { files: files.length, png, webp };
}
