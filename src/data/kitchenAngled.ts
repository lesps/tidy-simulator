/**
 * A stand-in Kitchen area at the angled camera, to prove the engine until the art side's area arrives:
 * box furniture drawn from the art sketch's numbers, three room plans, and the current Kitchen scenes
 * moved onto whatever surface fits them.
 */
import type { AngledArea, AngledArt, AngledSet, AngledTarget, SceneFile } from '../gen/AngledStop';
import { registerMask } from '../core/Occlusion';
import { FURNISHING_SIZES } from './furnishings';
import scenes from './scenes/kitchen-scenes.json';
import target from './scenes/kitchen-angled-target.json';
import art from './scenes/kitchen-angled-art.json';
import oldSizes from './scenes/kitchen-sizes.json';
import setData from './scenes/kitchen-angled-set.json';
import turnedData from './scenes/kitchen-turned-set.json';
import turnedFirst from './scenes/kitchen-turned-set-1.json';
import turnedSecond from './scenes/kitchen-turned-set-2.json';
import turnedThird from './scenes/kitchen-turned-set-3.json';

const WHITE: [string, string, string] = ['#fffbf4', '#ece6dc', '#cfc7bd'];
const HONEY: [string, string, string] = ['#f0c993', '#d29a62', '#a66d3f'];
const OAK: [string, string, string] = ['#f3d7ad', '#e2bb8c', '#c99a6c'];
const KRAFT: [string, string, string] = ['#f0d2a2', '#d6ad78', '#b08350'];
const SKY: [string, string, string] = ['#d9ebf7', '#a6c8e2', '#76a3c8'];

/** The area played as the big room. */
export const BIG_AREA = 'kitchen:counter';

export const KITCHEN_ANGLED: AngledArea = {
  area: 'kitchen',
  width: 640,
  pieces: [
    { id: 'dresser', shape: 'shelf', w: 150, depth: 56, h: 170, boards: [20, 90], colour: WHITE, holds: ['kitchen_hutch'] },
    { id: 'counter', shape: 'counter', w: 230, depth: 100, h: 120, colour: WHITE, holds: ['kitchen_stove', 'kitchen_counter'] },
    { id: 'island', shape: 'table', w: 250, depth: 110, h: 110, colour: HONEY, holds: ['kitchen_counter', 'kitchen_cart'] },
    { id: 'cart', shape: 'table', w: 110, depth: 70, h: 95, colour: OAK, holds: ['kitchen_cart', 'kitchen_chair'] },
    { id: 'stool', shape: 'stool', w: 72, depth: 50, h: 80, colour: OAK, holds: ['kitchen_stool', 'kitchen_chair'] },
    { id: 'crate', shape: 'crate', w: 110, depth: 70, h: 45, colour: KRAFT, holds: ['kitchen_crate'] },
    { id: 'bag', shape: 'bag', w: 88, depth: 50, h: 70, colour: KRAFT, holds: ['grocery_bag'] },
    { id: 'rug', shape: 'rug', w: 260, depth: 170, h: 0, colour: SKY, holds: [] },
  ],
  layouts: [
    { name: 'baking corner', at: { dresser: [30, 345], counter: [300, 330], island: [160, 195], cart: [450, 215], stool: [80, 245], crate: [450, 118], bag: [30, 122], rug: [180, 125] } },
    { name: 'long counter', at: { counter: [20, 330], dresser: [390, 345], island: [250, 200], cart: [50, 215], stool: [480, 250], crate: [30, 118], bag: [500, 122], rug: [230, 125] } },
    { name: 'island by the window', at: { counter: [150, 330], dresser: [395, 345], island: [25, 200], cart: [370, 210], stool: [290, 260], crate: [290, 118], bag: [515, 125], rug: [25, 125] } },
  ],
  scenes: scenes as unknown as SceneFile[],
};

/** The art side's finished counter area at the angled camera, and its rendered furniture layers. */
export const KITCHEN_TARGET = target as unknown as AngledTarget;
export const KITCHEN_ANGLED_ART = art as unknown as AngledArt;
for (const p of KITCHEN_ANGLED_ART.pieces) for (const l of p.layers as { id: string; mask?: string }[]) if (l.mask) registerMask(l.id, p.w, p.hpx, l.mask);

/** One size per kind at this camera: the size the art drew it, or today's size at 0.8 where it didn't. */
export const ANGLED_SIZES: Record<string, number> = (() => {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(oldSizes as Record<string, number>)) out[k] = Math.max(22, Math.round(v * 0.8));
  const seen = new Map<string, number[]>();
  for (const s of KITCHEN_TARGET.slots) seen.set(s.id, [...(seen.get(s.id) ?? []), s.px]);
  for (const [k, v] of seen) out[k] = v.sort((a, b) => a - b)[Math.floor(v.length / 2)]!;
  return out;
})();

/** The art side's Kitchen furniture set and room plans. */
export const KITCHEN_SET = setData as unknown as AngledSet;
for (const p of Object.values(KITCHEN_SET.set)) for (const l of p.layers as { id: string; w: number; h: number; mask?: string }[]) if (l.mask) registerMask(l.id, l.w, l.h, l.mask);

/** One size per kind in the plans: the size the art drew it. */
export const PLAN_SIZES: Record<string, number> = (() => {
  const out: Record<string, number> = { ...ANGLED_SIZES };
  for (const slots of Object.values(KITCHEN_SET.slots)) for (const s of slots) out[s.id] = s.px;
  return out;
})();

/** The art side's Kitchen at the turned camera: its own set, plans and items drawn again for it. */
export const KITCHEN_TURNED = turnedData as unknown as AngledSet;
/** Which set of turned plans `KITCHEN_TURNED` is: new runs start on it. */
export const TURNED_SET = 4;
/** The first turned plans (0.27), kept for runs started on them. */
export const KITCHEN_TURNED_1 = turnedFirst as unknown as AngledSet;
/** The second turned plans (0.28 to 0.32, before the kawaii Kitchen), kept for runs started on them. */
export const KITCHEN_TURNED_2 = turnedSecond as unknown as AngledSet;
/** The third turned plans (0.33, the kawaii Kitchen before lookalikes), kept for runs started on them. */
export const KITCHEN_TURNED_3 = turnedThird as unknown as AngledSet;
const EARLIER: Record<number, AngledSet> = { 2: KITCHEN_TURNED_2, 3: KITCHEN_TURNED_3 };
/** The turned plans a run started on: the first unless it names a later set. */
export const turnedSet = (set?: number): AngledSet => (set === TURNED_SET ? KITCHEN_TURNED : (set !== undefined && EARLIER[set]) || KITCHEN_TURNED_1);
for (const data of [KITCHEN_TURNED, KITCHEN_TURNED_3, KITCHEN_TURNED_2, KITCHEN_TURNED_1])
  for (const p of Object.values(data.set)) for (const l of p.layers as { id: string; w: number; h: number; mask?: string }[]) if (l.mask) registerMask(l.id, l.w, l.h, l.mask);

/** Things at the turned camera are drawn 15% bigger than in the square-on plans. */
export const TURNED_GROW = 1.15;

/** One size per kind in the turned plans: the size the art drew it, or the square-on plans' size grown to match. */
export const TURNED_SIZES: Record<string, number> = (() => {
  const out: Record<string, number> = Object.fromEntries(Object.entries(PLAN_SIZES).map(([k, v]) => [k, Math.round(v * TURNED_GROW)]));
  for (const data of [KITCHEN_TURNED_1, KITCHEN_TURNED]) for (const slots of Object.values(data.slots)) for (const s of slots) out[s.id] = s.px;
  return { ...out, ...FURNISHING_SIZES };
})();
