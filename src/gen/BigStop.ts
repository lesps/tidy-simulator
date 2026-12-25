import { CATALOG } from '../data/catalog';
import { ROOM_INTENT } from '../data/intent';
import { KITCHEN_SET, PLAN_SIZES } from '../data/kitchenAngled';
import { BIG_ROOM, buildTargetStop, planArea, planFor } from './AngledStop';
import type { DifficultyProfile } from './DifficultyCurve';
import type { SceneStop } from './SceneStop';
import type { SpriteArt } from './SceneStop';

/** The big Kitchen's stop for a seed: one of the room plans by the seed, the whole of it as one room to look around. */
export function buildBigStop(seed: string, profile: DifficultyProfile, artOf: (kind: string) => SpriteArt): SceneStop {
  const { target, art } = planArea(KITCHEN_SET, planFor(KITCHEN_SET, seed), ...BIG_ROOM);
  return buildTargetStop(target, art, CATALOG, profile, artOf, seed, { playouts: 48, sizes: PLAN_SIZES, poseOf: (k) => ROOM_INTENT.kitchen?.pose[k] });
}

/** What the page sends the worker that builds a big stop, and what comes back. */
export interface BigStopAsk {
  seed: string;
  profile: DifficultyProfile;
  art: Record<string, SpriteArt>;
}
