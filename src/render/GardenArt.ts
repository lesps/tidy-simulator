/**
 * What grows and stands in the garden, drawn as shapes in the cottage's soft colours. Each piece stands on
 * (0, 0), about 60 wide and never taller than PIECE_TOP, and comes in three sets of colours.
 */
import type { GardenKind } from '../data/garden';
import { Brush, LINE } from './Cottage';

type Ctx = CanvasRenderingContext2D;
type Tints<T> = readonly [T, T, T];
type Fill = string | CanvasGradient;

/** How far a piece reaches up from the ground, down past it and to each side: what a patch leaves room for. */
export const PIECE = { top: 72, foot: 8, side: 36 };

const LEAF_LINE = '#5f9a70';
const STEM = '#6fb878';
const WOOD = '#c98a5c';
const EYE = '#4a2a34';
const CREAM = '#fffaf2';

/** Drawn a little larger or smaller, so that the tall ones fit a patch. */
const SIZE: Readonly<Record<GardenKind, number>> = {
  tulips: 1.02, sunflower: 0.96, roses: 1.02, mushrooms: 1.1, lantern: 0.95, lavender: 1.12, birdbath: 1.08, pinwheel: 1.04,
  bench: 1.05, beehive: 1.08, apple: 1.07, veg: 1, pumpkins: 1.02, pond: 1,
};

/** The extra shapes that the garden needs. */
class Bed extends Brush {
  shadow(w: number): void {
    this.disc(0, 1, w, 'rgba(50, 100, 60, 0.22)', null, 0, w * 0.24);
  }

  leaf(x: number, y: number, turn: number, s = 1, fill = '#8fd38a'): void {
    this.c.save();
    this.c.translate(x, y);
    this.c.rotate(turn);
    this.c.scale(s, s);
    this.shape('M0 0C5 -3 7 -10 0 -17C-7 -10 -5 -3 0 0Z', fill, LEAF_LINE, 1.1);
    this.c.restore();
  }

  bloom(x: number, y: number, r: number, fill: string, heart = '#ffd56b'): void {
    for (const line of [0.9, 0])
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
        this.disc(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.56 + line, line ? 'rgba(154, 96, 110, 0.7)' : fill, null);
      }
    this.disc(x, y, r * 0.4, heart, null);
  }

  face(x: number, y: number, s = 1): void {
    this.at(x, y, s, () => {
      for (const d of [-1, 1]) {
        this.disc(d * 5, 0, 1.5, EYE, null, 0, 1.9);
        this.disc(d * 5 + 0.5, -0.7, 0.5, '#fff', null);
        this.disc(d * 8.4, 2.6, 2, 'rgba(255, 130, 155, 0.55)', null, 0, 1.4);
      }
      this.shape('M-2 2.2Q0 4.4 2 2.2', null, EYE, 1.1);
    });
  }

  soil(): void {
    this.disc(0, -2, 27, '#c99b76', '#a87a5c', 1.3, 8);
    this.disc(0, -4, 22, '#dcb48f', null, 0, 5);
  }
}

const TULIPS: Tints<readonly string[]> = [['#ff8fab', '#ffd56b', '#ff8fab', '#c6b5f2'], ['#ffb08a', '#ffe39a', '#ff8f7a', '#ffc26b'], ['#c6b5f2', '#9ec5f5', '#e6dcff', '#8fb4ee']];
const ROSES: Tints<readonly [string, string]> = [['#ff9fb8', 'rgba(190, 80, 110, 0.7)'], ['#ffdc85', 'rgba(200, 130, 50, 0.7)'], ['#fff6ee', 'rgba(200, 140, 140, 0.7)']];
const SUNS: Tints<readonly [string, string, string]> = [['#ffd35e', '#b98045', '#c98a5c'], ['#ff9f7a', '#b05c48', '#b9775a'], ['#fff3d6', '#c0a084', '#d59c6c']];
const CAPS: Tints<readonly [string, string, string]> = [['#ff9d9d', '#f07f8c', '#ffc98f'], ['#a9cdf8', '#7fa9e6', '#c6b5f2'], ['#d8c4f7', '#b39ae6', '#ffb9c9']];
const LAMPS: Tints<string> = ['#ff9fb4', '#8fd6cd', '#c6b5f2'];
const HERBS: Tints<readonly [string, string, string, string]> = [['#b9a4ee', '#8d78c4', '#ffb48f', '#ef9670'], ['#ffb3c9', '#cf7f98', '#bfe3f0', '#8fc4dc'], ['#fffaf0', '#c5b39a', '#ffdf96', '#f0bf62']];
const BIRDS: Tints<readonly [string, string]> = [['#8fc0f2', '#5f8fc4'], ['#ff9f94', '#cc6a62'], ['#ffdc78', '#cf9f3c']];
const SAILS: Tints<readonly string[]> = [['#ff9fb8', '#ffd56b', '#9fd8cf', '#c6b5f2'], ['#ff9f8a', CREAM, '#ff9f8a', CREAM], ['#8fc0f2', '#d3ecff', '#8fc0f2', '#d3ecff']];
const SEATS: Tints<readonly [string, string, string, string]> = [['#ffd59f', '#f2bb7c', WOOD, '#ffb9c9'], ['#fffaf2', '#eee0d6', '#cdb8ac', '#a9d8f3'], ['#bfe8dc', '#92cfc1', '#79b3a6', '#ffe08f']];
const HIVES: Tints<readonly [string, string, string]> = [['#ffe39a', '#f7bf62', 'rgba(190, 120, 50, 0.55)'], ['#ffcfda', '#f59fb4', 'rgba(180, 80, 110, 0.45)'], ['#cdeee0', '#93d3bd', 'rgba(70, 140, 115, 0.5)']];
const APPLES: Tints<readonly [string, string, string, string]> = [['#b4e6a4', '#8bd394', '#f2766f', LEAF_LINE], ['#ffdbe5', '#ffb3c8', '#fffaf4', '#c98095'], ['#c6eaa0', '#97d58a', '#ffac52', LEAF_LINE]];
const GREENS: Tints<readonly [string, string, string]> = [['#a5e0a0', '#d3f2c4', LEAF_LINE], ['#cdb2ea', '#ecdcfa', '#8d6fb0'], ['#f6efc4', '#fffbe6', '#a7a165']];
const GOURDS: Tints<readonly [string, string, string]> = [['#f59a52', '#ffae62', '#ffb36b'], ['#f1dfc4', '#fff3de', '#fff7e8'], ['#a5c98a', '#c3dfa4', '#cfe8b2']];
const DUCKS: Tints<readonly [string, string]> = [['#ffe07a', '#d9a53c'], ['#fffaf2', '#cbb8ae'], ['#ffb9cc', '#cf8098']];

/** Each piece, in one of its sets of colours. */
const DRAW: Readonly<Record<GardenKind, (b: Bed, t: number) => void>> = {
  tulips(b, t) {
    b.shadow(28);
    b.soil();
    ([[-17, -26], [-6, -33], [6, -28], [17, -34]] as const).forEach(([x, y], i) => {
      b.shape(`M${x} -4V${y + 6}`, null, STEM, 2.4);
      b.leaf(x - 2, -4, -0.45, 0.8);
      b.leaf(x + 2, -4, 0.45, 0.8, '#a9e09f');
      b.shape(`M${x - 7} ${y - 6}L${x - 3.6} ${y - 2}L${x} ${y - 8}L${x + 3.6} ${y - 2}L${x + 7} ${y - 6}C${x + 9} ${y + 6} ${x + 5} ${y + 9} ${x} ${y + 9}C${x - 5} ${y + 9} ${x - 9} ${y + 6} ${x - 7} ${y - 6}Z`, TULIPS[t]![i]!, LINE, 1.2);
    });
  },
  roses(b, t) {
    const [petal, fold] = ROSES[t]!;
    b.shadow(27);
    b.shape('M-26 -2C-36 -16 -26 -34 -14 -34C-10 -48 12 -48 15 -35C28 -36 35 -16 26 -2Z', b.shade(-46, 0, '#a5e0a0', '#7ccb8d'), LEAF_LINE, 1.4);
    for (const [x, y, r] of [[-15, -20, 6.5], [2, -33, 7], [16, -22, 6.5], [-1, -13, 6]] as const) {
      b.disc(x, y, r, petal, LINE, 1.2);
      b.shape(`M${x - 3} ${y + 1}A3 3 0 1 1 ${x + 2} ${y + 2}A4.5 4.5 0 0 1 ${x - 4} ${y + 2.5}`, null, fold, 1.2);
    }
  },
  sunflower(b, t) {
    const [petal, edge, heart] = SUNS[t]!;
    b.shadow(20);
    b.shape('M0 0Q2 -24 0 -48', null, STEM, 3.4);
    b.leaf(0, -14, -1.15, 1.2);
    b.leaf(0, -20, 1.15, 1.2, '#a9e09f');
    for (const line of [1, 0])
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        b.disc(Math.cos(a) * 13, -56 + Math.sin(a) * 13, 4.7 + line, line ? edge : petal, null);
      }
    b.disc(0, -56, 11, heart, '#9a6440', 1.2);
    b.face(0, -57, 0.86);
  },
  mushrooms(b, t) {
    const [light, dark, small] = CAPS[t]!;
    b.shadow(26);
    b.shape('M-15 0C-13 -8 -14 -14 -13 -18H-3C-2 -12 -3 -6 -1 0Z', '#fff6ea', LINE, 1.4);
    b.shape('M-26 -17C-24 -36 8 -36 10 -17C4 -12 -20 -12 -26 -17Z', b.shade(-34, -12, light, dark), LINE, 1.4);
    for (const [x, y, r] of [[-14, -24, 3.2], [-2, -27, 2.6], [2, -18.5, 2], [-20, -18.5, 1.8]] as const) b.disc(x, y, r, CREAM, null);
    b.face(-8, -8, 0.6);
    b.shape('M11 0C12 -5 12 -8 12 -11H19C19 -8 20 -4 21 0Z', '#fff6ea', LINE, 1.4);
    b.shape('M5 -10C6 -22 25 -22 26 -10C22 -7 9 -7 5 -10Z', small, LINE, 1.4);
    b.disc(12, -14, 1.8, CREAM, null);
    b.disc(19, -15, 1.5, CREAM, null);
  },
  lantern(b, t) {
    b.shadow(16);
    b.glow(0, -50, 32, 32, '255, 232, 140', 0.8, 0.06);
    b.box(-2.6, -38, 5.2, 38, 2, '#b98268', LINE, 1.4);
    b.box(-9, -3, 18, 5, 2.5, WOOD, LINE, 1.4);
    b.shape('M-10 -61H10L7.5 -39H-7.5Z', b.shade(-61, -39, '#fff1b8', '#ffd76a'), LINE, 1.4);
    b.shape('M-12 -61L-5 -70H5L12 -61Z', LAMPS[t]!, LINE, 1.4);
    b.disc(0, -72, 2.6, '#ffd56b', LINE, 1.4);
    b.face(0, -50, 0.7);
  },
  lavender(b, t) {
    const [bud, edge, pot, foot] = HERBS[t]!;
    b.shadow(19);
    for (const [x, h] of [[-11, 33], [-5.5, 40], [0, 45], [5.5, 40], [11, 33]] as const) {
      b.shape(`M${x * 0.6} -18L${x} ${-h + 8}`, null, '#7fbf84', 2);
      for (let q = 0; q < 4; q++) b.disc(x + (q % 2 ? 1.5 : -1.5), -h + q * 4.6, 3, bud, edge, 0.8);
    }
    b.box(-15, -21, 30, 6, 2.6, pot, LINE, 1.4);
    b.shape('M-12.5 -15H12.5L9.5 -1.5Q9 0 7.5 0H-7.5Q-9 0 -9.5 -1.5Z', b.shade(-15, 0, pot, foot), LINE, 1.4);
    b.face(0, -9, 0.62);
  },
  birdbath(b, t) {
    const [bird, wing] = BIRDS[t]!;
    b.shadow(20);
    b.shape('M-11 0C-7 -5 -4 -10 -4 -22H4C4 -10 7 -5 11 0Z', '#e9e2ec', LINE, 1.4);
    b.shape('M-25 -30C-24 -18 24 -18 25 -30Z', b.shade(-30, -19, '#f6f1f8', '#d9cfe0'), LINE, 1.4);
    b.disc(0, -30, 25, '#f3eef6', LINE, 1.4, 6);
    b.disc(0, -30, 20, '#a9d8f3', '#7fb3d6', 1, 4);
    b.shape('M8 -36C3 -36 1 -42 4 -46C7 -51 15 -51 17 -45L22 -43L17 -41C17 -37 13 -36 8 -36Z', bird, LINE, 1.4);
    b.disc(13, -45, 1.3, EYE, null);
    b.shape('M5 -42Q9 -39 12 -42', null, wing, 1.2);
  },
  pinwheel(b, t) {
    b.shadow(12);
    b.box(-1.8, -44, 3.6, 44, 1.6, WOOD, LINE, 1.4);
    b.c.save();
    b.c.translate(0, -48);
    b.c.rotate(0.3);
    for (const sail of SAILS[t]!) {
      b.shape('M0 0L0 -19C10 -19 15 -12 14 -4Z', sail, LINE, 1.2);
      b.c.rotate(Math.PI / 2);
    }
    b.c.restore();
    b.disc(0, -48, 3.4, CREAM, LINE, 1.4);
  },
  bench(b, t) {
    const [plank, shade, leg, pillow] = SEATS[t]!;
    b.shadow(31);
    for (const x of [-23, 19]) {
      b.box(x, -16, 4.6, 16, 1.6, leg, LINE, 1.4);
      b.box(x, -37, 4.6, 20, 1.6, leg, LINE, 1.4);
    }
    b.box(-28, -38, 56, 7, 3, plank, LINE, 1.4);
    b.box(-28, -28, 56, 7, 3, plank, LINE, 1.4);
    b.box(-30, -18, 60, 7.5, 3.4, b.shade(-18, -10, plank, shade), LINE, 1.4);
    b.shape('M-14 -20C-17 -20 -17 -32 -14 -32H-2C1 -32 1 -20 -2 -20Z', pillow, LINE, 1.4);
    b.shape('M-8 -23.5C-12 -26 -9.5 -29.5 -8 -27.5C-6.5 -29.5 -4 -26 -8 -23.5Z', '#fff', null);
  },
  beehive(b, t) {
    const [light, dark, band] = HIVES[t]!;
    b.shadow(23);
    for (const x of [-15, 11]) b.box(x, -9, 4, 9, 1.5, WOOD, LINE, 1.4);
    b.box(-21, -12, 42, 5, 2.4, '#eab27c', LINE, 1.4);
    b.shape('M-18 -12C-22 -18 -19 -22 -17 -23C-20 -28 -15 -33 -13 -34C-14 -40 -7 -45 0 -45S14 -40 13 -34C15 -33 20 -28 17 -23C19 -22 22 -18 18 -12Z', b.shade(-45, -12, light, dark), LINE, 1.4);
    b.shape('M-17 -23Q0 -18.5 17 -23M-13 -34Q0 -30 13 -34', null, band, 1.4);
    b.disc(0, -15.5, 3.6, '#8a5a44', null);
    b.face(0, -26.5, 0.75);
    for (const [x, y] of [[-27, -38], [25, -46]] as const) {
      for (const d of [-2, 2]) b.disc(x + d, y - 4, 2.6, 'rgba(255, 255, 255, 0.9)', '#b9a0a8', 0.8, 3.4);
      b.disc(x, y, 4.4, '#ffd35e', LINE, 1, 3.3);
      b.shape(`M${x - 0.8} ${y - 3}V${y + 3}`, null, '#6a4636', 1.4);
    }
  },
  apple(b, t) {
    const [light, dark, fruit, edge] = APPLES[t]!;
    b.shadow(20);
    b.shape('M-4 0C-3 -8 -4 -14 -5 -22H5C4 -14 3 -8 5 0Z', '#c08a62', LINE, 1.4);
    b.shape('M0 -66C16 -66 22 -56 21 -48C31 -43 28 -22 13 -21C6 -17 -6 -17 -13 -21C-28 -22 -31 -43 -21 -48C-22 -56 -16 -66 0 -66Z', b.shade(-66, -18, light, dark), edge, 1.4);
    for (const [x, y] of [[-13, -34], [2, -52], [14, -37], [0, -30]] as const) {
      // The pink one is in blossom.
      if (t === 1) b.bloom(x, y, 5, fruit);
      else {
        b.disc(x, y, 4.6, fruit, LINE, 1.1);
        b.disc(x - 1.4, y - 1.6, 1.2, 'rgba(255, 255, 255, 0.7)', null);
      }
    }
  },
  veg(b, t) {
    const [leaf, heart, edge] = GREENS[t]!;
    b.shadow(30);
    b.box(-29, -12, 58, 12, 3, b.shade(-12, 0, '#eab27c', '#d1935f'), LINE, 1.4);
    b.disc(0, -12, 27, '#c99b76', null, 0, 4);
    for (const x of [-17, 2]) {
      b.disc(x, -18, 9.6, leaf, edge, 1.2, 8.4);
      b.disc(x, -19, 6, heart, edge, 1, 5.4);
    }
    b.shape('M15 -11C14 -18 24 -18 23 -11Z', '#ffa35c', LINE, 1.4);
    for (const a of [-0.5, 0, 0.5]) b.leaf(19, -16, a, 0.72);
    b.face(2, -16, 0.5);
  },
  pumpkins(b, t) {
    const [side, big, small] = GOURDS[t]!;
    b.shadow(28);
    const one = (x: number, s: number, fill: string) =>
      b.at(x, 0, s, () => {
        for (const d of [-9, 9]) b.disc(d, -10, 8, side, LINE, 1.3, 10);
        b.disc(0, -10.5, 9.5, fill, LINE, 1.3, 11);
        b.shape('M-1 -21C-1 -25 2 -27 5 -27', null, LEAF_LINE, 3);
      });
    one(11, 0.82, small);
    one(-8, 1.25, big);
    b.face(-8, -13, 0.95);
    b.leaf(4, -1, 1.3, 0.7);
  },
  pond(b, t) {
    const [duck, wing] = DUCKS[t]!;
    b.disc(0, -7, 33, '#e9dfd2', '#bfa596', 1.4, 13);
    b.disc(0, -7.5, 28, b.shade(-18, 4, '#bfe6f7', '#8fcdec'), '#7fb3d6', 1.2, 10);
    b.disc(-17, -4, 6, '#8fd38a', LEAF_LINE, 1.1, 3);
    b.bloom(-17, -7, 4.6, t === 2 ? '#fffaf4' : '#ffb3c4');
    b.shape('M-3 -9C-3 -15 4 -14 7 -13C7 -20 10 -25 16 -24C22 -23 22 -16 19 -13C20 -7 14 -4 8 -4C2 -4 -3 -5 -3 -9Z', duck, LINE, 1.4);
    b.shape('M20.5 -20.5L26 -19L20.5 -17Z', '#ff9f5a', LINE, 1);
    b.disc(16, -20, 1.4, EYE, null);
    b.shape('M3 -9.5Q7 -6.5 11 -10', null, wing, 1.3);
  },
};

export function drawPiece(c: Ctx, kind: GardenKind, tint: number): void {
  c.save();
  c.scale(SIZE[kind], SIZE[kind]);
  DRAW[kind](new Bed(c), tint);
  c.restore();
}

/** A patch with nothing on it but a sprout; `lit` while something is being picked for it. */
export function drawPatch(c: Ctx, lit: boolean): void {
  const b = new Bed(c);
  const fill = (q: string, l: string): Fill => (lit ? l : q);
  b.disc(0, -3, 24, fill('#c39a75', '#e9c49c'), lit ? '#fff' : '#a5785f', lit ? 3 : 1.2, 9);
  b.disc(0, -4.5, 18, fill('#d9b48f', '#f1d5b1'), null, 0, 5.5);
  b.leaf(0, -5, -0.7, 0.55);
  b.leaf(0, -5, 0.7, 0.55, '#a9e09f');
}

/** A little flower by itself: what stands for the garden, and what comes up round a piece. */
export function drawBloom(c: Ctx, x: number, y: number, r: number, fill = '#ff9fb8'): void {
  new Bed(c).bloom(x, y, r, fill);
}
