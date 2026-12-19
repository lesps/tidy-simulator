import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Level } from '../src/core/Level';
import { CATALOG } from '../src/data/catalog';
import { PLAN } from '../src/data/plan';
import { RUN_ROOMS } from '../src/data/rooms';
import { DifficultyCurve } from '../src/gen/DifficultyCurve';
import { LevelGenerator } from '../src/gen/LevelGenerator';
import { Rng } from '../src/gen/Rng';
import { applyRule, replay } from '../src/gen/RoomRules';
import { AREA_FURNITURE, PIECES, STYLES, pileSurfaces, sceneFurniture } from '../src/data/furniture';
import { PILE_HEIGHT } from '../src/gen/LevelGenerator';
import { ItemData } from '../src/core/Item';

const manifest = JSON.parse(readFileSync('public/art/manifest.json', 'utf8')) as {
  items: Record<string, unknown>;
  ui: Record<string, { slots?: Record<string, [number, number]>; keepsakeSpots?: [number, number][] }>;
};
const art = (id: string) => id in manifest.items || id in manifest.ui;

describe('rooms', () => {
  it('every room item is in the catalog, and no item belongs to two rooms', () => {
    const seen = new Set<string>();
    for (const room of RUN_ROOMS)
      for (const k of room.kinds) {
        expect(CATALOG.has(k)).toBe(true);
        expect(seen.has(k)).toBe(false);
        seen.add(k);
      }
    const areas = RUN_ROOMS.flatMap((r) => r.areas.map((a) => a.id));
    expect(new Set(areas).size).toBe(areas.length);
  });

  it('every room has its art, keepsakes and house pictures in the manifest', () => {
    const slots = manifest.ui.ui_house_frame?.slots ?? {};
    for (const room of RUN_ROOMS) {
      for (const id of room.art) expect(art(id), id).toBe(true);
      for (const a of room.areas) expect(art(`keepsake_${a.id.split(':')[1]}`), a.id).toBe(true);
      for (const state of ['before', 'after']) {
        expect(manifest.ui[`${state}_${room.id}`]?.keepsakeSpots?.length, `${state}_${room.id}`).toBe(room.areas.length);
      }
      expect(slots[room.id], room.id).toBeTruthy();
    }
  });

  it('every room but the Kitchen is a house plan node, and later rooms cost more', () => {
    const costs = RUN_ROOMS.slice(1).map((r) => PLAN.find((n) => n.id === `room_${r.id}`)?.cost ?? -1);
    expect(costs.every((c) => c > 0)).toBe(true);
    expect([...costs].sort((a, b) => a - b)).toEqual(costs);
  });

  it('every room makes levels its witness clears with 3 stars', () => {
    const curve = new DifficultyCurve();
    for (const room of RUN_ROOMS.slice(1)) {
      const gen = new LevelGenerator(CATALOG, room.pool, { playouts: 30 });
      for (const t of [0.1, 0.6]) {
        const { spec, witness } = gen.generate(`${room.id}:${t}`, curve.profileAt(t));
        const lv = Level.fromSpec(spec);
        for (const id of witness) expect(lv.tap(id)[0]?.type).not.toBe('blocked');
        expect(lv.isComplete && lv.overflows === 0, room.id).toBe(true);
      }
    }
  });
});

describe('room twists', () => {
  const curve = new DifficultyCurve();
  const twisted = (room: (typeof RUN_ROOMS)[number], seed: string, t = 0.5) => {
    const made = new LevelGenerator(CATALOG, room.pool, { playouts: 20 }).generate(seed, curve.profileAt(t));
    return applyRule(room.rule, made, CATALOG, room.kinds, Rng.fromString(`${seed}:rule`));
  };

  it('every twisted room makes levels whose perfect run still clears with 3 stars, and the twist shows up', () => {
    const seen: Record<string, number> = {};
    for (const room of RUN_ROOMS.filter((r) => r.rule)) {
      for (let i = 0; i < 6; i++) {
        const { spec, witness } = twisted(room, `${room.id}:${i}`, i / 6);
        expect(replay(spec, witness), `${room.id}:${i}`).not.toBeNull();
        const s = JSON.stringify(spec);
        const shows = { categories: s.includes('cat:'), pairs: s.includes('"flip"') || room.twistKinds.some((k) => spec.baskets.flat().includes(k)), drawers: s.includes('drawer:'), fragile: s.includes('"fragile"'), dust: s.includes('"dusty"'), chest: s.includes('"chest"'), boxes: (spec.boxes ?? []).length > 0 }[room.rule!];
        if (shows) seen[room.rule!] = (seen[room.rule!] ?? 0) + 1;
      }
    }
    for (const rule of ['categories', 'pairs', 'drawers', 'fragile', 'dust', 'chest', 'boxes']) expect(seen[rule] ?? 0, rule).toBeGreaterThanOrEqual(4);
  });

  it('saves and loads a twisted level exactly, mid-way through', () => {
    for (const room of RUN_ROOMS.filter((r) => r.rule)) {
      const { spec, witness } = twisted(room, `save:${room.id}`);
      const lv = Level.fromSpec(spec);
      for (const s of witness.slice(0, Math.floor(witness.length / 2))) lv.step(s);
      const again = Level.fromState(JSON.parse(JSON.stringify(lv.toState())));
      expect(again.toState()).toEqual(lv.toState());
      for (const s of witness.slice(Math.floor(witness.length / 2))) again.step(s);
      expect(again.isComplete && again.overflows === 0, room.id).toBe(true);
    }
  });
});

describe('twist rules', () => {
  const item = (id: number, kind: string, x: number, z: number, extra: Partial<ItemData> = {}): ItemData => ({ id, kind, x, y: 0.5, z, r: 0.08, ...extra });

  it('a category slot takes any kind of that category, and only those', () => {
    const lv = Level.fromSpec({
      trayCapacity: 5,
      window: 1,
      categories: { red_book: 'read', blue_book: 'read' },
      items: [item(0, 'blue_book', 0.2, 0), item(1, 'red_book', 0.5, 0), item(2, 'fern', 0.8, 0)],
      baskets: [['cat:read', 'cat:read', 'fern']],
    });
    expect(lv.destinations(0)).toEqual([0]);
    lv.tap(0);
    lv.tap(1);
    lv.tap(2);
    expect(lv.isComplete).toBe(true);
    expect(lv.queue.baskets[0]!.got).toEqual(['blue_book', 'red_book', 'fern']);
  });

  it('dust comes off on the first tap; the second puts it away', () => {
    const lv = Level.fromSpec({ trayCapacity: 5, window: 1, items: [item(0, 'a', 0.2, 0, { dusty: true })], baskets: [['a']] });
    expect(lv.tap(0)[0]?.type).toBe('dusted');
    expect(lv.tap(0)[0]?.type).toBe('toBasket');
    expect(lv.isComplete).toBe(true);
  });

  it('a fragile item bounces off the tray', () => {
    const lv = Level.fromSpec({ trayCapacity: 5, window: 1, items: [item(0, 'a', 0.2, 0), item(1, 'b', 0.6, 0, { fragile: true })], baskets: [['a'], ['b']] });
    expect(lv.tap(1)).toEqual([{ type: 'refused', itemId: 1, reason: 'fragile' }]);
    expect(lv.tray.size).toBe(0);
  });

  it('a box takes items from the pile but not from the tray', () => {
    const lv = Level.fromSpec({ trayCapacity: 5, window: 1, boxes: [1], items: [item(0, 'a', 0.2, 0), item(1, 'b', 0.6, 0), item(2, 'b', 0.9, 0)], baskets: [['a'], ['b', 'b']] });
    lv.tap(1);
    expect(lv.tray.size).toBe(1);
    lv.tap(0);
    expect(lv.tray.size).toBe(1);
    expect(lv.place(1, { basket: 1 })[0]).toEqual({ type: 'refused', itemId: 1, reason: 'box' });
    expect(lv.destinations(2)).toEqual([1]);
  });

  it('a drawer hides its items until opened, and the chest opens only with its key', () => {
    const lv = Level.fromSpec({
      trayCapacity: 5,
      window: 2,
      containers: [
        { id: 'drawer:0', kind: 'drawer', x: 0.2, y: 0.5, open: false },
        { id: 'chest', kind: 'chest', x: 0.8, y: 0.5, open: false },
      ],
      items: [item(0, 'a', 0.2, 0, { hidden: 'drawer:0' }), item(1, 'key', 0.5, 0, { opens: 'chest' }), item(2, 'b', 0.8, 0, { hidden: 'chest' })],
      baskets: [['a', 'key'], ['b']],
    });
    expect(lv.tap(0)).toEqual([]);
    expect(lv.pile.freeItems().map((i) => i.id)).toEqual([1]);
    expect(lv.open('chest')[0]?.type).toBe('refused');
    expect(lv.open('drawer:0')).toEqual([{ type: 'opened', container: 'drawer:0', itemIds: [0] }]);
    expect(lv.tap(1).find((e) => e.type === 'opened')).toEqual({ type: 'opened', container: 'chest', itemIds: [2] });
    lv.tap(0);
    lv.tap(2);
    expect(lv.isComplete).toBe(true);
  });
});

describe('furniture', () => {
  it('every area has a rug, a big piece and a small piece, with surfaces inside the pile', () => {
    for (const room of RUN_ROOMS)
      for (const area of room.areas) {
        const f = AREA_FURNITURE[area.id];
        expect(f, area.id).toBeDefined();
        expect(f!.map((x) => PIECES[x.piece]!.shape)[0]).toBe('rug');
        const surfaces = pileSurfaces(area.id);
        expect(surfaces.length, area.id).toBeGreaterThanOrEqual(4);
        for (const s of surfaces) {
          expect(s.x0, area.id).toBeGreaterThanOrEqual(0);
          expect(s.x1, area.id).toBeLessThanOrEqual(1);
          expect(s.y0, area.id).toBeGreaterThan(0);
          expect(s.y1, area.id).toBeLessThanOrEqual(PILE_HEIGHT);
          if (s.spill !== undefined) expect(surfaces[s.spill]!.y0).toBeGreaterThan(s.y1);
        }
      }
  });

  it('clutter rests on the furniture, the floor and each other, and the room still ends empty', () => {
    const curve = new DifficultyCurve();
    const h = (r: number) => r * 0.75;
    let leaning = 0;
    for (const room of RUN_ROOMS) {
      const area = room.areas[1]!;
      const surfaces = pileSurfaces(area.id);
      const made = new LevelGenerator(CATALOG, room.pool, { playouts: 10, surfaces }).generate(`furniture:${room.id}`, curve.profileAt(0.5));
      const ruled = applyRule(room.rule, made, CATALOG, room.kinds, Rng.fromString('r'));
      const spec = { ...ruled.spec, furniture: sceneFurniture(area.id, 'b') };
      const items = spec.items;
      for (const it of items) {
        const bottom = it.y + h(it.r);
        const onGround = surfaces.some((s) => it.x >= s.x0 - 0.05 && it.x <= s.x1 + 0.05 && bottom >= s.y0 - 1e-6 && bottom <= s.y1 + 1e-6);
        const onItem = items.some((o) => o.z < it.z && Math.abs(o.x - it.x) <= (o.r + it.r) * 0.62 + 1e-9 && bottom >= o.y - h(o.r) - 1e-6 && bottom <= o.y + h(o.r) + 1e-6);
        expect(onGround || onItem, `${area.id} item ${it.id} floats`).toBe(true);
        if (Math.abs(it.tilt ?? 0) > 0.1) leaning++;
      }
      // Nothing is drawn over something it neither lies on nor stands in front of (a few pixels of lean allowed).
      for (const a of items)
        for (const b of items) {
          if (a.z <= b.z || (a.x - b.x) ** 2 + (a.y - b.y) ** 2 >= ((a.r + b.r) * 0.8) ** 2) continue;
          expect(a.y + h(a.r), `${area.id}: ${a.id} over ${b.id}`).toBeGreaterThanOrEqual(b.y - h(b.r) - 0.03);
        }
      const done = replay(spec, ruled.witness);
      expect(done, room.id).not.toBeNull();
      // Every item ends in a basket: nothing is left lying in the room.
      expect(done!.size, room.id).toBe(spec.items.length);
      const lv = Level.fromSpec(spec);
      expect(lv.furniture.map((f) => f.sprite)).toEqual(AREA_FURNITURE[area.id]!.map((f) => `furn_${f.piece}_b`));
      expect(Level.fromState(JSON.parse(JSON.stringify(lv.toState()))).furniture).toEqual(lv.furniture);
      expect(Level.fromState(JSON.parse(JSON.stringify(lv.toState()))).pile.items().map((i) => i.tilt)).toEqual(lv.pile.items().map((i) => i.tilt));
      expect(lv.clone().furniture).toEqual(lv.furniture);
    }
    expect(leaning).toBeGreaterThan(20);
  });

  it('a manifest entry can move a piece\'s surfaces', () => {
    const area = 'kitchen:pantry';
    const plain = pileSurfaces(area);
    const moved = pileSurfaces(area, (sprite) => (sprite.startsWith('furn_pantry_shelf') ? [[0.2, 0.3, 0.8, 0.4]] : undefined));
    expect(moved.length).toBe(plain.length - 2);
    expect(STYLES.map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });
});
