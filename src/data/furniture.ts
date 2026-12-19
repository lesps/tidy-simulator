import type { FurnitureData } from '../core/Level';
import type { Surface } from '../gen/Settle';
import { BoardLayout } from '../render/Layout';

/**
 * Furniture: what stands in each area, where, and which surfaces clutter can sit on.
 * Every box is in the 360x640 view, top-left corner plus size. Items are only placed with their
 * centre inside a piece's spots, so the pile reads as things left on the furniture and the rug.
 */

/** Where item centres may land, as fractions of a piece's box: [left, top, right, bottom]. */
export type Spot = readonly [number, number, number, number];

export type Shape = 'top' | 'shelf' | 'seat' | 'small' | 'rug';

/** Each shape's surfaces. Art draws the surfaces so these zones sit just above them. */
export const SHAPE_SPOTS: Record<Shape, readonly Spot[]> = {
  // A table, counter or desk seen from the front: things stand along the top.
  top: [[0.08, 0.0, 0.92, 0.24]],
  // Three shelves.
  shelf: [
    [0.1, 0.1, 0.9, 0.2],
    [0.1, 0.43, 0.9, 0.53],
    [0.1, 0.76, 0.9, 0.86],
  ],
  // A sofa, bed or bench cushion: things lie on the seat.
  seat: [[0.12, 0.34, 0.88, 0.6]],
  // A stool, side table or crate: a few things on top.
  small: [[0.2, 0.02, 0.8, 0.22]],
  // A rug on the floor in front: the most room for a heap.
  rug: [[0.04, 0.06, 0.96, 0.9]],
};

export interface Piece {
  /** Sprite ids are `furn_<id>_<style>`. */
  id: string;
  name: string;
  shape: Shape;
}

export interface Placed {
  piece: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Furniture looks. Classic is what every room starts with; the others are bought on the house plan. */
export const STYLES = [
  { id: 'a', name: 'Classic' },
  { id: 'b', name: 'Cottage' },
  { id: 'c', name: 'Retro' },
] as const;
export type StyleId = (typeof STYLES)[number]['id'];
export const DEFAULT_STYLE: StyleId = 'a';

const SIZE: Record<Shape, [number, number]> = {
  top: [220, 130],
  shelf: [190, 210],
  seat: [230, 140],
  small: [78, 92],
  rug: [290, 112],
};

const BIG_Y = 172;
const RUG: [number, number] = [35, 390];

/** Big piece at the back (left, middle or right), a small piece beside it, the room's rug in front. */
function scene(big: Piece, small: Piece, rug: Piece, side: 'left' | 'middle' | 'right', h?: number): Placed[] {
  const [bw, bh0] = SIZE[big.shape];
  const bh = h ?? bh0;
  const [sw, sh] = SIZE.small;
  const bx = side === 'left' ? 34 : side === 'right' ? 360 - 34 - bw : (360 - bw) / 2;
  const sx = side === 'right' ? 16 : 360 - 16 - sw;
  const sy = side === 'middle' ? 318 : 290;
  return [
    { piece: rug.id, x: RUG[0], y: RUG[1], w: SIZE.rug[0], h: SIZE.rug[1] },
    { piece: big.id, x: bx, y: BIG_Y, w: bw, h: bh },
    { piece: small.id, x: sx, y: sy, w: sw, h: sh },
  ];
}

const p = (id: string, name: string, shape: Shape): Piece => ({ id, name, shape });

export const PIECES: Record<string, Piece> = {};
const add = (...ps: Piece[]) => ps.forEach((x) => (PIECES[x.id] = x));

/** Area id -> its furniture, back to front. */
export const AREA_FURNITURE: Record<string, Placed[]> = {};

function room(roomId: string, rug: Piece, areas: [string, Piece, Piece, 'left' | 'middle' | 'right', number?][]): void {
  add(rug);
  for (const [area, big, small, side, h] of areas) {
    add(big, small);
    AREA_FURNITURE[`${roomId}:${area}`] = scene(big, small, rug, side, h);
  }
}

room('kitchen', p('kitchen_mat', 'Kitchen mat', 'rug'), [
  ['counter', p('kitchen_counter', 'Kitchen island', 'top'), p('kitchen_stool', 'Bar stool', 'small'), 'middle'],
  ['pantry', p('pantry_shelf', 'Pantry shelf', 'shelf'), p('kitchen_crate', 'Vegetable crate', 'small'), 'left'],
  ['breakfast_table', p('breakfast_table', 'Breakfast table', 'top'), p('kitchen_chair', 'Kitchen chair', 'small'), 'right'],
]);
room('living_room', p('living_rug', 'Living room rug', 'rug'), [
  ['sofa', p('sofa', 'Sofa', 'seat'), p('side_table', 'Side table', 'small'), 'left'],
  ['bookshelf', p('bookshelf', 'Bookshelf', 'shelf'), p('armchair', 'Armchair', 'small'), 'right'],
  ['coffee_table', p('coffee_table', 'Coffee table', 'top'), p('ottoman', 'Ottoman', 'small'), 'middle', 100],
]);
room('bedroom', p('bedroom_rug', 'Bedside rug', 'rug'), [
  ['bed', p('bed', 'Bed', 'seat'), p('nightstand', 'Nightstand', 'small'), 'left', 160],
  ['dresser', p('dresser', 'Dresser', 'top'), p('vanity_stool', 'Vanity stool', 'small'), 'right'],
  ['closet', p('wardrobe', 'Open wardrobe', 'shelf'), p('closet_bench', 'Closet bench', 'small'), 'left'],
]);
room('study', p('study_rug', 'Study rug', 'rug'), [
  ['desk', p('desk', 'Desk', 'top'), p('desk_chair', 'Desk chair', 'small'), 'left'],
  ['bookcase', p('bookcase', 'Bookcase', 'shelf'), p('step_stool', 'Step stool', 'small'), 'right'],
  ['window_seat', p('window_seat', 'Window seat', 'seat'), p('reading_table', 'Reading table', 'small'), 'middle'],
]);
room('bathroom', p('bath_mat', 'Bath mat', 'rug'), [
  ['sink', p('sink_vanity', 'Sink vanity', 'top'), p('bath_stool', 'Bath stool', 'small'), 'left'],
  ['bathtub', p('bathtub', 'Bathtub', 'top'), p('laundry_hamper', 'Laundry hamper', 'small'), 'middle'],
  ['vanity', p('dressing_table', 'Dressing table', 'top'), p('bath_cart', 'Bath cart', 'small'), 'right'],
]);
room('craft_room', p('craft_rug', 'Craft room rug', 'rug'), [
  ['sewing_table', p('sewing_table', 'Sewing table', 'top'), p('craft_chair', 'Craft chair', 'small'), 'left'],
  ['easel', p('worktable', 'Worktable', 'top'), p('easel', 'Easel', 'small'), 'middle'],
  ['supply_shelf', p('supply_shelf', 'Supply shelf', 'shelf'), p('craft_crate', 'Craft crate', 'small'), 'right'],
]);
room('attic', p('attic_rug', 'Attic rug', 'rug'), [
  ['trunk', p('big_trunk', 'Old trunk', 'top'), p('old_chair', 'Old chair', 'small'), 'middle', 110],
  ['rafters', p('stacked_boxes', 'Stacked boxes', 'top'), p('rocking_chair', 'Rocking chair', 'small'), 'left'],
  ['wardrobe', p('old_wardrobe', 'Old wardrobe', 'shelf'), p('hatbox', 'Hatbox', 'small'), 'right'],
]);
room('garage', p('garage_mat', 'Garage mat', 'rug'), [
  ['workbench', p('workbench', 'Workbench', 'top'), p('garage_stool', 'Shop stool', 'small'), 'middle'],
  ['tool_wall', p('tool_cart', 'Tool cart', 'top'), p('paint_bucket', 'Paint bucket', 'small'), 'left'],
  ['storage_shelves', p('metal_shelf', 'Metal shelf', 'shelf'), p('storage_bin', 'Storage bin', 'small'), 'right'],
]);

/** Every piece used anywhere in a room. */
export function roomPieces(roomId: string): string[] {
  const out = new Set<string>();
  for (const [area, placed] of Object.entries(AREA_FURNITURE)) if (area.startsWith(`${roomId}:`)) for (const f of placed) out.add(f.piece);
  return [...out];
}

export const styleName = (id: string): string => STYLES.find((s) => s.id === id)?.name ?? id;

export const spriteId = (piece: string, style: StyleId): string => `furn_${piece}_${style}`;


/** An area's furniture in one style, back to front, ready to store with a level. */
export function sceneFurniture(areaId: string, style: StyleId = DEFAULT_STYLE): FurnitureData[] {
  return (AREA_FURNITURE[areaId] ?? []).map((f) => ({ sprite: spriteId(f.piece, style), x: f.x, y: f.y, w: f.w, h: f.h }));
}

/** How far below a spot the drawn surface is: where an item's bottom rests. */
const SURFACE_GAP = 14;
/** The lowest ground line in the view, just above the tray. */
const FLOOR_LIMIT = 505;

/** Where a piece's top face is, as fractions of its box: [left, back edge, right, front edge]. */
export type Top = readonly [number, number, number, number];

/**
 * How deep each kind of surface's top face is, in view pixels, when the art gives no `tops`:
 * furniture drawn nearly side-on still shows a sliver of its top.
 */
const SHALLOW: Record<Shape, number> = { top: 16, shelf: 8, seat: 0, small: 10, rug: 0 };

/** How much of the clutter each kind of surface takes, per unit of width. */
const SHARE: Record<Shape, number> = { top: 1.3, shelf: 0.75, seat: 1.3, small: 1.1, rug: 0.85 };
const SPILL_SHARE = 0.35;
const FLOOR_SHARE = 0.55;
/** The furthest back open floor starts, in the view. */
const FLOOR_BACK = 330;

/** The camera looks down into the room: things at the back (higher up the view) are drawn smaller. */
const BACK_SCALE = 0.8;
const BACK_Y = 300;

function depthScale(footY: number): number {
  const t = Math.min(1, Math.max(0, (footY - BACK_Y) / (FLOOR_LIMIT - BACK_Y)));
  return BACK_SCALE + (1 - BACK_SCALE) * t;
}

/**
 * Where clutter can come to rest in an area, in pile coordinates. Each surface is a top face seen
 * from above, a band from its back edge (y0) to its front edge (y1): a table or stool top, each shelf
 * board, a seat, the rug, and a strip of floor in front of each piece. `scale` is how big things
 * look there (smaller further back), `weight` how much of the clutter it takes. `spotsOf` lets the
 * art move a piece's surfaces; `topsOf` gives its real top faces once they're drawn.
 */
export function pileSurfaces(
  areaId: string,
  spotsOf: (sprite: string) => readonly Spot[] | undefined = () => undefined,
  style: StyleId = DEFAULT_STYLE,
  topsOf: (sprite: string) => readonly Top[] | undefined = () => undefined,
): Surface[] {
  const L = new BoardLayout();
  const px = (x: number) => Math.min(1, Math.max(0, (x - L.pileX) / L.pileW));
  const py = (y: number) => (Math.min(FLOOR_LIMIT, y) - L.pileY) / L.pileW;
  const out: Surface[] = [];
  for (const f of AREA_FURNITURE[areaId] ?? []) {
    const shape = PIECES[f.piece]!.shape;
    const sprite = spriteId(f.piece, style);
    const band = shape === 'seat' || shape === 'rug';
    const foot = f.y + f.h;
    let spill: number | undefined;
    if (!band) {
      // The floor just in front of the piece's feet.
      spill = out.length;
      const x0 = px(f.x + 6);
      const x1 = px(f.x + f.w - 6);
      out.push({ x0, x1, y0: py(foot + 2), y1: py(foot + 12), piece: f.piece, scale: depthScale(foot + 12), scaleBack: depthScale(foot + 2), weight: (x1 - x0) * SPILL_SHARE });
    }
    const faces: [number, number, number, number][] = [];
    const tops = topsOf(sprite);
    if (tops) for (const [a, back, c, front] of tops) faces.push([f.x + a * f.w, f.y + back * f.h, f.x + c * f.w, f.y + front * f.h]);
    else
      for (const [a, b, c, d] of spotsOf(sprite) ?? SHAPE_SPOTS[shape]) {
        const front = f.y + d * f.h + SURFACE_GAP;
        const back = band ? f.y + b * f.h + SURFACE_GAP : front - SHALLOW[shape];
        faces.push([f.x + a * f.w, back, f.x + c * f.w, front]);
      }
    for (const [x0v, back, x1v, front] of faces) {
      const x0 = px(x0v);
      const x1 = px(x1v);
      // A surface's things are as far into the room as the piece's feet, or the rug's own rows.
      const scale = depthScale(band ? front : foot);
      const scaleBack = band ? depthScale(back) : scale * 0.95;
      out.push({ x0, x1, y0: py(back), y1: py(front), piece: f.piece, scale, scaleBack, weight: (x1 - x0) * SHARE[shape], ...(spill !== undefined ? { spill } : {}) });
    }
  }
  // The open floor between the big piece and the rug, either side of the small piece: things get
  // dropped there too.
  const placed = AREA_FURNITURE[areaId] ?? [];
  const rug = placed.find((f) => PIECES[f.piece]!.shape === 'rug');
  const big = placed[1];
  const small = placed[2];
  if (rug && big) {
    // Beside a tall piece the floor runs further back.
    const back = Math.min(big.y + big.h + 16, FLOOR_BACK);
    const front = rug.y + 8;
    if (front - back > 30) {
      const spans: [number, number][] = [[L.pileX + 8, L.pileX + L.pileW - 8]];
      const cut = (a: number, b: number) => {
        const next: [number, number][] = [];
        for (const [x0, x1] of spans.splice(0)) {
          if (b <= x0 || a >= x1) next.push([x0, x1]);
          else {
            if (a - x0 > 40) next.push([x0, a]);
            if (x1 - b > 40) next.push([b, x1]);
          }
        }
        spans.push(...next);
      };
      if (big.y + big.h > back) cut(big.x - 6, big.x + big.w + 6);
      if (small && small.y + small.h > back) cut(small.x - 6, small.x + small.w + 6);
      for (const [x0v, x1v] of spans) {
        const x0 = px(x0v);
        const x1 = px(x1v);
        out.push({ x0, x1, y0: py(back), y1: py(front), piece: 'floor', scale: depthScale(front), scaleBack: depthScale(back), weight: (x1 - x0) * FLOOR_SHARE });
      }
    }
  }
  return out;
}
