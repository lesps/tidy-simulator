import { PILE_HEIGHT } from '../gen/LevelGenerator';

export interface Point {
  x: number;
  y: number;
}

/** The game is drawn in a fixed 360x640 logical space, the size of the room backgrounds. */
export const VIEW_W = 360;
export const VIEW_H = 640;

/** Where everything sits on the board, in logical pixels. */
export class BoardLayout {
  readonly pileX = 30;
  readonly pileY = 150;
  readonly pileW = 300;
  readonly basketBaseY = 140;
  readonly basketGap = 104;
  readonly basketScale = 1.5;
  readonly slotIconSize = 30;
  readonly trayY = 562;
  readonly trayGap = 60;
  readonly traySlotScale = 1.4;
  readonly trayItemSize = 42;

  get pileH(): number {
    return this.pileW * PILE_HEIGHT;
  }

  pileToScreen(x: number, y: number): Point {
    return { x: this.pileX + x * this.pileW, y: this.pileY + y * this.pileW };
  }

  /** Item radius (a fraction of pile width) in logical pixels. */
  radiusPx(r: number): number {
    return r * this.pileW;
  }

  basketX(index: number, count: number): number {
    return VIEW_W / 2 + (index - (count - 1) / 2) * this.basketGap;
  }

  /** Centre of a wanted-item icon above a basket. */
  slotOffset(slot: number): Point {
    return { x: (slot - 1) * 31, y: -64 };
  }

  trayX(index: number, capacity: number): number {
    return VIEW_W / 2 + (index - (capacity - 1) / 2) * this.trayGap;
  }
}
