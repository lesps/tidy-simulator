import { describe, expect, it } from 'vitest';
import { COVER_LIMIT, CoverTable, ON_LIMIT } from '../src/core/Cover';
import { Item } from '../src/core/Item';
import { LayeredPile, SeenPile } from '../src/core/Pile';

const at = (id: number, kind: string, x: number, y: number, z: number, more: Partial<Item> = {}) => Object.assign(new Item(id, kind, x, y, z, 20), more);

/** What `a` drawn at (dx, 0) from `t` hides of it. */
const shareAt = (kind: string, dx: number, dy = 0) => {
  const t = at(1, kind, 0, 0, 0);
  const a = at(2, kind, dx, dy, 1);
  const tb = CoverTable.build([t, a]);
  return tb.of.get(1)!.hides.find((h) => h.by === 2)?.share ?? 0;
};

/** The offset along x at which a same-kind thing hides about `want` of another. */
const offsetFor = (kind: string, want: number, dy = 0) => {
  let best = { dx: 0, err: 9 };
  for (let dx = 0; dx <= 60; dx += 0.25) {
    const err = Math.abs(shareAt(kind, dx, dy) - want);
    if (err < best.err) best = { dx, err };
  }
  return best.dx;
};

describe('covered is what the eye sees', () => {
  const K = 'plate';

  it('a thing a little hidden is free; a thing hidden past the limit is covered, with what hides it on it', () => {
    const a = offsetFor(K, 0.06);
    const b = offsetFor(K, 0.2);
    const free = new SeenPile([at(1, K, 0, 0, 0), at(2, K, a, 0, 1)]);
    expect(free.isFree(1)).toBe(true);
    const covered = new SeenPile([at(1, K, 0, 0, 0), at(2, K, b, 0, 1)]);
    expect(covered.isFree(1)).toBe(false);
    expect(covered.blockersOf(1).map((i) => i.id)).toEqual([2]);
  });

  it('two things each hiding a little, together past the limit, are both on it', () => {
    const d = offsetFor(K, 0.07);
    const p = new SeenPile([at(1, K, 0, 0, 0), at(2, K, d, 0, 1), at(3, K, -d, 0, 2)]);
    expect(p.isFree(1)).toBe(false);
    expect(p.blockersOf(1).map((i) => i.id).sort()).toEqual([2, 3]);
    // Clearing either one frees it.
    p.remove(2);
    expect(p.isFree(1)).toBe(true);
  });

  it('a sliver under the on-it limit never counts, so a covered thing always has something to clear', () => {
    const big = offsetFor(K, COVER_LIMIT - 0.02);
    const sliver = offsetFor(K, ON_LIMIT - 0.01);
    const p = new SeenPile([at(1, K, 0, 0, 0), at(2, K, big, 0, 1), at(3, K, -sliver, 0, 2)]);
    expect(p.isFree(1)).toBe(true);
  });

  it('things on different surfaces cover each other too, unlike the old rule', () => {
    const d = offsetFor(K, 0.3);
    const lower = at(1, K, 0, 0, 0, { rest: [0, 5] } as Partial<Item>);
    const upper = at(2, K, d, 0, 1, { rest: [100, 5] } as Partial<Item>);
    expect(new LayeredPile([lower.clone(), upper.clone()]).isFree(1)).toBe(true);
    expect(new SeenPile([lower, upper]).isFree(1)).toBe(false);
  });

  it('a thing drawn under another never covers it', () => {
    const d = offsetFor(K, 0.4);
    const p = new SeenPile([at(1, K, 0, 0, 1), at(2, K, d, 0, 0)]);
    expect(p.isFree(1)).toBe(true);
    expect(p.isFree(2)).toBe(false);
    expect(p.covering(1)).toBe(true);
    expect(p.covering(2)).toBe(false);
  });

  it('no heap can get stuck: something is always free, until the pile is empty', () => {
    const kinds = ['plate', 'teapot', 'mug', 'apple', 'bowl', 'kettle'];
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let trial = 0; trial < 20; trial++) {
      const items = Array.from({ length: 60 }, (_, i) => at(i, kinds[i % kinds.length]!, rnd() * 160, rnd() * 160, Math.floor(rnd() * 1000) * 100 + i));
      const p = new SeenPile(items);
      let left = p.size;
      while (left) {
        const free = p.freeItems();
        expect(free.length).toBeGreaterThan(0);
        p.remove(free[Math.floor(rnd() * free.length)]!.id);
        left--;
      }
    }
  });

  it('a clone keeps the rule and the measurements', () => {
    const d = offsetFor(K, 0.2);
    const p = new SeenPile([at(1, K, 0, 0, 0), at(2, K, d, 0, 1)]);
    const c = p.clone();
    expect(c).toBeInstanceOf(SeenPile);
    expect(c.isFree(1)).toBe(false);
    c.remove(2);
    expect(c.isFree(1)).toBe(true);
    expect(p.isFree(1)).toBe(false);
  });
});
