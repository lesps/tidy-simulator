import { DifficultyProfile } from '../gen/DifficultyCurve';

/** The shape of one run, before any level is made. Trinkets and perks change it. */
export interface RunConfig {
  /** Stops before the final one. */
  stops: number;
  /** Added to every stop's difficulty (0..1 scale). */
  hardness: number;
  /** Added to how messy a dealt Kitchen is (0 calm to 1 chaotic). */
  mess: number;
  shopOffers: number;
  /** Added to every price in the shop. */
  priceBump: number;
  /** Lost levels the run can take before it ends. */
  lives: number;
  /** Multiplies the final stop's coins. */
  finalPayout: number;
  startCoins: number;
  /** Free shop rerolls at each shop. */
  freeRerolls: number;
  /** Tools in hand at the start, by tool id. */
  startTools: Readonly<Record<string, number>>;
  /** Tray slots and baskets owned on the upgrade tree: added once a level is made, so they only ever help. */
  tray: number;
  baskets: number;
  /** What the next basket wants is shown (Shopping list). */
  list: boolean;
  /** Coins left at the end of a finished run that make one keepsake (Cookie jar, runs of 0.44); 0 without one. */
  jar: number;
  /** A tap lifts a thing and a second one sends it (Second look); otherwise one tap does both. */
  confirm: boolean;
}

export const BASE_CONFIG: RunConfig = {
  stops: 5,
  hardness: 0,
  mess: 0,
  shopOffers: 3,
  priceBump: 0,
  lives: 0,
  finalPayout: 1,
  startCoins: 0,
  freeRerolls: 0,
  startTools: {},
  tray: 0,
  baskets: 0,
  list: false,
  jar: 0,
  confirm: false,
};

/** Hard limits a stack of trinkets can't push past, so every level stays playable. */
export const LIMITS = { trayMin: 3, trayMax: 6, windowMin: 2, windowMax: 4, depthMax: 9, stopsMin: 2, stopsMax: 10 };
/** In the big Kitchen, bought tools can go past what a level is made with: a sixth and seventh tray slot, a fifth basket. */
export const BIG_LIMITS = { tray: 7, window: 5 };
export const HEAT_CAP = 8;

/**
 * Something that changes a run: a trinket, or a perk picked at the start. It changes the run's
 * shape and the difficulty profile before a level is generated, so each level is still made
 * solvable under the rules actually played.
 */
export interface Modifier {
  readonly id: string;
  readonly name: string;
  readonly blurb: string;
  /** What it does in a few words. */
  readonly short?: string;
  /** What it does when a run is the big Kitchen alone, where that differs. */
  readonly bigBlurb?: string;
  /** How much harder it makes a run. Negative eases it and lowers the coin multiplier. */
  readonly heat: number;
  /** What it holds down whatever is owned on the upgrade tree: a charm outranks a helper. */
  readonly outranks?: 'tray' | 'baskets';
  config?(c: RunConfig): RunConfig;
  profile?(p: DifficultyProfile): DifficultyProfile;
}

/** What the charms hung add up to, however many: what a finished Kitchen pays in keepsakes on top of its parts. */
export const workloadOf = (mods: readonly Modifier[]): number => Math.max(0, mods.reduce((sum, m) => sum + m.heat, 0));

/** Total heat: the house rules' (capped at HEAT_CAP), plus spring cleaning's on top. */
export function heatOf(mods: readonly Modifier[]): number {
  const spring = mods.find((m) => m.id === SPRING_ID)?.heat ?? 0;
  const h = mods.reduce((sum, m) => sum + m.heat, 0) - spring;
  return Math.min(HEAT_CAP, h) + spring;
}

export const SPRING_ID = 'spring_cleaning';

/** Spring cleaning as a modifier: its level in workload, and a little more mess per level. */
export function springModifier(level: number): Modifier {
  return { id: SPRING_ID, name: 'Spring cleaning', blurb: `Spring cleaning ${level}.`, heat: level, config: (c) => ({ ...c, hardness: c.hardness + 0.02 * level }) };
}

/** Coins earned in a run from before the upgrade tree are multiplied by this: 1 + a fifth per point of heat, never below a half. */
export function coinMultiplier(heat: number): number {
  return Math.max(0.5, 1 + 0.2 * heat);
}

export function foldConfig(mods: readonly Modifier[], base: RunConfig = BASE_CONFIG): RunConfig {
  const c = mods.reduce((acc, m) => (m.config ? m.config({ ...acc }) : acc), { ...base });
  const held = new Set(mods.map((m) => m.outranks));
  return {
    ...c,
    stops: clamp(c.stops, LIMITS.stopsMin, LIMITS.stopsMax),
    lives: Math.max(0, c.lives),
    shopOffers: clamp(c.shopOffers, 1, 5),
    tray: held.has('tray') ? 0 : c.tray,
    baskets: held.has('baskets') ? 0 : c.baskets,
  };
}

/**
 * Applies modifiers to a profile and moves the target 3-star rate with heat, so the generator
 * looks for harder layouts as heat rises instead of undoing the trinkets' squeeze.
 */
/** Lookalikes: this share of a sorting stop's things at workload 0, this much more a point of workload, and never more than the most. */
export const LOOKALIKE_BASE = 0.03;
export const LOOKALIKE_PER_WORKLOAD = 0.01;
export const LOOKALIKE_MOST = 0.12;

export function foldProfile(mods: readonly Modifier[], p: DifficultyProfile): DifficultyProfile {
  const q = mods.reduce((acc, m) => (m.profile ? m.profile({ ...acc }) : acc), { ...p, targetBand: [...p.targetBand] as [number, number] });
  const heat = heatOf(mods);
  const mid = (p.targetBand[0] + p.targetBand[1]) / 2;
  const half = (p.targetBand[1] - p.targetBand[0]) / 2;
  const target = clamp(mid - 0.04 * heat, 0.2, 0.95);
  const window = clamp(q.window, LIMITS.windowMin, LIMITS.windowMax);
  const trayCapacity = clamp(q.trayCapacity, LIMITS.trayMin, LIMITS.trayMax);
  return {
    ...q,
    trayCapacity,
    traySlack: Math.min(q.traySlack, trayCapacity - 2),
    window,
    depthCap: clamp(q.depthCap, 2, LIMITS.depthMax),
    stackMax: clamp(q.stackMax, 1, LIMITS.depthMax + 1),
    varietyRate: clamp(q.varietyRate, 0, 1),
    // What house rules add (Look-alikes) on top of the share workload sets.
    lookalikes: clamp(LOOKALIKE_BASE + LOOKALIKE_PER_WORKLOAD * Math.max(0, heat) + (q.lookalikes ?? 0) - (p.lookalikes ?? 0), 0, LOOKALIKE_MOST),
    targetBand: [clamp(target - half, 0, 1), clamp(target + half, 0, 1)],
  };
}

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
