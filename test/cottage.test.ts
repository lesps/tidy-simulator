import { describe, expect, it } from 'vitest';
import { between, FINGER, onCottage, openingOf, roomUnder, STALL_VIEW, TITLE_VIEW, touchOf, YARD_VIEW } from '../src/render/Cottage';
import { RUN_ROOMS } from '../src/data/rooms';
import { FRAME_H, VIEW_W } from '../src/render/Layout';

const ids = RUN_ROOMS.map((r) => r.id);
const middle = (b: { x: number; y: number; w: number; h: number }) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

describe('the cottage', () => {
  it('has an opening of its own for every room, all on screen on the title and up close', () => {
    for (const view of [TITLE_VIEW, YARD_VIEW])
      for (const id of ids) {
        const b = openingOf(id, view);
        expect(b, id).not.toBeNull();
        expect(b!.x).toBeGreaterThan(0);
        expect(b!.x + b!.w).toBeLessThan(VIEW_W);
        expect(b!.y).toBeGreaterThan(44);
      }
    expect(openingOf('cellar', TITLE_VIEW)).toBeNull();
  });

  it('gives every room at least 44 points to tap on the smallest phone, small windows too', () => {
    // An iPhone SE: 375 x 667 with 20 for its status bar, which draws the frame at its smallest.
    const small = Math.min(375 / VIEW_W, (667 - 20) / FRAME_H);
    expect(FINGER * small).toBeGreaterThanOrEqual(44);
    for (const id of ids) {
      const t = touchOf(id, YARD_VIEW)!;
      expect(t.w * small, id).toBeGreaterThanOrEqual(44);
      expect(t.h * small, id).toBeGreaterThanOrEqual(44);
      expect(roomUnder(middle(openingOf(id, YARD_VIEW)!), YARD_VIEW)).toBe(id);
    }
  });

  it('takes a tap between two windows for the nearer one, and one on the roof or the lawn for none', () => {
    const bath = openingOf('bathroom', YARD_VIEW)!;
    expect(roomUnder({ x: bath.x - 6, y: bath.y + 8 }, YARD_VIEW)).toBe('bathroom');
    expect(roomUnder({ x: 60, y: 300 }, YARD_VIEW)).toBeNull();
    expect(roomUnder({ x: 180, y: 530 }, YARD_VIEW)).toBeNull();
  });

  it('is tapped anywhere on its walls or roof, not in the sky or on the lawn', () => {
    expect(onCottage({ x: 166, y: 300 }, TITLE_VIEW)).toBe(true);
    expect(onCottage({ x: 180, y: 120 }, TITLE_VIEW)).toBe(false);
    expect(onCottage({ x: 180, y: 600 }, TITLE_VIEW)).toBe(false);
  });

  it('moves the camera in one line from the title to the house, and stands clear above the stall', () => {
    expect(between(TITLE_VIEW, YARD_VIEW, 0)).toEqual(TITLE_VIEW);
    expect(between(TITLE_VIEW, YARD_VIEW, 1).s).toBeCloseTo(YARD_VIEW.s);
    const door = openingOf('kitchen', STALL_VIEW)!;
    expect(door.y + door.h).toBeLessThan(278);
  });
});
