import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { decodePng } from '../scripts/png';
import { Level } from '../src/core/Level';
import { furnitureTop } from '../src/core/Occlusion';
import type { Item } from '../src/core/Item';
import { buildBigStop } from '../src/gen/BigStop';
import { DifficultyCurve } from '../src/gen/DifficultyCurve';
import { TURNED_SET } from '../src/data/kitchenAngled';
import { BIG_T, EYE_EASIER, TURNED_HARDER } from '../src/run/Run';

/**
 * Checks the eye's rule against the pictures themselves, not the outlines it measures: each thing's art,
 * drawn where and how big the board draws it (sized by the footprint of the picture it is drawn as), pixel by pixel, with what
 * is drawn over it and the furniture's own masks. A faded thing must be visibly covered by other things.
 */
const man = JSON.parse(readFileSync('public/art/manifest.json', 'utf8'));
const art = (k: string) => man.items[k] ?? {};
const PILE_X = 30;
const PILE_Y = 150;
const PILE_W = 300;
/** Outlines are 32 cells a side, a blocky edge that can make a thin overlap read up to 5 points more or less than the pixels do (a big cover over a small thing, such as a casserole on a wedge of cheese). */
const GRID_SLACK = 0.05;

type Pic = { w: number; h: number; a: Uint8Array; info: { w: number; h: number; anchor: [number, number]; footprintRadius?: number } };
const pics = new Map<string, Pic | null>();
function pic(id: string): Pic | null {
  if (pics.has(id)) return pics.get(id)!;
  const info = man.items[id];
  let p: Pic | null = null;
  if (info) {
    const { w, h, px } = decodePng(readFileSync(`public/art/${info.fileHD ?? info.file}`));
    const a = new Uint8Array(w * h);
    for (let i = 0; i < a.length; i++) a[i] = px[i * 4 + 3]!;
    p = { w, h, a, info };
  }
  pics.set(id, p);
  return p;
}
const foot = (id: string) => man.items[id]?.footprintRadius ?? Math.hypot(man.items[id].w, man.items[id].h) / 2;

/** Room px to a point of the thing's art, in its own art px, as the board draws it: or null off it. */
function solidAt(it: Item, x: number, y: number): boolean {
  const p = pic(it.look ?? it.kind);
  if (!p) return false;
  const scale = (it.r * PILE_W) / foot(it.look ?? it.kind);
  let dx = x - (PILE_X + it.x * PILE_W);
  let dy = (y - (PILE_Y + it.y * PILE_W)) / (it.squash ?? 1);
  const c = Math.cos(-(it.tilt ?? 0));
  const s = Math.sin(-(it.tilt ?? 0));
  [dx, dy] = [dx * c - dy * s, dx * s + dy * c];
  if (it.flip) dx = -dx;
  const u = dx / scale + p.info.anchor[0];
  const v = dy / scale + p.info.anchor[1];
  const i = Math.floor((u / p.info.w) * p.w);
  const j = Math.floor((v / p.info.h) * p.h);
  return i >= 0 && j >= 0 && i < p.w && j < p.h && p.a[j * p.w + i]! > 127;
}

/** Of a thing's drawn pixels, the share where another thing drawn over it shows (no furniture over that one). */
function visiblyCovered(lv: Level, t: Item): number {
  const p = pic(t.look ?? t.kind)!;
  const scale = (t.r * PILE_W) / foot(t.look ?? t.kind);
  const over = lv.pile.items().filter((o) => o.z > t.z && !o.hidden && Math.hypot(o.x - t.x, o.y - t.y) < (t.r + o.r) * 3);
  const furniture = lv.furniture;
  let n = 0;
  let hid = 0;
  // Sample the thing at its own art px, mapped onto the room as drawn.
  const step = 1 / 2;
  for (let v = step / 2; v < p.info.h; v += step)
    for (let u = step / 2; u < p.info.w; u += step) {
      const i = Math.floor((u / p.info.w) * p.w);
      const j = Math.floor((v / p.info.h) * p.h);
      if (p.a[j * p.w + i]! <= 127) continue;
      let dx = (u - p.info.anchor[0]) * scale * (t.flip ? -1 : 1);
      let dy = (v - p.info.anchor[1]) * scale;
      const c = Math.cos(t.tilt ?? 0);
      const s = Math.sin(t.tilt ?? 0);
      [dx, dy] = [dx * c - dy * s, dx * s + dy * c];
      const x = PILE_X + t.x * PILE_W + dx;
      const y = PILE_Y + t.y * PILE_W + dy * (t.squash ?? 1);
      n++;
      const top = furnitureTop(furniture, x, y);
      if (over.some((o) => o.z > top && solidAt(o, x, y))) hid++;
    }
  return n ? hid / n : 0;
}

describe('faded is what the eye sees', () => {
  const curve = new DifficultyCurve();
  const p = curve.profileAt(BIG_T + TURNED_HARDER - EYE_EASIER);
  const openings = ['a', 'b', 'c'].flatMap((plan) => [1, 2].map((k) => ({ plan, seed: `eye-${plan}-${k}` })));

  it.each(openings)('in plan $plan ($seed), every faded thing is visibly covered by other things, and nearly every free one is not', ({ plan, seed }) => {
    const stop = buildBigStop(seed, p, art, { plan, turned: true, set: TURNED_SET, categories: true, singles: true, eye: true });
    const lv = Level.fromSpec(stop.spec);
    const wrong: string[] = [];
    let free = 0;
    let freeButCovered = 0;
    for (const it of lv.pile.items()) {
      if (it.hidden || !pic(it.look ?? it.kind)) continue;
      const share = visiblyCovered(lv, it);
      if (!lv.pile.isFree(it.id)) {
        if (share < 0.1 - GRID_SLACK) {
          const tb = (lv.pile as any).table;
          wrong.push(`${it.look ?? it.kind} faded with ${(share * 100).toFixed(0)}% covered; rule: ${lv.pile.blockersOf(it.id).map((o) => `${o.look ?? o.kind} ${(100 * tb.of.get(it.id).hides.find((h: any) => h.by === o.id).share).toFixed(0)}% tilt ${(o.tilt ?? 0).toFixed(2)} squash ${o.squash ?? 1} flip ${!!o.flip}`).join(', ')}; me tilt ${(it.tilt ?? 0).toFixed(2)} squash ${it.squash ?? 1} flip ${!!it.flip}`);
        }
      } else {
        free++;
        if (share >= 0.1 + GRID_SLACK) freeButCovered++;
      }
    }
    expect(wrong).toEqual([]);
    expect(freeButCovered / free).toBeLessThan(0.05);
  }, 120000);
});
