/**
 * How a room's things are put down on purpose: each kind's natural pose, the little scenes it
 * belongs to, and which scenes each piece of furniture holds. The generator builds every stop from
 * these, so a jar stands, a plate lies flat with a muffin on it, and a baking mess gathers round
 * the mixer, while what's in each scene and where still changes every stop.
 */

/**
 * How a kind rests, by how its art is drawn: `stand` upright (mugs, jars, muffins), `round` (fruit,
 * eggs), `disc` flat but drawn a little from the side (plates, donuts), `flat` seen from above
 * (cutters, cookies, boards), `long` (cutlery, rolling pins). Only `flat`, `disc` and `long` things
 * hold others on top; nothing stands on a mug.
 */
export type Pose = 'stand' | 'round' | 'disc' | 'flat' | 'long';

/** What a surface is for, from its furniture's shape: shelves hold rows of small things, tables a dense display. */
export type Purpose = 'top' | 'shelf' | 'seat' | 'small' | 'rug' | 'floor';

export interface SceneKind {
  id: string;
  /** Kinds that sit in the middle of this scene, the first that's in the stop. */
  anchors: readonly string[];
  /** Laid out as a row along a shelf rather than gathered round a middle. */
  row?: boolean;
}

export interface RoomIntent {
  pose: Readonly<Record<string, Pose>>;
  /** The scenes each kind belongs in. */
  themes: Readonly<Record<string, readonly string[]>>;
  scenes: readonly SceneKind[];
  /** The scenes each piece of furniture holds; `floor` is the open floor. */
  holds: Readonly<Record<string, readonly string[]>>;
  /** Things that never lie on the floor or the rug: food that's not been dropped, eggs, anything fragile. */
  offFloor: readonly string[];
}

const list = (s: string) => s.trim().split(/\s+/);
const each = <T>(s: string, v: T) => Object.fromEntries(list(s).map((k) => [k, v]));

const KITCHEN_POSE: Record<string, Pose> = {
  ...each(
    `teapot kettle saucepan mixing_bowl bowl glass wine_glass jar honey_jar salt_shaker pepper_shaker
     red_mug blue_mug yellow_mug teacup milk_carton cookie_jar measuring_cup timer pancake sponge cheese bread
     blueberry_muffin chocolate_muffin bran_muffin lemon_muffin pink_cupcake chocolate_cupcake vanilla_cupcake
     pink_macaron green_macaron yellow_macaron paprika_jar turmeric_jar basil_jar red_tea_tin blue_tea_tin green_tea_tin
     pitcher_glass pitcher_creamer pitcher_enamel pitcher_flowered mould_ring mould_fish mould_castle mould_rabbit
     stand_mixer cake_stand colander casserole utensil_crock pineapple egg_cup grater`,
    'stand' as Pose,
  ),
  ...each(`apple orange lemon pear plum peach egg strawberry cherries tomato cabbage watermelon grapes`, 'round' as Pose),
  ...each(`plate saucer glazed_donut sprinkle_donut chocolate_donut bread_bagel bread_boule frying_pan pie_dish`, 'disc' as Pose),
  ...each(
    `cutting_board oven_mitt dish_towel choc_chip_cookie sugar_cookie oatmeal_cookie croissant bread_pretzel
     cutter_star cutter_heart cutter_gingerbread cutter_fluted baking_tray apron muffin_tin`,
    'flat' as Pose,
  ),
  ...each(`rolling_pin whisk spatula ladle wooden_spoon fork spoon knife banana red_lollipop green_lollipop blue_lollipop bread_baguette honey_dipper carrots`, 'long' as Pose),
};

/** Which kinds go in each scene; a kind can belong to several. */
const KITCHEN_SCENE_KINDS: Record<string, string> = {
  baking: `stand_mixer mixing_bowl measuring_cup whisk spatula wooden_spoon rolling_pin egg milk_carton oven_mitt timer
    cutter_star cutter_heart cutter_gingerbread cutter_fluted choc_chip_cookie sugar_cookie oatmeal_cookie
    blueberry_muffin chocolate_muffin bran_muffin lemon_muffin cutting_board`,
  breakfast: `plate saucer pancake croissant glazed_donut sprinkle_donut chocolate_donut bread_bagel red_mug blue_mug yellow_mug
    fork spoon knife jar honey_jar glass orange banana egg cheese milk_carton`,
  tea: `teapot kettle teacup saucer red_tea_tin blue_tea_tin green_tea_tin pink_macaron green_macaron yellow_macaron
    sugar_cookie honey_jar pitcher_creamer lemon spoon`,
  bread: `cutting_board bread bread_baguette bread_boule bread_bagel bread_pretzel knife cheese croissant`,
  fruit: `bowl apple orange lemon banana pear plum peach cherries strawberry`,
  dessert: `cake_stand cookie_jar pink_cupcake chocolate_cupcake vanilla_cupcake pink_macaron green_macaron yellow_macaron
    glazed_donut sprinkle_donut chocolate_donut red_lollipop green_lollipop blue_lollipop strawberry cherries plate`,
  jelly: `mould_ring mould_fish mould_castle mould_rabbit plate spoon pitcher_creamer`,
  pantry: `jar honey_jar paprika_jar turmeric_jar basil_jar red_tea_tin blue_tea_tin green_tea_tin salt_shaker pepper_shaker
    pitcher_glass pitcher_enamel pitcher_flowered pitcher_creamer measuring_cup glass wine_glass red_mug blue_mug yellow_mug teacup`,
  cook: `frying_pan saucepan kettle ladle spatula wooden_spoon oven_mitt salt_shaker pepper_shaker paprika_jar egg`,
  wash: `dish_towel sponge plate bowl glass wine_glass red_mug blue_mug yellow_mug frying_pan saucepan teacup`,
  shopping: `apple orange lemon banana pear plum peach bread bread_baguette bread_boule bread_bagel milk_carton egg cheese
    jar honey_jar red_tea_tin blue_tea_tin green_tea_tin paprika_jar turmeric_jar basil_jar`,
  cupboard: `frying_pan saucepan kettle mixing_bowl bowl plate measuring_cup teapot cookie_jar
    pitcher_glass pitcher_enamel pitcher_flowered`,
};

function themesOf(sceneKinds: Record<string, string>): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [scene, kinds] of Object.entries(sceneKinds)) for (const k of list(kinds)) (out[k] ??= []).push(scene);
  return out;
}

export const KITCHEN_INTENT: RoomIntent = {
  pose: KITCHEN_POSE,
  themes: themesOf(KITCHEN_SCENE_KINDS),
  scenes: [
    { id: 'baking', anchors: ['stand_mixer', 'mixing_bowl'] },
    { id: 'breakfast', anchors: ['plate', 'pancake'] },
    { id: 'tea', anchors: ['teapot', 'kettle'] },
    { id: 'bread', anchors: ['cutting_board', 'bread'] },
    { id: 'fruit', anchors: ['bowl'] },
    { id: 'dessert', anchors: ['cake_stand', 'cookie_jar'] },
    { id: 'jelly', anchors: ['mould_castle', 'mould_rabbit'] },
    { id: 'pantry', anchors: [], row: true },
    { id: 'cook', anchors: ['frying_pan', 'saucepan'] },
    { id: 'wash', anchors: ['dish_towel'] },
    { id: 'cupboard', anchors: [], row: true },
    // Shopping half unpacked: the bag full of fruit and bread, jars and tins set down in a row beside it.
    { id: 'shopping', anchors: [], row: true },
  ],
  holds: {
    kitchen_counter: ['baking', 'bread', 'fruit', 'breakfast', 'dessert'],
    kitchen_stove: ['cook', 'baking', 'tea'],
    breakfast_table: ['breakfast', 'tea', 'dessert', 'jelly', 'baking'],
    kitchen_hutch: ['pantry', 'tea', 'jelly'],
    pantry_shelf: ['pantry'],
    kitchen_cart: ['tea', 'dessert', 'bread', 'fruit'],
    kitchen_crate: ['fruit', 'bread'],
    kitchen_stool: ['fruit', 'tea', 'wash'],
    kitchen_chair: ['wash', 'fruit'],
    kitchen_bench: ['wash', 'fruit', 'bread'],
    kitchen_mat: ['wash', 'cupboard'],
    grocery_bag: ['shopping'],
    // The open floor holds things with a reason to be there: cookware set down in a row as if a
    // cupboard's been emptied, and jars and tins unpacked from the shopping beside its bag. The
    // washing up waits on the mat.
    floor: ['cupboard', 'shopping'],
  },
  offFloor: list(`milk_carton jar honey_jar apple orange lemon banana pear plum peach pancake cheese bread egg strawberry cherries croissant bread_pretzel bread_baguette bread_boule bread_bagel
    blueberry_muffin chocolate_muffin bran_muffin lemon_muffin pink_cupcake chocolate_cupcake vanilla_cupcake
    glazed_donut sprinkle_donut chocolate_donut choc_chip_cookie sugar_cookie oatmeal_cookie
    pink_macaron green_macaron yellow_macaron red_lollipop green_lollipop blue_lollipop
    mould_ring mould_fish mould_castle mould_rabbit cake_stand stand_mixer glass wine_glass teacup saucer`),
};

/** Rooms whose stops are built from scenes; the rest still scatter their clutter. */
export const ROOM_INTENT: Readonly<Record<string, RoomIntent>> = { kitchen: KITCHEN_INTENT };
