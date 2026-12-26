import { describe, expect, it } from 'vitest';
(globalThis as { window?: unknown }).window ??= {};
const { drawSky, SKY_STRETCH } = await import('../src/ui/HomeScreen');
const { FRAME_H, VIEW_W } = await import('../src/render/Layout');

function sky(bleed: { top: number; right: number; bottom: number; left: number }) {
  const drawn: { x: number; y: number; k: number }[] = [];
  const app = { assets: { get: () => ({ w: 360, h: 640, draw: (_c: unknown, x: number, y: number, k: number) => drawn.push({ x, y, k }) }) } };
  const fills: number[][] = [];
  const ctx = { createLinearGradient: () => ({ addColorStop() {} }), fillRect: (...r: number[]) => fills.push(r), set fillStyle(_v: unknown) {} };
  drawSky(ctx as never, app as never, bleed);
  return { art: drawn[0]!, fills, w: VIEW_W + bleed.left + bleed.right, h: FRAME_H + bleed.top + bleed.bottom };
}

describe("the title's sky", () => {
  it('covers a phone screen with the art', () => {
    const { art, fills, w, h } = sky({ top: 54, right: 0, bottom: 31, left: 0 });
    expect(360 * art.k).toBeGreaterThanOrEqual(w - 0.01);
    expect(640 * art.k).toBeGreaterThanOrEqual(h - 0.01);
    expect(fills.length).toBe(0);
  });

  it('on a wide computer window keeps its sky and trees in view, and runs its sky and lawn on past its sides', () => {
    const { art, fills, h } = sky({ top: 0, right: 450, bottom: 0, left: 450 });
    expect(art.k).toBeCloseTo((h / 640) * SKY_STRETCH);
    // The sun (art y 145 to 195) and the trees' tops (art y 400) stay on screen.
    expect(art.y + 145 * art.k).toBeGreaterThan(0);
    expect(art.y + 640 * art.k - (640 - 400) * art.k).toBeLessThan(h);
    expect(fills.length).toBeGreaterThan(0);
  });
});
