import { describe, expect, it } from 'vitest';
import { lensDepth, lensFrom, lensProject, project, SQUARE_ON } from '../src/gen/Angled';
import { planArea, targetComposition, type AngledSet } from '../src/gen/AngledStop';

// The art side's turned study (compose/turned_study.py): 32° turn, 0.62 elevation, 0.86 height, 0.78 scale.
const STUDY = { theta: 32, elevation: 0.62, height: 0.86, scale: 0.78, x0: 70, F: 560 };

describe('a camera as a lens', () => {
  it("the square-on lens is today's angled camera exactly", () => {
    for (const [x, d, h] of [[0, 0, 0], [120, 300, 40], [500, 90, 0]] as const) expect(lensProject(SQUARE_ON, x, d, h)).toEqual(project(x, d, h));
    expect(lensFrom({ dx: 0.2, dy: 0.72, F: 690 })).toEqual(SQUARE_ON);
    // Depth along the view is just how far into the room.
    expect(lensDepth(SQUARE_ON, 300, 120)).toBeCloseTo(120);
  });

  it('the turned lens matches the art side’s projection, and depth runs across the room as well as into it', () => {
    const L = lensFrom(STUDY);
    const t = (32 * Math.PI) / 180;
    const [K, E, HZ] = [0.78, 0.62, 0.86];
    const [ax, ay, bx, by] = [K * Math.cos(t), K * Math.sin(t), -K * E * Math.sin(t), K * E * Math.cos(t)];
    const p = lensProject(L, 200, 150, 30);
    expect(p.x).toBeCloseTo(70 + ax * 200 + ay * 150);
    expect(p.y).toBeCloseTo(560 - (bx * 200 + by * 150) - K * HZ * 30);
    // Further right is nearer the viewer at this camera, further back is further away.
    expect(lensDepth(L, 300, 100)).toBeLessThan(lensDepth(L, 100, 100));
    expect(lensDepth(L, 100, 300)).toBeGreaterThan(lensDepth(L, 100, 100));
    expect(L.squash).toBeCloseTo(0.62);
  });
});

/** A tiny plan at the turned camera: a table and a crate, three slots, with the art's own draw order. */
function tinySet(withRanks: boolean): AngledSet {
  const layer = (id: string) => ({ layer: 'body' as const, id, w: 100, h: 80 });
  return {
    camera: STUDY,
    set: {
      table: { size: { w: 120, d: 80, h: 90 }, pad: 6, base: 60, container: false, surfaces: { top: [0, 120, 0, 80, 90] }, layers: [layer('t_body')] },
      crate: { size: { w: 60, d: 40, h: 40 }, pad: 6, base: 30, container: true, surfaces: { inside: [0, 60, 0, 40, 5] }, layers: [layer('c_body'), { ...layer('c_front'), layer: 'front' as const }] },
    },
    plans: {
      a: {
        name: 'tiny',
        backWall: 300,
        room: { id: 'bg', topLeft: [0, 0] },
        pieces: { table: { x: 100, y: 150, ...(withRanks ? { ranks: { body: 2 } } : {}) }, crate: { x: 300, y: 40, ...(withRanks ? { ranks: { body: 5, front: 7 } } : {}) } },
      },
    },
    slots: {
      a: [
        { piece: 'table', surface: 'top', id: 'red_mug', pose: 'stand', lean: 0, px: 30, accepts: ['red_mug'], world: [150, 180, 90], screen: [200, 300], n: 0, scene: 's', ...(withRanks ? { rank: 3 } : {}) },
        { piece: 'crate', surface: 'inside', id: 'apple', pose: 'round', lean: 0, px: 24, accepts: ['apple'], world: [320, 60, 5], screen: [320, 480], n: 1, scene: 's', ...(withRanks ? { rank: 6 } : {}) },
        { piece: 'floor', surface: 'floor', id: 'spoon', pose: 'long', lean: 20, px: 30, accepts: ['spoon'], world: [60, 20, 0], screen: [120, 540], n: 2, scene: 's', ...(withRanks ? { rank: 1 } : {}) },
      ],
    },
  } as unknown as AngledSet;
}

describe('a plan at the turned camera', () => {
  it('places pieces through its lens, draws in the order the art gives, and turns and squashes what lies flat to the camera', () => {
    const data = tinySet(true);
    const L = lensFrom(STUDY);
    const { target, art } = planArea(data, 'a', 0, 640, 900);
    const table = art.pieces.find((p) => p.name === 'table')!;
    const at = lensProject(L, 100, 150, 0);
    expect(table.x).toBeCloseTo(at.x - 6);
    expect(table.y).toBeCloseTo(at.y - 60);
    const c = targetComposition(target, art);
    const key = (fill: string) => c.slots.find((s) => s.fill === fill)!.z!;
    // The art's order, whatever the depth rules would say: spoon, table, mug, crate body, apple, crate front.
    expect(key('spoon')).toBeLessThan(c.furniture.find((f) => f.sprite === 't_body')!.layers![0]!.z);
    expect(key('red_mug')).toBeLessThan(c.furniture.find((f) => f.sprite === 'c_body')!.layers![0]!.z);
    expect(key('apple')).toBeLessThan(c.furniture.find((f) => f.sprite === 'c_body')!.layers![1]!.z);
    // Covering depth is depth along the view.
    expect(c.slots.find((s) => s.fill === 'red_mug')!.depth).toBeCloseTo(lensDepth(L, 150, 180));
    // A spoon lying on the floor turns with the camera and squashes to its elevation.
    const spoon = c.slots.find((s) => s.fill === 'spoon')!;
    expect(spoon.squash).toBeCloseTo(0.62);
    // The art turns it counter-clockwise by its lean less the camera's turn; the canvas turns clockwise.
    expect(spoon.lean).toBeCloseTo(32 - 20);
  });

  it('without the art’s order, keys still come out, so an older plan export keeps working', () => {
    const c = targetComposition(...(Object.values(planArea(tinySet(false), 'a', 0, 640, 900)) as [never, never]));
    expect(c.slots.every((s) => Number.isFinite(s.z))).toBe(true);
  });
});
