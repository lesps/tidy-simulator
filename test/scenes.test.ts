import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/data/catalog';
import { DifficultyCurve } from '../src/gen/DifficultyCurve';
import { buildSceneStop, ComposedArea, kindsFor, pxToRadius } from '../src/gen/SceneStop';
import { replay } from '../src/gen/RoomRules';
import target from '../src/data/scenes/kitchen-counter-target.json';
import sizes from '../src/data/scenes/kitchen-sizes.json';
import { KITCHEN_INTENT } from '../src/data/intent';
import { ItemData } from '../src/core/Item';
import { HOLDERS, poseClass, ROOM_BOX } from '../src/gen/SceneStop';

const manifest = JSON.parse(readFileSync('public/art/manifest.json', 'utf8')) as {
  items: Record<string, { bbox?: number[]; footprintRadius?: number; anchor?: number[] }>;
  ui: Record<string, { w: number; h: number }>;
};
const furniture = (sprite: string) => ({ w: manifest.ui[sprite]?.w ?? 0, h: manifest.ui[sprite]?.h ?? 0 });
const art = (kind: string) => manifest.items[kind]!;
const area = target as unknown as ComposedArea;
const curve = new DifficultyCurve();
const slots = area.scenes.flatMap((s) => s.slots);
const make = (t: number, seed = 'a') => buildSceneStop(area, CATALOG, curve.profileAt(t), art, `scene:${t}:${seed}`, { playouts: 32, sizes, poseOf: (k) => KITCHEN_INTENT.pose[k], furniture });
const SIZES = sizes as Record<string, number>;
const many = () => [0.2, 0.8].flatMap((t) => ['a', 'b', 'c'].map((s) => make(t, s)));
/** An item's picture as drawn, in room px of the frame: its box turned by its lean. */
const drawn = (it: ItemData) => {
  const m = art(it.kind);
  const k = (it.r * 300) / m.footprintRadius!;
  const [ax, ay] = m.anchor!;
  const [x0, y0, x1, y1] = m.bbox!;
  const t = it.tilt ?? 0;
  const pts = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => {
    const dx = (x! - ax!) * k * (it.flip ? -1 : 1);
    const dy = (y! - ay!) * k;
    return [30 + it.x * 300 + dx * Math.cos(t) - dy * Math.sin(t), 150 + it.y * 300 + dx * Math.sin(t) + dy * Math.cos(t)];
  });
  const xs = pts.map((p) => p[0]!);
  const ys = pts.map((p) => p[1]!);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys), longest: Math.max(x1! - x0!, y1! - y0!) * k };
};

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

  it("draws in the composition's order: the artist's where given, otherwise higher layers over lower ones", () => {
    const made = make(0.5);
    const key = (id: number) => made.slotOf[id]!.z ?? made.slotOf[id]!.layer * 1000 + made.slotOf[id]!.y;
    for (const it of made.spec.items) for (const o of made.spec.items) if (key(it.id) > key(o.id)) expect(it.z).toBeGreaterThan(o.z);
  });

  it('always clears: its tap order empties the room into its baskets with no tray spill', () => {
    for (const t of [0.1, 0.5, 0.9]) {
      const made = make(t);
      expect(replay(made.spec, made.witness), `t ${t}`).not.toBeNull();
    }
  });

  it('gives each kind one real size everywhere, whatever slot it fills', () => {
    // The kind drawn in a slot keeps the size it was drawn at (a few on the island are set by hand).
    for (const m of many()) for (const it of m.spec.items) {
      const s = m.slotOf[it.id]!;
      expect(drawn(it).longest, it.kind).toBeCloseTo(it.kind === s.fill ? s.size : SIZES[it.kind]!, 0);
    }
  }, 120000);

  it('fills a slot only with things that lie the same way and are about its size', () => {
    for (const m of many())
      for (const it of m.spec.items) {
        const s = m.slotOf[it.id]!;
        // The same pose as the kind drawn there, or as the slot where the drawing isn't a kind (a jar on its side lies).
        const want = CATALOG.has(s.fill) ? poseClass(KITCHEN_INTENT.pose[s.fill]) : poseClass(s.pose);
        const tipped = !CATALOG.has(s.fill) && Math.abs(s.lean) >= 60 && KITCHEN_INTENT.pose[it.kind] === 'stand';
        if (!tipped) expect(poseClass(KITCHEN_INTENT.pose[it.kind]), `${it.kind} in ${s.fill}`).toBe(want);
        const ratio = SIZES[it.kind]! / s.size;
        expect(ratio, `${it.kind} in ${s.fill}`).toBeGreaterThan(0.6);
        expect(ratio, `${it.kind} in ${s.fill}`).toBeLessThan(1.5);
      }
  }, 120000);

  it('rests things only on what can hold them: a plate, a saucer, a towel, a board, a bowl or a pan', () => {
    for (const m of many())
      for (const it of m.spec.items) {
        if (m.slotOf[it.id]!.layer < 2) continue;
        const base = drawn(it).bottom;
        const under = m.spec.items.filter((o) => o.z < it.z && m.slotOf[o.id]!.layer < m.slotOf[it.id]!.layer && Math.abs(30 + o.x * 300 - (30 + it.x * 300)) < drawn(o).right - drawn(o).left && base > drawn(o).top && base < drawn(o).bottom + 4);
        for (const o of under) expect(HOLDERS.includes(o.kind), `${it.kind} on ${o.kind}`).toBe(true);
      }
  }, 120000);

  it('keeps every thing inside the reachable room, clear of the baskets, tray and buttons', () => {
    for (const m of many())
      for (const it of m.spec.items) {
        const d = drawn(it);
        expect(d.left, it.kind).toBeGreaterThanOrEqual(ROOM_BOX.left);
        expect(d.right, it.kind).toBeLessThanOrEqual(ROOM_BOX.right);
        // The baskets end at about 140 and the tray starts at about 582, in the 690 frame on every phone.
        expect(d.top, it.kind).toBeGreaterThanOrEqual(ROOM_BOX.top);
        expect(d.bottom, it.kind).toBeLessThanOrEqual(ROOM_BOX.bottom);
      }
  }, 120000);

  it("draws a thing's shadow under it, also when it lies on its side", () => {
    for (const m of many())
      for (const it of m.spec.items) {
        const d = drawn(it);
        const g = 150 + it.ground! * 300;
        expect(g, it.kind).toBeGreaterThanOrEqual(d.top - 1);
        expect(g, it.kind).toBeLessThanOrEqual(d.bottom + 2);
      }
  }, 120000);

  it('gives twin slots the same kind, and nothing taller than the room above a shelf board', () => {
    for (const m of many()) {
      const bySlot = new Map(m.spec.items.map((it) => [m.slotOf[it.id]!.slot, it]));
      for (const it of m.spec.items) {
        const s = m.slotOf[it.id]!;
        const twin = s.twin ? bySlot.get(s.twin) : undefined;
        if (twin) expect(twin.kind, s.slot).toBe(it.kind);
        if (s.maxPx !== undefined) expect(drawn(it).bottom - drawn(it).top, `${it.kind} on a board`).toBeLessThanOrEqual(s.maxPx + 1);
      }
    }
  }, 120000);

  it("draws a bag's or crate's front over the things inside it", () => {
    for (const m of many()) {
      const fronts = (m.spec.furniture ?? []).filter((f) => f.front !== undefined);
      expect(fronts.length).toBeGreaterThan(0);
      for (const it of m.spec.items) {
        if (!m.slotOf[it.id]!.inside) continue;
        const x = 30 + it.x * 300;
        const home = fronts.find((f) => x >= f.x && x <= f.x + f.w);
        expect(home, it.kind).toBeDefined();
        expect(it.z, it.kind).toBeLessThan(home!.frontZ!);
      }
    }
  }, 120000);

  it('is never too hard at gentle stops', () => {
    for (const s of ['a', 'b']) {
      const m = make(0.2, s);
      expect(m.grade.threeStarRate, s).toBeGreaterThanOrEqual(curve.profileAt(0.2).targetBand[0]);
    }
  }, 120000);

  // The first composed picture is shallow: about half its things are covered and one in six two deep,
  // against two thirds and two in five in 0.19.4, so harder stops come out too easy. They need scenes
  // with deeper layers (stacked plates, a towel over things, a bag packed full) before this can pass.
  it('stays in its difficulty band at most stops, gentle and hard', () => {
    const runs = [0.2, 0.4, 0.6, 0.8].flatMap((t) => ['a', 'b'].map((s) => make(t, s)));
    expect(runs.filter((m) => m.inBand).length).toBeGreaterThanOrEqual(runs.length - 2);
  }, 240000);
});
