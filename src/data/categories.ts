/**
 * The Kitchen's categories: a basket asks for one and a number ("Fruit, 4"), and any thing of it counts.
 * Each kind is in exactly one, the one a person would guess at a glance.
 * A look-alike (`imitates`) is drawn like a kind of one category and belongs to another.
 */
export interface Category {
  id: string;
  /** The one word on the basket's sign, at most 8 letters. */
  sign: string;
  /** The full name, shown when the basket or a thing of it is held. */
  name: string;
  kinds: readonly string[];
}

export const KITCHEN_CATEGORIES: readonly Category[] = [
  { id: 'fruit', sign: 'Fruit', name: 'Fruit', kinds: ['apple', 'pear', 'plum', 'peach', 'banana', 'cherries', 'strawberry', 'grapes', 'pineapple', 'watermelon', 'orange', 'lemon'] },
  { id: 'veg', sign: 'Veggies', name: 'Vegetables', kinds: ['tomato', 'cabbage', 'carrots'] },
  { id: 'bread', sign: 'Bread', name: 'Bread', kinds: ['bread', 'bread_bagel', 'bread_baguette', 'bread_boule', 'bread_pretzel', 'croissant'] },
  // Since the kawaii pictures: a whole layer cake, a berry pie and the jellies are desserts, not plates or baking things.
  { id: 'cakes', sign: 'Cakes', name: 'Cakes & desserts', kinds: ['blueberry_muffin', 'chocolate_muffin', 'bran_muffin', 'lemon_muffin', 'pink_cupcake', 'chocolate_cupcake', 'vanilla_cupcake', 'glazed_donut', 'sprinkle_donut', 'chocolate_donut', 'pancake', 'cake_stand', 'pie_dish', 'mould_ring', 'mould_fish', 'mould_castle', 'mould_rabbit'] },
  { id: 'sweets', sign: 'Cookies', name: 'Cookies & candy', kinds: ['choc_chip_cookie', 'sugar_cookie', 'oatmeal_cookie', 'pink_macaron', 'green_macaron', 'yellow_macaron', 'red_lollipop', 'green_lollipop', 'blue_lollipop'] },
  { id: 'dairy', sign: 'Dairy', name: 'Eggs & dairy', kinds: ['egg', 'egg_cup', 'cheese', 'milk_carton'] },
  { id: 'plates', sign: 'Plates', name: 'Plates & saucers', kinds: ['plate', 'saucer'] },
  { id: 'bowls', sign: 'Bowls', name: 'Bowls', kinds: ['bowl', 'mixing_bowl'] },
  { id: 'mugs', sign: 'Mugs', name: 'Mugs & cups', kinds: ['red_mug', 'blue_mug', 'yellow_mug', 'teacup'] },
  { id: 'glasses', sign: 'Glasses', name: 'Glasses', kinds: ['glass', 'wine_glass'] },
  { id: 'jugs', sign: 'Teapots', name: 'Teapots & jugs', kinds: ['teapot', 'kettle', 'pitcher_glass', 'pitcher_creamer', 'pitcher_enamel', 'pitcher_flowered'] },
  { id: 'cutlery', sign: 'Cutlery', name: 'Cutlery', kinds: ['fork', 'spoon', 'knife'] },
  { id: 'tools', sign: 'Tools', name: 'Cooking tools & boards', kinds: ['whisk', 'spatula', 'ladle', 'wooden_spoon', 'honey_dipper', 'grater', 'utensil_crock', 'cutting_board', 'timer', 'colander'] },
  { id: 'pans', sign: 'Pans', name: 'Pots & pans', kinds: ['frying_pan', 'saucepan', 'casserole'] },
  { id: 'baking', sign: 'Baking', name: 'Baking things', kinds: ['rolling_pin', 'measuring_cup', 'stand_mixer', 'muffin_tin', 'baking_tray', 'cutter_star', 'cutter_heart', 'cutter_gingerbread', 'cutter_fluted'] },
  { id: 'jars', sign: 'Jars', name: 'Jars, tins & spices', kinds: ['jar', 'honey_jar', 'cookie_jar', 'red_tea_tin', 'blue_tea_tin', 'green_tea_tin', 'paprika_jar', 'turmeric_jar', 'basil_jar', 'salt_shaker', 'pepper_shaker'] },
  { id: 'cloths', sign: 'Cloths', name: 'Cloths & sponges', kinds: ['oven_mitt', 'dish_towel', 'sponge', 'apron', 'cheese_sponge'] },
  // The Cat corner's own things (data/furnishings.ts): only in rooms that have it.
  { id: 'cat', sign: 'Cat', name: 'Cat things', kinds: ['toy_mouse', 'bell_ball', 'cat_fish', 'feather_wand', 'cat_collar', 'cat_brush', 'cat_treats'] },
  // The Herb window's (data/herbWindow.ts), in the same way.
  { id: 'garden', sign: 'Plants', name: 'Plants & gardening', kinds: ['basil_pot', 'cactus_pot', 'daisy_pot', 'seedling_pot', 'sunflower_seeds', 'pink_watering_can', 'plant_mister'] },
  // The Letter rack's (data/letterRack.ts).
  { id: 'mail', sign: 'Mail', name: 'Letters & parcels', kinds: ['love_letter', 'airmail_letter', 'harbor_postcard', 'stamp_sheet', 'padded_mailer', 'twine_parcel', 'mailing_tube'] },
  // The Fridge's (data/fridge.ts).
  { id: 'frozen', sign: 'Frozen', name: 'Frozen things', kinds: ['berry_pop', 'twin_pop', 'rocket_pop', 'snow_cone', 'sorbet_tub', 'ice_bag', 'ice_pack'] },
  // Lookalikes' own categories (art/LOOKALIKES-kitchen.md), each with plain members too.
  { id: 'crafts', sign: 'Crafts', name: 'Crafts & sewing', kinds: ['tomato_pincushion', 'big_button', 'yarn_ball', 'coloured_pencil', 'kitchen_thimble', 'cotton_spool'] },
  { id: 'toys', sign: 'Toybox', name: 'Toys & games', kinds: ['ping_pong_ball', 'yo_yo', 'bouncy_ball', 'felt_cupcake'] },
  { id: 'party', sign: 'Party', name: 'Party things', kinds: ['party_blower', 'birthday_candles', 'party_hat'] },
];

/** Things that fit a second basket as honestly as their own (Spencer's list, Dec 27). No look-alike ever does. */
export const ALSO_FITS: Readonly<Record<string, string>> = {
  tomato: 'fruit',
  cookie_jar: 'sweets',
  mixing_bowl: 'baking',
  knife: 'tools',
  muffin_tin: 'pans',
  baking_tray: 'pans',
  rolling_pin: 'tools',
  measuring_cup: 'tools',
  whisk: 'baking',
  oven_mitt: 'baking',
};

const OF = new Map<string, string>(KITCHEN_CATEGORIES.flatMap((c) => c.kinds.map((k) => [k, c.id] as const)));
const NAME = new Map<string, string>(KITCHEN_CATEGORIES.map((c) => [c.id, c.name]));

/** The Kitchen category a kind belongs to, if any. */
export const kitchenCategoryOf = (kind: string): string | undefined => OF.get(kind);
export const kitchenCategoryName = (cat: string): string | undefined => NAME.get(cat);
const SIGN = new Map<string, string>(KITCHEN_CATEGORIES.map((c) => [c.id, c.sign]));
/** The word on a sorting basket's sign. */
export const kitchenCategorySign = (cat: string): string | undefined => SIGN.get(cat);
