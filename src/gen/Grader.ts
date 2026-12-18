import { Level } from '../core/Level';
import { PlayerModel } from './PlayerModel';
import { Rng } from './Rng';

export interface Grade {
  threeStarRate: number;
  meanOverflows: number;
}

export class Grader {
  constructor(
    readonly playouts = 160,
    readonly model = new PlayerModel(),
  ) {}

  grade(start: Level, rng: Rng): Grade {
    let threeStars = 0;
    let overflows = 0;
    const limit = start.pile.size * 8;
    for (let p = 0; p < this.playouts; p++) {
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
