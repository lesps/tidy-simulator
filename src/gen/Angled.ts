/**
 * The angled camera: an oblique view whose front faces stay flat to the screen, the way the item art
 * is drawn, so things and the tops they stand on share one camera. World x runs across the room, d
 * into it and h up, all in view px. Furniture comes in layers (back, front, one per shelf board) that
 * are drawn in among the things by depth, so a cup can sit under a table, behind a leg or on a lower shelf.
 */
import type { FurnitureLayer } from '../core/Level';

/** The art side's camera (art/angled-camera.md): 0.72 matches the rim ellipses the items are drawn with. */
export const CAMERA = { dx: 0.2, dy: 0.72, floorY: 660 } as const;

/** How deep a room is: the back wall's d. */
export const ROOM_DEPTH = 440;

/** Where a world point is drawn, in view px of the room (before scrolling). */
export function project(x: number, d: number, h: number): { x: number; y: number } {
  return { x: x + CAMERA.dx * d, y: CAMERA.floorY - CAMERA.dy * d - h };
}

/**
 * Draw order, lowest first: what's behind goes first. Things sort by the front of whatever holds them
 * (the floor holds a thing at its own depth), then by how high that surface is, then front over back on
 * it. A furniture layer sorts as if it were a surface at its height with nothing on it yet.
 */
export function drawKey(frontD: number, h: number, sub = 0): number {
  return (1000 - frontD) * 1e6 + h * 1e3 + Math.max(0, Math.min(999, sub));
}

/** A thing's draw key on a surface: front over back, and a thing on another drawn just after its host. */
export function thingKey(s: Surface, d: number, layer = 1, hostD?: number): number {
  const at = hostD ?? d;
  const back = s.kind === 'floor' ? 0 : Math.max(0, at - s.d0);
  return drawKey(s.kind === 'floor' ? at : s.frontD, s.kind === 'floor' ? 0 : s.h, 500 - back + (layer - 1) * 0.5);
}

export type PieceShape = 'table' | 'counter' | 'shelf' | 'crate' | 'bag' | 'stool' | 'rug';

/** A piece of furniture as a box in the world, with the surfaces things rest on. */
export interface Piece {
  id: string;
  shape: PieceShape;
  x0: number;
  x1: number;
  /** Front and back. */
  d0: number;
  d1: number;
  /** Height of its top. */
  h: number;
  /** Shelf boards below the top, by height (the lowest is the bottom shelf). */
  boards?: number[];
  colour?: [string, string, string];
}

export type SurfaceKind = 'top' | 'shelf' | 'floor' | 'inside' | 'seat';

export interface Surface {
  id: string;
  piece?: string;
  kind: SurfaceKind;
  h: number;
  x0: number;
  x1: number;
  d0: number;
  d1: number;
  /** The d that sorts what's on it: its piece's front, or its own front for the floor. */
  frontD: number;
}

const INSET = 6;

/** The surfaces a piece offers. */
export function surfacesOf(p: Piece): Surface[] {
  const s = (kind: SurfaceKind, h: number, id: string, inset = INSET): Surface => ({
    id: `${p.id}.${id}`,
    piece: p.id,
    kind,
    h,
    x0: p.x0 + inset,
    x1: p.x1 - inset,
    d0: p.d0 + inset,
    d1: p.d1 - inset,
    frontD: p.d0,
  });
  switch (p.shape) {
    case 'rug':
      return [];
    case 'crate':
    case 'bag':
      // Packed full: what's inside rides up to just under the rim, so it shows over the front.
      return [s('inside', Math.max(8, p.h - 28), 'inside', 8)];
    case 'stool':
      return [s('seat', p.h, 'seat')];
    case 'shelf':
      return [...(p.boards ?? []).map((h, i) => s('shelf', h, `board${i}`)), s('top', p.h, 'top')];
    default:
      return [s('top', p.h, 'top')];
  }
}

/** The open floor between the pieces, as strips the scenes can use. */
export function floorSurface(width: number, depth = ROOM_DEPTH): Surface {
  // The front strip lies under the tray and buttons: things start where the screen's tappable band does.
  return { id: 'floor', kind: 'floor', h: 0, x0: 8, x1: width - 8, d0: 118, d1: depth - 20, frontD: 118 };
}

type Pt = [number, number];
const P = (x: number, d: number, h: number): Pt => {
  const q = project(x, d, h);
  return [q.x, q.y];
};

/** A box's faces seen from the camera: its top, its right side and its front. */
function boxFaces(x0: number, d0: number, h0: number, x1: number, d1: number, h1: number, c: [string, string, string]) {
  return [
    { poly: [P(x0, d0, h1), P(x1, d0, h1), P(x1, d1, h1), P(x0, d1, h1)], fill: c[0] },
    { poly: [P(x1, d0, h0), P(x1, d1, h0), P(x1, d1, h1), P(x1, d0, h1)], fill: c[2] },
    { poly: [P(x0, d0, h0), P(x1, d0, h0), P(x1, d0, h1), P(x0, d0, h1)], fill: c[1] },
  ];
}

const WOOD: [string, string, string] = ['#e2bb8c', '#c99a6c', '#a5764e'];

/**
 * Stand-in layers for a piece, drawn from boxes until its art is in. Each layer is a list of faces in
 * view px, with the draw key it sorts at among the things.
 */
export function standInLayers(p: Piece): FurnitureLayer[] {
  const c = p.colour ?? WOOD;
  const t = 8;
  const leg = 7;
  const legs = (d: number) => [
    ...boxFaces(p.x0 + 2, d - leg, 0, p.x0 + 2 + leg, d, p.h - t, [c[1], c[2], c[2]]),
    ...boxFaces(p.x1 - 2 - leg, d - leg, 0, p.x1 - 2, d, p.h - t, [c[1], c[2], c[2]]),
  ];
  switch (p.shape) {
    case 'rug':
      return [{ z: drawKey(p.d1, 0, 0) - 1, faces: [{ poly: [P(p.x0, p.d0, 0), P(p.x1, p.d0, 0), P(p.x1, p.d1, 0), P(p.x0, p.d1, 0)], fill: c[0] }], under: true }];
    case 'table':
    case 'stool':
      return [
        { z: drawKey(p.d1 - leg, 0, 0), faces: legs(p.d1 - 2) },
        { z: drawKey(p.d0, p.h, 0), faces: [...legs(p.d0 + leg + 2), ...boxFaces(p.x0, p.d0, p.h - t, p.x1, p.d1, p.h, c)] },
      ];
    case 'counter':
      return [{ z: drawKey(p.d0, p.h, 0), faces: boxFaces(p.x0, p.d0, 0, p.x1, p.d1, p.h, c) }];
    case 'crate':
    case 'bag': {
      // The back wall and floor of it first, the front over what's inside.
      const back = [
        { poly: [P(p.x0, p.d1, 0), P(p.x1, p.d1, 0), P(p.x1, p.d1, p.h), P(p.x0, p.d1, p.h)], fill: c[2] },
        { poly: [P(p.x0, p.d0, 0), P(p.x1, p.d0, 0), P(p.x1, p.d1, 0), P(p.x0, p.d1, 0)], fill: c[2] },
      ];
      const front = [
        { poly: [P(p.x1, p.d0, 0), P(p.x1, p.d1, 0), P(p.x1, p.d1, p.h), P(p.x1, p.d0, p.h)], fill: c[2] },
        { poly: [P(p.x0, p.d0, 0), P(p.x1, p.d0, 0), P(p.x1, p.d0, p.h), P(p.x0, p.d0, p.h)], fill: c[1] },
      ];
      return [
        { z: drawKey(p.d0, 0, 0), faces: back },
        { z: drawKey(p.d0, p.h + 40, 0), faces: front },
      ];
    }
    case 'shelf': {
      const boards = p.boards ?? [];
      const out: FurnitureLayer[] = [
        {
          z: drawKey(p.d0, 0, 0),
          faces: [
            { poly: [P(p.x0, p.d1, 0), P(p.x1, p.d1, 0), P(p.x1, p.d1, p.h), P(p.x0, p.d1, p.h)], fill: c[2] },
            { poly: [P(p.x0, p.d0, 0), P(p.x0, p.d1, 0), P(p.x0, p.d1, p.h), P(p.x0, p.d0, p.h)], fill: c[2] },
            ...(boards.length ? boxFaces(p.x0, p.d0, 0, p.x1, p.d1, boards[0]!, c) : []),
          ],
        },
      ];
      // Each board above the bottom shelf goes over the things on the shelf under it.
      for (const h of boards.slice(1)) out.push({ z: drawKey(p.d0, h, 0), faces: boxFaces(p.x0, p.d0, h - t, p.x1, p.d1, h, c) });
      out.push({
        z: drawKey(p.d0, p.h, 0),
        faces: [...boxFaces(p.x1 - t, p.d0, 0, p.x1, p.d1, p.h, c), ...boxFaces(p.x0, p.d0, p.h - t, p.x1, p.d1, p.h, c)],
      });
      return out;
    }
  }
}
