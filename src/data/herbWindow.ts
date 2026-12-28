import { p, Scene, type SceneSpec } from '../gen/deal/Scene';
import type { SetPiece } from '../gen/AngledStop';
import type { Furnishing } from './furnishings';
import herbWindow from './scenes/herb-window.json';

const HERBS: SceneSpec[] = [
  // ---------------------------------------------------------------- along its sill
  { id: 'sillrow', thread: 'garden', on: ['sill'], when: 0, beats: [[p('basil_pot', -34, 0), p('daisy_pot', 4, 0), p('seedling_pot', 38, 0)], [], [p('sunflower_seeds', 54, -4)], [p('plant_mister', -58, -2)]] },
  { id: 'sillcactus', thread: 'garden', on: ['sill'], when: 0, beats: [[p('cactus_pot', -30, 0), p('basil_pot', 10, 0)], [p('seedling_pot', 44, 0)], [p('seedling_pot', -58, -2)], [p('sunflower_seeds', 28, -8)]] },
  { id: 'sillwater', thread: 'garden', on: ['sill'], when: 0, beats: [[p('pink_watering_can', -24, 0), p('daisy_pot', 24, 0)], [p('cactus_pot', 54, 0)], [p('sunflower_seeds', -58, -2)], []] },
  { id: 'sillseeds', thread: 'garden', on: ['sill'], when: 0, beats: [[p('seedling_pot', -42, 0), p('seedling_pot', -12, 0), p('sunflower_seeds', 20, 0)], [p('plant_mister', 50, 0)], [], [p('blue_mug', 34, -8, { or: ['red_mug', 'teacup'] })]] },
  // ---------------------------------------------------------------- repotting, on a table or the worktop
  { id: 'repotting', thread: 'garden', on: ['table'], beats: [
    [p('basil_pot', 0, 0), p('sunflower_seeds', 34, 8)],
    [p('seedling_pot', -34, -4)],
    [p('spoon', 10, 24, { rot: 60 }), p('plant_mister', 52, -16)],
    [p('seedling_pot', -56, 18), p('sunflower_seeds', -14, -28), p('dish_towel', 24, 34, { fell: true, rot: 20 })],
  ] },
  { id: 'pickedbasil', thread: 'garden', on: ['worktop', 'table'], beats: [
    [p('basil_pot', 0, 4), p('cutting_board', 38, 0, { as: 'board' }), p('knife', 38, 0, { in: 'board', up: 4, rot: 30 })],
    [p('tomato', -30, -4)],
    [p('cheese', 64, 10), p('salt_shaker', -20, 22)],
    [p('tomato', -46, 12), p('plant_mister', 12, -22)],
  ] },
  { id: 'misting', thread: 'garden', on: ['worktop'], beats: [
    [p('plant_mister', 0, 0), p('cactus_pot', 34, 2)],
    [p('sunflower_seeds', -28, 6)],
    [p('sponge', 14, 22, { fell: true })],
    [p('daisy_pot', -46, -8), p('glass', 58, -10)],
  ] },
  { id: 'teaflowers', thread: 'garden', on: ['table'], beats: [
    [p('daisy_pot', 0, 0), p('teacup', 34, 8)],
    [p('saucer', -34, 6)],
    [p('sunflower_seeds', 12, -28), p('spoon', 40, 26, { rot: 40 })],
    [p('pink_watering_can', -52, -18), p('sugar_cookie', 20, 26, { fell: true })],
  ] },
  // ---------------------------------------------------------------- brought in from outside, on the floor
  { id: 'wateringround', thread: 'garden', on: ['floor'], by: ['counter', 'door', 'chair'], beats: [
    [p('pink_watering_can', 0, 0), p('daisy_pot', 44, -6)],
    [p('dish_towel', -36, 10, { rot: 14 })],
    [p('seedling_pot', 22, 28), p('plant_mister', -30, -28)],
    [p('glass', 74, 14), p('sunflower_seeds', -64, -6)],
  ] },
  { id: 'potsbydoor', thread: 'garden', on: ['floor'], by: ['door', 'rug'], beats: [
    [p('seedling_pot', 0, 0), p('cactus_pot', 32, 6)],
    [p('sunflower_seeds', -30, 8)],
    [p('daisy_pot', 12, -30), p('spoon', -20, 30, { rot: 70 })],
    [p('basil_pot', 64, -10), p('seedling_pot', -46, -20)],
  ] },
  { id: 'gardencrate', thread: 'garden', on: ['floor'], prop: 'crate', by: ['door', 'counter', 'rug'], beats: [
    [p('daisy_pot', -18, 2, { packed: true }), p('basil_pot', 16, 4, { packed: true })],
    [p('seedling_pot', 58, -20)],
    [p('pink_watering_can', -56, -22), p('sunflower_seeds', 20, -40)],
    [p('sunflower_seeds', 82, 8, { rot: 40 }), p('carrots', -20, -46)],
  ] },
  { id: 'gardenbasket', thread: 'garden', on: ['floor'], prop: 'basket', by: ['door', 'table', 'chair'], beats: [
    [p('sunflower_seeds', -8, 2, { packed: true }), p('plant_mister', 16, 4, { packed: true })],
    [p('strawberry', 44, -20)],
    [p('cactus_pot', -44, -22), p('strawberry', 58, -4)],
    [p('seedling_pot', 10, -44), p('strawberry', 34, -36)],
  ] },
  { id: 'seedsspilt', thread: 'garden', on: ['floor'], by: ['table', 'counter', 'rug'], beats: [
    [p('sunflower_seeds', 0, 0, { rot: 20 }), p('sunflower_seeds', 32, 10, { rot: 330 })],
    [p('seedling_pot', -30, -6)],
    [p('pink_watering_can', 20, -34)],
    [p('red_mug', -24, 28, { or: ['yellow_mug'] }), p('plant_mister', 66, -12)],
  ] },
  { id: 'cactuschair', thread: 'garden', on: ['seat'], beats: [[p('cactus_pot', 0, 0)], [], [p('sunflower_seeds', 12, 18, { fell: true })], [p('spoon', -22, 24, { fell: true })]] },
  { id: 'canchair', thread: 'garden', on: ['seat'], beats: [[p('pink_watering_can', 0, 0)], [], [p('seedling_pot', -16, 22, { fell: true })], []] },
];

/** A window with a planter's sill on the back wall, herbs drying from its rail. In the first plan it takes the plain window's place. */
export const HERB_WINDOW: Furnishing = {
  id: 'herbs',
  piece: 'herbwindow',
  set: herbWindow as unknown as SetPiece,
  at: { a: [383, 396], b: [324, 396], c: [319, 396] },
  instead: { c: ['wallshelf3'] },
  scenes: HERBS.map((s) => new Scene(s)),
  least: [1, 3],
  things: {
    basil_pot: { px: 46, pose: 'stand' },
    cactus_pot: { px: 45, pose: 'stand' },
    daisy_pot: { px: 50, pose: 'stand' },
    seedling_pot: { px: 35, pose: 'stand' },
    sunflower_seeds: { px: 40, pose: 'flat' },
    pink_watering_can: { px: 54, pose: 'stand' },
    plant_mister: { px: 48, pose: 'stand' },
  },
  owned: { basil_pot: 2, cactus_pot: 2, daisy_pot: 2, seedling_pot: 4, sunflower_seeds: 4, pink_watering_can: 1, plant_mister: 1 },
  // Nothing else in the house would fit its basket, so nothing sits out.
  clashes: [],
};
