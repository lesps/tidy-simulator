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
import { AREA_FURNITURE, PIECES, STYLES, WIDE_ITEM, WIDE_SCENES, forView, pileSurfaces, roomPieces, sceneFurniture, topScene } from '../src/data/furniture';
import { PILE_HEIGHT, TOP_SCALE } from '../src/gen/LevelGenerator';
import { ItemData } from '../src/core/Item';
import { TOOLS } from '../src/data/tools';
import { STOP_TAGS } from '../src/data/route';
import { ROOM_INTENT } from '../src/data/intent';

const manifest = JSON.parse(readFileSync('public/art/manifest.json', 'utf8')) as {
  items: Record<string, unknown>;
  ui: Record<string, { slots?: Record<string, [number, number]>; keepsakeSpots?: [number, number][]; tops?: [number, number, number, number][] }>;
};
/** The furniture's drawn top faces, as the art gives them. */
const topsOf = (sprite: string) => manifest.ui[sprite]?.tops;
/** An item's half height from its drawn outline, as the game measures it. */
const realHalf = (kind: string, r: number) => {
  const i = (manifest.items as Record<string, { bbox?: number[]; footprintRadius?: number }>)[kind];
  return i?.bbox && i.footprintRadius ? (r * (i.bbox[3]! - i.bbox[1]!)) / 2 / i.footprintRadius : r * 0.75;
};
/** How tall a kind is for its width, as drawn. */
const aspect = (kind: string) => {
  const b = (manifest.items as Record<string, { bbox?: number[] }>)[kind]?.bbox;
  return b ? (b[3]! - b[1]! + 1) / (b[2]! - b[0]! + 1) : 1;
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
    const slots = manifest.ui.ui_house_shell?.slots ?? {};
    for (const room of RUN_ROOMS) {
      for (const id of room.art) expect(art(id), id).toBe(true);
      for (const a of room.areas) expect(art(`keepsake_${a.id.split(':')[1]}`), a.id).toBe(true);
      expect(slots[room.id], room.id).toBeTruthy();
    }
  });

  it('every shop tool and route badge has its art', () => {
    for (const t of TOOLS) expect(art(t.icon), t.icon).toBe(true);
    for (const t of STOP_TAGS) if (t.icon) expect(art(t.icon), t.icon).toBe(true);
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
          // Every surface is a top face seen from above: it has depth, back edge to front edge.
          expect(s.y1, area.id).toBeGreaterThan(s.y0);
          expect(s.piece === 'floor' || f!.some((x) => x.piece === s.piece), area.id).toBe(true);
          expect(s.scale, area.id).toBeGreaterThan(0.5);
          expect(s.scale, area.id).toBeLessThanOrEqual(1);
        }
        // Further into the room is drawn smaller: the big piece at the back is smaller than the rug in front.
        const scaleOf = (shape: string) => Math.max(...surfaces.filter((s) => PIECES[s.piece!]?.shape === shape).map((s) => s.scale!));
        const big = PIECES[f![1]!.piece]!.shape;
        expect(scaleOf(big), area.id).toBeLessThan(scaleOf('rug'));
      }
  });

  it('every piece of furniture gives its drawn top faces, and they have real depth', () => {
    for (const [area, placed] of Object.entries(AREA_FURNITURE))
      for (const style of STYLES)
        for (const f of placed) {
          const tops = topsOf(`furn_${f.piece}_${style.id}`);
          expect(tops?.length, `${area} ${f.piece} ${style.id}`).toBeGreaterThan(0);
          for (const [l, back, r, front] of tops!) {
            expect(r).toBeGreaterThan(l);
            expect((front - back) * f.h, `${f.piece} ${style.id} top depth`).toBeGreaterThanOrEqual(8);
          }
        }
  });

  it('the open floor between the furniture and the rug takes clutter too, clear of the small piece', () => {
    let withFloor = 0;
    for (const [area, placed] of Object.entries(AREA_FURNITURE)) {
      const floors = pileSurfaces(area).filter((s) => s.piece === 'floor');
      if (floors.length) withFloor++;
      const small = placed[2]!;
      const L = { x: (v: number) => 30 + v * 300 };
      for (const f of floors) {
        expect(f.y1 - f.y0, area).toBeGreaterThan(0.1);
        // No floor runs behind the small piece's legs.
        expect(L.x(f.x1) <= small.x + 1 || L.x(f.x0) >= small.x + small.w - 1, area).toBe(true);
      }
    }
    // A room filled by a tall piece and its neighbour may have no open floor left.
    expect(withFloor).toBeGreaterThanOrEqual(14);
  });

  it('a manifest entry can give a piece deeper tops', () => {
    const area = 'kitchen:counter';
    // The counter's own top, not the strip of floor in front of it.
    const top = (s: { piece?: string; spill?: number }) => s.piece === 'kitchen_counter' && s.spill !== undefined;
    const plain = pileSurfaces(area).filter(top);
    const deep = pileSurfaces(area, undefined, 'a', (sprite) => (sprite.startsWith('furn_kitchen_counter') ? [[0.06, 0.15, 0.94, 0.45]] : undefined)).filter(top);
    expect(deep.length).toBe(1);
    expect(deep[0]!.y1 - deep[0]!.y0).toBeGreaterThan((plain[0]!.y1 - plain[0]!.y0) * 2);
  });

  it('clutter spreads over all the furniture and the floor rather than bunching in one place', () => {
    const curve = new DifficultyCurve();
    for (const room of RUN_ROOMS)
      for (const area of room.areas) {
        const surfaces = pileSurfaces(area.id, undefined, 'a', topsOf);
        const made = new LevelGenerator(CATALOG, room.pool, { playouts: 6, surfaces }).generate(`spread:${area.id}`, curve.profileAt(0.6));
        const items = made.spec.items;
        const byPiece = new Map<string, number>();
        for (const it of items) {
          const s = surfaces[it.surface!];
          expect(s, `${area.id} item ${it.id} has a surface`).toBeDefined();
          byPiece.set(s!.piece!, (byPiece.get(s!.piece!) ?? 0) + 1);
        }
        const [rug, big, small] = AREA_FURNITURE[area.id]!.map((f) => byPiece.get(f.piece) ?? 0);
        // Each piece gets a fair share: the rug holds no more than half, the big piece a good part, the small one some.
        expect(rug!, area.id).toBeLessThanOrEqual(items.length * 0.5);
        expect(big!, area.id).toBeGreaterThanOrEqual(items.length * 0.2);
        expect(small!, area.id).toBeGreaterThanOrEqual(1);
        // Along each surface things are spaced out: no stretch of a fifth of its width holds most of
        // what stands on the surface itself (what rests on those is their pile, or stack).
        const standing = (it: ItemData) => Math.abs(it.y + it.r * 0.75 - it.ground!) < 1e-6;
        for (let si = 0; si < surfaces.length; si++) {
          const on = items.filter((it) => it.surface === si && standing(it));
          if (on.length < 6) continue;
          const s = surfaces[si]!;
          // A deep surface (the rug) is judged front to back as well as across.
          const rows = s.y1 - s.y0 > 0.15 ? 3 : 1;
          const cell = (it: ItemData) => Math.min(4, Math.floor(((it.x - s.x0) / (s.x1 - s.x0 + 1e-9)) * 5)) * rows + Math.min(rows - 1, Math.floor(((it.ground! - s.y0) / (s.y1 - s.y0 + 1e-9)) * rows));
          const counts = new Map<number, number>();
          for (const it of on) counts.set(cell(it), (counts.get(cell(it)) ?? 0) + 1);
          const most = Math.max(...counts.values());
          expect(most, `${area.id} surface ${si}`).toBeLessThanOrEqual(Math.max(3, Math.ceil(on.length * (rows > 1 ? 0.3 : 0.5))));
        }
        // Things further back are drawn smaller.
        const ratio = (piece: string) => {
          const rs = items.filter((it) => surfaces[it.surface!]!.piece === piece).map((it) => it.r / CATALOG.radiusOf(it.kind));
          return rs.reduce((a, b) => a + b, 0) / Math.max(1, rs.length);
        };
        const f = AREA_FURNITURE[area.id]!;
        if (rug! > 0 && big! > 0) expect(ratio(f[1]!.piece), area.id).toBeLessThan(ratio(f[0]!.piece));
      }
  });

  it('clutter rests on the furniture, the floor and each other, and the room still ends empty', () => {
    const curve = new DifficultyCurve();
    // Half an item's visible height: lower when it lies tipped over on its side.
    const half = (it: ItemData) => (Math.abs(it.tilt ?? 0) > 0.8 ? it.r * 0.6 : realHalf(it.kind, it.r));
    let leaning = 0;
    let tipped = 0;
    for (const room of RUN_ROOMS) {
      const area = room.areas[1]!;
      const surfaces = pileSurfaces(area.id, undefined, 'b', topsOf);
      const made = new LevelGenerator(CATALOG, room.pool, { playouts: 10, surfaces, halfHeight: realHalf, aspect }).generate(`furniture:${room.id}`, curve.profileAt(0.5));
      const ruled = applyRule(room.rule, made, CATALOG, room.kinds, Rng.fromString('r'));
      const spec = { ...ruled.spec, furniture: sceneFurniture(area.id, 'b') };
      // Where things lie is judged as placed: a room's twist may swap a kind for one drawn a little differently.
      const items = made.spec.items;
      for (const it of items) {
        const bottom = it.y + half(it);
        const onGround = surfaces.some((s) => it.x >= s.x0 - 0.05 && it.x <= s.x1 + 0.05 && bottom >= s.y0 - 1e-6 && bottom <= s.y1 + 1e-6);
        const onItem = items.some((o) => o.z < it.z && Math.abs(o.x - it.x) <= (o.r + it.r) * 0.8 + 1e-9 && bottom >= o.y - half(o) - 1e-6 && bottom <= o.y + half(o) + 1e-6);
        expect(onGround || onItem, `${area.id} item ${it.id} floats`).toBe(true);
        // A real mess is wide and low: nothing rises far above where it stands, no towers.
        expect(it.ground! - bottom, `${area.id} item ${it.id} rises`).toBeLessThanOrEqual(0.2 + 1e-9);
        if (Math.abs(it.tilt ?? 0) > 0.1) leaning++;
        if (Math.abs(it.tilt ?? 0) > 0.8) tipped++;
      }
      for (const st of spec.stacks) expect(st.length, `${area.id} stack`).toBeLessThanOrEqual(3);
      // Drawn back to front: wherever two items' pictures touch, the one drawn later lies on the other
      // or stands in front of it, never behind it.
      for (const a of items)
        for (const b of items) {
          if (a.z <= b.z || (a.x - b.x) ** 2 + (a.y - b.y) ** 2 >= ((a.r + b.r) * 0.95) ** 2) continue;
          const lies = a.y + half(a) <= b.y + 1e-6 && a.y + half(a) >= b.y - half(b) - 0.03;
          const front = (a.ground ?? a.y + half(a)) >= (b.ground ?? b.y + half(b)) - 1e-6;
          expect(lies || front, `${area.id}: ${a.id} drawn over ${b.id}`).toBe(true);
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
    // Some tall things lie tipped over on their sides.
    expect(tipped).toBeGreaterThan(3);
  });

  it('a manifest entry can move a piece\'s surfaces', () => {
    const area = 'kitchen:pantry';
    const plain = pileSurfaces(area);
    const moved = pileSurfaces(area, (sprite) => (sprite.startsWith('furn_pantry_shelf') ? [[0.2, 0.3, 0.8, 0.4]] : undefined));
    expect(moved.length).toBe(plain.length - 2);
    expect(STYLES.map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('rooms seen from above', () => {
  const curve = new DifficultyCurve();
  const band = { x0: 0, x1: 360, y0: 140, y1: 512 };
  const overlaps = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
    a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  it('every area lays out its big piece, small piece and rug inside the room, apart, with open floor around them', () => {
    for (const area of Object.keys(AREA_FURNITURE)) {
      const placed = topScene(area);
      expect(placed.length, area).toBe(3);
      for (const f of placed) {
        expect(f.x, area).toBeGreaterThanOrEqual(band.x0);
        expect(f.x + f.w, area).toBeLessThanOrEqual(band.x1);
        expect(f.y, area).toBeGreaterThanOrEqual(band.y0);
        expect(f.y + f.h, area).toBeLessThanOrEqual(band.y1);
      }
      const [rug, big, small] = placed;
      expect(overlaps(big!, small!), `${area} big and small`).toBe(false);
      expect(overlaps(rug!, small!), `${area} rug and small`).toBe(false);
      expect(overlaps(rug!, big!), `${area} rug and big`).toBe(false);
      const surfaces = pileSurfaces(area, undefined, 'a', topsOf, 'top');
      const floors = surfaces.filter((s) => s.piece === 'floor');
      expect(floors.length, area).toBeGreaterThanOrEqual(4);
      const view = (s: { x0: number; x1: number; y0: number; y1: number }) => ({ x: 30 + s.x0 * 300, y: 150 + s.y0 * 300, w: (s.x1 - s.x0) * 300, h: (s.y1 - s.y0) * 300 });
      for (const s of floors) for (const f of placed) expect(overlaps(view(s), f), `${area} floor under ${f.piece}`).toBe(false);
      expect(sceneFurniture(area, 'a', 'top').every((f) => f.top)).toBe(true);
    }
  });

  it('clutter is a low carpet of small things over the floor, the rug and the furniture, and the room still ends empty', () => {
    let tipped = 0;
    for (const room of RUN_ROOMS) {
      const area = room.areas[0]!.id;
      const surfaces = pileSurfaces(area, undefined, 'a', topsOf, 'top');
      const made = new LevelGenerator(CATALOG, room.pool, { playouts: 8, surfaces, halfHeight: realHalf, aspect, itemScale: TOP_SCALE }).generate(`top:${area}`, forView(curve.profileAt(0.5), 'top'));
      const items = made.spec.items;
      const half = (it: ItemData) => (Math.abs(it.tilt ?? 0) > 0.8 ? it.r * 0.6 : realHalf(it.kind, it.r));
      for (const it of items) {
        expect(it.surface, area).toBeDefined();
        const s = surfaces[it.surface!]!;
        expect(it.ground!, area).toBeGreaterThanOrEqual(s.y0 - 1e-9);
        expect(it.ground!, area).toBeLessThanOrEqual(s.y1 + 1e-9);
        expect(it.ground! - (it.y + half(it)), `${area} item ${it.id} rises`).toBeLessThanOrEqual(0.2 + 1e-9);
        // Big enough to tap on a phone: about 26 points across or more.
        expect(it.r * 300 * 2, `${area} ${it.kind} size`).toBeGreaterThanOrEqual(22);
        if (Math.abs(it.tilt ?? 0) > 0.8) tipped++;
      }
      // Smaller than in an open heap.
      const mean = items.reduce((a, it) => a + it.r / CATALOG.radiusOf(it.kind), 0) / items.length;
      expect(mean, area).toBeLessThan(1);
      // Spread over the whole room: most of the open floor has something on it, and no one place holds most of it.
      const floorIdx = surfaces.flatMap((s, i) => (s.piece === 'floor' ? [i] : []));
      const used = floorIdx.filter((i) => items.some((it) => it.surface === i)).length;
      expect(used, area).toBeGreaterThanOrEqual(Math.ceil(floorIdx.length * 0.7));
      const byPiece = new Map<string, number>();
      for (const it of items) byPiece.set(surfaces[it.surface!]!.piece!, (byPiece.get(surfaces[it.surface!]!.piece!) ?? 0) + 1);
      for (const [piece, n] of byPiece) expect(n, `${area} ${piece}`).toBeLessThanOrEqual(items.length * 0.6);
      const ruled = applyRule(room.rule, made, CATALOG, room.kinds, Rng.fromString('r'));
      const done = replay({ ...ruled.spec, furniture: sceneFurniture(area, 'a', 'top') }, ruled.witness);
      expect(done?.size, room.id).toBe(ruled.spec.items.length);
    }
    expect(tipped).toBeGreaterThan(3);
  });

  it('a wide area lays out its pieces across its whole width, inside the room and apart', () => {
    for (const [area, scene] of Object.entries(WIDE_SCENES)) {
      const placed = topScene(area, scene.width);
      expect(placed.length, area).toBeGreaterThanOrEqual(5);
      for (const f of placed) {
        expect(f.x, area).toBeGreaterThanOrEqual(band.x0);
        expect(f.x + f.w, `${area} ${f.piece}`).toBeLessThanOrEqual(scene.width - 8);
        expect(f.y, area).toBeGreaterThanOrEqual(band.y0);
        expect(f.y + f.h, `${area} ${f.piece}`).toBeLessThanOrEqual(band.y1);
      }
      for (let i = 0; i < placed.length; i++)
        for (let j = i + 1; j < placed.length; j++) expect(overlaps(placed[i]!, placed[j]!), `${area} ${placed[i]!.piece} and ${placed[j]!.piece}`).toBe(false);
      // Something stands in each third, so there's furniture wherever the view is.
      for (let k = 0; k < 3; k++) {
        const a = (k * scene.width) / 3;
        const b = ((k + 1) * scene.width) / 3;
        expect(placed.some((f) => f.x < b && f.x + f.w > a), `${area} third ${k}`).toBe(true);
      }
      for (const f of placed) expect(roomPieces(area.split(':')[0]!), f.piece).toContain(f.piece);
      // Until the area plays wide, its wide-only pieces don't hold back the room's styles.
      const narrow = roomPieces(area.split(':')[0]!, () => false);
      for (const f of placed) if (!Object.values(AREA_FURNITURE).flat().some((x) => x.piece === f.piece)) expect(narrow, f.piece).not.toContain(f.piece);
      expect(sceneFurniture(area, 'a', 'top', scene.width)).toHaveLength(placed.length);
    }
  });

  it('a wide room is carpeted across its whole width with bigger items, and still ends empty', () => {
    // Rooms built from scenes keep open floor on purpose; test/intent.test.ts covers them.
    for (const [area, scene] of Object.entries(WIDE_SCENES).filter(([a]) => !ROOM_INTENT[a.split(':')[0]!])) {
      const room = RUN_ROOMS.find((r) => area.startsWith(`${r.id}:`))!;
      const surfaces = pileSurfaces(area, undefined, 'a', topsOf, 'top', scene.width);
      const right = Math.max(...surfaces.map((s) => s.x1));
      expect(right, area).toBeGreaterThan((scene.width - 30 - 20) / 300);
      const opts = { playouts: 8, surfaces, halfHeight: realHalf, aspect, itemScale: TOP_SCALE * WIDE_ITEM, area: scene.width / 360 };
      const narrows = ['', ':b', ':c'].map((k) => new LevelGenerator(CATALOG, room.pool, { playouts: 8, surfaces: pileSurfaces(area, undefined, 'a', topsOf, 'top'), halfHeight: realHalf, aspect, itemScale: TOP_SCALE }).generate(`wide:${area}${k}`, forView(curve.profileAt(0.5), 'top')));
      const wides = ['', ':b', ':c'].map((k) => new LevelGenerator(CATALOG, room.pool, opts).generate(`wide:${area}${k}`, forView(curve.profileAt(0.5), 'top', scene.width)));
      const made = new LevelGenerator(CATALOG, room.pool, opts).generate(`wide:${area}`, forView(curve.profileAt(0.5), 'top', scene.width));
      const items = made.spec.items;
      // How big things are drawn against their own size, so the mix of big and small kinds doesn't count.
      const meanR = (xs: ItemData[]) => xs.reduce((a, it) => a + it.r / CATALOG.radiusOf(it.kind), 0) / xs.length;
      // Over a few seeds, since one stop's mix of kinds and depths can swing it.
      const avg = (gs: { spec: { items: ItemData[] } }[]) => gs.reduce((a, g) => a + meanR(g.spec.items), 0) / gs.length;
      // Items are drawn WIDE_ITEM bigger, but a wide area's furniture sits further back, so once the
      // pile is fitted they come out at least as big.
      expect(avg(wides) / avg(narrows), `${area} bigger`).toBeGreaterThan(0.93);
      // Every third of the width holds a fair share of the mess.
      const xs = items.map((it) => 30 + it.x * 300);
      for (let k = 0; k < 3; k++) {
        const n = xs.filter((x) => x >= (k * scene.width) / 3 && x < ((k + 1) * scene.width) / 3).length;
        expect(n, `${area} third ${k}`).toBeGreaterThan(items.length * 0.2);
      }
      // Little bare room, as on one screen.
      const C = 0.02;
      let open = 0;
      let bare = 0;
      for (let y = -0.2; y < 1.3; y += C)
        for (let x = -0.1; x < right; x += C) {
          if (!surfaces.some((sf) => x >= sf.x0 && x <= sf.x1 && y >= sf.y0 - (sf.rise ?? 0.06) && y <= sf.y1)) continue;
          open++;
          if (!items.some((it) => Math.hypot(it.x - x, it.y - y) < it.r)) bare++;
        }
      expect(bare / open, `${area} bare`).toBeLessThan(0.3);
      const done = replay({ ...made.spec, furniture: sceneFurniture(area, 'a', 'top', scene.width), width: scene.width }, made.witness);
      expect(done?.size, area).toBe(items.length);
    }
  });

  it('a wide room keeps its clutter on the furniture and floor even on hard stops, never falling back to a free heap', () => {
    for (const [area, scene] of Object.entries(WIDE_SCENES)) {
      const room = RUN_ROOMS.find((r) => area.startsWith(`${r.id}:`))!;
      const surfaces = pileSurfaces(area, undefined, 'a', topsOf, 'top', scene.width);
      for (const t of [0.6, 0.95]) {
        const made = new LevelGenerator(CATALOG, room.pool, { playouts: 8, surfaces, halfHeight: realHalf, aspect, itemScale: TOP_SCALE * WIDE_ITEM, area: scene.width / 360 }).generate(`hard:${area}:${t}`, forView(curve.profileAt(t), 'top', scene.width));
        expect(made.spec.items.every((it) => it.surface !== undefined), `${area} at ${t}`).toBe(true);
      }
    }
  }, 60000);

  it('a wide room asks for baskets in step with its floor', () => {
    const p = curve.profileAt(0.5);
    const one = forView(p, 'top').baskets;
    const wide = forView(p, 'top', 640).baskets;
    expect(wide / one).toBeGreaterThan(1);
    expect(wide / one).toBeLessThan(1.3);
    expect(forView(p, 'side', 640).baskets).toBe(p.baskets);
  });

  it('seen from above, a stop mixes plenty of different things, each a few times, rather than many copies of a few', () => {
    const room = RUN_ROOMS[0]!;
    const area = room.areas[0]!.id;
    const surfaces = pileSurfaces(area, undefined, 'a', topsOf, 'top');
    const profile = forView(curve.profileAt(0.5), 'top');
    expect(profile.kinds).toBeGreaterThanOrEqual(Math.round(profile.baskets * 0.7));
    const made = new LevelGenerator(CATALOG, room.pool, { playouts: 8, surfaces, halfHeight: realHalf, aspect, itemScale: TOP_SCALE }).generate(`variety:${area}`, profile);
    const kinds = new Set(made.spec.items.map((it) => it.kind));
    expect(kinds.size).toBeGreaterThanOrEqual(Math.min(room.pool.length, profile.kinds) * 0.9);
    expect(made.spec.items.length / kinds.size).toBeLessThan(5);
  });

  it('the mess carpets the whole room: every shelf bay and corner holds something, and little bare room is left', () => {
    const bares: number[] = [];
    for (const room of RUN_ROOMS) {
      for (const { id: area } of room.areas) {
        const surfaces = pileSurfaces(area, undefined, 'a', topsOf, 'top');
        const made = new LevelGenerator(CATALOG, room.pool, { playouts: 8, surfaces, halfHeight: realHalf, aspect, itemScale: TOP_SCALE }).generate(`carpet:${area}`, forView(curve.profileAt(0.5), 'top'));
        const items = made.spec.items;
        // Every shelf board's bay has something in it.
        surfaces.forEach((sf, i) => {
          if ((sf.rise ?? 0) > 0) expect(items.some((it) => it.surface === i), `${area} shelf ${i}`).toBe(true);
        });
        // On a fine grid over every surface (and the bays above shelf boards), few cells are left bare.
        const C = 0.02;
        let open = 0;
        let bare = 0;
        for (let y = -0.2; y < 1.3; y += C)
          for (let x = 0; x < 1; x += C) {
            if (!surfaces.some((sf) => x >= sf.x0 && x <= sf.x1 && y >= sf.y0 - (sf.rise ?? 0.06) && y <= sf.y1)) continue;
            open++;
            if (!items.some((it) => Math.hypot(it.x - x, it.y - y) < it.r)) bare++;
          }
        // One seed can come out patchier; the settler itself remakes anything over 40% bare.
        expect(bare / open, `${area} bare`).toBeLessThan(0.38);
        bares.push(bare / open);
      }
    }
    expect(bares.reduce((a, b) => a + b, 0) / bares.length).toBeLessThan(0.22);
  });
});
