import { describe, expect, it } from 'vitest';
import { Zoom, ZOOM_MOST } from '../src/render/Zoom';

const box = { left: 0, top: 100, right: 360, bottom: 580 };
const near = (a: { x: number; y: number }, b: { x: number; y: number }) => {
  expect(a.x).toBeCloseTo(b.x, 6);
  expect(a.y).toBeCloseTo(b.y, 6);
};

describe('the room’s zoom', () => {
  it('starts at today’s view: a point on screen is the same point in the room', () => {
    const z = new Zoom(box);
    expect(z.on).toBe(false);
    near(z.toRoom({ x: 50, y: 200 }), { x: 50, y: 200 });
  });

  it('two fingers spreading zoom in around them: what was between the fingers stays between them', () => {
    const z = new Zoom(box);
    const under = z.toRoom({ x: 180, y: 340 });
    z.pinch([{ x: 150, y: 340 }, { x: 210, y: 340 }], [{ x: 120, y: 340 }, { x: 240, y: 340 }]);
    expect(z.z).toBeCloseTo(2);
    near(z.toScreen(under), { x: 180, y: 340 });
    near(z.toRoom(z.toScreen({ x: 33, y: 222 })), { x: 33, y: 222 });
  });

  it('follows the fingers as they move together, and never zooms past the sharp limit or out past today’s view', () => {
    const z = new Zoom(box);
    z.pinch([{ x: 170, y: 300 }, { x: 190, y: 300 }], [{ x: 20, y: 300 }, { x: 340, y: 300 }]);
    expect(z.z).toBe(ZOOM_MOST);
    z.pinch([{ x: 20, y: 300 }, { x: 340, y: 300 }], [{ x: 179, y: 300 }, { x: 181, y: 300 }]);
    expect(z.z).toBe(1);
    expect(z.on).toBe(false);
    near(z.toRoom({ x: 10, y: 120 }), { x: 10, y: 120 });
  });

  it('a zoomed view stays inside today’s view; past its edge the rest becomes a move of the room itself', () => {
    const z = new Zoom(box);
    z.pinch([{ x: 170, y: 340 }, { x: 190, y: 340 }], [{ x: 160, y: 340 }, { x: 200, y: 340 }]);
    expect(z.pan(10, 0)).toEqual({ x: 0, y: 0 });
    // Far to the right: the zoomed view reaches today's left edge, and what's left over moves the room by
    // that much of the room's own distance.
    const over = z.pan(1000, 0);
    expect(z.toRoom({ x: box.left, y: 300 }).x).toBeCloseTo(box.left);
    expect(over.x).toBeLessThan(0);
    const back = z.pan(-5000, -5000);
    expect(z.toRoom({ x: box.right, y: box.bottom }).x).toBeCloseTo(box.right);
    expect(z.toRoom({ x: box.right, y: box.bottom }).y).toBeCloseTo(box.bottom);
    expect(back.x).toBeGreaterThan(0);
    expect(back.y).toBeGreaterThan(0);
  });

  it('goes back to today’s view in one step', () => {
    const z = new Zoom(box);
    z.pinch([{ x: 170, y: 340 }, { x: 190, y: 340 }], [{ x: 150, y: 340 }, { x: 210, y: 340 }]);
    z.reset();
    expect(z.on).toBe(false);
    near(z.toRoom({ x: 77, y: 400 }), { x: 77, y: 400 });
  });
});
