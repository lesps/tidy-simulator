import { registerMask } from '../core/Occlusion';
import { p, Scene, type SceneSpec } from '../gen/deal/Scene';
import type { Pose } from '../gen/deal/Kinds';
import type { SetPiece } from '../gen/AngledStop';
import { FRIDGE } from './fridge';
import { HERB_WINDOW } from './herbWindow';
import { LETTER_RACK } from './letterRack';
import catPost from './scenes/cat-corner.json';

/**
 * Furniture bought on the upgrade tree. It stands in every Kitchen dealt from then on, with things of its
 * own to sort and little scenes of its own among the rest. A new piece is one more of these.
 */
export interface Furnishing {
  /** Its node on the tree. */
  readonly id: string;
  /** Its piece of furniture, and where that stands in each room plan. */
  readonly piece: string;
  readonly set: SetPiece;
  readonly at: Readonly<Record<string, readonly [number, number]>>;
  /** Pieces of a room plan that make way for it. */
  readonly instead?: Readonly<Record<string, readonly string[]>>;
  readonly scenes: readonly Scene[];
  /** The fewest of its scenes on the floor of a calm and a chaotic room. */
  readonly least: readonly [number, number];
  /** Its own things: their size in the room, and how they lie. */
  readonly things: Readonly<Record<string, { px: number; pose: Pose }>>;
  /** How many of a thing the house has, where not plenty. */
  readonly owned: Readonly<Record<string, number>>;
  /** Things that would fit its baskets just as well but belong to others: they sit out of a room it is in. */
  readonly clashes: readonly string[];
}

const CAT: SceneSpec[] = [
  // ---------------------------------------------------------------- on its perch
  { id: 'perchmouse', thread: 'cat', on: ['perch'], beats: [[p('toy_mouse', 0, 0)], [p('bell_ball', 14, 12)], [p('cat_collar', -10, -14)], [p('feather_wand', 8, 26, { fell: true, rot: 40 })]] },
  { id: 'perchfish', thread: 'cat', on: ['perch'], beats: [[p('cat_fish', 0, 2)], [p('bell_ball', 10, -14)], [p('bell_ball', 0, 18, { fell: true })], [p('toy_mouse', 20, 30, { fell: true })]] },
  { id: 'perchbrush', thread: 'cat', on: ['perch'], beats: [[p('cat_brush', 0, 0, { rot: 30 })], [p('cat_collar', 6, 14)], [p('toy_mouse', -6, 24, { fell: true })], []] },
  { id: 'perchball', thread: 'cat', on: ['perch'], beats: [[p('bell_ball', -4, -8), p('bell_ball', 6, 12)], [], [p('sponge', 4, 24, { fell: true })], [p('cat_fish', -22, 30, { fell: true })]] },
  // ---------------------------------------------------------------- playing, on the floor
  { id: 'catplay', thread: 'cat', on: ['floor'], by: ['cat', 'rug'], beats: [
    [p('toy_mouse', 0, 0), p('bell_ball', 34, -8)],
    [p('feather_wand', -36, 4, { rot: 30 })],
    [p('cat_fish', 10, -30), p('bell_ball', -18, 26)],
    [p('toy_mouse', 58, 14), p('dish_towel', -10, -46, { rot: 20 })],
  ] },
  { id: 'cattreat', thread: 'cat', on: ['floor'], by: ['cat', 'dresser', 'counter'], beats: [
    [p('cat_treats', 0, 0), p('cat_fish', 38, 4)],
    [p('toy_mouse', -36, 8)],
    [p('milk_carton', 20, -28), p('saucer', 58, -16)],
    [p('cat_treats', -20, -34), p('oatmeal_cookie', 46, 30)],
  ] },
  { id: 'catgroom', thread: 'cat', on: ['floor'], by: ['cat', 'chair', 'rug'], beats: [
    [p('cat_brush', 0, 0, { rot: 20 }), p('cat_collar', 34, 6)],
    [p('dish_towel', -34, -6, { rot: 12 })],
    [p('sponge', 14, -26), p('bell_ball', 48, -20)],
    [p('toy_mouse', -20, 30), p('cat_brush', 66, 16, { rot: 70 })],
  ] },
  { id: 'catwand', thread: 'cat', on: ['floor'], by: ['cat', 'table', 'rug'], beats: [
    [p('feather_wand', 0, 0, { rot: 0 }), p('toy_mouse', 34, 10)],
    [p('bell_ball', -30, -10)],
    [p('red_mug', 24, -26, { or: ['blue_mug', 'yellow_mug'] }), p('cat_treats', -40, 18)],
    [p('cat_fish', 60, -8), p('spoon', 0, 34, { rot: 60 })],
  ] },
  { id: 'cathoard', thread: 'cat', on: ['floor'], by: ['cat', 'table', 'dresser'], beats: [
    [p('bell_ball', 0, 0), p('cat_fish', 30, -8)],
    [p('oven_mitt', -34, 4, { rot: 20 })],
    [p('toy_mouse', 14, 26), p('cutter_heart', -18, -26)],
    [p('cat_collar', 58, 12), p('lemon', 40, -34), p('spoon', -48, 26, { rot: 40 })],
  ] },
  { id: 'catbasket', thread: 'cat', on: ['floor'], prop: 'basket', by: ['cat', 'rug', 'counter'], beats: [
    [p('cat_fish', -10, 2, { packed: true }), p('bell_ball', 16, 4, { packed: true })],
    [p('feather_wand', 0, -8, { packed: true })],
    [p('toy_mouse', 48, -26), p('cat_collar', -44, -28)],
    [p('bell_ball', 14, -44), p('cat_brush', 70, 4, { rot: 50 })],
  ] },
  { id: 'catbox', thread: 'cat', on: ['floor'], prop: 'box', by: ['cat', 'door', 'table'], beats: [
    [p('toy_mouse', -12, 2, { packed: true }), p('cat_treats', 16, 4, { packed: true })],
    [p('bell_ball', 46, -24)],
    [p('cat_fish', -46, -26), p('feather_wand', 20, -46, { rot: 60 })],
    [p('toy_mouse', 74, 0), p('cherries', -20, -48)],
  ] },
  { id: 'catspill', thread: 'cat', on: ['floor'], by: ['cat', 'counter', 'dresser'], beats: [
    [p('cat_treats', 0, 0, { rot: 0 }), p('toy_mouse', -34, -10)],
    [p('cat_collar', 34, -8)],
    [p('glass', 16, -28), p('cat_fish', -10, 30)],
    [p('bell_ball', 60, 12), p('basil_jar', -52, 18)],
  ] },
  { id: 'catyard', thread: 'cat', on: ['floor'], by: ['cat', 'door', 'rug'], beats: [
    [p('cat_collar', 0, 0), p('bell_ball', 32, 10)],
    [p('cat_brush', -30, 6, { rot: 340 })],
    [p('plum', 20, -26), p('toy_mouse', -14, -28)],
    [p('cat_treats', 64, -6), p('apple', 44, 34)],
  ] },
  // ---------------------------------------------------------------- where a cat shouldn't be
  { id: 'catontable', thread: 'cat', on: ['table'], beats: [
    [p('toy_mouse', 0, 0), p('blue_mug', 32, 8, { or: ['red_mug', 'teacup'] })],
    [p('bell_ball', -30, -8)],
    [p('milk_carton', 48, -14), p('spoon', 8, 24, { fell: true, rot: 60 })],
    [p('glass', -24, 22, { fell: true }), p('cat_fish', -52, 10)],
  ] },
  { id: 'catbreakfast', thread: 'cat', on: ['table', 'worktop'], beats: [
    [p('saucer', 0, 0), p('cat_treats', 34, 4)],
    [p('milk_carton', -30, 10)],
    [p('cat_collar', 12, -22), p('spoon', -20, -20, { rot: 50 })],
    [p('teacup', 14, 24, { fell: true }), p('bell_ball', 58, -10)],
  ] },
  { id: 'catcounter', thread: 'cat', on: ['worktop'], beats: [
    [p('cat_treats', 0, 4), p('cat_brush', 30, -4, { rot: 20 })],
    [p('jar', -28, 6)],
    [p('toy_mouse', -4, -20), p('salt_shaker', 10, 24, { fell: true })],
    [p('pepper_shaker', -16, 28, { fell: true }), p('cat_collar', 54, 8)],
  ] },
  { id: 'catstash', thread: 'cat', on: ['worktop', 'table'], beats: [
    [p('bell_ball', 0, 0), p('cat_fish', 32, 6)],
    [p('fork', -28, -6, { rot: 40 })],
    [p('egg', 14, -20, { rot: 50 }), p('toy_mouse', -10, 24, { fell: true })],
    [p('cutter_star', 24, 26, { fell: true }), p('cat_treats', -46, 10)],
  ] },
  { id: 'catseat', thread: 'cat', on: ['seat'], beats: [[p('cat_fish', 0, 0)], [], [p('bell_ball', 10, 16, { fell: true })], [p('toy_mouse', -18, 26, { fell: true })]] },
  { id: 'catseatbrush', thread: 'cat', on: ['seat'], beats: [[p('cat_brush', 0, 0, { rot: 40 })], [], [p('cat_collar', 6, 18, { fell: true })], [p('bell_ball', -20, 24, { fell: true })]] },
];

/** The cat's scratching post, by the window or out on the floor, with the cat asleep on top of it. */
export const CAT_CORNER: Furnishing = {
  id: 'cat',
  piece: 'cattree',
  set: catPost as unknown as SetPiece,
  at: { a: [478, 334], b: [-10, 214], c: [520, 214] },
  scenes: CAT.map((s) => new Scene(s)),
  least: [2, 4],
  things: {
    toy_mouse: { px: 40, pose: 'stand' },
    bell_ball: { px: 29, pose: 'round' },
    cat_fish: { px: 44, pose: 'flat' },
    feather_wand: { px: 66, pose: 'long' },
    cat_collar: { px: 37, pose: 'flat' },
    cat_brush: { px: 46, pose: 'flat' },
    cat_treats: { px: 43, pose: 'stand' },
  },
  owned: { cat_treats: 2, feather_wand: 2, cat_brush: 2, cat_collar: 2, toy_mouse: 4, bell_ball: 4, cat_fish: 3 },
  clashes: ['ping_pong_ball', 'yo_yo', 'bouncy_ball', 'felt_cupcake', 'yarn_ball'],
};

export const FURNISHINGS: readonly Furnishing[] = [CAT_CORNER, HERB_WINDOW, LETTER_RACK, FRIDGE];
for (const f of FURNISHINGS) for (const l of f.set.layers as { id: string; w: number; h: number; mask?: string }[]) if (l.mask) registerMask(l.id, l.w, l.h, l.mask);

export const furnishingById = (id: string) => FURNISHINGS.find((f) => f.id === id);
/** The furniture among what's owned on the tree. */
export const furnishingsIn = (levels: Readonly<Record<string, number>>): string[] => FURNISHINGS.filter((f) => (levels[f.id] ?? 0) > 0).map((f) => f.id);
/** Every furnishing's things and their sizes in the room. */
export const FURNISHING_SIZES: Record<string, number> = Object.fromEntries(FURNISHINGS.flatMap((f) => Object.entries(f.things).map(([k, t]) => [k, t.px])));
export const FURNISHING_POSES: Record<string, Pose> = Object.fromEntries(FURNISHINGS.flatMap((f) => Object.entries(f.things).map(([k, t]) => [k, t.pose])));
