import { p, type SceneSpec } from '../gen/deal/Scene';

/** More of what can be going on on the Kitchen's floor and seats, for `kitchenDeck.ts`: enough that a run of rooms never brings one back soon. */
export const FLOOR: SceneSpec[] = [
  // ---------------------------------------------------------------- baking
  { id: 'eggbox', thread: ['baking', 'breakfast'], on: ['floor'], prop: 'box', by: ['counter', 'table', 'door'], when: 0.1, beats: [
    [p('egg', -16, 4, { packed: true }), p('egg', 2, 7, { packed: true }), p('egg', 18, 3, { packed: true })],
    [p('milk_carton', -4, -8, { packed: true })],
    [p('egg', 48, -26, { rot: 70 }), p('egg', 24, -44, { rot: -40 }), p('bowl', -48, -30)],
    [p('whisk', -20, -52, { rot: 60 }), p('egg', 66, -40, { rot: 30 })],
  ] },
  { id: 'cuttersout', thread: ['baking', 'children'], on: ['floor'], by: ['rug', 'table', 'chair'], when: 0.6, beats: [
    [p('cutter_star', -14, 2, { rot: 12 }), p('cutter_gingerbread', 14, 8, { rot: -20 })],
    [p('cutter_heart', 2, -20, { rot: 40 })],
    [p('cutter_fluted', 38, -10), p('rolling_pin', 0, 34, { rot: 14 })],
    [p('sugar_cookie', -40, -12), p('sugar_cookie', 52, 14)],
  ] },
  { id: 'muffinsdown', thread: ['baking', 'tea'], on: ['floor'], by: ['chair', 'counter', 'rug'], when: 0.85, beats: [
    [p('dish_towel', 0, 0, { as: 't', rot: 10 }), p('blueberry_muffin', -8, 6), p('bran_muffin', 26, -6)],
    [p('lemon_muffin', 44, 12)],
    [p('muffin_tin', -52, 2), p('chocolate_muffin', -26, -26)],
    [p('oven_mitt', 66, -20, { rot: 40 }), p('spoon', 14, -32, { rot: 70 })],
  ] },
  { id: 'measuring', thread: 'baking', on: ['floor'], by: ['counter', 'dresser', 'table'], when: 0.25, beats: [
    [p('measuring_cup', 0, 4), p('timer', 42, 0)],
    [p('wooden_spoon', -40, -8, { rot: 20 })],
    [p('honey_jar', 20, -28, { or: ['jar'] }), p('egg', -18, -22, { rot: 50 })],
    [p('mixing_bowl', 78, 8), p('lemon', 48, -30)],
  ] },
  // ---------------------------------------------------------------- breakfast
  { id: 'breakfasttray', thread: 'breakfast', on: ['floor'], by: ['chair', 'rug', 'door'], when: 0.5, beats: [
    [p('baking_tray', 0, 0, { as: 't' }), p('egg_cup', -10, 6, { in: 't', up: 3 }), p('teacup', 12, -2, { in: 't', up: 3 })],
    [p('croissant', 44, 10, { or: ['bread_bagel'] })],
    [p('milk_carton', -42, 12), p('spoon', 32, -22, { rot: 50 })],
    [p('orange', -34, -22), p('fork', 64, -12, { rot: 30 })],
  ] },
  { id: 'cerealfloor', thread: ['breakfast', 'children'], on: ['floor'], by: ['rug', 'table'], when: 0.55, beats: [
    [p('bowl', -14, 4), p('bowl', 38, -6)],
    [p('milk_carton', 12, 26)],
    [p('spoon', -46, -8, { rot: 30 }), p('spoon', 10, -26, { rot: 80 }), p('strawberry', 58, 16)],
    [p('strawberry', -34, 28), p('plum', 74, -10), p('sponge', -70, 8)],
  ] },
  { id: 'pancakefall', thread: 'breakfast', on: ['floor'], by: ['counter', 'table'], when: 0.7, beats: [
    [p('plate', 0, 0, { as: 'pl' }), p('pancake', 1, 2, { in: 'pl', up: 4 })],
    [p('pancake', 48, -12)],
    [p('spatula', -42, -4, { rot: 60 }), p('honey_jar', 32, 24)],
    [p('fork', -20, -30, { rot: 80 }), p('cherries', 66, 12)],
  ] },
  // ---------------------------------------------------------------- groceries
  { id: 'milkcrate', thread: ['groceries', 'breakfast'], on: ['floor'], prop: 'crate', by: ['door', 'counter'], when: 0.4, beats: [
    [p('milk_carton', -18, 5, { packed: true }), p('milk_carton', 6, 6, { packed: true }), p('jar', 24, 4, { packed: true })],
    [p('cheese', -6, -8, { packed: true })],
    [p('egg', 46, -30, { rot: 60 }), p('jar', -52, -18)],
    [p('cheese', 24, -50), p('honey_jar', 66, -14)],
  ] },
  { id: 'tinbag', thread: ['groceries', 'tea'], on: ['floor'], prop: 'bag', by: ['door', 'chair', 'counter'], when: 0.55, beats: [
    [p('red_tea_tin', -8, 5, { packed: true }), p('jar', 10, 5, { packed: true })],
    [p('blue_tea_tin', 34, -26)],
    [p('green_tea_tin', -36, -24), p('lemon', 12, -42)],
    [p('paprika_jar', 58, -40), p('jar', -12, -60, { rot: 80 })],
  ] },
  { id: 'fruitroll', thread: ['groceries', 'everyday'], on: ['floor'], by: ['door', 'counter', 'table'], when: 0.75, beats: [
    [p('pear', 0, 0), p('plum', 26, -12)],
    [p('peach', -30, 10)],
    [p('plum', 48, 8), p('pear', 16, 30, { rot: 80 })],
    [p('grapes', -56, -12), p('orange', 70, -16)],
  ] },
  { id: 'berrybasket', thread: ['groceries', 'baking', 'children'], on: ['floor'], prop: 'basket', by: ['rug', 'door', 'chair'], when: 0.5, beats: [
    [p('strawberry', -16, 6, { packed: true }), p('plum', 2, 8, { packed: true }), p('strawberry', 18, 5, { packed: true }), p('cherries', -6, -6, { packed: true })],
    [p('plum', 12, -8, { packed: true })],
    [p('strawberry', 40, -28), p('cherries', 22, -46), p('bowl', -46, -26)],
    [p('plum', -16, -54), p('strawberry', 58, -44)],
  ] },
  { id: 'cheesecloth', thread: ['groceries', 'supper'], on: ['floor'], by: ['table', 'chair'], when: 0.65, beats: [
    [p('cutting_board', 0, 0, { as: 'b' }), p('cheese', -4, 4, { in: 'b', up: 4 })],
    [p('knife', 36, 0, { rot: 40 })],
    [p('grapes', -46, 8, { or: ['tomato'] }), p('bread_pretzel', 30, -28)],
    [p('wine_glass', 60, 14), p('tomato', -26, -26)],
  ] },
  // ---------------------------------------------------------------- supper
  { id: 'potlids', thread: ['supper', 'everyday'], on: ['floor'], by: ['counter', 'dresser'], when: 0.35, beats: [
    [p('frying_pan', 0, 4), p('spatula', 56, 0, { rot: 40 })],
    [p('salt_shaker', -46, 12)],
    [p('saucepan', 22, -34), p('pepper_shaker', -36, -16)],
    [p('ladle', 84, -20, { rot: 60 }), p('sponge', -66, -4)],
  ] },
  { id: 'laying', thread: 'supper', on: ['floor'], by: ['table', 'chair'], when: 0.8, beats: [
    [p('plate', 0, 0), p('fork', -40, 0, { rot: 6 })],
    [p('knife', 40, -2, { rot: 8 })],
    [p('wine_glass', 54, 20), p('dish_towel', -62, 14, { rot: 12 })],
    [p('plate', 26, -34), p('spoon', -26, -32, { rot: 70 })],
  ] },
  { id: 'spiceroll', thread: ['supper', 'baking'], on: ['floor'], by: ['counter', 'dresser', 'rug'], when: 0.55, beats: [
    [p('basil_jar', -10, 4), p('turmeric_jar', 14, -4)],
    [p('paprika_jar', 34, 12)],
    [p('salt_shaker', -34, -8), p('pepper_shaker', 4, -26)],
    [p('basil_jar', 56, -14, { rot: 80 }), p('spoon', -26, 24, { rot: 20 })],
  ] },
  { id: 'strainer', thread: ['supper', 'groceries'], on: ['floor'], by: ['counter', 'table'], when: 0.45, beats: [
    [p('colander', 0, 4), p('tomato', 42, -4)],
    [p('tomato', 54, 14)],
    [p('grater', -48, 10), p('knife', 22, -28, { rot: 60 })],
    [p('tomato', -26, -22), p('bowl', 74, -18)],
  ] },
  // ---------------------------------------------------------------- washing up
  { id: 'mopup', thread: ['washing', 'everyday'], on: ['floor'], by: ['counter', 'table', 'dresser'], when: 0.7, beats: [
    [p('sponge', 0, 0), p('dish_towel', 34, 8, { rot: 14 })],
    [p('glass', -32, 6)],
    [p('dish_towel', -14, -28, { rot: -10 }), p('sponge', 60, -10)],
    [p('milk_carton', -58, -8, { rot: 0 }), p('bowl', 28, -34)],
  ] },
  { id: 'dryingcloth', thread: 'washing', on: ['floor'], by: ['rug', 'counter'], when: 0.9, beats: [
    [p('dish_towel', 0, 0, { rot: 0 }), p('teacup', -6, 6), p('glass', 26, -4)],
    [p('teacup', 44, 14)],
    [p('dish_towel', -46, 6, { rot: 8 }), p('bowl', -46, 8), p('glass', 14, -28)],
    [p('saucer', 66, -8), p('spoon', -22, -30, { rot: 50 })],
  ] },
  { id: 'cratepans', thread: ['washing', 'supper'], on: ['floor'], prop: 'crate', by: ['dresser', 'counter', 'table'], when: 0.25, beats: [
    [p('bowl', -14, 6, { packed: true }), p('saucepan', 12, 4, { packed: true })],
    [p('ladle', -4, -7, { packed: true })],
    [p('measuring_cup', 58, -20), p('bowl', -52, -24)],
    [p('sponge', 26, -48), p('grater', -20, -46)],
  ] },
  { id: 'saucers2', thread: ['washing', 'tea'], on: ['floor'], by: ['chair', 'dresser', 'rug'], when: 0.65, beats: [
    [p('saucer', 0, 0, { as: 's' }), p('saucer', 1, 1, { in: 's', up: 3 }), p('teacup', 40, 6)],
    [p('teacup', -40, 8)],
    [p('pitcher_creamer', 20, -26), p('spoon', -20, -20, { rot: 40 })],
    [p('saucer', 64, -14), p('sugar_cookie', -58, -14)],
  ] },
  // ---------------------------------------------------------------- tea
  { id: 'bookandtea', thread: ['tea', 'everyday'], on: ['floor'], by: ['chair', 'rug'], when: 0.75, beats: [
    [p('saucer', 0, 0, { as: 's' }), p('teacup', 0, 1, { in: 's', up: 3 }), p('oatmeal_cookie', 34, -4)],
    [p('oatmeal_cookie', 48, 14)],
    [p('milk_carton', -40, 10), p('lemon', 14, -22)],
    [p('bread_bagel', -30, -20), p('honey_dipper', 70, -8, { rot: 20 })],
  ] },
  { id: 'teatinsdown', thread: 'tea', on: ['floor'], by: ['dresser', 'counter', 'table'], when: 0.2, beats: [
    [p('green_tea_tin', -14, 4), p('red_tea_tin', 20, 0)],
    [p('spoon', 48, 0, { rot: 30 })],
    [p('blue_tea_tin', 2, -28), p('sugar_cookie', -46, 4)],
    [p('teacup', 62, 18), p('pitcher_creamer', -48, -26)],
  ] },
  { id: 'donutbox', thread: ['tea', 'party', 'everyday'], on: ['floor'], prop: 'box', by: ['chair', 'rug', 'door'], when: 0.6, beats: [
    [p('glazed_donut', -15, 5, { packed: true }), p('chocolate_donut', 12, 7, { packed: true }), p('sprinkle_donut', 0, -5, { packed: true })],
    [p('glazed_donut', 20, -7, { packed: true })],
    [p('chocolate_donut', 48, -28), p('blue_mug', -46, -20)],
    [p('sprinkle_donut', 12, -50), p('glazed_donut', 70, -44)],
  ] },
  // ---------------------------------------------------------------- children
  { id: 'cupstack', thread: 'children', on: ['floor'], by: ['rug', 'table', 'chair'], when: 0.45, beats: [
    [p('red_mug', -20, 4), p('yellow_mug', 20, 6)],
    [p('blue_mug', 0, -22)],
    [p('egg_cup', 46, -14), p('egg_cup', -46, -8)],
    [p('coloured_pencil', 30, 28, { rot: 60 }), p('bowl', 66, 10)],
  ] },
  { id: 'pencils', thread: 'children', on: ['floor'], by: ['rug', 'table'], when: 0.7, beats: [
    [p('coloured_pencil', -10, 0, { rot: 40 }), p('coloured_pencil', 14, 6, { rot: -30 })],
    [p('apple', 38, -6)],
    [p('coloured_pencil', 2, -22, { rot: 80 }), p('glass', -38, 10)],
    [p('blue_lollipop', 58, 12, { rot: 30 }), p('choc_chip_cookie', -34, -22)],
  ] },
  { id: 'potiongame', thread: 'children', on: ['floor'], by: ['counter', 'rug', 'dresser'], when: 0.55, beats: [
    [p('mixing_bowl', 0, 2, { as: 'bowl' }), p('ladle', 8, 8, { in: 'bowl', up: 14, rot: 20 })],
    [p('lemon', 46, -4)],
    [p('jar', -48, 6), p('plum', 28, -26), p('strawberry', -20, -26)],
    [p('salt_shaker', 62, 16), p('measuring_cup', -68, -20)],
  ] },
  { id: 'jellywobble', thread: ['children', 'party'], on: ['floor'], by: ['chair', 'rug'], when: 0.8, beats: [
    [p('plate', 0, 0, { as: 'pl' }), p('mould_ring', 0, 2, { in: 'pl', up: 4 })],
    [p('spoon', 44, 0, { rot: 20 })],
    [p('spoon', -44, 6, { rot: -20 }), p('bowl', 30, -30)],
    [p('cherries', -28, -24), p('dish_towel', 72, -8, { rot: 8 })],
  ] },
  // ---------------------------------------------------------------- party
  { id: 'toasts', thread: 'party', on: ['floor'], by: ['chair', 'table', 'rug'], when: 0.85, beats: [
    [p('wine_glass', -12, 4), p('wine_glass', 16, -4)],
    [p('yellow_macaron', 38, 10)],
    [p('wine_glass', 46, -18), p('plate', -48, 0)],
    [p('fork', -26, -28, { rot: 60 }), p('green_macaron', 8, 28), p('party_blower', 70, 6)],
  ] },
  { id: 'candlesdown', thread: ['party', 'children'], on: ['floor'], by: ['table', 'rug', 'counter'], when: 0.4, beats: [
    [p('birthday_candles', -10, 0, { rot: 40 }), p('birthday_candles', 10, 6, { rot: -20 })],
    [p('party_blower', 40, 2)],
    [p('birthday_candles', 0, -20, { rot: 80 }), p('vanilla_cupcake', -34, 6)],
    [p('red_lollipop', 26, -28, { rot: 40 }), p('party_hat', -54, -18)],
  ] },
  { id: 'lollies', thread: ['party', 'children', 'groceries'], on: ['floor'], prop: 'tote', by: ['chair', 'door', 'rug'], when: 0.5, beats: [
    [p('red_lollipop', -10, 4, { packed: true }), p('blue_lollipop', 0, 7, { packed: true }), p('green_lollipop', 10, 4, { packed: true })],
    [p('pink_macaron', 30, -26)],
    [p('green_lollipop', -30, -30, { rot: 50 }), p('yellow_macaron', 50, -20)],
    [p('red_lollipop', 14, -50, { rot: -40 }), p('sprinkle_donut', -54, -24)],
  ] },
  // ---------------------------------------------------------------- whatever the day
  { id: 'juice', thread: ['breakfast', 'children', 'groceries'], on: ['floor'], by: ['counter', 'table', 'chair'], when: 0.6, beats: [
    [p('orange', 0, 0), p('glass', 30, 4)],
    [p('knife', -26, -4, { rot: 50 })],
    [p('orange', 12, -24), p('measuring_cup', -48, 16)],
    [p('lemon', 50, -18), p('sponge', 60, 16), p('orange', -30, -30)],
  ] },
  { id: 'crumbs', thread: ['everyday', 'tea', 'children'], on: ['floor'], by: ['chair', 'table'], when: 0.8, beats: [
    [p('saucer', 0, 0, { as: 's' }), p('chocolate_donut', 0, 1, { in: 's', up: 3 })],
    [p('oatmeal_cookie', 32, 8)],
    [p('fork', -30, 0, { rot: 30 }), p('croissant', 18, -26)],
    [p('milk_carton', 58, -6), p('sugar_cookie', -28, -28)],
  ] },
  { id: 'ovenside', thread: ['baking', 'supper', 'everyday'], on: ['floor'], by: ['counter'], when: 0.75, beats: [
    [p('casserole', 0, 4), p('oven_mitt', 56, 0, { rot: 20 })],
    [p('wooden_spoon', -48, 0, { rot: 30 })],
    [p('timer', 26, -30), p('dish_towel', -30, -26, { rot: 10 })],
    [p('pepper_shaker', 84, -8), p('sponge', -70, 18)],
  ] },
  { id: 'jamdrop', thread: ['breakfast', 'tea', 'baking'], on: ['floor'], by: ['dresser', 'counter', 'rug'], when: 0.65, beats: [
    [p('jar', -10, 4), p('spoon', 18, 0, { rot: 60 })],
    [p('strawberry', 36, 8)],
    [p('bread', -52, 0), p('strawberry', 10, -24)],
    [p('dish_towel', 58, -14, { rot: 12 }), p('jar', -20, -30, { rot: 80 })],
  ] },
  { id: 'cratejars', thread: ['groceries', 'everyday', 'supper'], on: ['floor'], prop: 'crate', by: ['dresser', 'door', 'counter'], when: 0.35, beats: [
    [p('jar', -20, 6, { packed: true }), p('basil_jar', 0, 7, { packed: true }), p('honey_jar', 20, 5, { packed: true })],
    [p('paprika_jar', 6, -7, { packed: true })],
    [p('turmeric_jar', 46, -24), p('egg_cup', -48, -20)],
    [p('jar', 14, -48), p('cheese', 66, -40)],
  ] },
  { id: 'washbasket', thread: ['washing', 'everyday'], on: ['floor'], prop: 'basket', by: ['chair', 'dresser', 'door'], when: 0.4, beats: [
    [p('dish_towel', -10, 6, { packed: true, rot: 10 }), p('sponge', 14, 6, { packed: true })],
    [p('oven_mitt', 0, -4, { packed: true, rot: 50 })],
    [p('dish_towel', 40, -26, { rot: 20 }), p('yellow_mug', -42, -22)],
    [p('sponge', 12, -46), p('glass', 62, -44)],
  ] },
  { id: 'eggcupsrow', thread: ['breakfast', 'children'], on: ['floor'], by: ['rug', 'chair', 'dresser'], when: 0.45, beats: [
    [p('egg_cup', -20, 0), p('egg_cup', 4, 3)],
    [p('egg', 26, -8, { rot: 60 })],
    [p('egg_cup', 40, 12), p('spoon', -40, -10, { rot: 30 })],
    [p('egg', -8, -24, { rot: 30 }), p('salt_shaker', 60, -10)],
  ] },
  { id: 'breadfall', thread: ['groceries', 'supper', 'breakfast'], on: ['floor'], by: ['table', 'counter', 'door'], when: 0.85, beats: [
    [p('bread_boule', 0, 4), p('bread_bagel', 46, -4)],
    [p('knife', -40, 0, { rot: 30 })],
    [p('bread_pretzel', 22, -30), p('cheese', 66, 16)],
    [p('croissant', -36, -28), p('jar', 84, -12)],
  ] },
  { id: 'colanderhat', thread: ['children', 'washing'], on: ['floor'], by: ['rug', 'chair'], when: 0.65, beats: [
    [p('colander', 0, 0), p('spatula', 46, 0, { rot: 50 })],
    [p('frying_pan', -14, -36)],
    [p('red_mug', -52, 8), p('coloured_pencil', 30, 26, { rot: 70 })],
    [p('whisk', 66, -20, { rot: 60 }), p('sugar_cookie', -48, -26)],
  ] },
  // ---------------------------------------------------------------- seats
  { id: 'towelonseat', thread: ['washing', 'baking', 'everyday'], on: ['seat'], when: 0.6, beats: [
    [p('dish_towel', 0, 0, { rot: 6 })], [], [p('sponge', 10, 16, { fell: true })], [p('glass', -14, 26, { fell: true })],
  ] },
  { id: 'glassonseat', thread: ['breakfast', 'supper', 'children'], on: ['seat'], when: 0.5, beats: [
    [p('glass', 0, 0, { or: ['wine_glass'] })], [], [p('orange', 12, 16, { fell: true })], [p('spoon', -14, 24, { fell: true, rot: 40 })],
  ] },
  { id: 'fruitonseat', thread: ['groceries', 'tea', 'everyday'], on: ['seat'], when: 0.4, beats: [
    [p('apple', -9, 0), p('pear', 9, 1)], [], [p('plum', 10, 18, { fell: true })], [p('knife', -12, 28, { fell: true, rot: 30 })],
  ] },
  { id: 'cakeonseat', thread: ['party', 'tea', 'baking'], on: ['seat'], when: 0.8, beats: [
    [p('saucer', 0, 0, { as: 's' }), p('vanilla_cupcake', 0, 1, { in: 's', up: 3, or: ['pink_cupcake'] })], [], [p('fork', 12, 18, { fell: true, rot: 20 })], [p('pink_macaron', -12, 26, { fell: true })],
  ] },
  { id: 'potonseat', thread: ['supper', 'washing', 'children'], on: ['seat'], when: 0.55, beats: [
    [p('saucepan', 0, 0)], [], [p('wooden_spoon', 10, 20, { fell: true, rot: 20 })], [p('lemon', -16, 26, { fell: true })],
  ] },
];
