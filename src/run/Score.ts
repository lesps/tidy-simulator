/** What a run scores. It shows once, when the run is over, and never in the room. */
export const SCORE = {
  /** A basket filled, and one more for each filled before it in a row with nothing put in the tray, this many at most. */
  basket: 10,
  row: 10,
  /** A part of a Kitchen finished with no spill in it. */
  clean: 50,
  /** Each point of workload adds this share, and each piece in the garden this one. */
  workload: 0.1,
  piece: 0.02,
};

/** What a basket is worth when it's the `row`-th filled in a row. */
export const basketScore = (row: number): number => SCORE.basket + Math.min(SCORE.row, Math.max(0, row - 1));

/** What one Kitchen earned: its baskets, and its parts with no spill. */
export interface Marks {
  readonly baskets: number;
  readonly clean: number;
}

/** A run's score, part by part. */
export interface Score {
  readonly baskets: number;
  /** What its clean parts came to. */
  readonly parts: number;
  /** What the charms' workload multiplies it by. */
  readonly workload: number;
  /** As it was played, without the garden: what a best is kept as, so planting never wins one. */
  readonly bare: number;
}

const pointsOf = (m: Marks): number => m.baskets + SCORE.clean * m.clean;

/** A run is worth its best Kitchen, so a longer run isn't worth more by itself. */
export function scoreOf(kitchens: readonly Marks[], workload: number): Score {
  const best = kitchens.reduce<Marks>((a, b) => (pointsOf(b) > pointsOf(a) ? b : a), { baskets: 0, clean: 0 });
  const times = 1 + SCORE.workload * Math.max(0, workload);
  return { baskets: best.baskets, parts: SCORE.clean * best.clean, workload: times, bare: Math.round(pointsOf(best) * times) };
}

/** What the garden multiplies every score by, the best included. */
export const gardenTimes = (pieces: number): number => 1 + SCORE.piece * pieces;
export const withGarden = (bare: number, pieces: number): number => Math.round(bare * gardenTimes(pieces));
