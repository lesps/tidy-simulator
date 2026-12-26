/**
 * The Kitchen's categories: a basket asks for one and a number ("Fruit, 4"), and any thing of it counts.
 * Each kind is in exactly one, the one a person would guess at a glance.
 * A look-alike (`imitates`) is drawn like a kind of one category and belongs to another.
 */
export interface Category {
  id: string;
  /** What the basket says. */
  name: string;
  kinds: readonly string[];
}

export const KITCHEN_CATEGORIES: readonly Category[] = [
  { id: 'fruit', name: 'Fruit', kinds: ['apple', 'pear', 'plum', 'peach', 'banana', 'cherries', 'strawberry', 'grapes', 'pineapple', 'watermelon', 'orange', 'lemon'] },
  { id: 'veg', name: 'Vegetables', kinds: ['tomato', 'cabbage', 'carrots'] },
  { id: 'bread', name: 'Bread', kinds: ['bread', 'bread_bagel', 'bread_baguette', 'bread_boule', 'bread_pretzel', 'croissant'] },
  { id: 'cakes', name: 'Cakes & donuts', kinds: ['blueberry_muffin', 'chocolate_muffin', 'bran_muffin', 'lemon_muffin', 'pink_cupcake', 'chocolate_cupcake', 'vanilla_cupcake', 'glazed_donut', 'sprinkle_donut', 'chocolate_donut', 'pancake'] },
  { id: 'sweets', name: 'Cookies & candy', kinds: ['choc_chip_cookie', 'sugar_cookie', 'oatmeal_cookie', 'pink_macaron', 'green_macaron', 'yellow_macaron', 'red_lollipop', 'green_lollipop', 'blue_lollipop'] },
  { id: 'dairy', name: 'Eggs & dairy', kinds: ['egg', 'cheese', 'milk_carton'] },
  { id: 'plates', name: 'Plates & saucers', kinds: ['plate', 'saucer', 'cake_stand'] },
  { id: 'bowls', name: 'Bowls', kinds: ['bowl', 'mixing_bowl'] },
  { id: 'mugs', name: 'Mugs & cups', kinds: ['red_mug', 'blue_mug', 'yellow_mug', 'teacup', 'egg_cup'] },
  { id: 'glasses', name: 'Glasses', kinds: ['glass', 'wine_glass'] },
  { id: 'jugs', name: 'Teapots & jugs', kinds: ['teapot', 'kettle', 'pitcher_glass', 'pitcher_creamer', 'pitcher_enamel', 'pitcher_flowered'] },
  { id: 'cutlery', name: 'Cutlery', kinds: ['fork', 'spoon', 'knife'] },
  { id: 'tools', name: 'Cooking tools & boards', kinds: ['whisk', 'spatula', 'ladle', 'wooden_spoon', 'honey_dipper', 'grater', 'utensil_crock', 'cutting_board', 'rolling_pin', 'measuring_cup', 'timer', 'stand_mixer'] },
  { id: 'pans', name: 'Pots & pans', kinds: ['frying_pan', 'saucepan', 'casserole', 'colander'] },
  { id: 'baking', name: 'Baking tins & cutters', kinds: ['muffin_tin', 'baking_tray', 'pie_dish', 'cutter_star', 'cutter_heart', 'cutter_gingerbread', 'cutter_fluted', 'mould_ring', 'mould_fish', 'mould_castle', 'mould_rabbit'] },
  { id: 'jars', name: 'Jars, tins & spices', kinds: ['jar', 'honey_jar', 'cookie_jar', 'red_tea_tin', 'blue_tea_tin', 'green_tea_tin', 'paprika_jar', 'turmeric_jar', 'basil_jar', 'salt_shaker', 'pepper_shaker'] },
  { id: 'cloths', name: 'Cloths & sponges', kinds: ['oven_mitt', 'dish_towel', 'sponge'] },
];

const OF = new Map<string, string>(KITCHEN_CATEGORIES.flatMap((c) => c.kinds.map((k) => [k, c.id] as const)));
const NAME = new Map<string, string>(KITCHEN_CATEGORIES.map((c) => [c.id, c.name]));

/** The Kitchen category a kind belongs to, if any. */
export const kitchenCategoryOf = (kind: string): string | undefined => OF.get(kind);
export const kitchenCategoryName = (cat: string): string | undefined => NAME.get(cat);
