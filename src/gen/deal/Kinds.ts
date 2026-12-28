/** What the stager needs to know of a kind: how big it stands, how it lies, and whether it can carry something. */
import type { AngledSet } from '../AngledStop';
import type { SpriteArt } from '../SceneStop';

export type Pose = 'stand' | 'round' | 'disc' | 'flat' | 'long';

export interface Kind {
  id: string;
  pose: Pose;
  /** Longest side, drawn width and drawn height, in room px. */
  px: number;
  w: number;
  h: number;
  look?: string;
  lookPx?: number;
  /** How far up a thing resting on it sits; undefined when it can't carry one. */
  bears?: number;
  /** A cloth: anything may stand half on it. */
  soft: boolean;
}

const BEARS: Record<string, number> = { dish_towel: 2, apron: 2, cutting_board: 4, baking_tray: 3, plate: 4, saucer: 3, muffin_tin: 7, oven_mitt: 4 };
const SOFT = new Set(['dish_towel', 'apron']);
/** The angle of a long drawing's own axis, counter-clockwise from the room's x axis. */
const AXIS: Record<string, number> = { rolling_pin: 0, bread_baguette: 32, wooden_spoon: 48, honey_dipper: 48 };

/** Every kind as a room's camera draws it, from the art side's set (its poses and drawings of their own) and the pictures' outlines. */
export class Kinds {
  private readonly drawn = new Map<string, { pose: Pose; look?: string; lookPx?: number }>();
  private readonly made = new Map<string, Kind>();

  constructor(set: AngledSet, private readonly sizes: Readonly<Record<string, number>>, private readonly artOf: (kind: string) => SpriteArt, /** How things the set's own plans don't show lie. */ private readonly poses: Readonly<Record<string, Pose>> = {}) {
    const seen = new Map<string, Map<string, number>>();
    for (const slots of Object.values(set.slots))
      for (const s of slots) {
        const m = seen.get(s.id) ?? seen.set(s.id, new Map()).get(s.id)!;
        m.set(s.pose, (m.get(s.pose) ?? 0) + 1);
        if (!this.drawn.has(s.id)) this.drawn.set(s.id, { pose: 'stand', look: s.look, lookPx: s.lookPx });
      }
    // The pose it is drawn in most often is its own.
    for (const [id, m] of seen) this.drawn.get(id)!.pose = [...m].sort((a, b) => b[1] - a[1])[0]![0] as Pose;
  }

  of(id: string): Kind {
    const hit = this.made.get(id);
    if (hit) return hit;
    const b = this.artOf(id).bbox ?? [0, 0, 1, 1];
    const d = this.drawn.get(id);
    const px = this.sizes[id] ?? 40;
    const [bw, bh] = [b[2]! - b[0]!, b[3]! - b[1]!];
    const long = Math.max(bw, bh);
    const pose = d?.pose ?? this.poses[id] ?? 'stand';
    // Drawn again for the camera, it is as wide as that drawing shows.
    const l = d?.look ? this.artOf(d.look).bbox : undefined;
    const w = l ? ((d!.lookPx ?? px) * (l[2]! - l[0]!)) / Math.max(l[2]! - l[0]!, l[3]! - l[1]!) : (px * bw) / long;
    const k: Kind = { id, pose, px, w, h: (px * bh) / long, look: d?.look, lookPx: d?.lookPx, bears: BEARS[id], soft: SOFT.has(id) };
    this.made.set(id, k);
    return k;
  }
}

/** The circles a thing stands on, around its middle, in room units; a long thing is a row of small ones. */
export function footOf(k: Kind, rot = 0): { x: number; y: number; r: number }[] {
  if (k.pose === 'long') {
    const a = (((AXIS[k.id] ?? 90) + rot) * Math.PI) / 180;
    const half = k.px * 0.42;
    const r = 5;
    return [-1, -0.5, 0, 0.5, 1].map((t) => ({ x: Math.cos(a) * half * t, y: Math.sin(a) * half * t, r }));
  }
  if (k.look && k.pose !== 'stand') {
    // Drawn lying along the room, longer into it than across.
    if (k.w < 45) return [{ x: 0, y: 0, r: k.w * 0.4 }];
    const half = k.w * 0.24;
    return [-1, 0, 1].map((t) => ({ x: 0.59 * half * t, y: 0.8 * half * t, r: k.w * 0.24 }));
  }
  const lying = k.pose === 'disc' || k.pose === 'flat';
  return [{ x: 0, y: 0, r: k.w * (lying ? 0.46 : 0.36) }];
}
export const reachOf = (k: Kind, rot = 0): number => Math.max(...footOf(k, rot).map((c) => Math.hypot(c.x, c.y) + c.r));
export const lies = (k: Kind): boolean => k.pose === 'disc' || k.pose === 'flat' || k.pose === 'long';

/** Things that stand in for each other: the same moment with another mug or another muffin. */
const FAMILIES = [
  ['red_mug', 'blue_mug', 'yellow_mug'], ['blueberry_muffin', 'chocolate_muffin', 'lemon_muffin', 'bran_muffin'], ['pink_cupcake', 'chocolate_cupcake', 'vanilla_cupcake'],
  ['glazed_donut', 'sprinkle_donut', 'chocolate_donut'], ['pink_macaron', 'green_macaron', 'yellow_macaron'], ['choc_chip_cookie', 'sugar_cookie', 'oatmeal_cookie'],
  ['red_lollipop', 'blue_lollipop', 'green_lollipop'], ['apple', 'orange', 'peach', 'pear'], ['plum', 'strawberry', 'cherries'], ['red_tea_tin', 'green_tea_tin', 'blue_tea_tin'],
  ['cutter_star', 'cutter_heart', 'cutter_gingerbread', 'cutter_fluted'], ['bread_bagel', 'croissant', 'bread_pretzel'], ['paprika_jar', 'turmeric_jar', 'basil_jar'], ['wine_glass', 'glass'],
];
export const familyOf: ReadonlyMap<string, readonly string[]> = new Map(FAMILIES.flatMap((f) => f.map((k) => [k, f] as const)));
