/**
 * A stand-in Kitchen area at the angled camera, to prove the engine until the art side's area arrives:
 * box furniture drawn from the art sketch's numbers, three room plans, and the current Kitchen scenes
 * moved onto whatever surface fits them.
 */
import type { AngledArea, SceneFile } from '../gen/AngledStop';
import scenes from './scenes/kitchen-scenes.json';

const WHITE: [string, string, string] = ['#fffbf4', '#ece6dc', '#cfc7bd'];
const HONEY: [string, string, string] = ['#f0c993', '#d29a62', '#a66d3f'];
const OAK: [string, string, string] = ['#f3d7ad', '#e2bb8c', '#c99a6c'];
const KRAFT: [string, string, string] = ['#f0d2a2', '#d6ad78', '#b08350'];
const SKY: [string, string, string] = ['#d9ebf7', '#a6c8e2', '#76a3c8'];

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
