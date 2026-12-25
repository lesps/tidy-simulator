import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/data/catalog';
import { Level } from '../src/core/Level';
import { DifficultyCurve } from '../src/gen/DifficultyCurve';
import { buildSceneStop, ComposedArea, kindsFor, pxToRadius } from '../src/gen/SceneStop';
import { replay } from '../src/gen/RoomRules';
import target from '../src/data/scenes/kitchen-counter-target.json';

const manifest = JSON.parse(readFileSync('public/art/manifest.json', 'utf8')) as {
  items: Record<string, { bbox?: number[]; footprintRadius?: number }>;
};
const art = (kind: string) => manifest.items[kind]!;
const area = target as unknown as ComposedArea;
const curve = new DifficultyCurve();
const slots = area.scenes.flatMap((s) => s.slots);
const make = (t: number, seed = 'a') => buildSceneStop(area, CATALOG, curve.profileAt(t), art, `scene:${t}:${seed}`, { playouts: 32 });

describe('a stop built from hand-composed scenes', () => {
  it('reads every kind a slot accepts from the catalog, groups included', () => {
    for (const s of slots) {
      const kinds = kindsFor(s.kinds, CATALOG);
      expect(kinds.length, `${s.fill}: ${s.kinds.join(', ')}`).toBeGreaterThan(0);
      for (const k of kinds) expect(CATALOG.has(k), k).toBe(true);
    }
    expect(kindsFor(['cookies'], CATALOG).sort()).toEqual(['choc_chip_cookie', 'oatmeal_cookie', 'sugar_cookie']);
    expect(kindsFor(['orchard fruit'], CATALOG).length).toBeGreaterThan(1);
  });

  it('sizes each thing so its longest side is the slot size', () => {
    const r = pxToRadius(art('red_mug'), 36);
    const m = art('red_mug');
    const longest = (Math.max(m.bbox![2]! - m.bbox![0]!, m.bbox![3]! - m.bbox![1]!) * r * 300) / m.footprintRadius!;
    expect(longest).toBeCloseTo(36, 0);
  });

  it('puts each thing in its own slot, of a kind the slot accepts, and keeps twins alike', () => {
    const made = make(0.5);
    const byFill = new Map(slots.map((s) => [s, kindsFor(s.kinds, CATALOG)]));
    for (const it of made.spec.items) {
      const s = made.slotOf[it.id]!;
      expect(byFill.get(s)!, `${s.fill}`).toContain(it.kind);
      expect(Math.abs(30 + it.x * 300 - s.x)).toBeLessThan(4);
    }
    expect(made.spec.items.length % 3).toBe(0);
    expect(made.spec.baskets.flat().length).toBe(made.spec.items.length);
  });

  it('draws higher layers over lower ones, so what covers what comes from the composition', () => {
    const made = make(0.5);
    const lv = Level.fromSpec(made.spec);
    for (const it of made.spec.items) for (const o of made.spec.items) {
      const a = made.slotOf[it.id]!;
      const b = made.slotOf[o.id]!;
      if (a.layer > b.layer && lv.pile.get(it.id)!.overlaps(lv.pile.get(o.id)!)) expect(it.z).toBeGreaterThan(o.z);
    }
  });

  it('always clears: its tap order empties the room into its baskets with no tray spill', () => {
    for (const t of [0.1, 0.5, 0.9]) {
      const made = make(t);
      expect(replay(made.spec, made.witness), `t ${t}`).not.toBeNull();
    }
  });

  it('stays in its difficulty band at gentle stops', () => {
    for (const s of ['a', 'b']) expect(make(0.2, s).inBand, s).toBe(true);
  }, 120000);

  // The first composed picture is shallow: about half its things are covered and one in six two deep,
  // against two thirds and two in five in 0.19.4, so harder stops come out too easy. They need scenes
  // with deeper layers (stacked plates, a towel over things, a bag packed full) before this can pass.
  it.todo('stays in its difficulty band at hard stops');
});
