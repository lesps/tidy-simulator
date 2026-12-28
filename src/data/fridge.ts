import { p, Scene, type SceneSpec } from '../gen/deal/Scene';
import type { SetPiece } from '../gen/AngledStop';
import type { Furnishing } from './furnishings';
import fridge from './scenes/fridge.json';

const FROZEN: SceneSpec[] = [
  // ---------------------------------------------------------------- in the freezer, with its flap down
  { id: 'freezerpops', thread: 'frozen', on: ['freezer'], when: 0, beats: [[p('berry_pop', -20, 2), p('sorbet_tub', 14, 0)], [], [p('twin_pop', 26, 16)], []] },
  { id: 'freezerice', thread: 'frozen', on: ['freezer'], when: 0, beats: [[p('ice_bag', -14, 0), p('ice_pack', 20, 6)], [], [p('rocket_pop', 2, 18)], []] },
  { id: 'freezersorbet', thread: 'frozen', on: ['freezer'], when: 0, beats: [[p('sorbet_tub', -16, 0), p('rocket_pop', 16, 0)], [p('spoon', 0, 18)], [], [p('ice_pack', 24, 14)]] },
  { id: 'freezerpack', thread: 'frozen', on: ['freezer'], when: 0, beats: [[p('ice_pack', -16, 0), p('twin_pop', 18, 2)], [], [p('berry_pop', -4, 18)], [p('lemon', 28, 16)]] },
  // ---------------------------------------------------------------- on top of it
  { id: 'topbowl', thread: 'frozen', on: ['fridgetop'], beats: [[p('orange', -20, 0), p('lemon', 4, 4)], [p('orange', 26, -2)], [], [p('oatmeal_cookie', -4, 12)]] },
  { id: 'topmugs', thread: 'frozen', on: ['fridgetop'], beats: [[p('red_mug', -16, 0, { or: ['blue_mug', 'yellow_mug'] })], [p('yellow_mug', 18, 2, { or: ['blue_mug', 'red_mug'] })], [p('lemon', 0, 12)], []] },
  // ---------------------------------------------------------------- a hot afternoon
  { id: 'poptable', thread: 'frozen', on: ['table'], beats: [
    [p('berry_pop', 0, 0, { rot: 20 }), p('plate', 40, 6)],
    [p('rocket_pop', -34, 8, { rot: 340 })],
    [p('dish_towel', 6, 32, { rot: 10 }), p('twin_pop', 42, 2, { rot: 30 })],
    [p('snow_cone', -58, -14), p('berry_pop', 20, 34, { fell: true, rot: 60 })],
  ] },
  { id: 'sorbetbowls', thread: 'frozen', on: ['table', 'worktop'], beats: [
    [p('sorbet_tub', 0, 0), p('spoon', 32, 8, { rot: 20 })],
    [p('glass', -34, 2)],
    [p('strawberry', 14, 26), p('strawberry', 32, 28)],
    [p('sorbet_tub', -58, -14), p('lemon', 58, -8)],
  ] },
  { id: 'crushedice', thread: 'frozen', on: ['worktop', 'table'], beats: [
    [p('ice_bag', 0, 0), p('glass', 36, 4)],
    [p('snow_cone', -34, 6)],
    [p('lemon', 16, 26), p('glass', 58, -8)],
    [p('snow_cone', -56, -12), p('ice_pack', 6, 30, { fell: true })],
  ] },
  { id: 'coldknee', thread: 'frozen', on: ['seat'], beats: [[p('ice_pack', 0, 0)], [p('dish_towel', 10, 20, { fell: true, rot: 16 })], [], [p('berry_pop', -18, 24, { fell: true, rot: 50 })]] },
  { id: 'popchair', thread: 'frozen', on: ['seat'], beats: [[p('sorbet_tub', 0, 0)], [p('spoon', 14, 22, { fell: true, rot: 30 })], [], [p('twin_pop', -18, 24, { fell: true, rot: 340 })]] },
  { id: 'meltedpops', thread: 'frozen', on: ['floor'], by: ['fridge', 'rug', 'table'], beats: [
    [p('twin_pop', 0, 0, { rot: 24 }), p('sponge', 38, 8)],
    [p('rocket_pop', -34, -4, { rot: 330 })],
    [p('dish_towel', 8, 32, { rot: 12 }), p('snow_cone', 22, -32, { rot: 40 })],
    [p('berry_pop', 70, -14, { rot: 70 }), p('twin_pop', -62, 18)],
  ] },
  { id: 'defrosting', thread: 'frozen', on: ['floor'], by: ['fridge', 'counter', 'rug'], beats: [
    [p('ice_bag', 0, 0), p('sorbet_tub', 42, 4)],
    [p('ice_pack', -40, 6)],
    [p('dish_towel', 12, -34, { rot: 8 }), p('berry_pop', 20, 30, { rot: 40 })],
    [p('sponge', -34, -28), p('rocket_pop', 76, 14, { rot: 20 })],
  ] },
  // ---------------------------------------------------------------- a picnic, and the shopping
  { id: 'coolbox', thread: 'frozen', on: ['floor'], prop: 'box', by: ['fridge', 'door', 'table'], beats: [
    [p('ice_pack', -14, 2, { packed: true }), p('sorbet_tub', 18, 4, { packed: true })],
    [p('ice_pack', 54, -20, { rot: 14 })],
    [p('snow_cone', -52, -20), p('strawberry', 22, -42)],
    [p('twin_pop', 80, 4, { rot: 340 }), p('cherries', -18, -48)],
  ] },
  { id: 'frozenshop', thread: 'frozen', on: ['floor'], prop: 'bag', by: ['fridge', 'door', 'counter'], beats: [
    [p('ice_bag', -4, 2, { packed: true }), p('rocket_pop', 14, 6, { packed: true })],
    [p('sorbet_tub', 42, -18)],
    [p('milk_carton', -40, -16), p('berry_pop', 12, -40, { rot: 30 })],
    [p('orange', 62, 8), p('ice_bag', -62, 10)],
  ] },
  { id: 'picnictote', thread: 'frozen', on: ['floor'], prop: 'tote', by: ['door', 'fridge', 'chair'], beats: [
    [p('ice_pack', -8, 2, { packed: true }), p('bread_baguette', 12, 4, { packed: true })],
    [p('snow_cone', 44, -18, { rot: 16 })],
    [p('apple', -38, -18), p('sorbet_tub', 10, -42)],
    [p('apple', 64, 8), p('rocket_pop', -58, 8, { rot: 330 })],
  ] },
];

/** A small round-cornered fridge with its freezer flap down, against the back wall where the little cart stood. */
export const FRIDGE: Furnishing = {
  id: 'fridge',
  piece: 'fridge',
  set: fridge as unknown as SetPiece,
  at: { a: [354, 370], b: [346, 370], c: [338, 370] },
  instead: { a: ['cart'], b: ['cart'], c: ['cart'] },
  scenes: FROZEN.map((s) => new Scene(s)),
  least: [1, 3],
  things: {
    berry_pop: { px: 46, pose: 'long' },
    twin_pop: { px: 44, pose: 'flat' },
    rocket_pop: { px: 48, pose: 'long' },
    snow_cone: { px: 46, pose: 'long' },
    sorbet_tub: { px: 38, pose: 'stand' },
    ice_bag: { px: 48, pose: 'stand' },
    ice_pack: { px: 41, pose: 'flat' },
  },
  owned: { berry_pop: 3, twin_pop: 3, rocket_pop: 3, snow_cone: 2, sorbet_tub: 3, ice_bag: 2, ice_pack: 2 },
  // Nothing else in the house would fit its basket, so nothing sits out.
  clashes: [],
};
