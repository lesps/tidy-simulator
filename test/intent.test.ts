import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/data/catalog';
import { RUN_ROOMS } from '../src/data/rooms';
import { DifficultyCurve } from '../src/gen/DifficultyCurve';
import { GeneratedLevel, LevelGenerator, TOP_SCALE } from '../src/gen/LevelGenerator';
import { replay } from '../src/gen/RoomRules';
import { PIECES, SCENE_ITEM, WIDE_SCENES, forView, pileSurfaces, sceneFurniture } from '../src/data/furniture';
import { KITCHEN_INTENT, Pose, ROOM_INTENT } from '../src/data/intent';
import { ItemData } from '../src/core/Item';
import { EDGE, SIDE_BY_SIDE, Surface } from '../src/gen/Settle';

const manifest = JSON.parse(readFileSync('public/art/manifest.json', 'utf8')) as {
  items: Record<string, { bbox?: number[]; footprintRadius?: number }>;
  ui: Record<string, { tops?: [number, number, number, number][] }>;
};
const topsOf = (sprite: string) => manifest.ui[sprite]?.tops;
const realHalf = (kind: string, r: number) => {
  const i = manifest.items[kind];
  return i?.bbox && i.footprintRadius ? (r * (i.bbox[3]! - i.bbox[1]!)) / 2 / i.footprintRadius : r * 0.75;
};
const aspect = (kind: string) => {
  const b = manifest.items[kind]?.bbox;
  return b ? (b[3]! - b[1]! + 1) / (b[2]! - b[0]! + 1) : 1;
};

const I = KITCHEN_INTENT;
const kitchen = RUN_ROOMS.find((r) => r.id === 'kitchen')!;
const curve = new DifficultyCurve();
const AREAS = Object.keys(WIDE_SCENES).filter((a) => a.startsWith('kitchen:'));
const pose = (k: string): Pose => I.pose[k]!;
const upright = (k: string) => pose(k) === 'stand' || pose(k) === 'round';
const tipped = (it: ItemData) => Math.abs(it.tilt ?? 0) > 0.8;

const cache = new Map<string, { made: GeneratedLevel; surfaces: Surface[]; width: number }>();
function stop(area: string, t: number) {
  const key = `${area}:${t}`;
  if (!cache.has(key)) {
    const width = WIDE_SCENES[area]!.width;
    const surfaces = pileSurfaces(area, undefined, 'a', topsOf, 'top', width);
    const gen = new LevelGenerator(CATALOG, kitchen.pool, { playouts: 24, surfaces, halfHeight: realHalf, aspect, itemScale: TOP_SCALE * SCENE_ITEM, area: width / 360, intent: I });
    cache.set(key, { made: gen.generate(`intent:${key}`, forView(curve.profileAt(t), 'top', width, SCENE_ITEM)), surfaces, width });
  }
  return cache.get(key)!;
}
const STOPS = AREAS.flatMap((a) => [0.3, 0.6].map((t) => [a, t] as const));

describe('placing with intent', () => {
  it('every Kitchen kind has a natural pose and belongs in at least one scene, and every scene has somewhere to go', () => {
    expect(ROOM_INTENT.kitchen).toBe(I);
    // What the overhead Kitchen mixes in: the big room's plan kinds come only through its plans.
    for (const k of kitchen.pool) {
      expect(I.pose[k], k).toBeDefined();
      expect(I.themes[k]?.length ?? 0, k).toBeGreaterThan(0);
    }
    const held = new Set(Object.values(I.holds).flat());
    for (const s of I.scenes) {
      expect(held.has(s.id), s.id).toBe(true);
      for (const a of s.anchors) expect(I.themes[a], `${s.id} anchor ${a}`).toContain(s.id);
    }
    for (const area of AREAS) for (const sf of pileSurfaces(area, undefined, 'a', topsOf, 'top', 640)) expect(I.holds[sf.piece ?? 'floor'], sf.piece).toBeDefined();
  });

  it('surfaces say what they are for: shelves, tops, seats, small pieces, the rug and the open floor', () => {
    const sf = pileSurfaces('kitchen:pantry', undefined, 'a', topsOf, 'top', 640);
    expect(sf.every((s) => s.purpose !== undefined)).toBe(true);
    for (const s of sf) expect(s.purpose).toBe(s.piece === 'floor' ? 'floor' : PIECES[s.piece!]!.shape);
  });

  it('upright things stand up straight, and only a few lie tipped over', () => {
    for (const [area, t] of STOPS) {
      const items = stop(area, t).made.spec.items;
      for (const it of items) {
        const a = Math.abs(it.tilt ?? 0);
        const p = pose(it.kind);
        if (p === 'stand') expect(a <= 0.1 || a > 1.2, `${area} ${it.kind} at ${a.toFixed(2)}`).toBe(true);
        if (p === 'round') expect(a, `${area} ${it.kind}`).toBeLessThanOrEqual(0.45);
        if (p === 'disc') expect(a, `${area} ${it.kind}`).toBeLessThanOrEqual(0.4);
        if (p !== 'stand') expect(tipped(it) && p !== 'long', `${area} ${it.kind} tipped`).toBe(false);
      }
      expect(items.filter((it) => pose(it.kind) === 'stand' && tipped(it)).length, `${area} ${t}`).toBeLessThanOrEqual(Math.max(1, Math.ceil(items.length / 30)));
    }
  }, 120000);

  it('food, glassware and the mixer never lie on the floor or the rug, and cutlery and lollipops lie down', () => {
    for (const [area, t] of STOPS) {
      const { made, surfaces } = stop(area, t);
      for (const it of made.spec.items) {
        const purpose = surfaces[it.surface!]!.purpose;
        if (I.offFloor.includes(it.kind)) expect(['floor', 'rug'], `${area} ${it.kind} on the ${purpose}`).not.toContain(purpose);
        if (pose(it.kind) === 'long') expect(Math.abs(it.tilt ?? 0), `${area} ${it.kind} standing`).toBeGreaterThan(1.1);
      }
      for (const k of ['apple', 'orange', 'lemon', 'red_lollipop', 'cake_stand', 'egg']) expect(I.offFloor, k).toContain(k);
    }
  }, 120000);

  it('things on furniture stay on it: nothing hangs past its sides or floats against the wall behind', () => {
    for (const [area, t] of STOPS) {
      const { made, surfaces } = stop(area, t);
      for (const it of made.spec.items) {
        const s = surfaces[it.surface!]!;
        if (s.purpose === 'floor' || s.purpose === 'rug') continue;
        expect(it.x, `${area} ${it.kind} past the left`).toBeGreaterThanOrEqual(s.x0 + it.r * 0.4);
        expect(it.x, `${area} ${it.kind} past the right`).toBeLessThanOrEqual(s.x1 - it.r * 0.4);
        const half = tipped(it) || Math.abs(it.tilt ?? 0) > 0.8 ? it.r * 0.6 : realHalf(it.kind, it.r);
        if (s.purpose !== 'shelf') expect(it.y + half, `${area} ${it.kind} against the wall`).toBeGreaterThanOrEqual(s.y0 + EDGE - 1e-6);
      }
    }
  }, 120000);

  it('the open floor only holds cookware set down from a cupboard and unpacked shopping', () => {
    expect(I.holds.floor).toEqual(['cupboard', 'shopping']);
    for (const [area, t] of STOPS) {
      const { made, surfaces } = stop(area, t);
      for (const it of made.spec.items) if (surfaces[it.surface!]!.purpose === 'floor') expect((I.themes[it.kind] ?? []).some((t) => t === 'cupboard' || t === 'shopping'), `${area} ${it.kind}`).toBe(true);
    }
  }, 120000);

  it('the same thing turns up close by only as a stack or a row', () => {
    for (const [area, t] of STOPS) {
      const items = stop(area, t).made.spec.items;
      let close = 0;
      const { surfaces } = stop(area, t);
      // A shelf's rows and a bag or crate full of the same fruit are sets in themselves.
      const shelf = (it: ItemData) => surfaces[it.surface!]!.purpose === 'shelf' || ['grocery_bag', 'kitchen_crate'].includes(surfaces[it.surface!]!.piece ?? '');
      for (const a of items) for (const b of items) if (a.id < b.id && a.kind === b.kind && !shelf(a) && Math.hypot(a.x - b.x, a.y - b.y) < (a.r + b.r) * 1.2 && Math.abs(a.ground! - b.ground!) > 0.03) close++;
      expect(close / items.length, `${area} ${t}`).toBeLessThan(0.12);
    }
  }, 120000);

  it('nothing stands on top of a mug or a jar, and plenty of upright things stand on plates, boards and towels', () => {
    for (const [area, t] of STOPS) {
      const items = stop(area, t).made.spec.items;
      for (const a of items)
        for (const b of items) {
          if (b.z! >= a.z! || !upright(a.kind) || !upright(b.kind) || tipped(a) || tipped(b) || a.surface !== b.surface) continue;
          // Fruit heaps on fruit.
          if (pose(a.kind) === 'round' && pose(b.kind) === 'round') continue;
          const sameRow = Math.abs(a.ground! - b.ground!) < 0.03;
          expect(sameRow && Math.abs(a.x - b.x) < (a.r + b.r) * SIDE_BY_SIDE - 1e-9, `${area} ${a.kind} on ${b.kind}`).toBe(false);
        }
      const up = items.filter((it) => upright(it.kind) && !tipped(it));
      const raised = up.filter((it) => it.ground! - (it.y + realHalf(it.kind, it.r)) > 0.012);
      expect(raised.length / up.length, `${area} ${t} raised`).toBeGreaterThan(0.12);
    }
  }, 120000);

  it('things gather in scenes that belong together', () => {
    for (const [area, t] of STOPS) {
      const items = stop(area, t).made.spec.items;
      const th = (k: string) => I.themes[k] ?? [];
      let near = 0;
      for (const a of items) {
        let best = items[0]!;
        let bd = Infinity;
        for (const b of items) {
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (b !== a && d < bd) [best, bd] = [b, d];
        }
        if (th(a.kind).some((x) => th(best.kind).includes(x))) near++;
      }
      // A scatter gets about one in four.
      expect(near / items.length, `${area} ${t}`).toBeGreaterThan(0.5);
    }
  }, 120000);

  it('a stop chooses its things from a few scenes', () => {
    for (const [area, t] of STOPS) {
      const items = stop(area, t).made.spec.items;
      // As few scenes as cover every thing in the stop, picked greedily.
      let left = items.map((it) => I.themes[it.kind] ?? []);
      let scenes = 0;
      while (left.length && scenes < 10) {
        const count: Record<string, number> = {};
        for (const ts of left) for (const s of ts) count[s] = (count[s] ?? 0) + 1;
        const best = Object.entries(count).sort((a, b) => b[1] - a[1])[0]![0];
        left = left.filter((ts) => !ts.includes(best));
        scenes++;
      }
      expect(scenes, `${area} ${t}`).toBeLessThanOrEqual(6);
    }
  }, 120000);

  it('shelves hold small things; the big pieces stand on a table, the rug or the floor', () => {
    for (const [area, t] of STOPS) {
      const { made, surfaces } = stop(area, t);
      for (const it of made.spec.items) {
        const purpose = surfaces[it.surface!]!.purpose;
        const size = CATALOG.get(it.kind).size;
        if (purpose === 'shelf') expect(['S', 'M'], `${area} ${it.kind} on a shelf`).toContain(size);
        if (size === 'XL' || size === 'XXL') expect(['top', 'floor', 'rug'], `${area} ${it.kind}`).toContain(purpose);
      }
    }
  }, 120000);

  it('still clears with three stars, mostly in its band, with its clutter spread across the room', () => {
    let inBand = 0;
    for (const [area, t] of STOPS) {
      const { made, width } = stop(area, t);
      const items = made.spec.items;
      expect(replay({ ...made.spec, furniture: sceneFurniture(area, 'a', 'top', width), width }, made.witness)?.size, `${area} ${t}`).toBe(items.length);
      if (made.inBand) inBand++;
      const xs = items.map((it) => 30 + it.x * 300);
      for (let k = 0; k < 3; k++) expect(xs.filter((x) => x >= (k * width) / 3 && x < ((k + 1) * width) / 3).length, `${area} third ${k}`).toBeGreaterThan(items.length * 0.08);
    }
    expect(inBand).toBeGreaterThanOrEqual(STOPS.length - 1);
  }, 120000);
});
