import { describe, expect, it } from 'vitest';
import { Item } from '../src/core/Item';
import { picturesOverlap, shapeOf } from '../src/core/Shapes';

const item = (kind: string, x: number, y: number, z: number, r = 0.06, tilt?: number) => {
  const it = new Item(z, kind, x, y, z, r);
  if (tilt) it.tilt = tilt;
  return it;
};

describe('overlap follows the drawn outline', () => {
  it('every item sprite has an outline', () => {
    for (const kind of ['knife', 'kettle', 'sunglasses', 'orange_crayon']) expect(shapeOf(kind), kind).not.toBeNull();
  });

  it('two knives side by side, close enough that their circles overlapped, do not cover each other', () => {
    // A knife is drawn upright and thin: about a third of its radius across.
    const a = item('knife', 0.5, 0.5, 1);
    const b = item('knife', 0.5 + 0.06 * 0.9, 0.5, 2);
    expect((0.06 + 0.06) * 0.8).toBeGreaterThan(0.06 * 0.9); // the old circles said they did
    expect(b.covers(a)).toBe(false);
    // Turned across, the top one lies over the other.
    b.tilt = Math.PI / 2;
    expect(b.covers(a)).toBe(true);
  });

  it('things whose pictures reach out cover each other even where the old circles fell short', () => {
    // A bungee cord is drawn about a full radius each side; two 1.8 radii apart overlap at their ends.
    const a = item('red_bungee', 0.5, 0.5, 1);
    const b = item('blue_bungee', 0.5 + 0.06 * 1.8, 0.5, 2);
    expect(0.06 * 1.8).toBeGreaterThan((0.06 + 0.06) * 0.8); // the old circles said they didn't
    expect(b.covers(a)).toBe(true);
    expect(item('blue_bungee', 0.5 + 0.06 * 2.2, 0.5, 2).covers(a)).toBe(false);
  });

  it('is the same both ways, mirrors with a flipped picture, and falls back to a circle for art not in yet', () => {
    const a = item('sunglasses', 0.5, 0.5, 1, 0.06, 0.3);
    const b = item('fork', 0.53, 0.52, 2, 0.05, -1.1);
    expect(picturesOverlap(a, b)).toBe(picturesOverlap(b, a));
    expect(picturesOverlap(item('nothing_drawn', 0, 0, 1), a)).toBeNull();
    expect(item('nothing_drawn', 0.5, 0.5, 2).covers(item('nothing_drawn', 0.55, 0.5, 1))).toBe(true);
  });
});
