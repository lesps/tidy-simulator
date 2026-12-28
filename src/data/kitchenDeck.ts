import type { Day, RoomDeck } from '../gen/deal/Dealer';
import { p, Scene, type SceneSpec } from '../gen/deal/Scene';
import { FURNISHINGS } from './furnishings';
import { KITCHEN_TURNED } from './kitchenAngled';
import { FLOOR } from './kitchenFloor';
import { ROWS } from './kitchenShelves';

/**
 * The Kitchen's deck: every scene a dealt Kitchen can hold, the kinds of day they belong to and what the
 * house has. Players never see a scene, its name or its edges. A new scene is one entry here.
 */

const S: SceneSpec[] = [
  // ---------------------------------------------------------------- baking
  { id: 'mixing', thread: 'baking', on: ['table'], when: 0.2, beats: [
    [p('mixing_bowl', 0, 8, { as: 'bowl' }), p('whisk', 8, 12, { in: 'bowl', up: 14, rot: 200 }), p('measuring_cup', -42, 14)],
    [p('egg', 40, -4, { rot: 60 }), p('milk_carton', 44, 24), p('wooden_spoon', -30, -22, { rot: 40 })],
    [p('bowl', 74, 2, { as: 'b2' }), p('egg', 70, 2, { in: 'b2', up: 15 }), p('egg', 79, 4, { in: 'b2', up: 15 }), p('egg', 26, -26, { rot: -70 }), p('honey_jar', -64, -2)],
    [p('dish_towel', -20, -30, { rot: 8 }), p('spatula', 30, -36, { rot: -60 }), p('egg', 30, 26, { fell: true, rot: 80 }), p('lemon', -56, -26)],
  ] },
  { id: 'rolling', thread: 'baking', on: ['table'], when: 0.5, beats: [
    [p('cutting_board', 0, 6, { as: 'board' }), p('rolling_pin', 2, -6, { rot: 12 })],
    [p('cutter_star', 44, -8, { rot: 14 }), p('cutter_heart', 50, 14, { rot: -20 }), p('sugar_cookie', -12, 10, { in: 'board', up: 4 })],
    [p('sugar_cookie', 14, 14, { in: 'board', up: 4 }), p('cutter_gingerbread', -48, -8, { rot: 30 }), p('oatmeal_cookie', -2, -24), p('spatula', -40, 18, { rot: 70 })],
    [p('cutter_fluted', 26, 18, { fell: true, rot: 40 }), p('sugar_cookie', 4, 34, { fell: true }), p('blue_mug', 66, 30, { or: ['red_mug', 'yellow_mug'] })],
  ] },
  { id: 'cooling', thread: 'baking', on: ['table', 'worktop'], when: 0.8, beats: [
    [p('baking_tray', 0, 0, { as: 'tray' }), p('choc_chip_cookie', -12, 4, { in: 'tray', up: 3 }), p('sugar_cookie', 12, -4, { in: 'tray', up: 3 })],
    [p('oatmeal_cookie', 8, 9, { in: 'tray', up: 3 }), p('oven_mitt', -40, -10, { rot: -14 })],
    [p('plate', 48, 6, { as: 'plate', shares: true }), p('choc_chip_cookie', 42, 8, { in: 'plate', up: 4 }), p('oatmeal_cookie', 52, 4, { in: 'plate', up: 5 }), p('choc_chip_cookie', 22, -26)],
    [p('choc_chip_cookie', -14, 20, { fell: true }), p('oatmeal_cookie', 10, 42, { fell: true }), p('glass', 62, -22)],
  ] },
  { id: 'cupcakes', thread: ['baking', 'party'], on: ['table', 'worktop'], when: 0.7, beats: [
    [p('muffin_tin', 0, 0, { as: 'tin' }), p('blueberry_muffin', -12, -4, { in: 'tin', up: 5 }), p('chocolate_muffin', 10, -9, { in: 'tin', up: 5 })],
    [p('spoon', -34, -12, { rot: 30 }), p('pink_cupcake', 38, 8, { or: ['vanilla_cupcake'] })],
    [p('chocolate_cupcake', 50, -8), p('bowl', -48, 14), p('vanilla_cupcake', 28, -24, { or: ['lemon_muffin'] })],
    [p('lemon_muffin', 16, 24, { fell: true, rot: 70 }), p('whisk', -30, -30, { rot: 60 })],
  ] },
  { id: 'pie', thread: ['baking', 'party'], on: ['worktop', 'table'], when: 0.9, beats: [
    [p('dish_towel', 0, 0, { as: 'towel', rot: 4 }), p('pie_dish', 0, 4)],
    [p('knife', 36, -10, { rot: 40 })],
    [p('plate', 46, 14, { shares: true }), p('fork', 46, 10, { rot: -30 }), p('cherries', -36, -12)],
    [p('cherries', -24, 18, { fell: true }), p('cherries', -46, 6)],
  ] },
  { id: 'mitts', thread: ['baking', 'supper'], on: ['floor', 'worktop'], by: ['table', 'chair', 'counter'], when: 0.95, beats: [
    [p('oven_mitt', 0, 0, { rot: 0 })],
    [p('wooden_spoon', 30, -6, { rot: 0 })],
    [p('honey_dipper', -30, -12, { rot: 20 }), p('egg_cup', 26, 18)],
    [p('dish_towel', -34, 16), p('timer', 48, -16)],
  ] },
  { id: 'dropped', thread: 'baking', on: ['floor'], by: ['table', 'counter'], when: 1, beats: [
    [p('sugar_cookie', 0, 0), p('cutter_heart', 22, -8, { rot: 20 })],
    [p('choc_chip_cookie', -20, -10)],
    [p('baking_tray', 6, 22, { as: 't', rot: 0 }), p('oatmeal_cookie', 30, 8), p('oatmeal_cookie', -4, 24, { in: 't', up: 3 })],
    [p('oven_mitt', -34, 14, { rot: 60 }), p('sugar_cookie', 44, -18), p('choc_chip_cookie', -40, -24)],
  ] },
  // ---------------------------------------------------------------- breakfast
  { id: 'place', thread: 'breakfast', on: ['table'], when: 0.3, beats: [
    [p('plate', 0, 0, { as: 'plate' }), p('pancake', 0, 1, { in: 'plate', up: 4 }), p('fork', -32, -2, { rot: 14 })],
    [p('honey_jar', 34, 18), p('glass', -34, 24)],
    [p('knife', 34, -10, { rot: -20 }), p('red_mug', 54, 2, { or: ['yellow_mug', 'blue_mug'] }), p('bread_bagel', -52, 8, { or: ['croissant'] })],
    [p('spoon', 14, 14, { fell: true, rot: 60 }), p('pancake', 3, -2, { in: 'plate', up: 8 }), p('milk_carton', 20, 34)],
  ] },
  { id: 'cereal', thread: ['breakfast', 'children'], on: ['table', 'worktop'], when: 0.5, beats: [
    [p('bowl', 0, 0, { as: 'bowl' }), p('spoon', 26, -8, { rot: -30 })],
    [p('milk_carton', -26, 16)],
    [p('strawberry', 20, 14), p('strawberry', -18, -14), p('glass', 40, 12)],
    [p('milk_carton', -20, 20, { fell: true, rot: 0 }), p('sponge', 16, 28, { fell: true }), p('strawberry', 30, 12, { fell: true })],
  ] },
  { id: 'boiledeggs', thread: 'breakfast', on: ['worktop', 'table', 'seat'], when: 0.6, beats: [
    [p('saucer', 0, 0, { as: 's', shares: true }), p('egg_cup', 0, 1, { in: 's', up: 3 })],
    [p('spoon', 20, -10, { rot: 50 })],
    [p('egg', -20, -12, { rot: 80 }), p('salt_shaker', 22, 12)],
    [p('egg', -12, 20, { fell: true, rot: 40 }), p('teacup', -26, 10)],
  ] },
  { id: 'hobmorning', thread: ['breakfast', 'tea'], on: ['hob'], when: 0.4, beats: [
    [p('kettle', -22, 12)],
    [p('frying_pan', 26, -10)],
    [p('spatula', -24, -20, { rot: 70 }), p('saucepan', 32, 18)],
    [p('egg', 0, -20, { rot: 70 })],
  ] },
  { id: 'hobpancakes', thread: ['breakfast', 'children', 'everyday'], on: ['hob'], when: 0.6, beats: [
    [p('frying_pan', 14, 4)],
    [p('spatula', -30, -14, { rot: 70 })],
    [p('mixing_bowl', -28, 14), p('egg', 40, -18, { rot: 50 })],
    [p('honey_jar', 38, 20), p('egg', -8, -22, { rot: -60 })],
  ] },
  { id: 'hobeggs', thread: ['breakfast', 'baking'], on: ['hob'], when: 0.3, beats: [
    [p('saucepan', -20, 12), p('timer', 26, -8)],
    [p('egg_cup', 38, 16)],
    [p('egg', 6, -18, { rot: 80 }), p('spoon', -34, -18, { rot: 40 })],
    [p('kettle', 30, 14)],
  ] },
  { id: 'hobstock', thread: ['supper', 'groceries', 'party'], on: ['hob'], when: 0.5, beats: [
    [p('casserole', -14, 8)],
    [p('ladle', 34, -8, { rot: 70 })],
    [p('salt_shaker', 36, 16), p('carrots', -34, -18)],
    [p('wooden_spoon', 6, -22, { rot: -20 }), p('tomato', 24, 0)],
  ] },
  { id: 'hobtea', thread: ['tea', 'everyday', 'party'], on: ['hob'], when: 0.5, beats: [
    [p('kettle', 22, 10)],
    [p('red_tea_tin', -26, 14, { or: ['green_tea_tin', 'blue_tea_tin'] })],
    [p('teacup', -10, -16), p('oven_mitt', 34, -18, { rot: 20 })],
    [p('milk_carton', -38, -6), p('spoon', 14, -24, { rot: 70 })],
  ] },
  { id: 'hobsauce', thread: ['baking', 'party', 'groceries'], on: ['hob'], when: 0.4, beats: [
    [p('saucepan', 22, 8), p('wooden_spoon', -18, -6, { rot: 30 })],
    [p('measuring_cup', -30, 14)],
    [p('cherries', -34, -16), p('cherries', 4, -20)],
    [p('dish_towel', 34, -18, { rot: 8 }), p('jar', -4, 18)],
  ] },
  { id: 'hobstew', thread: ['supper', 'everyday', 'washing'], on: ['hob'], when: 0.6, beats: [
    [p('casserole', 16, 8)],
    [p('wooden_spoon', -26, -8, { rot: 30 })],
    [p('pepper_shaker', -38, 14), p('bowl', -12, -18)],
    [p('oven_mitt', 38, -20, { rot: 30 }), p('salt_shaker', -20, 18)],
  ] },
  { id: 'hobfry', thread: ['supper', 'groceries', 'children'], on: ['hob'], when: 0.5, beats: [
    [p('frying_pan', -10, 8)],
    [p('egg', 40, 0, { rot: 40 })],
    [p('tomato', 34, 18), p('salt_shaker', -42, -14)],
    [p('ladle', 20, -22, { rot: 60 }), p('plate', 44, -16)],
  ] },
  { id: 'hobcool', thread: ['baking', 'party', 'everyday', 'tea'], on: ['hob'], when: 0.8, beats: [
    [p('muffin_tin', -14, 6)],
    [p('oven_mitt', 34, 0, { rot: 10 })],
    [p('blueberry_muffin', 14, -20), p('timer', -42, -12)],
    [p('bran_muffin', 42, 18), p('spoon', -20, 22, { rot: 60 })],
  ] },
  { id: 'hobjug', thread: ['children', 'washing', 'breakfast'], on: ['hob'], when: 0.6, beats: [
    [p('measuring_cup', 12, 8), p('spoon', -20, 0, { rot: 30 })],
    [p('milk_carton', -36, 12)],
    [p('saucepan', 34, -14), p('blue_mug', -10, -18, { or: ['red_mug', 'yellow_mug'] })],
    [p('sponge', 42, 16), p('choc_chip_cookie', -34, -16)],
  ] },
  // Worktops, whatever the day
  { id: 'breadboard', thread: ['everyday', 'groceries', 'supper'], on: ['worktop'], when: 0.3, beats: [
    [p('cutting_board', 0, 0, { as: 'b' }), p('bread_boule', -4, 4, { in: 'b', up: 4, or: ['bread'] })],
    [p('knife', 36, -8, { rot: 50 })],
    [p('cheese', -42, 10), p('jar', 42, 16)],
    [p('bread_bagel', 20, 20, { fell: true }), p('spoon', -34, -20, { rot: 30 })],
  ] },
  { id: 'jam', thread: ['breakfast', 'party', 'supper'], on: ['worktop'], when: 0.4, beats: [
    [p('jar', -14, 8), p('jar', 14, 10)],
    [p('strawberry', 36, -4), p('spoon', -34, -8, { rot: 30 })],
    [p('jar', 42, 16), p('strawberry', 0, -18), p('strawberry', 16, -14)],
    [p('strawberry', 24, 18, { fell: true }), p('dish_towel', -30, -18, { rot: 5 })],
  ] },
  { id: 'macarons', thread: ['party', 'tea', 'groceries'], on: ['worktop', 'table'], when: 0.6, beats: [
    [p('plate', 0, 0, { as: 'pl' }), p('pink_macaron', -10, 2, { in: 'pl', up: 4 }), p('green_macaron', 9, 5, { in: 'pl', up: 4 }), p('yellow_macaron', 1, -7, { in: 'pl', up: 4 })],
    [p('teacup', 40, 10)],
    [p('yellow_macaron', -38, -10), p('pitcher_creamer', -40, 16)],
    [p('green_macaron', -10, 18, { fell: true }), p('pink_macaron', 34, -18)],
  ] },
  { id: 'jugs2', thread: ['everyday', 'washing', 'children'], on: ['worktop'], when: 0.5, beats: [
    [p('pitcher_glass', -16, 8), p('glass', 20, 6)],
    [p('glass', 40, 14)],
    [p('lemon', 2, -16), p('blue_mug', -44, -8, { or: ['red_mug', 'yellow_mug'] })],
    [p('glass', 24, 24, { fell: true }), p('sponge', 34, -16)],
  ] },
  // The floor, whatever the day
  { id: 'mugsdown', thread: ['everyday', 'washing', 'tea'], on: ['floor'], by: ['chair', 'rug', 'table'], when: 0.6, beats: [
    [p('red_mug', -10, 6, { or: ['blue_mug', 'yellow_mug'] }), p('saucer', 22, -2)],
    [p('yellow_mug', 38, 14, { or: ['teacup', 'red_mug'] })],
    [p('spoon', -34, -12, { rot: 30 }), p('bread_bagel', 6, -22)],
    [p('blue_mug', -44, 16), p('dish_towel', 44, -20, { rot: 6 })],
  ] },
  { id: 'cutlerysort', thread: ['washing', 'supper', 'everyday'], on: ['floor'], by: ['rug', 'table', 'counter'], when: 0.8, beats: [
    [p('dish_towel', 0, 0, { as: 't', rot: 4 }), p('fork', -10, 6, { rot: 10 }), p('spoon', 12, -2, { rot: 14 })],
    [p('knife', 40, 8, { rot: 30 })],
    [p('spoon', -40, -8, { rot: 60 }), p('sponge', 34, -22)],
    [p('fork', -30, 22, { rot: -30 }), p('ladle', 58, -10, { rot: 70 })],
  ] },
  { id: 'snackplate', thread: ['everyday', 'children', 'breakfast'], on: ['floor'], by: ['chair', 'rug', 'door'], when: 0.7, beats: [
    [p('plate', 0, 0, { as: 'pl' }), p('bread', -2, 3, { in: 'pl', up: 4, or: ['croissant', 'bread_pretzel'] })],
    [p('milk_carton', 38, 12)],
    [p('apple', -34, 10), p('oatmeal_cookie', 24, -20)],
    [p('strawberry', -20, -24), p('strawberry', -42, -12), p('glass', 56, -6)],
  ] },
  { id: 'jarsout', thread: ['supper', 'baking', 'everyday'], on: ['floor'], by: ['counter', 'dresser', 'table'], when: 0.3, beats: [
    [p('jar', -14, 8), p('green_tea_tin', 14, 10)],
    [p('honey_jar', 40, 4)],
    [p('paprika_jar', -38, -4), p('turmeric_jar', 2, -18)],
    [p('jar', 58, -14, { rot: 80 }), p('honey_dipper', 26, -28, { rot: 20 })],
  ] },
  { id: 'cabbages', thread: ['groceries', 'supper'], on: ['floor'], by: ['door', 'counter', 'table'], when: 0.6, beats: [
    [p('cabbage', 0, 6), p('tomato', 32, -4)],
    [p('tomato', 46, 8)],
    [p('grater', -40, 6), p('cheese', 16, -24)],
    [p('tomato', -24, -20), p('knife', 58, -16, { rot: 40 })],
  ] },
  { id: 'cakeonfloor', thread: ['party', 'baking'], on: ['floor'], by: ['rug', 'table', 'chair'], when: 0.9, beats: [
    [p('baking_tray', 0, 0, { as: 't' }), p('pink_cupcake', -12, 4, { in: 't', up: 3 }), p('vanilla_cupcake', 12, -4, { in: 't', up: 3 })],
    [p('chocolate_cupcake', 44, 6)],
    [p('cherries', -42, 0), p('spatula', 32, -26, { rot: 70 })],
    [p('party_hat', -36, 26), p('strawberry', 50, -18)],
  ] },
  { id: 'panbox', thread: ['washing', 'supper', 'everyday'], on: ['floor'], prop: 'box', by: ['counter', 'dresser', 'door'], when: 0.2, beats: [
    [p('saucepan', -14, 4, { packed: true }), p('measuring_cup', 18, 6, { packed: true })],
    [p('whisk', 6, -8, { packed: true })],
    [p('frying_pan', 60, -16), p('mould_ring', -56, -8)],
    [p('wooden_spoon', 30, -40, { rot: 30 }), p('bowl', -34, -38)],
  ] },
  { id: 'toastonrug', thread: ['breakfast', 'tea'], on: ['floor'], by: ['rug', 'chair'], when: 0.5, beats: [
    [p('cutting_board', 0, 0, { as: 'b' }), p('bread', -4, 3, { in: 'b', up: 4 })],
    [p('jar', 38, 10)],
    [p('egg_cup', -38, 8), p('egg', -30, -16, { rot: 60 })],
    [p('teacup', 52, -10), p('knife', 14, -26, { rot: 40 })],
  ] },
  // Seats
  { id: 'mugonseat', thread: ['everyday', 'supper'], on: ['seat'], when: 0.7, beats: [
    [p('red_mug', 0, 0, { or: ['blue_mug', 'yellow_mug'] })], [], [p('spoon', -10, 18, { fell: true, rot: 30 })], [p('chocolate_donut', 16, 24, { fell: true })],
  ] },
  { id: 'jaronseat', thread: ['party', 'washing', 'groceries'], on: ['seat'], when: 0.5, beats: [
    [p('jar', 0, 0, { or: ['milk_carton', 'green_tea_tin'] })], [], [p('lemon', 12, 16, { fell: true })], [p('fork', -14, 26, { fell: true, rot: 20 })],
  ] },
  // ---------------------------------------------------------------- groceries
  { id: 'bag', thread: 'groceries', on: ['floor'], prop: 'bag', by: ['counter', 'table', 'door'], when: 0.3, beats: [
    [p('bread_baguette', -8, 6, { packed: true, rot: 40 }), p('milk_carton', 8, 4, { packed: true })],
    [p('apple', -8, -8, { packed: true }), p('apple', 30, -34)],
    [p('cheese', 8, -9, { packed: true }), p('orange', -16, -36), p('apple', 52, -26), p('red_tea_tin', -40, -22)],
    [p('lemon', 66, -46), p('orange', 20, -58), p('bread_boule', -58, -36)],
  ] },
  { id: 'crate', thread: 'groceries', on: ['floor'], prop: 'crate', by: ['door', 'counter', 'dresser', 'table'], when: 0.5, beats: [
    [p('apple', -22, 8, { packed: true }), p('pear', 0, 10, { packed: true }), p('apple', 22, 7, { packed: true }), p('peach', -12, -7, { packed: true }), p('orange', 14, -8, { packed: true })],
    [p('grapes', 2, 0, { packed: true, up: 12 })],
    [p('peach', 54, -20), p('pear', 24, -42, { rot: 70 }), p('peach', -30, -40)],
    [p('dish_towel', -40, -48, { rot: 12 }), p('plum', 68, -44), p('plum', 44, -56), p('apple', -10, -64), p('watermelon', -74, -20)],
  ] },
  { id: 'vegbasket', thread: ['groceries', 'supper'], on: ['floor'], prop: 'basket', by: ['table', 'counter', 'rug'], when: 0.45, beats: [
    [p('cabbage', -14, 6, { packed: true }), p('carrots', 14, 4, { packed: true })],
    [p('tomato', -2, -8, { packed: true }), p('tomato', 34, -28)],
    [p('carrots', -34, -34), p('tomato', 12, -44), p('lemon', 52, -14)],
    [p('cabbage', 60, -44), p('tomato', -10, -60), p('pineapple', -62, -10)],
  ] },
  { id: 'bakerytote', thread: ['groceries', 'breakfast'], on: ['floor'], prop: 'tote', by: ['chair', 'table', 'door', 'counter'], when: 0.6, beats: [
    [p('bread_baguette', 0, 4, { packed: true, rot: 60 }), p('croissant', -8, -6, { packed: true })],
    [p('bread_pretzel', 12, -6, { packed: true })],
    [p('bread_bagel', 34, -26), p('croissant', -20, -34)],
    [p('bread_bagel', 8, -48), p('bread', 54, -44), p('bread_pretzel', -46, -46)],
  ] },
  { id: 'unpacking', thread: 'groceries', on: ['table', 'worktop'], when: 0.7, beats: [
    [p('bread_boule', -8, 6), p('cheese', 24, -2)],
    [p('green_tea_tin', 40, 16), p('jar', -40, 8)],
    [p('red_tea_tin', -56, -12), p('carrots', 10, -26), p('grapes', 54, -16)],
    [p('jar', 66, 14, { rot: 80 }), p('orange', -16, 22, { fell: true }), p('tomato', 20, 30, { fell: true })],
  ] },
  { id: 'fruitbowl', thread: ['everyday', 'groceries'], on: ['table', 'worktop'], when: 0.1, beats: [
    [p('mixing_bowl', 0, 4, { as: 'bowl' }), p('apple', -13, 4, { in: 'bowl', up: 24 }), p('orange', 12, 5, { in: 'bowl', up: 24, or: ['plum', 'peach'] }), p('pear', 0, 1, { in: 'bowl', up: 26, or: ['grapes', 'lemon', 'apple'] })],
    [p('lemon', 40, -10, { or: ['cherries', 'glass', 'knife', 'spoon'] })],
    [p('peach', -36, -14, { or: ['yellow_mug', 'grapes', 'jar'] }), p('knife', 32, -26, { rot: 60, or: ['strawberry', 'plate'] })],
    [p('apple', 18, 24, { fell: true }), p('orange', 52, 10), p('plum', -20, 34, { fell: true })],
  ] },
  // ---------------------------------------------------------------- supper
  { id: 'chopping', thread: 'supper', on: ['table', 'worktop'], when: 0.4, beats: [
    [p('cutting_board', 0, 2, { as: 'board' }), p('carrots', -8, 6, { in: 'board', up: 4 }), p('knife', 20, -6, { rot: 50 })],
    [p('tomato', 38, 8), p('tomato', 46, -6)],
    [p('cabbage', -46, 14), p('grater', 60, 20), p('cheese', 44, -26)],
    [p('tomato', 30, 26, { fell: true }), p('tomato', -44, -14), p('bowl', 80, 0), p('carrots', -20, 30, { fell: true })],
  ] },
  { id: 'hobsupper', thread: ['supper', 'everyday'], on: ['hob'], when: 0.7, beats: [
    [p('saucepan', 18, 12)],
    [p('kettle', -28, 14)],
    [p('frying_pan', 22, -12), p('wooden_spoon', -22, -18, { rot: 20 })],
    [p('ladle', -34, -8, { rot: 80 }), p('egg_cup', -6, -20)],
  ] },
  { id: 'seasoning', thread: 'supper', on: ['worktop', 'table'], when: 0.6, beats: [
    [p('salt_shaker', -8, 4), p('pepper_shaker', 10, 0)],
    [p('paprika_jar', 28, 8), p('timer', -32, 6)],
    [p('basil_jar', 44, -8), p('turmeric_jar', 24, -16, { rot: 78 }), p('honey_dipper', -28, -16, { rot: 30 })],
    [p('paprika_jar', 14, 24, { fell: true, rot: 80 }), p('jar', -48, -10)],
  ] },
  { id: 'pansout', thread: ['supper', 'washing'], on: ['floor', 'lowshelf'], by: ['counter', 'table', 'dresser'], when: 0.3, beats: [
    [p('casserole', 0, 6)],
    [p('saucepan', 48, 8)],
    [p('frying_pan', 26, -26), p('ladle', -30, -20, { rot: 50 })],
    [p('colander', -52, 4), p('wooden_spoon', 66, -20, { rot: -10 }), p('oven_mitt', -10, -34, { rot: 20 })],
  ] },
  // ---------------------------------------------------------------- washing up
  { id: 'dishes', thread: 'washing', on: ['worktop', 'table'], when: 0.8, beats: [
    [p('plate', -10, 6, { as: 'p1' }), p('plate', -9, 6, { in: 'p1', up: 5, as: 'p2' }), p('glass', 34, 12)],
    [p('plate', -11, 7, { in: 'p1', up: 10 }), p('sponge', 26, -12), p('bowl', 58, 14)],
    [p('teacup', -52, 12), p('spoon', 44, -20, { rot: 40 }), p('fork', -36, -20, { rot: -50 }), p('red_mug', 76, -2, { or: ['yellow_mug', 'blue_mug'] })],
    [p('saucepan', -70, -6), p('dish_towel', 10, 16, { fell: true, rot: 6 }), p('knife', 56, -26, { rot: 70 }), p('wine_glass', 44, 22)],
  ] },
  { id: 'dishbox', thread: ['party', 'washing'], on: ['floor'], prop: 'box', by: ['counter', 'dresser', 'chair', 'door'], when: 0.7, beats: [
    [p('plate', -14, 6, { packed: true }), p('plate', -8, 2, { packed: true }), p('wine_glass', 20, 6, { packed: true })],
    [p('bowl', 14, -8, { packed: true })],
    [p('glass', 56, -28), p('saucer', 20, -46, { as: 's' }), p('teacup', 20, -45, { in: 's', up: 3 })],
    [p('plate', -36, -48), p('blue_mug', 48, -56), p('wine_glass', -62, -20)],
  ] },
  // ---------------------------------------------------------------- tea
  { id: 'tea', thread: 'tea', on: ['table', 'worktop'], when: 0.5, beats: [
    [p('teapot', -18, 10), p('saucer', 26, 0, { as: 's' }), p('teacup', 26, 1, { in: 's', up: 3 })],
    [p('pitcher_creamer', 48, 18), p('sugar_cookie', 6, -18)],
    [p('saucer', -52, -8, { as: 's2' }), p('teacup', -52, -7, { in: 's2', up: 3 }), p('lemon', 58, -10), p('spoon', -20, -24, { rot: 70 })],
    [p('cookie_jar', 76, 14), p('oatmeal_cookie', 14, 22, { fell: true }), p('oatmeal_cookie', 28, -26)],
  ] },
  { id: 'teaonseat', thread: ['tea', 'washing'], on: ['seat'], when: 0.6, beats: [
    [p('saucer', 0, 0, { as: 's' }), p('teacup', 0, 1, { in: 's', up: 3 })], [], [p('sugar_cookie', 10, 14, { fell: true })], [p('spoon', -12, 24, { fell: true, rot: 30 })],
  ] },
  { id: 'rugpicnic', thread: ['tea', 'children'], on: ['floor'], by: ['rug'], when: 0.8, beats: [
    [p('dish_towel', 0, 0, { as: 't', rot: 6 }), p('teapot', -12, 12)],
    [p('teacup', 18, 2), p('sugar_cookie', 0, -10)],
    [p('plate', 44, 14, { as: 'pl' }), p('pink_macaron', 38, 16, { in: 'pl', up: 4 }), p('green_macaron', 49, 13, { in: 'pl', up: 4 }), p('teacup', -36, -14)],
    [p('yellow_macaron', 58, -14), p('spoon', 22, -26, { rot: 60 }), p('pitcher_creamer', -52, 8), p('pink_macaron', 10, -36)],
  ] },
  // ---------------------------------------------------------------- children
  { id: 'drawing', thread: 'children', on: ['table'], when: 0.7, beats: [
    [p('coloured_pencil', 0, 0, { rot: 60 }), p('glass', 26, 14)],
    [p('coloured_pencil', -18, -10, { rot: -40 }), p('red_lollipop', 18, -14, { or: ['blue_lollipop'], rot: 30 })],
    [p('plate', -44, 8, { as: 'pl', shares: true }), p('strawberry', -48, 10, { in: 'pl', up: 4 }), p('strawberry', -38, 6, { in: 'pl', up: 4 })],
    [p('apple', 48, -6), p('green_lollipop', -8, 18, { fell: true, rot: 60 })],
  ] },
  { id: 'den', thread: ['children', 'party'], on: ['floor'], by: ['table', 'rug', 'chair'], when: 0.9, beats: [
    [p('plate', 0, 0, { as: 'pl' }), p('sprinkle_donut', -6, 2, { in: 'pl', up: 4 }), p('chocolate_donut', 9, -2, { in: 'pl', up: 4 })],
    [p('red_lollipop', 32, -10, { rot: 50 }), p('yellow_mug', -32, 10)],
    [p('dish_towel', 16, 24, { rot: -8 }), p('pink_cupcake', 38, 16), p('green_macaron', -20, -20)],
    [p('blue_lollipop', -44, -14, { rot: -30 }), p('sprinkle_donut', 56, -14), p('glass', 60, 24), p('pink_macaron', 6, -34)],
  ] },
  { id: 'saucepandrum', thread: 'children', on: ['floor'], by: ['rug', 'counter', 'dresser'], when: 0.5, beats: [
    [p('saucepan', 0, 0), p('wooden_spoon', -26, -14, { rot: 10 })],
    [p('bowl', 46, 6)],
    [p('casserole', -50, 12), p('ladle', 26, -24, { rot: -60 })],
    [p('colander', 72, -14), p('spoon', -4, -34, { rot: 70 }), p('whisk', -58, -20, { rot: 40 })],
  ] },
  // ---------------------------------------------------------------- party
  { id: 'cake', thread: 'party', on: ['table', 'worktop'], when: 0.4, beats: [
    [p('cake_stand', 0, 8), p('birthday_candles', 32, -8)],
    [p('plate', -44, 4, { as: 'pl' }), p('fork', -44, 2, { rot: 30 }), p('pink_cupcake', 38, 14)],
    [p('knife', 10, -24, { rot: 70 }), p('chocolate_cupcake', 54, -4), p('party_hat', -26, -20), p('wine_glass', -66, 16)],
    [p('vanilla_cupcake', 14, 24, { fell: true }), p('birthday_candles', -16, 36, { fell: true }), p('party_blower', 68, 14)],
  ] },
  { id: 'partyfloor', thread: 'party', on: ['floor'], by: ['table', 'chair', 'rug'], when: 0.9, beats: [
    [p('party_hat', 0, 0), p('party_blower', 28, -10)],
    [p('wine_glass', -26, 10)],
    [p('plate', 34, 20, { as: 'pl' }), p('chocolate_donut', 34, 21, { in: 'pl', up: 4 }), p('pink_macaron', -16, -20), p('yellow_macaron', 8, -24)],
    [p('party_hat', 62, -8), p('green_macaron', -44, -12), p('fork', 22, -34, { rot: 60 }), p('birthday_candles', -48, 22)],
  ] },
  // ---------------------------------------------------------------- seats and small tops
  { id: 'bowlonseat', thread: ['baking', 'children'], on: ['seat'], when: 0.4, beats: [
    [p('bowl', 0, 0, { as: 'b' }), p('spoon', 4, 2, { in: 'b', up: 14, rot: 20 })], [], [p('strawberry', 4, 16, { fell: true })], [p('strawberry', -14, 26, { fell: true })],
  ] },
  { id: 'loafonseat', thread: ['groceries', 'breakfast'], on: ['seat'], when: 0.8, beats: [
    [p('bread', 0, 0, { or: ['cabbage', 'bread_boule'] })], [], [p('apple', 8, 16, { fell: true })], [p('croissant', -16, 26, { fell: true })],
  ] },
  { id: 'sandwich', thread: ['breakfast', 'children'], on: ['table', 'worktop'], when: 0.7, beats: [
    [p('cutting_board', 0, 0, { as: 'b' }), p('bread', -8, 4, { in: 'b', up: 4 })],
    [p('cheese', 34, 12), p('knife', 28, -14, { rot: 60 })],
    [p('tomato', 46, -4), p('plate', -56, 2, { as: 'pl', shares: true }), p('bread_bagel', -56, 4, { in: 'pl', up: 4 })],
    [p('glass', -30, 24), p('cabbage', 62, 18), p('tomato', 10, 24, { fell: true }), p('spoon', 0, -30, { rot: 80 })],
  ] },
  { id: 'lemonade', thread: ['tea', 'party'], on: ['table', 'worktop', 'floor'], by: ['rug', 'table'], when: 0.6, beats: [
    [p('pitcher_glass', 0, 8), p('glass', 32, -2)],
    [p('lemon', -30, -8), p('glass', 48, 14)],
    [p('knife', -10, -20, { rot: 70 }), p('lemon', -44, 10), p('glass', 20, -24)],
    [p('dish_towel', 54, -26), p('sponge', -34, -30), p('lemon', 70, 0)],
  ] },
  { id: 'jellies', thread: ['baking', 'party'], on: ['floor', 'worktop'], by: ['dresser', 'counter', 'rug'], when: 0.35, beats: [
    [p('mould_ring', 0, 0), p('mould_fish', 40, -8)],
    [p('bowl', -34, 10)],
    [p('strawberry', 16, -24), p('strawberry', -12, -22), p('spoon', 62, 8, { rot: 20 })],
    [p('measuring_cup', -60, -10), p('strawberry', 36, -32), p('cherries', -34, -26)],
  ] },
  { id: 'cookieraid', thread: 'children', on: ['floor', 'table'], by: ['chair', 'table', 'dresser', 'rug'], when: 0.6, beats: [
    [p('cookie_jar', 0, 4), p('choc_chip_cookie', 26, -10)],
    [p('oatmeal_cookie', -24, -12)],
    [p('sugar_cookie', 40, 6), p('milk_carton', -44, 10), p('choc_chip_cookie', 6, -28)],
    [p('glass', -60, -6), p('sugar_cookie', -36, -30), p('oatmeal_cookie', 56, -14), p('blue_mug', 34, 26)],
  ] },
  { id: 'fruitgame', thread: 'children', on: ['floor'], by: ['rug', 'door'], when: 0.3, beats: [
    [p('orange', 0, 0), p('apple', 28, 6)],
    [p('pear', -26, 8, { rot: 70 })],
    [p('orange', 16, -22), p('mixing_bowl', -58, 4), p('plum', 46, -14)],
    [p('watermelon', 70, 12), p('apple', -16, -28), p('peach', 40, -34), p('lemon', -44, -26)],
  ] },
  { id: 'donuts', thread: 'party', on: ['table', 'worktop', 'seat'], when: 0.3, beats: [
    [p('plate', 0, 0, { as: 'pl' }), p('glazed_donut', -9, 3, { in: 'pl', up: 4 }), p('sprinkle_donut', 9, -2, { in: 'pl', up: 4 })],
    [p('chocolate_donut', 1, 2, { in: 'pl', up: 13 })],
    [p('red_mug', 40, 10), p('glazed_donut', 34, -16)],
    [p('chocolate_donut', -40, -10), p('sprinkle_donut', 8, 20, { fell: true }), p('yellow_mug', -38, 18)],
  ] },
  // More tabletops, so a run of rooms has one to itself
  { id: 'spreadtoast', thread: ['breakfast', 'children'], on: ['table', 'worktop'], when: 0.4, beats: [
    [p('plate', 0, 0, { as: 'pl' }), p('bread_bagel', 0, 2, { in: 'pl', up: 4, or: ['croissant'] }), p('jar', 40, 8)],
    [p('spoon', 34, -14, { rot: 40 })],
    [p('honey_jar', -40, 12), p('blue_mug', 62, -4, { or: ['red_mug', 'yellow_mug'] })],
    [p('cherries', -30, -16), p('bread_pretzel', -10, 24, { fell: true })],
  ] },
  { id: 'eggwhisk', thread: ['baking', 'breakfast'], on: ['table', 'worktop'], when: 0.35, beats: [
    [p('bowl', 0, 2, { as: 'b' }), p('egg', -3, 3, { in: 'b', up: 13 }), p('egg', 6, 2, { in: 'b', up: 13 })],
    [p('whisk', 38, 2)],
    [p('egg', -34, -10, { rot: 60 }), p('measuring_cup', -46, 14)],
    [p('egg', 20, 22, { fell: true, rot: 30 }), p('salt_shaker', 58, -10)],
  ] },
  { id: 'cheeseboard', thread: ['supper', 'party', 'groceries'], on: ['table', 'worktop'], when: 0.65, beats: [
    [p('cutting_board', 0, 0, { as: 'b' }), p('cheese', -8, 4, { in: 'b', up: 4 }), p('wine_glass', 42, 8)],
    [p('knife', 28, -16, { rot: 60 })],
    [p('bread_pretzel', -46, 2), p('cheese', 60, -6)],
    [p('wine_glass', -34, 22), p('tomato', 12, 24, { fell: true }), p('fork', -20, -22, { rot: 80 })],
  ] },
  { id: 'teatins', thread: ['tea', 'groceries', 'everyday'], on: ['table', 'worktop'], when: 0.3, beats: [
    [p('green_tea_tin', -16, 6), p('blue_mug', 20, 4, { or: ['yellow_mug', 'teacup'] })],
    [p('spoon', 42, -10, { rot: 30 })],
    [p('red_tea_tin', -46, -2), p('oatmeal_cookie', 6, -18), p('milk_carton', 56, 14)],
    [p('oatmeal_cookie', -8, 24, { fell: true }), p('teacup', 76, -8)],
  ] },
  { id: 'berries', thread: ['everyday', 'children', 'baking'], on: ['table', 'worktop'], when: 0.45, beats: [
    [p('bowl', 0, 2, { as: 'b' }), p('strawberry', -7, 3, { in: 'b', up: 14 }), p('cherries', 7, 3, { in: 'b', up: 14 })],
    [p('plum', 34, -6)],
    [p('strawberry', 28, 14), p('pitcher_creamer', -42, 8)],
    [p('plum', 14, 24, { fell: true }), p('bowl', 58, 6), p('spoon', -28, -18, { rot: 60 })],
  ] },
  { id: 'glassesout', thread: ['washing', 'party', 'supper'], on: ['worktop', 'table'], when: 0.7, beats: [
    [p('dish_towel', 0, 0, { rot: 6 }), p('wine_glass', -10, 4), p('glass', 16, -4)],
    [p('glass', 38, 10)],
    [p('sponge', -40, -10), p('wine_glass', -38, 16), p('lemon', 54, -10)],
    [p('glass', 20, 24, { fell: true }), p('fork', 2, -24, { rot: 70 })],
  ] },
  { id: 'doughnight', thread: ['baking', 'supper'], on: ['worktop', 'table'], when: 0.45, beats: [
    [p('mixing_bowl', -14, 4), p('wooden_spoon', 34, 0, { rot: 40 })],
    [p('jar', 48, 14)],
    [p('salt_shaker', -56, 8), p('egg', 16, -20, { rot: 60 })],
    [p('dish_towel', -44, -14, { rot: 8 }), p('cutter_star', 24, 24, { fell: true })],
  ] },
  { id: 'soup', thread: ['supper', 'breakfast'], on: ['table'], when: 0.8, beats: [
    [p('bowl', 0, 0, { as: 'b' }), p('spoon', 30, -4, { rot: 10 }), p('glass', -28, 22)],
    [p('bread_bagel', -36, -4)],
    [p('casserole', 44, 28), p('bowl', 74, -8), p('fork', 52, -20, { rot: 0 })],
    [p('ladle', 16, 30, { rot: 60 }), p('pepper_shaker', -56, 14), p('bread_bagel', -10, 18, { fell: true })],
  ] },
];

const LOW: SceneSpec[] = [
  { id: 'lowbowls', thread: 'everyday', on: ['lowshelf'], when: 0, beats: [
    [p('casserole', -40, 0), p('bowl', 20, 0, { as: 'b' }), p('bowl', 20, 0, { in: 'b', up: 9 })],
    [p('colander', 66, 0)], [p('jar', -4, -18)], [p('dish_towel', 44, -26, { rot: 5 })],
  ] },
  { id: 'lowglasses', thread: 'everyday', on: ['lowshelf'], when: 0, beats: [
    [p('pitcher_glass', -46, 0), p('glass', 6, 4), p('glass', 34, 0)],
    [p('green_tea_tin', 62, 2)], [p('cookie_jar', -12, -16)], [p('grater', 50, -24)],
  ] },
  { id: 'lowbaking', thread: 'everyday', on: ['lowshelf'], when: 0, beats: [
    [p('mixing_bowl', -30, 2), p('mould_ring', 28, 0)],
    [p('measuring_cup', 66, 4)], [p('rolling_pin', 0, -26, { rot: 5 })], [p('cutter_star', 46, -26), p('mould_fish', -72, 4)],
  ] },
  { id: 'lowpots', thread: 'everyday', on: ['lowshelf'], when: 0, beats: [
    [p('saucepan', -44, 0), p('colander', 22, 2)],
    [p('frying_pan', 70, -6)], [p('ladle', -6, -24, { rot: 80 })], [p('sponge', -74, -16)],
  ] },
  { id: 'lowlarder', thread: 'everyday', on: ['lowshelf'], when: 0, beats: [
    [p('cabbage', -50, 0), p('green_tea_tin', 4, 4), p('blue_tea_tin', 32, 2)],
    [p('jar', 66, 0)], [p('tomato', -18, -20)], [p('bread_boule', 46, -24)],
  ] },
];

export const KITCHEN_SCENES: readonly Scene[] = [...S, ...FLOOR, ...ROWS, ...LOW].map((s) => new Scene(s));

const DAYS: readonly Day[] = [
  { id: 'baking', order: ['everyday', 'breakfast', 'groceries', 'baking', 'washing'], lead: 'baking' },
  { id: 'shopping', order: ['everyday', 'breakfast', 'groceries', 'tea'], lead: 'groceries' },
  { id: 'birthday', order: ['everyday', 'baking', 'party', 'children', 'washing'], lead: 'party' },
  { id: 'weeknight', order: ['everyday', 'groceries', 'supper', 'washing', 'tea'], lead: 'supper' },
  { id: 'rainy', order: ['everyday', 'breakfast', 'baking', 'children', 'tea'], lead: 'children' },
];

/** One kettle, a couple of whisks, plenty of apples. */
const OWNED: Record<string, number> = { kettle: 1, honey_jar: 1, salt_shaker: 2, pepper_shaker: 2, casserole: 1, colander: 1, frying_pan: 1, stand_mixer: 1, cookie_jar: 1, timer: 1, rolling_pin: 1, watermelon: 1, pineapple: 1, cake_stand: 1, pie_dish: 1, grater: 1, ladle: 1, muffin_tin: 1, teapot: 1, honey_dipper: 1, baking_tray: 2, saucepan: 2, mixing_bowl: 2, oven_mitt: 2, whisk: 2, milk_carton: 2, measuring_cup: 1, cutting_board: 2, spatula: 2, wooden_spoon: 3, dish_towel: 3, bread_baguette: 2, bread_boule: 2, cabbage: 2, cheese: 2, grapes: 2, sponge: 2, carrots: 2, jar: 4 };

/** What a player remembers a room by: big, bright or odd. Once in a room, it sits out the next two. */
const LOUD: readonly string[] = ['carrots', 'watermelon', 'pineapple', 'cabbage', 'grapes', 'bread_baguette', 'cake_stand', 'pie_dish', 'mould_fish', 'party_hat', 'teapot', 'cookie_jar', 'pitcher_glass'];

export const KITCHEN_DECK: RoomDeck = {
  set: { ...KITCHEN_TURNED, set: { ...KITCHEN_TURNED.set, ...Object.fromEntries(FURNISHINGS.map((f) => [f.piece, f.set])) } },
  scenes: KITCHEN_SCENES,
  days: DAYS,
  owned: OWNED,
  loud: LOUD,
  // From the door on the right, past the table's end, to the front.
  way: [[505, 300], [478, 200], [470, 60], [450, -90]],
  things: { calm: 50, chaotic: 188 },
  furnishings: FURNISHINGS,
};
