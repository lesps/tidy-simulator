import type { FurnitureData, FurnitureLayer } from '../core/Level';
import { PIECES, SHAPE_SPOTS, Shape, TOP_TOPS } from '../data/furniture';
import type { AssetLoader } from './AssetLoader';

/** Placeholder colours per style, until a piece's art is in: Classic, Cottage, Retro. */
const WOOD: Record<string, [string, string]> = {
  a: ['#c98f5c', '#a86d3f'],
  b: ['#e9d6b8', '#c4a983'],
  c: ['#e0864f', '#b85f2e'],
};
const RUG: Record<string, string> = { a: '#c7836b', b: '#a9c3a0', c: '#e6b84f' };
const OUTLINE = 'rgba(42, 29, 44, 0.55)';

/** Splits `furn_<piece>_<style>` back into its parts. */
export function parseSprite(sprite: string): { piece: string; style: string } {
  const m = /^furn_(.+)_([a-z])$/.exec(sprite);
  return m ? { piece: m[1]!, style: m[2]! } : { piece: '', style: 'a' };
}

/** Draws one piece into its box: the art when it's in, otherwise a simple stand-in of the right shape. */
/** A bag's or crate's front, drawn again over the things inside it. */
export function drawFurnitureFront(ctx: CanvasRenderingContext2D, assets: AssetLoader, f: FurnitureData): void {
  if (f.front === undefined || !assets.has(f.sprite)) return;
  const s = assets.get(f.sprite);
  const k = f.w / s.w;
  const sy = f.front * s.h;
  s.drawSlice(ctx, 0, sy, s.w, s.h - sy, f.x, f.y + sy * k, f.w, (s.h - sy) * k);
}

/** One layer of an angled piece: its art over the piece's box, or its stand-in faces. */
export function drawLayer(ctx: CanvasRenderingContext2D, assets: AssetLoader, f: FurnitureData, l: FurnitureLayer): void {
  if (l.sprite && assets.has(l.sprite)) {
    const s = assets.get(l.sprite);
    s.drawSlice(ctx, 0, 0, s.w, s.h, f.x, f.y, f.w, f.h);
    return;
  }
  ctx.save();
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(74, 52, 44, 0.9)';
  for (const face of l.faces ?? []) {
    ctx.fillStyle = face.fill;
    ctx.beginPath();
    face.poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawFurniture(ctx: CanvasRenderingContext2D, assets: AssetLoader, f: FurnitureData): void {
  if (assets.has(f.sprite)) {
    const s = assets.get(f.sprite);
    const k = f.w / s.w;
    s.draw(ctx, f.x + s.anchor[0] * k, f.y + s.anchor[1] * k, k);
    return;
  }
  const { piece, style } = parseSprite(f.sprite);
  const shape: Shape = PIECES[piece]?.shape ?? 'small';
  const [light, dark] = WOOD[style] ?? WOOD.a!;
  ctx.save();
  ctx.lineWidth = 2;
  ctx.strokeStyle = OUTLINE;
  const box = (x: number, y: number, w: number, h: number, fill: string, r = 6) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
    ctx.stroke();
  };
  if (f.top) {
    drawTopStandIn(ctx, f, shape, light, dark, style, box);
    ctx.restore();
    return;
  }
  // Each surface sits a little below its spot, where items rest on it.
  const boards = SHAPE_SPOTS[shape].map(([, , , b]) => f.y + b * f.h + 12);
  switch (shape) {
    case 'rug':
      box(f.x, f.y, f.w, f.h, RUG[style] ?? RUG.a!, 18);
      ctx.strokeStyle = 'rgba(255, 253, 247, 0.6)';
      ctx.beginPath();
      ctx.roundRect(f.x + 8, f.y + 8, f.w - 16, f.h - 16, 12);
      ctx.stroke();
      break;
    case 'shelf':
      box(f.x, f.y, f.w, f.h, dark);
      ctx.fillStyle = 'rgba(42, 29, 44, 0.18)';
      ctx.fillRect(f.x + 8, f.y + 8, f.w - 16, f.h - 16);
      for (const y of boards) box(f.x + 4, Math.min(y, f.y + f.h - 12), f.w - 8, 8, light, 2);
      break;
    case 'seat': {
      const seat = boards[0]!;
      box(f.x + 6, f.y, f.w - 12, seat - f.y + 6, dark, 14);
      box(f.x, seat - 4, f.w, f.y + f.h - seat - 10, light, 12);
      box(f.x + 10, f.y + f.h - 16, 14, 16, dark, 3);
      box(f.x + f.w - 24, f.y + f.h - 16, 14, 16, dark, 3);
      break;
    }
    default: {
      const top = Math.min(boards[0]!, f.y + 30);
      box(f.x + 10, top + 8, f.w - 20, f.y + f.h - top - 8, dark, 4);
      box(f.x, top - 4, f.w, 12, light, 4);
    }
  }
  ctx.restore();
}

/** A stand-in seen from above: each top face light, with the piece's front side darker under it. */
function drawTopStandIn(
  ctx: CanvasRenderingContext2D,
  f: FurnitureData,
  shape: Shape,
  light: string,
  dark: string,
  style: string,
  box: (x: number, y: number, w: number, h: number, fill: string, r?: number) => void,
): void {
  if (shape === 'rug') {
    box(f.x, f.y, f.w, f.h, RUG[style] ?? RUG.a!, 18);
    return;
  }
  const tops = TOP_TOPS[shape];
  const last = tops[tops.length - 1]!;
  // The body, from the first face down to the floor.
  box(f.x + 2, f.y + tops[0]![1] * f.h, f.w - 4, f.h * (1 - tops[0]![1]), dark, 8);
  for (const [a, back, c, front] of tops) box(f.x + a * f.w, f.y + back * f.h, (c - a) * f.w, (front - back) * f.h, light, 6);
  // Legs or a plinth under the last face.
  ctx.fillStyle = 'rgba(42, 29, 44, 0.18)';
  ctx.fillRect(f.x + 6, f.y + last[3] * f.h + 2, f.w - 12, Math.max(0, f.h * (1 - last[3]) - 6));
}
