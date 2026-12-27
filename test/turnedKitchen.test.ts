import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Level } from '../src/core/Level';
import { KITCHEN } from '../src/data/rooms';
import { TOOLS } from '../src/data/tools';
import { Run, TURNED_HARDER } from '../src/run/Run';
import { KITCHEN_TURNED, KITCHEN_TURNED_1, KITCHEN_TURNED_2, KITCHEN_TURNED_3, TURNED_SET } from '../src/data/kitchenAngled';
import { buildBigStop } from '../src/gen/BigStop';
import { DifficultyCurve } from '../src/gen/DifficultyCurve';
import { drawnBox, ROOM_BOX } from '../src/gen/SceneStop';
import { replay } from '../src/gen/RoomRules';
import { ROOM_WINDOW } from '../src/render/Layout';
import { shownShare } from '../src/core/Occlusion';

const man = JSON.parse(readFileSync('public/art/manifest.json', 'utf8'));
const art = (k: string) => man.items[k] ?? {};
const curve = new DifficultyCurve();

describe("the art side's turned Kitchen, as synced", () => {
  it('has three plans with a turned camera, and the art’s own draw order for every thing and piece', () => {
    expect(Object.keys(KITCHEN_TURNED.plans).sort()).toEqual(['a', 'b', 'c']);
    expect(KITCHEN_TURNED.camera?.theta).toBe(32);
    for (const [key, plan] of Object.entries(KITCHEN_TURNED.plans)) {
      const slots = KITCHEN_TURNED.slots[key]!;
      expect(slots.length).toBeGreaterThan(270);
      expect(slots.every((s) => s.rank !== undefined)).toBe(true);
      expect(Object.values(plan.pieces).every((p) => p.ranks?.body !== undefined)).toBe(true);
    }
  });

  it('draws its turned items with their own sprites, scaled as the plain sprite would be', () => {
    const turned = Object.values(KITCHEN_TURNED.slots).flat().filter((s) => s.look);
    expect(new Set(turned.map((s) => s.id)).size).toBeGreaterThanOrEqual(12);
    for (const s of turned) {
      expect(s.look).toBe(`turned_${s.id}`);
      expect(man.items[s.look!]).toBeDefined();
      // Things lying flat (boards, trays, cloths) are foreshortened at the turned camera, so the kawaii set's
      // turned drawings of them run down to a little over half the plain picture's longest side.
      expect(s.lookPx! / s.px).toBeGreaterThan(0.5);
      expect(s.lookPx! / s.px).toBeLessThan(1.6);
    }
  });
});

describe('the turned plans by version', () => {
  it('keeps the earlier turned plans, under their own pictures, for runs started on them', () => {
    expect(TURNED_SET).toBe(4);
    const first = Object.values(KITCHEN_TURNED_1.plans).map((p) => p.room.id);
    const second = Object.values(KITCHEN_TURNED_2.plans).map((p) => p.room.id);
    const third = Object.values(KITCHEN_TURNED_3.plans).map((p) => p.room.id);
    const now = Object.values(KITCHEN_TURNED.plans).map((p) => p.room.id);
    expect(first.every((id) => id.startsWith('trn_'))).toBe(true);
    expect(second.every((id) => id.startsWith('trn2_'))).toBe(true);
    expect(third.every((id) => id.startsWith('trn3_'))).toBe(true);
    expect(now.every((id) => id.startsWith('trn4_'))).toBe(true);
    for (const id of [...first, ...second, ...third, ...now]) expect(man.ui[id]).toBeDefined();
    // Earlier plans' pictures are kept by the art sync, which replaces only what the art folder lists.
    for (const id of [...first, ...second, ...third]) expect(man.ui[id].local).toBe(true);
    // Every piece an earlier set draws is still there.
    for (const data of [KITCHEN_TURNED_1, KITCHEN_TURNED_2, KITCHEN_TURNED_3]) for (const p of Object.values(data.set)) for (const l of p.layers as { id: string }[]) expect(man.ui[l.id], l.id).toBeDefined();
  });

  it('builds a run from the plans it started on', () => {
    const old = buildBigStop('v1', curve.profileAt(0.5), art, { plan: 'a', turned: true });
    const second = buildBigStop('v2', curve.profileAt(0.5), art, { plan: 'a', turned: true, set: 2 });
    const now = buildBigStop('v3', curve.profileAt(0.5), art, { plan: 'a', turned: true, set: TURNED_SET });
    expect(old.spec.backdrop?.sprite).toBe('trn_kitchen_plan_a_room');
    expect(second.spec.backdrop?.sprite).toBe('trn2_kitchen_plan_a_room');
    expect(now.spec.backdrop?.sprite).toBe('trn4_kitchen_plan_a_room');
    expect(buildBigStop('v3', curve.profileAt(0.5), art, { plan: 'a', turned: true, set: 3 }).spec.backdrop?.sprite).toBe('trn3_kitchen_plan_a_room');
  }, 60000);
});

describe('a run keeps the camera it started with', () => {
  const setup = { seed: 'cam', trinkets: [], perk: null, areas: KITCHEN.areas, pool: TOOLS.map((t) => t.id), big: 'kitchen:counter', only: true, plans: ['a'] };
  it('a new run is turned, through a save; a run from before stays square-on', () => {
    const r = Run.start({ ...setup, turned: true, turnedSet: TURNED_SET });
    expect(r.state.turned).toBe(true);
    expect(r.state.turnedSet).toBe(TURNED_SET);
    const back = Run.fromState(JSON.parse(JSON.stringify(r.toState())), new Set(KITCHEN.areas.map((a) => a.id)))!;
    expect(back.state.turned).toBe(true);
    expect(back.state.turnedSet).toBe(TURNED_SET);
    // A turned run from 0.27 has no set: it keeps the first turned plans.
    const first = Run.fromState(JSON.parse(JSON.stringify(Run.start({ ...setup, turned: true }).toState())), new Set(KITCHEN.areas.map((a) => a.id)))!;
    expect(first.state.turnedSet).toBeUndefined();
    const old = Run.fromState(JSON.parse(JSON.stringify(Run.start(setup).toState())), new Set(KITCHEN.areas.map((a) => a.id)))!;
    expect(old.state.turned).toBeUndefined();
    // It leaves out things hidden behind others, so it starts harder to match.
    expect(r.profileFor().t - Run.start(setup).profileFor().t).toBeCloseTo(TURNED_HARDER);
  });
});

describe('the big Kitchen at the turned camera', () => {
  const stops = (['a', 'b', 'c'] as const).map((plan) => {
    const t0 = Date.now();
    const stop = buildBigStop(`turned:${plan}`, curve.profileAt(0.5), art, { plan, turned: true, set: TURNED_SET });
    return { plan, stop, ms: Date.now() - t0 };
  });

  it('is its own room, clears, and every thing can be brought between the shelf and the tray', () => {
    for (const { plan, stop } of stops) {
      expect(stop.spec.backdrop?.sprite).toBe(`trn4_kitchen_plan_${plan}_room`);
      // Its floor runs on below the art in strips whose boards line up.
      expect(stop.spec.backdrop?.floor).toBe(106);
      expect(stop.spec.items.length).toBeGreaterThan(200);
      expect(replay(stop.spec, stop.witness)).not.toBeNull();
      const lv = Level.fromSpec(stop.spec);
      // Across: the whole plan, shown 1.12 times larger.
      expect(stop.spec.width).toBe(Math.round(640 * 1.12));
      for (const it of stop.spec.items) {
        const box = drawnBox(lv.pile.get(it.id)!, art(it.look ?? it.kind));
        // Under the shelf at the top of the room, and up out from behind the tray at full drag.
        expect(box.top + (box.bottom - box.top) / 2).toBeGreaterThan(ROOM_WINDOW.top);
        expect(box.bottom - lv.below).toBeLessThan(ROOM_WINDOW.bottom + (box.bottom - box.top) / 2);
        expect(box.bottom).toBeLessThanOrEqual(ROOM_BOX.bottom + lv.below);
      }
    }
  }, 240000);

  it('leaves nothing free to take that the things in front of it hide almost wholly', () => {
    for (const { stop } of stops) {
      const lv = Level.fromSpec(stop.spec);
      const all = lv.pile.items();
      const free = all.filter((it) => lv.pile.blockersOf(it.id).length === 0);
      for (const it of free) expect(shownShare(it, all, []), `${it.kind} at ${it.x.toFixed(2)},${it.y.toFixed(2)}`).toBeGreaterThanOrEqual(0.2);
    }
  });

  it('shows things no smaller than the square-on room did', () => {
    const square = buildBigStop('size:a', curve.profileAt(0.5), art, { plan: 'a' });
    const median = (stop: typeof square) => {
      const lv = Level.fromSpec(stop.spec);
      const px = lv.pile.items().map((it) => { const b = drawnBox(it, art(it.look ?? it.kind)); return Math.max(b.right - b.left, b.bottom - b.top); }).sort((a, b) => a - b);
      return px[Math.floor(px.length / 2)]!;
    };
    // Within 2 px: the kawaii set draws flat things foreshortened at the turned camera.
    for (const { stop } of stops) expect(median(stop)).toBeGreaterThanOrEqual(median(square) - 2);
  });

  it('leaves no crate, box, bag or basket bare: each has things in it, and none is left out of the room', () => {
    for (const { plan, stop } of stops) {
      const holders = Object.keys(KITCHEN_TURNED.plans[plan]!.pieces).filter((n) => 'inside' in KITCHEN_TURNED.set[n]!.surfaces);
      expect(holders.length).toBeGreaterThan(6);
      const drawn = new Map((stop.spec.furniture ?? []).map((f) => [f.sprite, f]));
      const inside = new Map<string, number>();
      for (const s of stop.slotOf) if (s.piece && s.inside) inside.set(s.piece, (inside.get(s.piece) ?? 0) + 1);
      for (const h of holders) {
        const f = drawn.get(`trn4_kitchen_set_${h}_body`);
        expect(f, `${plan}: ${h} drawn`).toBeDefined();
        // One standing past the room's edge may be empty: its things would be out of reach.
        if (f!.x >= 0 && f!.x + f!.w <= stop.spec.width!) expect(inside.get(h) ?? 0, `${plan}: things in ${h}`).toBeGreaterThan(0);
      }
    }
  });

  it('shows turned things as drawn: not leaned, flipped or squashed', () => {
    const turned = stops.flatMap(({ stop }) => stop.spec.items.filter((it) => it.look?.startsWith('turned_')));
    expect(turned.length).toBeGreaterThan(10);
    for (const it of turned) {
      expect(it.tilt ?? 0).toBe(0);
      expect(it.flip).toBeFalsy();
      expect(it.squash).toBeUndefined();
    }
  });

  it('lands near its band, quickly', () => {
    const [lo, hi] = curve.profileAt(0.5).targetBand;
    for (const { stop, ms } of stops) {
      expect(stop.grade.threeStarRate).toBeGreaterThanOrEqual(lo - 0.1);
      expect(stop.grade.threeStarRate).toBeLessThanOrEqual(hi + 0.1);
      expect(ms).toBeLessThan(30000);
    }
  });
});
