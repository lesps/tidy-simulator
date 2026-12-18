export interface DifficultyProfile {
  /** 0 (first level) to 1 (hardest the campaign gets). */
  t: number;
  baskets: number;
  kinds: number;
  depthCap: number;
  trayCapacity: number;
  /** Spare tray slots the perfect run always keeps free. */
  traySlack: number;
  window: number;
  /** Chance the perfect run digs out an item for a basket that isn't on screen yet. */
  outOfOrder: number;
  /** Chance a placed item is aimed to cover something already in the pile. */
  coverage: number;
  /** Chance an item goes on top of an existing stack of mixed items. */
  stackRate: number;
  stackMax: number;
  /** Chance a chosen kind brings its look-alike varieties along. */
  varietyRate: number;
  /** Multiplies how many layers deep the pile is packed. */
  density: number;
  /** Accepted range for the simulated casual player's 3-star rate. */
  targetBand: [number, number];
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export class DifficultyCurve {
  constructor(
    readonly levelsPerRoom = 12,
    /** How much of the 0..1 range one room's ramp covers. */
    readonly roomSpan = 0.35,
  ) {}

  profileAt(tRaw: number): DifficultyProfile {
    const t = clamp01(tRaw);
    const depthCap = Math.round(lerp(2, 6, t));
    const target = 0.95 - 0.62 * t;
    return {
      t,
      baskets: Math.round(lerp(7, 36, t ** 1.1)),
      kinds: Math.round(lerp(6, 24, t)),
      depthCap,
      trayCapacity: 5,
      traySlack: t < 0.12 ? 3 : t < 0.45 ? 2 : t < 0.8 ? 1 : 0,
      window: t < 0.8 ? 3 : 2,
      outOfOrder: lerp(0.05, 0.45, t),
      coverage: lerp(0.5, 0.9, t),
      density: 1,
      stackRate: lerp(0.12, 0.5, t),
      stackMax: Math.min(depthCap + 1, 2 + Math.round(t * 4)),
      varietyRate: lerp(0.15, 0.7, t),
      targetBand: [clamp01(target - 0.15), clamp01(target + 0.15)],
    };
  }

  /** Campaign level by global index: rooms run back to back, 12 levels each. */
  forLevel(index: number): DifficultyProfile {
    const room = Math.floor(index / this.levelsPerRoom);
    const w = index % this.levelsPerRoom;
    const start = Math.min(room * this.roomSpan * (2 / 3), 1 - this.roomSpan);
    const span = this.roomSpan;
    if (w === 9) {
      // The breather: a big pile with little pressure.
      const easy = this.profileAt(start + span * 0.15);
      const big = this.profileAt(start + span * 0.85);
      return { ...easy, baskets: big.baskets, kinds: big.kinds };
    }
    const t = w < 9 ? start + span * 0.8 * (w / 8) : start + span * (w === 10 ? 0.9 : 1);
    return this.profileAt(t);
  }

  /** Endless levels cycle through a room's ramp. */
  forEndless(roomIndex: number, counter: number): DifficultyProfile {
    return this.forLevel(roomIndex * this.levelsPerRoom + (counter % this.levelsPerRoom));
  }
}
