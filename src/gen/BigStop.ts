import { CATALOG } from '../data/catalog';
import { ROOM_INTENT } from '../data/intent';
import { FURNISHING_POSES, furnishingById } from '../data/furnishings';
import { KITCHEN_DECK } from '../data/kitchenDeck';
import { KITCHEN_SET, PLAN_SIZES, TURNED_SIZES, turnedSet } from '../data/kitchenAngled';
import { type AngledSet, BIG_ROOM, buildTargetStop, planArea, planFor, QUICK_ROOM, TURNED_QUICK, TURNED_ROOM } from './AngledStop';
import { type Ask, DEALT, Dealer } from './deal/Dealer';
import { Kinds } from './deal/Kinds';
import type { DifficultyProfile } from './DifficultyCurve';
import type { CategoryBaskets, SceneStop } from './SceneStop';
import { ALSO_FITS, kitchenCategoryOf } from '../data/categories';
import { singlesOf } from './AngledStop';
import { LOOKALIKE_CATEGORIES, lookalikesFor } from '../data/lookalikes';
import type { SpriteArt } from './SceneStop';

/** Which room plan, and whether the smaller cut of it (Quick tidy). */
export interface BigStopShape {
  plan?: string;
  small?: boolean;
  /** At the higher, turned camera (runs started from 0.27 on); otherwise the square-on room. */
  turned?: boolean;
  /** Which set of turned plans: the first (0.27) unless a later one is named. */
  set?: number;
  /** Baskets ask for a category and a number (runs started from 0.29 on), not three kinds. */
  categories?: boolean;
  /** Each drawn stack's place holds one thing of its kind (runs from 0.35 on), not a stack of three. */
  singles?: boolean;
  /** Covered is what the eye sees (runs from 0.38 on), not only what's heaped on it. */
  eye?: boolean;
  /** The room is dealt from the deck of scenes, on the turned plan named by `layout`, not one of the art side's own plans. */
  deal?: Ask;
  /** Some things fit two baskets (runs from 0.42 on, `ALSO_FITS`). */
  two?: boolean;
}

/** The smallest category basket, and the largest by the end of the room at the gentlest and hardest stops. */
export const CATEGORY_BASKET = { least: 2, mid: 3, most: [6, 9] as const };

/** The Kitchen's category baskets at a difficulty: bigger ones late in the room, and at harder stops. */
export const kitchenCategories = (t: number): CategoryBaskets => ({
  of: (kind) => kitchenCategoryOf(kind) ?? kind,
  late: LOOKALIKE_CATEGORIES,
  twinOf: (kind) => (CATALOG.has(kind) ? CATALOG.get(kind).imitates : undefined),
  least: CATEGORY_BASKET.least,
  mid: CATEGORY_BASKET.mid,
  most: Math.round(CATEGORY_BASKET.most[0] + (CATEGORY_BASKET.most[1] - CATEGORY_BASKET.most[0]) * t),
});

/**
 * Runs by the eye's rule (0.38) ask for a little more of a category at once: more things are free, and
 * the player overlooks more in a busier screen, so bigger baskets keep the balance with the tray as it is.
 */
export const EYE_BASKETS = { mid: 0, most: 0 };
/** Playouts that grade each try: a new-rule room has more free things, so each playout costs more. */
export const EYE_PLAYOUTS = 32;
export const eyeCategories = (t: number): CategoryBaskets => {
  const c = kitchenCategories(t);
  return { ...c, mid: c.mid + EYE_BASKETS.mid, most: c.most + EYE_BASKETS.most };
};

/** Things put away between one shop and the next in a dealt room: a calm one is a single sitting. */
const THINGS_A_PART = 45;

/** A dealt room runs on under the tray as far as it may: a calm one has little down there, but the whole of its picture is still to be seen. */
const DEALT_BELOW = TURNED_ROOM[3].below;

/** The baskets after which the shop opens, evenly through the room. */
export function breaksFor(things: number, baskets: number): number[] {
  const parts = Math.max(1, Math.round(things / THINGS_A_PART));
  return Array.from({ length: parts - 1 }, (_, i) => Math.round((baskets * (i + 1)) / parts));
}

/** Deals tried for a room before it falls back on the art side's own plan. */
const DEALS = 3;

/**
 * The big Kitchen's stop for a seed: a room dealt from the deck, the plan asked for (or one by the seed),
 * the whole of it as one room to look around, or the smaller cut of it.
 */
export function buildBigStop(seed: string, profile: DifficultyProfile, artOf: (kind: string) => SpriteArt, shape: BigStopShape = {}): SceneStop {
  if (shape.deal && shape.turned) {
    const dealer = new Dealer(KITCHEN_DECK, new Kinds(KITCHEN_DECK.set, TURNED_SIZES, artOf, FURNISHING_POSES));
    for (let k = 0; k < DEALS; k++) {
      const ask = k ? { ...shape.deal, seed: `${shape.deal.seed}.${k}` } : shape.deal;
      try {
        const d = dealer.deal(ask);
        const stop = buildFrom(dealer.asSet(d), DEALT, seed, profile, artOf, shape);
        stop.spec.parts = breaksFor(stop.spec.items.length, stop.spec.baskets.length);
        stop.spec.below = DEALT_BELOW;
        return { ...stop, dealt: dealer.remember(shape.deal.recent, d) };
      } catch {
        // No perfect run through this one: deal again.
      }
    }
  }
  const set = shape.turned ? turnedSet(shape.set) : KITCHEN_SET;
  return buildFrom(set, shape.plan && set.plans[shape.plan] ? shape.plan : planFor(set, seed), seed, profile, artOf, shape);
}

function buildFrom(set: AngledSet, plan: string, seed: string, profile: DifficultyProfile, artOf: (kind: string) => SpriteArt, shape: BigStopShape): SceneStop {
  const frame: readonly [number, number, number, { zoom: number; bottom: number; below: number; search: boolean; top?: number; leastShown?: number; floor?: number }] = shape.turned ? (shape.small ? TURNED_QUICK : TURNED_ROOM) : shape.small ? QUICK_ROOM : BIG_ROOM;
  const area = planArea(set, plan, ...frame);
  const { target, art } = shape.singles ? singlesOf(area.target, area.art) : area;
  return buildTargetStop(target, art, CATALOG, profile, artOf, seed, { playouts: shape.eye ? EYE_PLAYOUTS : 48, sizes: shape.turned ? TURNED_SIZES : PLAN_SIZES, poseOf: (k) => ROOM_INTENT.kitchen?.pose[k], ...(shape.categories ? { categories: { ...(shape.eye ? eyeCategories(profile.t) : kitchenCategories(profile.t)), ...(shape.two ? { also: ALSO_FITS } : {}) }, lookalikes: lookalikesFor(true, profile.lookalikes ?? 0), sitsOut: (shape.deal?.owns ?? []).flatMap((id) => furnishingById(id)?.clashes ?? []) } : {}), ...(shape.eye ? { cover: 'eye' as const } : {}) });
}

/** Every picture a big stop is worked out from: all the kinds, and those drawn again for the turned camera. */
export function stopArt(): string[] {
  const looks = Object.values(KITCHEN_DECK.set.slots).flatMap((slots) => slots.flatMap((s) => (s.look ? [s.look] : [])));
  return [...new Set([...CATALOG.all().map((k) => k.id), ...Object.keys(PLAN_SIZES), ...looks])];
}

/** What the page sends the worker that builds a big stop, and what comes back. */
export interface BigStopAsk {
  seed: string;
  profile: DifficultyProfile;
  art: Record<string, SpriteArt>;
  shape?: BigStopShape;
}
