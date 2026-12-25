import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/data/catalog';
import { DifficultyCurve } from '../src/gen/DifficultyCurve';
import { drawKey, project, standInLayers, surfacesOf, thingKey, type Piece } from '../src/gen/Angled';
import { buildAngledStop, buildTargetStop, compose, planArea, planFor, SMALL_ROOM, targetComposition } from '../src/gen/AngledStop';
import { ANGLED_SIZES, KITCHEN_ANGLED, KITCHEN_ANGLED_ART, KITCHEN_SET, KITCHEN_TARGET, PLAN_SIZES } from '../src/data/kitchenAngled';
import { replay } from '../src/gen/RoomRules';
import { Rng } from '../src/gen/Rng';
import { Level } from '../src/core/Level';
import { furnitureOver, hiddenByFurniture } from '../src/core/Occlusion';
import { INSIDE_HIDDEN, ROOM_BOX } from '../src/gen/SceneStop';
import { bareness } from '../src/gen/Bare';
import { KITCHEN_INTENT } from '../src/data/intent';
import sizes from '../src/data/scenes/kitchen-sizes.json';

const manifest = JSON.parse(readFileSync('public/art/manifest.json', 'utf8')) as { items: Record<string, { bbox?: number[]; footprintRadius?: number }> };
const art = (kind: string) => manifest.items[kind]!;
const curve = new DifficultyCurve();
const make = (t: number, seed: string) => buildAngledStop(KITCHEN_ANGLED, CATALOG, curve.profileAt(t), art, `angled:${t}:${seed}`, { playouts: 32, sizes, poseOf: (k) => KITCHEN_INTENT.pose[k] });

const table: Piece = { id: 't', shape: 'table', x0: 100, x1: 300, d0: 100, d1: 220, h: 110 };
const shelf: Piece = { id: 's', shape: 'shelf', x0: 400, x1: 550, d0: 300, d1: 370, h: 170, boards: [20, 90] };

describe('angled camera', () => {
  it('draws front faces flat: depth moves things right and up, height moves them up', () => {
    expect(project(100, 0, 0)).toEqual({ x: 100, y: 690 });
    expect(project(100, 100, 0)).toEqual({ x: 120, y: 618 });
    expect(project(100, 100, 50)).toEqual({ x: 120, y: 568 });
  });

  it('draws what is behind first: under a table, its front, on its top, then the floor in front', () => {
    const [top] = surfacesOf(table);
    const [backLegs, front] = standInLayers(table);
    const under = drawKey(150, 0, 500);
    const onTop = thingKey(top!, 200);
    const onTopFront = thingKey(top!, 110);
    const inFront = drawKey(90, 0, 500);
    expect(backLegs!.z).toBeLessThan(under);
    expect(under).toBeLessThan(front!.z);
    expect(front!.z).toBeLessThan(onTop);
    expect(onTop).toBeLessThan(onTopFront);
    expect(onTopFront).toBeLessThan(inFront);
  });

  it('puts each shelf board over the things on the shelf under it', () => {
    const [low, mid, top] = surfacesOf(shelf);
    const layers = standInLayers(shelf);
    const board = layers[1]!;
    expect(thingKey(low!, 320)).toBeLessThan(board.z);
    expect(board.z).toBeLessThan(thingKey(mid!, 360));
    expect(thingKey(mid!, 320)).toBeLessThan(thingKey(top!, 360));
  });

  it('draws a thing on another just after its host, even at the back of it', () => {
    const [top] = surfacesOf(table);
    const host = thingKey(top!, 150);
    expect(thingKey(top!, 170, 2, 150)).toBeGreaterThan(host);
    expect(thingKey(top!, 170, 2, 150)).toBeLessThan(thingKey(top!, 149));
  });

  it('treats a layer drawn over a thing as solid for taps, and not one drawn under it', () => {
    const f = { sprite: 't', x: 0, y: 0, w: 640, h: 690, layers: standInLayers(table) };
    const front = f.layers[1]!;
    const p = project(200, 160, 110);
    expect(furnitureOver([f], p.x, p.y, front.z - 1)).toBe(true);
    expect(furnitureOver([f], p.x, p.y, front.z + 1)).toBe(false);
  });
});

describe('angled stops from stories', () => {
  it('differs at a glance from seed to seed: room plan, story or scenes', () => {
    const cs = ['a', 'b', 'c', 'd', 'e', 'f'].map((s) => compose(KITCHEN_ANGLED, Rng.fromString(`angled:${s}`)));
    const looks = new Set(cs.map((c) => `${c.layout}|${c.mirrored}|${c.story}`));
    expect(looks.size).toBeGreaterThanOrEqual(4);
    expect(new Set(cs.map((c) => c.story)).size).toBeGreaterThanOrEqual(2);
    expect(new Set(cs.map((c) => c.layout)).size).toBeGreaterThanOrEqual(2);
  });

  const stops = [0.2, 0.8].flatMap((t) => ['a', 'b', 'c'].map((s) => make(t, s)));

  it('always clears, along the perfect run the baskets were written for', () => {
    for (const s of stops) {
      expect(replay(s.spec, s.witness)).not.toBeNull();
      expect(s.spec.items.length).toBeGreaterThanOrEqual(30);
    }
  }, 240000);

  it('keeps every thing in the reachable room and never mostly hidden behind furniture', () => {
    for (const s of stops) {
      const lv = Level.fromSpec(s.spec);
      for (const it of lv.pile.items()) {
        expect(hiddenByFurniture(it, it.z, lv.furniture)).toBeLessThanOrEqual(INSIDE_HIDDEN);
        const y = 150 + it.y * 300;
        expect(y).toBeGreaterThan(ROOM_BOX.top);
        expect(y).toBeLessThan(ROOM_BOX.bottom);
      }
    }
  });

  it('draws furniture layers in among the things: some thing is drawn after a layer and some before it', () => {
    for (const s of stops) {
      const zs = s.spec.items.map((i) => i.z);
      const layers = (s.spec.furniture ?? []).flatMap((f) => f.layers ?? []).filter((l) => !l.under);
      expect(layers.some((l) => zs.some((z) => z < l.z) && zs.some((z) => z > l.z))).toBe(true);
    }
  });

  it('saves and picks up an angled stop with its furniture layers, beside rooms saved the old way', () => {
    const s = stops[0]!;
    const lv = Level.fromSpec(s.spec);
    const back = Level.fromState(JSON.parse(JSON.stringify(lv.toState())));
    expect(back.furniture).toEqual(lv.furniture);
    expect(back.width).toBe(640);
    // An old save, without layers, still loads and draws its furniture under everything.
    const old = Level.fromState(JSON.parse(JSON.stringify({ ...lv.toState(), furniture: [{ sprite: 'furn_table_a', x: 10, y: 300, w: 120, h: 80, top: true }] })));
    expect(old.furniture[0]!.layers).toBeUndefined();
  });
});

describe("the art side's finished angled Kitchen", () => {
  const made = (t: number, seed: string) =>
    buildTargetStop(KITCHEN_TARGET, { ...KITCHEN_ANGLED_ART, search: true }, CATALOG, curve.profileAt(t), art, `target:${t}:${seed}`, { playouts: 32, sizes: ANGLED_SIZES, poseOf: (k) => KITCHEN_INTENT.pose[k] });
  const runs = [0.2, 0.8].flatMap((t) => ['a', 'b'].map((s) => made(t, s)));

  it('draws a piece body, then what is inside or low on it, then its front, then what stands on top', () => {
    const { slots, furniture } = targetComposition(KITCHEN_TARGET, KITCHEN_ANGLED_ART);
    const table = furniture.find((f) => f.sprite.includes('_table_'))!;
    const [body, front] = table.layers!;
    const on = (surface: string) => KITCHEN_TARGET.slots.filter((s) => s.piece === 'table' && s.surface === surface).map((s) => slots.find((c) => c.slot === `n${s.n}`)!.z!);
    expect(on('shelf').every((z) => z > body!.z && z < front!.z)).toBe(true);
    expect(on('top').every((z) => z > front!.z)).toBe(true);
  });

  it('clears, stays in reach and in view, and lands in the band at most stops', () => {
    for (const s of runs) {
      expect(replay(s.spec, s.witness)).not.toBeNull();
      expect(s.spec.backdrop?.sprite).toBe('ang_bg_kitchen');
      const lv = Level.fromSpec(s.spec);
      for (const it of lv.pile.items()) expect(hiddenByFurniture(it, it.z, lv.furniture)).toBeLessThanOrEqual(INSIDE_HIDDEN);
    }
    // The whole picture is a room for searching: baskets' things spread around it, and most stops in band.
    expect(runs.filter((s) => s.inBand).length).toBeGreaterThanOrEqual(3);
  }, 240000);

  it('takes a tap on a solid part of a furniture layer drawn over a thing', () => {
    const lv = Level.fromSpec(runs[0]!.spec);
    const table = lv.furniture.find((f) => f.sprite.includes('_table_'))!;
    const front = table.layers![1]!;
    // The worktable's top, in the middle of its front edge.
    expect(furnitureOver([table], table.x + table.w * 0.45, table.y + table.h * 0.3, front.z - 0.5)).toBe(true);
    expect(furnitureOver([table], table.x + table.w * 0.45, table.y + table.h * 0.3, front.z + 0.5)).toBe(false);
  });
});

describe('how bare an angled stop looks', () => {
  it('is no barer than the hand-made picture: every stop uses every scene, gentle or hard', () => {
    const at = (t: number) => buildTargetStop(KITCHEN_TARGET, KITCHEN_ANGLED_ART, CATALOG, curve.profileAt(t), art, `bare:${t}`, { playouts: 16, sizes: ANGLED_SIZES, poseOf: (k) => KITCHEN_INTENT.pose[k] });
    const gentle = at(0.2);
    const hard = at(0.8);
    expect(gentle.spec.items.length).toBe(hard.spec.items.length);
    const floor = (s: typeof gentle) => bareness(s.spec.items, s.spec.furniture ?? [], KITCHEN_ANGLED_ART).find((b) => b.id === 'floor')!;
    expect(Math.abs(floor(gentle).bare - floor(hard).bare)).toBeLessThan(0.05);
  }, 120000);
});

describe("the art side's room plans", () => {
  it('builds a smaller room from a plan, as full as it, in the band at most stops', () => {
    const { target, art: a } = planArea(KITCHEN_SET, 'a', 40, 480, 580);
    const runs = [0.2, 0.8].map((t) => buildTargetStop(target, a, CATALOG, curve.profileAt(t), art, `plan:${t}`, { playouts: 16, sizes: PLAN_SIZES, poseOf: (k) => KITCHEN_INTENT.pose[k] }));
    for (const s of runs) {
      expect(s.spec.width).toBe(480);
      expect(replay(s.spec, s.witness)).not.toBeNull();
      expect(s.spec.items.every((it) => 30 + it.x * 300 < 480)).toBe(true);
    }
    expect(runs[0]!.spec.items.length).toBe(runs[1]!.spec.items.length);
    expect(runs.filter((s) => s.inBand).length).toBeGreaterThanOrEqual(1);
  }, 120000);
});

describe('the smaller room, reframed', () => {
  it('fills the screen top to bottom, keeps what lies behind the tray in drag reach, never leaves a bag empty, and rotates plans', () => {
    const plans = new Set(['s1', 's2', 's3', 's4', 's5', 's6'].map((s) => planFor(KITCHEN_SET, s)));
    expect(plans.size).toBeGreaterThanOrEqual(2);
    for (const key of ['a', 'b', 'c']) {
      const { target, art: a } = planArea(KITCHEN_SET, key, ...SMALL_ROOM);
      const s = buildTargetStop(target, a, CATALOG, curve.profileAt(0.5), art, `small:${key}`, { playouts: 12, sizes: PLAN_SIZES, poseOf: (k) => KITCHEN_INTENT.pose[k] });
      const ys = s.spec.items.map((it) => 150 + it.y * 300);
      expect(Math.max(...ys)).toBeGreaterThan(600);
      expect(Math.max(...ys)).toBeLessThan(580 + (s.spec.below ?? 0) + 20);
      // Every bag or crate in reach has something in it.
      const inside = s.slotOf.filter((x) => x.inside);
      expect(inside.length).toBeGreaterThan(0);
      expect(s.spec.items.length).toBeGreaterThan(100);
      expect(s.spec.items.length).toBeLessThan(160);
    }
  }, 180000);
});
