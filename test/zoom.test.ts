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

  it('a zoomed view moves about inside the room and never past it, and at today’s view a pan is the camera’s', () => {
    const room = { left: -200, top: 40, right: 500, bottom: 820 };
    const z = new Zoom(box, () => room);
    expect(z.pan(30, 0)).toEqual({ x: -30, y: 0 });
    z.pinch([{ x: 170, y: 340 }, { x: 190, y: 340 }], [{ x: 160, y: 340 }, { x: 200, y: 340 }]);
    expect(z.pan(10, 0)).toEqual({ x: 0, y: 0 });
    z.pan(5000, 5000);
    expect(z.toRoom({ x: box.left, y: box.top }).x).toBeCloseTo(room.left);
    expect(z.toRoom({ x: box.left, y: box.top }).y).toBeCloseTo(room.top);
    z.pan(-9000, -9000);
    expect(z.toRoom({ x: box.right, y: box.bottom }).x).toBeCloseTo(room.right);
    expect(z.toRoom({ x: box.right, y: box.bottom }).y).toBeCloseTo(room.bottom);
  });

  it('zooms out no further than the whole room, and a room smaller than the screen sits in its middle', () => {
    const room = { left: -180, top: 100, right: 540, bottom: 820 };
    const z = new Zoom(box, () => room);
    z.least = 0.5;
    z.pinch([{ x: 20, y: 300 }, { x: 340, y: 300 }], [{ x: 170, y: 300 }, { x: 190, y: 300 }]);
    expect(z.z).toBe(0.5);
    // 720 across at a half is 360: the room's width just fills the screen.
    expect(z.toScreen({ x: room.left, y: 0 }).x).toBeCloseTo(box.left);
    expect(z.toScreen({ x: room.right, y: 0 }).x).toBeCloseTo(box.right);
    // 720 down at a half is 360, less than the 480 between shelf and tray: it sits in the middle.
    expect((z.toScreen({ x: 0, y: room.top }).y + z.toScreen({ x: 0, y: room.bottom }).y) / 2).toBeCloseTo((box.top + box.bottom) / 2);
  });

  it('going back to today’s view says how far the camera moves to keep the same spot in view', () => {
    const z = new Zoom(box, () => ({ left: -400, top: -400, right: 800, bottom: 1200 }));
    z.least = 0.5;
    z.centre(0.5, { left: -200, top: 100, right: 520, bottom: 820 });
    const at = { x: 100, y: 300 };
    const r = z.toRoom(at);
    const d = z.reset(at);
    expect(d).toEqual({ x: r.x - at.x, y: r.y - at.y });
    expect(z.on).toBe(false);
  });

  it('goes back to today’s view in one step', () => {
    const z = new Zoom(box);
    z.pinch([{ x: 170, y: 340 }, { x: 190, y: 340 }], [{ x: 150, y: 340 }, { x: 210, y: 340 }]);
    z.reset();
    expect(z.on).toBe(false);
    near(z.toRoom({ x: 77, y: 400 }), { x: 77, y: 400 });
  });
});
