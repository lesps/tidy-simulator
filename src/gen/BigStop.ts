import { CATALOG } from '../data/catalog';
import { ROOM_INTENT } from '../data/intent';
import { KITCHEN_SET, PLAN_SIZES } from '../data/kitchenAngled';
import { BIG_ROOM, buildTargetStop, planArea, planFor, QUICK_ROOM } from './AngledStop';
import type { DifficultyProfile } from './DifficultyCurve';
import type { SceneStop } from './SceneStop';
import type { SpriteArt } from './SceneStop';

/** Which room plan, and whether the smaller cut of it (Quick tidy). */
export interface BigStopShape {
  plan?: string;
  small?: boolean;
}

/**
 * The big Kitchen's stop for a seed: the plan asked for (or one by the seed), the whole of it as one
 * room to look around, or the smaller cut of it.
 */
export function buildBigStop(seed: string, profile: DifficultyProfile, artOf: (kind: string) => SpriteArt, shape: BigStopShape = {}): SceneStop {
  const plan = shape.plan && KITCHEN_SET.plans[shape.plan] ? shape.plan : planFor(KITCHEN_SET, seed);
  const { target, art } = shape.small ? planArea(KITCHEN_SET, plan, ...QUICK_ROOM) : planArea(KITCHEN_SET, plan, ...BIG_ROOM);
  return buildTargetStop(target, art, CATALOG, profile, artOf, seed, { playouts: 48, sizes: PLAN_SIZES, poseOf: (k) => ROOM_INTENT.kitchen?.pose[k] });
}

/** What the page sends the worker that builds a big stop, and what comes back. */
export interface BigStopAsk {
  seed: string;
  profile: DifficultyProfile;
  art: Record<string, SpriteArt>;
  shape?: BigStopShape;
}
