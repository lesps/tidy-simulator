import { Level } from '../core/Level';
import { PlayerModel } from './PlayerModel';
import { Rng } from './Rng';

export interface Grade {
  threeStarRate: number;
  meanOverflows: number;
}

/** Stops with more things than this are graded with an early stop. */
const LONG_STOP = 200;
/** How far outside the band a first share of the playouts must be to stop early. */
const EARLY_MARGIN = 0.15;

export class Grader {
  constructor(
    readonly playouts = 160,
    readonly model = new PlayerModel(),
  ) {}

  /**
   * With a band, a long stop stops early once a first share of the playouts puts it plainly outside the
   * band: the stop will be rebuilt anyway, so finer grading would be wasted.
   */
  grade(start: Level, rng: Rng, band?: [number, number]): Grade {
    let threeStars = 0;
    let overflows = 0;
    const limit = start.pile.size * 8;
    const check = band && start.pile.size > LONG_STOP ? Math.ceil(this.playouts / 3) : -1;
    for (let p = 0; p < this.playouts; p++) {
      if (p === check) {
        const rate = threeStars / p;
        if (rate < band![0] - EARLY_MARGIN || rate > band![1] + EARLY_MARGIN) return { threeStarRate: rate, meanOverflows: overflows / p };
      }
      const lv = start.clone();
      let steps = 0;
      while (!lv.isOver && steps++ < limit) {
        const m = this.model.move(lv, rng);
        lv.place(m.itemId, m.dest);
      }
      if (lv.isComplete && lv.overflows === 0) threeStars++;
      overflows += lv.isComplete ? lv.overflows : 99;
    }
    return { threeStarRate: threeStars / this.playouts, meanOverflows: overflows / this.playouts };
  }
}
