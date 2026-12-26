import { CATALOG } from '../data/catalog';
import { ROOM_INTENT } from '../data/intent';
import { KITCHEN_SET, PLAN_SIZES, TURNED_SIZES, turnedSet } from '../data/kitchenAngled';
import { BIG_ROOM, buildTargetStop, planArea, planFor, QUICK_ROOM, TURNED_QUICK, TURNED_ROOM } from './AngledStop';
import type { DifficultyProfile } from './DifficultyCurve';
import type { SceneStop } from './SceneStop';
import type { SpriteArt } from './SceneStop';

/** Which room plan, and whether the smaller cut of it (Quick tidy). */
export interface BigStopShape {
  plan?: string;
  small?: boolean;
  /** At the higher, turned camera (runs started from 0.27 on); otherwise the square-on room. */
  turned?: boolean;
  /** Which set of turned plans: the first (0.27) unless a later one is named. */
  set?: number;
}

/**
 * The big Kitchen's stop for a seed: the plan asked for (or one by the seed), the whole of it as one
 * room to look around, or the smaller cut of it.
 */
export function buildBigStop(seed: string, profile: DifficultyProfile, artOf: (kind: string) => SpriteArt, shape: BigStopShape = {}): SceneStop {
  const set = shape.turned ? turnedSet(shape.set) : KITCHEN_SET;
  const plan = shape.plan && set.plans[shape.plan] ? shape.plan : planFor(set, seed);
  const frame: readonly [number, number, number, { zoom: number; bottom: number; below: number; search: boolean; top?: number; leastShown?: number; floor?: number }] = shape.turned ? (shape.small ? TURNED_QUICK : TURNED_ROOM) : shape.small ? QUICK_ROOM : BIG_ROOM;
  const { target, art } = planArea(set, plan, ...frame);
  return buildTargetStop(target, art, CATALOG, profile, artOf, seed, { playouts: 48, sizes: shape.turned ? TURNED_SIZES : PLAN_SIZES, poseOf: (k) => ROOM_INTENT.kitchen?.pose[k] });
}

/** What the page sends the worker that builds a big stop, and what comes back. */
export interface BigStopAsk {
  seed: string;
  profile: DifficultyProfile;
  art: Record<string, SpriteArt>;
  shape?: BigStopShape;
}
