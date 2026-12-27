import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { decodePng } from '../scripts/png';
import set from '../src/data/scenes/kitchen-turned-set.json';

/**
 * The Kitchen's furniture outlines are the room's rules (what hides what), and saved runs depend on them, so
 * a re-export that only sharpens the drawing keeps them. They must still match what's drawn: no outline where
 * the picture shows nothing, and every pixel of the picture that's at least half solid inside the outline or
 * on its edge (a sharper picture moves an edge by under a pixel). The faint glow round a sharper picture's edge
 * (under half solid) is drawing, not furniture.
 */
const manifest = JSON.parse(readFileSync('public/art/manifest.json', 'utf8'));
const HALF = 128;

describe('the Kitchen furniture outlines match the pictures drawn', () => {
  for (const [name, piece] of Object.entries(set.set))
    for (const l of piece.layers as { id: string; w: number; h: number; mask: string }[])
      it(`${name} ${l.id.replace(/^.*_/, '')}`, () => {
        const info = manifest.ui[l.id];
        const png = decodePng(readFileSync(`public/art/${info.fileHD ?? info.file}`));
        const k = info.hdScale;
        const bits = Buffer.from(l.mask, 'base64');
        let empty = 0;
        let outside = 0;
        for (let j = 0; j < l.h; j++)
          for (let i = 0; i < l.w; i++) {
            const on = (i: number, j: number) => i >= 0 && j >= 0 && i < l.w && j < l.h && ((bits[(j * l.w + i) >> 3]! >> ((j * l.w + i) & 7)) & 1) === 1;
            const inMask = on(i, j);
            let most = 0;
            for (let b = 0; b < k; b++)
              for (let a = 0; a < k; a++) {
                const x = i * k + a;
                const y = j * k + b;
                if (x < png.w && y < png.h) most = Math.max(most, png.px[(y * png.w + x) * 4 + 3]!);
              }
            if (inMask && most === 0) empty++;
            if (!inMask && most >= HALF && ![-1, 0, 1].some((di) => [-1, 0, 1].some((dj) => on(i + di, j + dj)))) outside++;
          }
        expect({ empty, outside }).toEqual({ empty: 0, outside: 0 });
      });
});
