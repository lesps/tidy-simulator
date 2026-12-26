import { describe, expect, it } from 'vitest';
import { FACE_CAST, Faces, movementFor } from '../src/render/Faces';

describe('living faces', () => {
  it('gives a kind a face by its id alone, the same every time, and never one to a kind without', () => {
    const f = new Faces();
    expect(f.has(7, 'kettle')).toBe(true);
    expect(f.has(7, 'fork')).toBe(false);
    const eggs = Array.from({ length: 200 }, (_, i) => f.has(i, 'egg'));
    expect(eggs).toEqual(Array.from({ length: 200 }, (_, i) => new Faces().has(i, 'egg')));
    const share = eggs.filter(Boolean).length / 200;
    expect(share).toBeGreaterThan(0.35);
    expect(share).toBeLessThan(0.65);
  });

  it('can keep faces to the baskets alone, until things have art for them', () => {
    const f = new Faces('lots', false);
    expect(f.has(7, 'kettle')).toBe(false);
    f.landed(0);
    expect(f.moving(f.get(0, 'basket'))).toBe(true);
  });

  it('naps while covered and wakes once free, at every level', () => {
    for (const level of ['none', 'some', 'lots'] as const) {
      const f = new Faces(level);
      const egg = f.get(1, 'egg');
      f.sleep(egg, true);
      for (let t = 0; t < 2; t += 0.05) f.tick(t, true);
      expect(egg.v.sleep).toBeGreaterThan(0.9);
      f.sleep(egg, false);
      for (let t = 2; t < 4; t += 0.05) f.tick(t, true);
      expect(egg.v.sleep).toBeLessThan(0.1);
    }
  });

  it('moves only baskets at Some, nobody at None, and is never caught mid-blink when still', () => {
    const some = new Faces('some');
    expect(some.moving(some.get(1, 'basket'))).toBe(true);
    expect(some.moving(some.get(2, 'egg'))).toBe(false);
    const none = new Faces('none');
    const basket = none.get(1, 'basket');
    for (let t = 0; t < 20; t += 0.05) none.tick(t, true);
    expect(none.moving(basket)).toBe(false);
    expect(basket.v.open).toBe(1);
  });

  it('watches a carried thing, and the basket a thing lands in hops and beams when full', () => {
    const f = new Faces('lots');
    const b = f.get(0, 'basket');
    b.at = { x: 100, y: 80 };
    f.watch({ x: 300, y: 80 });
    for (let t = 0; t < 1; t += 0.02) f.tick(t, true);
    expect(b.v.gx).toBeGreaterThan(0.5);
    f.watch(null);
    f.landed(0);
    for (let t = 1; t < 1.15; t += 0.02) f.tick(t, true);
    expect(b.v.hop).toBeGreaterThan(0.2);
    f.filled(0);
    for (let t = 1.2; t < 1.8; t += 0.02) f.tick(t, true);
    expect(b.v.beam).toBeGreaterThan(0.8);
  });

  it('watches a tapped thing fly: the baskets and the faces near where it was, not those far off', () => {
    const f = new Faces('lots');
    const b = f.get(0, 'basket');
    b.at = { x: 300, y: 80 };
    const near = f.get(1, 'kettle');
    near.at = { x: 100, y: 400 };
    const far = f.get(2, 'cabbage');
    far.at = { x: 100, y: 100 };
    for (let t = 0; t < 0.5; t += 0.02) f.tick(t, true);
    f.follow({ x: 160, y: 400 }, { x: 300, y: 80 }, 0.42);
    for (let t = 0.5; t < 0.8; t += 0.02) f.tick(t, true);
    expect(near.v.gx).toBeGreaterThan(0.3);
    expect(b.v.gy).toBeGreaterThan(0.3);
    expect(Math.abs(far.v.gx) + Math.abs(far.v.gy)).toBeLessThan(0.3);
  });

  it('starts on None when the phone asks for less motion and nothing was picked', () => {
    expect(movementFor(undefined, true)).toBe('none');
    expect(movementFor(undefined, false)).toBe('lots');
    expect(movementFor('some', true)).toBe('some');
  });

  it('keeps faces to under about one thing in eight of the Kitchen', () => {
    expect(Object.keys(FACE_CAST).length).toBeLessThanOrEqual(14);
  });
});

describe('the Movement setting', () => {
  it('is saved with the other settings, left out until picked, and kept through a merge of backups', async () => {
    const { Meta } = await import('../src/meta/Meta');
    const { MemoryStore } = await import('../src/meta/Store');
    const m = new Meta(new MemoryStore());
    expect(m.data.movement).toBeUndefined();
    m.setMovement('some');
    expect(Meta.clean(JSON.parse(JSON.stringify(m.data))).movement).toBe('some');
    expect(Meta.clean({ ...m.data, movement: 'wild' } as never).movement).toBeUndefined();
    const fresh = new Meta(new MemoryStore()).data;
    expect(Meta.merge(fresh, m.data).movement).toBe('some');
  });
});

describe('the art’s face anchors', () => {
  it('reads the anchor object (picture px) as shares of the visible picture, with the art’s odds where given', async () => {
    const { faceCastOf, FACE_CAST } = await import('../src/render/Faces');
    const info = (id: string) => (id === 'egg' ? { face: { x: 16, y: 20, size: 10, tilt: -5, calm: [10, 15, 22, 25], odds: 0.3 }, bbox: [6, 4, 25, 31] } : undefined);
    const cast = faceCastOf('egg', info)!;
    expect(cast[0]).toBeCloseTo(0.5);
    expect(cast[1]).toBeCloseTo(16 / 28);
    expect(cast[2]).toBeCloseTo(0.5);
    expect(cast[3]).toBe(0.3);
    expect(cast[4]).toBe(-5);
    // No odds from the art: the table's; no anchor at all: the table.
    expect(faceCastOf('egg', () => ({ face: { x: 16, y: 20, size: 10 }, bbox: [6, 4, 25, 31] }))![3]).toBe(FACE_CAST.egg![3]);
    expect(faceCastOf('kettle', () => undefined)).toEqual(FACE_CAST.kettle);
    // A turned drawing without its own anchor carries the kind's, as shares.
    expect(faceCastOf('egg', (id) => (id === 'turned_egg' ? { bbox: [0, 0, 39, 55] } : info(id)), 'turned_egg')).toEqual(cast);
  });
});
