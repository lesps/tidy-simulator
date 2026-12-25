import type { FurnitureData } from '../core/Level';
import type { Surface } from '../gen/Settle';
import { BoardLayout } from '../render/Layout';
import { ROOM_W } from '../core/Level';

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


/**
 * Rooms wider than the screen, which the player scrolls across. Each is a list of pieces in the
 * area's own arrangement: piece id, then its box's top-left corner in view pixels across the whole
 * width; the box is the piece's overhead size unless a width and height follow. Pieces are drawn in
 * this order, so list them back to front.
 */
export interface WideScene {
  width: number;
  pieces: readonly (readonly [string, number, number, number?, number?])[];
}

add(
  p('kitchen_stove', 'Stove', 'top'),
  p('kitchen_hutch', 'Kitchen hutch', 'shelf'),
  p('kitchen_bench', 'Kitchen bench', 'seat'),
  p('kitchen_cart', 'Kitchen cart', 'small'),
  p('grocery_bag', 'Grocery bag', 'small'),
  p('media_console', 'Media console', 'top'),
  p('display_cabinet', 'Display cabinet', 'shelf'),
  p('loveseat', 'Loveseat', 'seat'),
  p('pouf', 'Pouf', 'small'),
);

export const WIDE_SCENES: Record<string, WideScene> = {
  'living_room:sofa': {
    width: 640,
    pieces: [
      ['living_rug', 420, 384, 200, 111],
      ['side_table', 52, 190],
      ['sofa', 160, 168],
      ['display_cabinet', 440, 150],
      ['pouf', 24, 380],
      ['coffee_table', 180, 330],
    ],
  },
  'living_room:bookshelf': {
    width: 640,
    pieces: [
      ['living_rug', 20, 392, 160, 89],
      ['bookshelf', 12, 150],
      ['media_console', 412, 168],
      ['armchair', 230, 230],
      ['loveseat', 200, 372],
      ['ottoman', 460, 400],
    ],
  },
  'living_room:coffee_table': {
    width: 640,
    pieces: [
      ['living_rug', 460, 430, 160, 74],
      ['display_cabinet', 12, 150],
      ['loveseat', 212, 168],
      ['side_table', 540, 168],
      ['armchair', 100, 330],
      ['coffee_table', 212, 300],
      ['ottoman', 454, 334],
    ],
  },
  'kitchen:counter': {
    width: 640,
    pieces: [
      ['kitchen_mat', 466, 384, 162, 90],
      ['pantry_shelf', 12, 150],
      ['kitchen_stove', 212, 168],
      ['kitchen_hutch', 440, 150],
      ['kitchen_counter', 12, 316],
      ['grocery_bag', 250, 380],
      ['kitchen_stool', 352, 390],
    ],
  },
  'kitchen:pantry': {
    width: 640,
    pieces: [
      ['kitchen_mat', 20, 392, 160, 89],
      ['pantry_shelf', 12, 150],
      ['kitchen_hutch', 439, 150],
      ['kitchen_cart', 330, 150],
      ['kitchen_counter', 212, 240],
      ['kitchen_bench', 212, 378],
      ['kitchen_crate', 432, 392],
      ['kitchen_stool', 520, 392],
    ],
  },
  'kitchen:breakfast_table': {
    width: 640,
    pieces: [
      ['kitchen_mat', 470, 428, 150, 76],
      ['kitchen_hutch', 12, 150],
      ['kitchen_bench', 212, 168],
      ['kitchen_cart', 540, 168],
      ['kitchen_crate', 544, 270],
      ['grocery_bag', 14, 412],
      ['kitchen_chair', 110, 334],
      ['breakfast_table', 212, 302],
      ['kitchen_chair', 446, 334],
    ],
  },
};

/** A wide area's furniture across its whole width, at each piece's overhead size. */
export function wideScene(areaId: string): Placed[] {
  const scene = WIDE_SCENES[areaId];
  if (!scene) return [];
  return scene.pieces.map(([piece, x, y, w, h]) => {
    const [bw, bh] = TOP_SIZE[PIECES[piece]!.shape];
    return { piece, x, y, w: w ?? bw, h: h ?? bh };
  });
}

/** Every piece used anywhere in a room; `wideIn` says which areas play wide (all, unless told). */
export function roomPieces(roomId: string, wideIn: (areaId: string) => boolean = () => true): string[] {
  const out = new Set<string>();
  for (const [area, placed] of Object.entries(AREA_FURNITURE)) if (area.startsWith(`${roomId}:`)) for (const f of placed) out.add(f.piece);
  // A wide layout's pieces count once that area plays wide, so a style stays on offer while its wide art is drawn.
  for (const [area, wide] of Object.entries(WIDE_SCENES)) if (area.startsWith(`${roomId}:`) && wideIn(area)) for (const [piece] of wide.pieces) out.add(piece);
  return [...out];
}

export const styleName = (id: string): string => STYLES.find((s) => s.id === id)?.name ?? id;

export const spriteId = (piece: string, style: StyleId): string => `furn_${piece}_${style}`;


/** How a room is seen: from the side (the first art) or from above (the overhead art). */
export type View = 'side' | 'top';

/** Box sizes in the overhead view. */
/** The overhead art's boxes (overhead-rooms.md), drawn at 0.9 so the open floor around them shows. */
const TOP_ART: Record<Shape, [number, number]> = {
  top: [240, 150],
  shelf: [210, 175],
  seat: [240, 140],
  small: [96, 96],
  rug: [270, 150],
};
const TOP_FIT = 0.9;
const TOP_SIZE = Object.fromEntries(Object.entries(TOP_ART).map(([k, [w, h]]) => [k, [w * TOP_FIT, h * TOP_FIT]])) as Record<Shape, [number, number]>;

/** Where each shape's top faces are in the overhead art, until a sprite gives its own `tops`. */
export const TOP_TOPS: Record<Shape, readonly Top[]> = {
  top: [[0.05, 0.06, 0.95, 0.66]],
  shelf: [
    [0.06, 0.02, 0.94, 0.12],
    [0.08, 0.32, 0.92, 0.42],
    [0.08, 0.58, 0.92, 0.68],
    [0.08, 0.84, 0.92, 0.94],
  ],
  seat: [[0.08, 0.25, 0.92, 0.8]],
  small: [[0.1, 0.06, 0.9, 0.7]],
  rug: [[0.05, 0.06, 0.95, 0.94]],
};

/** The overhead play area in the view: the back wall's skirting down to just above the tray. */
const TOP_BAND = { y0: 196, y1: 505, x0: 8, x1: 352 };

/** An area's furniture seen from above: the big piece against the back wall, the small one beside it, the rug in front. */
export function topScene(areaId: string, width = ROOM_W): Placed[] {
  if (width > ROOM_W && WIDE_SCENES[areaId]) return wideScene(areaId);
  const placed = AREA_FURNITURE[areaId];
  if (!placed) return [];
  const [rug, big, small] = placed as [Placed, Placed, Placed];
  const shape = PIECES[big.piece]!.shape;
  const [bw, bh] = TOP_SIZE[shape];
  const [sw, sh] = TOP_SIZE.small;
  // Beside a small piece in front, the rug is narrower.
  const [rw0, rh0] = TOP_SIZE.rug;
  const side = big.x < 60 ? 'left' : big.x + big.w > 300 ? 'right' : 'middle';
  const by = shape === 'shelf' ? 150 : 168;
  const bx = side === 'left' ? 14 : side === 'right' ? 360 - 14 - bw : (360 - bw) / 2;
  // Beside the big piece; in front and to the side when the big piece stands in the middle.
  const sx = side === 'left' ? 360 - 12 - sw : 12;
  const sy = side === 'middle' ? 380 : 232;
  const rw = side === 'middle' ? 360 - 12 - (sx + sw + 8) : rw0;
  // A narrower rug keeps its art's shape.
  const rh = (rh0 * rw) / rw0;
  const rx = side === 'middle' ? sx + sw + 8 : (360 - rw) / 2;
  return [
    { piece: rug.piece, x: rx, y: 370, w: rw, h: rh },
    { piece: big.piece, x: bx, y: by, w: bw, h: bh },
    { piece: small.piece, x: sx, y: sy, w: sw, h: sh },
  ];
}

const placedFor = (areaId: string, view: View, width = ROOM_W) => (view === 'top' ? topScene(areaId, width) : (AREA_FURNITURE[areaId] ?? []));

/** An area's furniture in one style, back to front, ready to store with a level. */
export function sceneFurniture(areaId: string, style: StyleId = DEFAULT_STYLE, view: View = 'side', width = ROOM_W): FurnitureData[] {
  return placedFor(areaId, view, width).map((f) => ({ sprite: spriteId(f.piece, style), x: f.x, y: f.y, w: f.w, h: f.h, ...(view === 'top' ? { top: true } : {}) }));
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
  view: View = 'side',
  width = ROOM_W,
): Surface[] {
  if (view === 'top') return topSurfaces(areaId, style, topsOf, width);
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

/** How much clutter a surface takes in the overhead view, per unit of area (pile widths squared). */
const TOP_SHARE: Record<Shape | 'floor', number> = { top: 1.25, shelf: 0.9, seat: 1.2, small: 1.1, rug: 1.0, floor: 0.85 };
/** Things at the back of the room are drawn this much smaller than at the front. */
const TOP_BACK_SCALE = 0.9;
/** Overhead clutter lies at all angles: how far it turns, as a spread in radians. */
const TOP_SCATTER = 0.45;
/** The open floor is cut into pieces about this big, in view pixels, so it's spread over evenly. */
const FLOOR_CELL = 80;

/**
 * Where clutter can come to rest in a room seen from above: each piece's top faces, the rug, and
 * the open floor around them, cut into cells clear of the furniture. Every surface is a band from
 * its far edge to its near edge, and its weight is its area, so the mess covers the room evenly.
 */
function topSurfaces(areaId: string, style: StyleId, topsOf: (sprite: string) => readonly Top[] | undefined, width = ROOM_W): Surface[] {
  const L = new BoardLayout();
  const px = (x: number) => (x - L.pileX) / L.pileW;
  const py = (y: number) => (Math.min(FLOOR_LIMIT, y) - L.pileY) / L.pileW;
  const scaleAt = (y: number) => {
    const t = Math.min(1, Math.max(0, (y - TOP_BAND.y0) / (TOP_BAND.y1 - TOP_BAND.y0)));
    return TOP_BACK_SCALE + (1 - TOP_BACK_SCALE) * t;
  };
  const out: Surface[] = [];
  // `riseV` is how much of the picture above the back edge belongs to this face: a shelf's bay.
  const face = (piece: string, share: number, x0v: number, backV: number, x1v: number, frontV: number, riseV = 0, purpose = piece === 'floor' ? 'floor' : PIECES[piece]!.shape) => {
    const x0 = px(x0v);
    const x1 = px(x1v);
    const y0 = py(backV);
    const y1 = py(frontV);
    if (x1 <= x0 || y1 <= y0) return;
    const rise = riseV / L.pileW;
    out.push({ x0, x1, y0, y1, piece, scale: scaleAt(frontV), scaleBack: scaleAt(backV), weight: (x1 - x0) * (y1 - y0 + rise) * share, scatter: TOP_SCATTER, purpose, ...(rise > 0 ? { rise } : {}) });
  };
  const placed = topScene(areaId, width);
  for (const f of placed) {
    const shape = PIECES[f.piece]!.shape;
    // A shelf's boards are thin, but the bay above each one is what fills up with clutter.
    let above = f.y;
    for (const [a, back, c, front] of topsOf(spriteId(f.piece, style)) ?? TOP_TOPS[shape]) {
      const backV = f.y + back * f.h;
      const bay = backV - above;
      face(f.piece, TOP_SHARE[shape], f.x + a * f.w, backV, f.x + c * f.w, f.y + front * f.h, shape === 'shelf' && bay >= 8 ? bay : 0);
      above = f.y + front * f.h;
    }
  }
  // The open floor: the play area cut into strips at each piece's top and bottom edge, each strip's
  // stretches clear of furniture, cut again into pieces no wider than a hand so it's spread evenly.
  const { x0, y0, y1 } = TOP_BAND;
  const x1 = TOP_BAND.x1 + Math.max(0, width - ROOM_W);
  const pad = 4;
  const boxes = placed.map((f) => ({ x0: f.x - pad, x1: f.x + f.w + pad, y0: f.y - pad, y1: f.y + f.h + pad }));
  const cuts = [...new Set([y0, y1, ...boxes.flatMap((b) => [b.y0, b.y1])])].filter((y) => y >= y0 && y <= y1).sort((a, b) => a - b);
  for (let i = 0; i + 1 < cuts.length; i++) {
    const sy0 = cuts[i]!;
    const sy1 = cuts[i + 1]!;
    if (sy1 - sy0 < 24) continue;
    let spans: [number, number][] = [[x0, x1]];
    for (const b of boxes) {
      if (b.y1 <= sy0 || b.y0 >= sy1) continue;
      spans = spans.flatMap(([a, c]): [number, number][] => {
        const parts: [number, number][] = b.x1 <= a || b.x0 >= c ? [[a, c]] : [[a, b.x0], [b.x1, c]];
        return parts.filter(([p, q]) => q - p >= 26);
      });
    }
    for (const [a, c] of spans) {
      const parts = Math.max(1, Math.round((c - a) / FLOOR_CELL));
      const w = (c - a) / parts;
      // Tall strips are cut down too.
      const rows = Math.max(1, Math.round((sy1 - sy0) / FLOOR_CELL));
      const h = (sy1 - sy0) / rows;
      for (let k = 0; k < parts; k++) for (let r = 0; r < rows; r++) face('floor', TOP_SHARE.floor, a + k * w + 2, sy0 + r * h + 2, a + (k + 1) * w - 2, sy0 + (r + 1) * h - 2);
    }
  }
  return out;
}

/** Seen from above, a stop has this many times the baskets, so the clutter carpets the whole room. */
export const TOP_BASKETS = 1.8;

/** In a wide room items are drawn this much bigger, so each reads better and fewer of them carpet the floor. */
export const WIDE_ITEM = 1.25;

/**
 * A wide room built from scenes draws its items at this size instead: small enough that its shelves
 * and tables fill up with things, as a real cluttered kitchen's do.
 */
export const SCENE_ITEM = 1.0;

/**
 * Seen from above, a stop's baskets grow with the floor there is to carpet: by TOP_BASKETS on one
 * screen, and in a wide room by its width over a screen's, less what bigger items cover on their own.
 */
export function forView<P extends { baskets: number; kinds: number }>(profile: P, view: View, width = ROOM_W, item = WIDE_ITEM): P {
  if (view !== 'top') return profile;
  const wide = width > ROOM_W ? width / ROOM_W / item ** 2 : 1;
  const baskets = Math.round(profile.baskets * TOP_BASKETS * wide);
  // Plenty of different things, each turning up a few times, rather than many copies of a few.
  return { ...profile, baskets, kinds: Math.max(profile.kinds, Math.round(baskets * TOP_VARIETY)) };
}

/** Seen from above, about this many different kinds per basket (so each kind turns up about four times), as far as the room's items go. */
export const TOP_VARIETY = 0.75;
