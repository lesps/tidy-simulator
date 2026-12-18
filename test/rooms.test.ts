import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Level } from '../src/core/Level';
import { CATALOG } from '../src/data/catalog';
import { PLAN } from '../src/data/plan';
import { RUN_ROOMS } from '../src/data/rooms';
import { DifficultyCurve } from '../src/gen/DifficultyCurve';
import { LevelGenerator } from '../src/gen/LevelGenerator';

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
      const gen = new LevelGenerator(CATALOG, room.kinds, { playouts: 30 });
      for (const t of [0.1, 0.6]) {
        const { spec, witness } = gen.generate(`${room.id}:${t}`, curve.profileAt(t));
        const lv = Level.fromSpec(spec);
        for (const id of witness) expect(lv.tap(id)[0]?.type).not.toBe('blocked');
        expect(lv.isComplete && lv.overflows === 0, room.id).toBe(true);
      }
    }
  });
});
