import { p, type SceneSpec, type Thread } from '../gen/deal/Scene';

/** A shelf row: things as they're kept, then what gets shoved in among them. */
const row = (id: string, kept: string[], extra: [string, number][], thread: Thread = 'everyday'): SceneSpec => {
  const n = kept.length;
  const at = (i: number) => -44 + (88 * (i + 0.5)) / n;
  return { id, thread, on: ['shelf'], when: 0, beats: [
    kept.map((k, i) => p(k, at(i) + (i % 2 ? 2 : -2), i % 2 ? 1 : -1)),
    extra.slice(0, 1).map(([k, u]) => p(k, u, -6)),
    extra.slice(1, 2).map(([k, u]) => p(k, u, -6)),
    extra.slice(2).map(([k, u]) => p(k, u, -7)),
  ] };
};

/** The rows a Kitchen's cupboards and wall shelves can hold, for `kitchenDeck.ts`. A room takes about a dozen. */
export const ROWS: SceneSpec[] = [
  row('saucers', ['saucer', 'teacup', 'saucer'], [['sugar_cookie', 26], ['lemon', -18], ['pink_macaron', 6]]),
  row('donutshelf', ['glazed_donut', 'chocolate_donut', 'sprinkle_donut'], [['saucer', 14], ['strawberry', -20], ['tomato', 36]]),
  row('berryshelf', ['tomato', 'plum', 'tomato', 'strawberry'], [['cherries', 0], ['saucer', 32], ['egg', -20]]),
  row('cookieshelf', ['choc_chip_cookie', 'oatmeal_cookie', 'sugar_cookie'], [['egg', 16], ['yellow_macaron', -18], ['lemon', 36]]),
  row('teatins', ['red_tea_tin', 'green_tea_tin', 'blue_tea_tin'], [['teacup', 30], ['lemon', -20], ['timer', 6]]),
  row('jars', ['jar', 'honey_jar', 'jar'], [['honey_dipper', 16], ['egg', -22], ['sugar_cookie', 36]]),
  row('mugs', ['red_mug', 'yellow_mug', 'blue_mug'], [['saucer', -20], ['spoon', 18], ['lemon_muffin', 40]]),
  row('spices', ['paprika_jar', 'turmeric_jar', 'basil_jar', 'pepper_shaker'], [['salt_shaker', 40], ['egg_cup', -10], ['tomato', 18]]),
  row('glasses', ['glass', 'glass', 'wine_glass'], [['pitcher_creamer', 34], ['orange', -20], ['green_macaron', 12]]),
  row('jugs', ['measuring_cup', 'pitcher_creamer', 'mould_ring'], [['cutter_star', 14], ['apple', -28], ['sponge', 34]]),
  row('eggcups', ['egg_cup', 'egg_cup', 'egg_cup'], [['egg', 16], ['salt_shaker', -28], ['peach', 38]]),
  row('bowls', ['bowl', 'mould_fish', 'bowl'], [['cutter_heart', 0], ['pear', 24], ['party_hat', -20]]),
  row('veg', ['tomato', 'cabbage', 'carrots'], [['tomato', -16], ['lemon', 24], ['blue_mug', 0]]),
  row('teacups', ['teacup', 'pitcher_creamer', 'teacup'], [['sugar_cookie', -14], ['lemon', 24], ['spoon', 0]]),
  row('fruitshelf', ['apple', 'pear', 'orange'], [['plum', -14], ['pepper_shaker', 18], ['saucer', 0]]),
  row('bunshelf', ['croissant', 'bread_bagel', 'bread_pretzel'], [['blueberry_muffin', 14], ['egg_cup', -16], ['cheese', 38]]),
  row('muffinshelf', ['blueberry_muffin', 'bran_muffin', 'lemon_muffin'], [['paprika_jar', -14], ['strawberry', 16], ['teacup', 38]]),
  row('cookies', ['cookie_jar', 'red_tea_tin'], [['choc_chip_cookie', 0], ['oatmeal_cookie', 34], ['teacup', -10]]),
  row('mugsaucer', ['blue_mug', 'saucer', 'yellow_mug'], [['choc_chip_cookie', 18], ['egg_cup', -18], ['plum', 38]]),
  row('glassjug', ['glass', 'pitcher_creamer', 'glass'], [['lemon', 18], ['strawberry', -20], ['pepper_shaker', 40]]),
  row('jamspice', ['jar', 'paprika_jar', 'basil_jar'], [['spoon', 0], ['tomato', 34], ['teacup', -24]]),
  row('eggtin', ['egg', 'egg', 'egg_cup', 'egg'], [['saucer', 0], ['lemon', 30], ['paprika_jar', -24]]),
  row('pears', ['pear', 'peach', 'pear'], [['cherries', 14], ['salt_shaker', -18], ['bran_muffin', 38]]),
  row('lemons', ['lemon', 'lemon', 'orange', 'lemon'], [['egg_cup', 20], ['plum', -14], ['glass', 40]]),
  row('bowlcup', ['bowl', 'red_mug', 'saucer'], [['cutter_fluted', 14], ['spoon', -16], ['strawberry', 36]]),
  row('macaronshelf', ['pink_macaron', 'green_macaron', 'yellow_macaron', 'pink_macaron'], [['teacup', 6], ['cherries', -24], ['egg', 36]]),
  row('cupcakeshelf', ['vanilla_cupcake', 'chocolate_cupcake', 'pink_cupcake'], [['strawberry', 14], ['saucer', -20], ['timer', 40]]),
  row('winerow', ['wine_glass', 'wine_glass', 'wine_glass'], [['cheese', 16], ['plum', -16], ['spoon', 38]]),
  row('tinjar', ['green_tea_tin', 'jar', 'red_tea_tin'], [['sugar_cookie', 14], ['lemon', -18], ['egg_cup', 40]]),
  row('blueandtin', ['blue_tea_tin', 'blue_mug', 'salt_shaker'], [['oatmeal_cookie', 0], ['pear', 28], ['cutter_heart', -26]]),
  row('cheeses', ['cheese', 'egg_cup', 'cheese'], [['tomato', 14], ['strawberry', -18], ['bread_bagel', 36]]),
  row('milkrow', ['milk_carton', 'glass', 'milk_carton'], [['egg', 16], ['sugar_cookie', -20], ['honey_dipper', 38]]),
  row('bakingrow', ['measuring_cup', 'timer', 'honey_jar'], [['cutter_gingerbread', 12], ['egg', -20], ['lemon', 36]]),
  row('cutters', ['cutter_star', 'cutter_heart', 'cutter_gingerbread', 'cutter_fluted'], [['sugar_cookie', 0], ['egg_cup', 30], ['cherries', -30]]),
  row('loaves', ['bread', 'croissant'], [['egg_cup', 4], ['strawberry', 36], ['pepper_shaker', -10]]),
  row('pretzels', ['bread_pretzel', 'bread_pretzel'], [['cheese', 2], ['tomato', 36], ['saucer', -14]]),
  row('bagels', ['bread_bagel', 'jar', 'bread_bagel'], [['plum', 16], ['spoon', -14], ['egg', 38]]),
  row('plums', ['plum', 'plum', 'strawberry', 'plum'], [['yellow_mug', 6], ['pink_macaron', -26], ['egg_cup', 38]]),
  row('cherryrow', ['cherries', 'bowl', 'cherries'], [['strawberry', 20], ['sugar_cookie', -24], ['salt_shaker', 40]]),
  row('teaset', ['saucer', 'pitcher_creamer', 'saucer'], [['teacup', 24], ['yellow_macaron', -20], ['lemon', 40]]),
  row('seasonings', ['salt_shaker', 'pepper_shaker', 'salt_shaker', 'jar'], [['honey_dipper', 0], ['tomato', -20], ['choc_chip_cookie', 34]]),
  row('bowlspair', ['bowl', 'bowl'], [['egg', 0], ['apple', 34], ['spoon', -12]]),
  row('oneofeach', ['yellow_mug', 'pear', 'basil_jar'], [['oatmeal_cookie', 14], ['egg', -16], ['saucer', 36]]),
  row('oddments', ['timer', 'saucer', 'turmeric_jar'], [['chocolate_donut', 12], ['lemon', -18], ['bowl', 38]]),
  row('breadandjam', ['bread_bagel', 'honey_jar', 'croissant'], [['strawberry', 14], ['cheese', -14], ['teacup', 40]]),
  row('muffinandmug', ['lemon_muffin', 'red_mug', 'chocolate_muffin'], [['pink_macaron', 14], ['spoon', -14], ['egg_cup', 40]]),
  row('donutmug', ['sprinkle_donut', 'yellow_mug', 'glazed_donut'], [['cherries', 14], ['egg', -16], ['jar', 40]]),
  row('orangerow', ['orange', 'peach', 'apple', 'orange'], [['strawberry', 10], ['egg_cup', -24], ['cookie_jar', 38]]),
  row('towels', ['dish_towel', 'dish_towel'], [['sponge', 0], ['timer', 36], ['glass', -34]]),
  row('pansmall', ['saucepan', 'pepper_shaker'], [['egg', 10], ['wooden_spoon', -10], ['plum', 40]]),
  // Low things, for the boards with little room above them
  row('cupsweets', ['teacup', 'yellow_macaron', 'teacup'], [['green_macaron', -16], ['plum', 18], ['sugar_cookie', 40]]),
  row('eggcookies', ['egg', 'oatmeal_cookie', 'egg', 'choc_chip_cookie'], [['cherries', 0], ['lemon', 24], ['strawberry', -26]]),
  row('croissants', ['croissant', 'croissant'], [['plum', 0], ['egg', 38], ['tomato', -36]]),
  row('donutberries', ['chocolate_donut', 'strawberry', 'glazed_donut'], [['lemon', 18], ['pink_macaron', -20], ['egg', 40]]),
  row('tomatoes', ['tomato', 'tomato', 'egg', 'tomato'], [['lemon', 10], ['saucer', -24], ['strawberry', 38]]),
];
