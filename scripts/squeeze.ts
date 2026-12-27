import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

/**
 * The pictures ship as the art's PNGs squeezed losslessly when the site is built (zlib at its strongest,
 * each row's filter picked to pack best), so the art folder stays as it is. A squeezed file is used only
 * when it decodes to exactly the same pixels, every value of every pixel, and is smaller; otherwise the
 * art's own file ships. About a third smaller overall, and as quick to decode (`test/squeezeArt.test.ts`).
 */
export async function squeezePng(png: Buffer): Promise<Buffer> {
  const out = await sharp(png).png({ compressionLevel: 9, adaptiveFiltering: true, palette: false }).toBuffer();
  if (out.length >= png.length) return png;
  const [a, b] = await Promise.all([sharp(png).ensureAlpha().raw().toBuffer(), sharp(out).ensureAlpha().raw().toBuffer()]);
  return Buffer.compare(a, b) === 0 ? out : png;
}

const CACHE = 'node_modules/.cache/tidy-squeeze';

/** `squeezePng`, kept by the art file's hash so a second build squeezes only what changed. */
export async function cachedSqueeze(png: Buffer): Promise<Buffer> {
  const key = createHash('sha1').update(png).digest('hex');
  const file = join(CACHE, `${key}.png`);
  if (existsSync(file)) return readFileSync(file);
  const out = await squeezePng(png);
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

/** Squeezes every PNG under `dir` in place, a few at a time. */
export async function squeezeTree(dir: string, together = 8): Promise<{ files: number; before: number; after: number }> {
  const files = pngsUnder(dir);
  let before = 0;
  let after = 0;
  let next = 0;
  const worker = async () => {
    while (next < files.length) {
      const f = files[next++]!;
      const buf = readFileSync(f);
      const out = await cachedSqueeze(buf);
      if (out !== buf) writeFileSync(f, out);
      before += buf.length;
      after += out.length;
    }
  };
  await Promise.all(Array.from({ length: together }, worker));
  return { files: files.length, before, after };
}
