import { PILE_HEIGHT } from '../gen/LevelGenerator';

export interface Point {
  x: number;
  y: number;
}

/** Menus are laid out in a fixed 360x640 logical space. */
export const VIEW_W = 360;
export const VIEW_H = 640;

/**
 * The whole frame, taller than 9:16 so a play screen fills a current phone: the room gets the extra
 * height, between the baskets and the tray. Menus sit in its middle at 640.
 */
export const FRAME_H = 690;
export const ROOM_EXTRA = FRAME_H - VIEW_H;

/** How far down the frame a screen is drawn: a play screen uses the whole frame, a menu its middle. */
export function frameOffset(tall: boolean): number {
  return tall ? 0 : (FRAME_H - VIEW_H) / 2;
}

/** How far the screen reaches past the frame on each side, in logical pixels, for a room drawn out to the edges. */
export function bleedOf(v: { scale: number; x: number; y: number }, w: number, h: number): Insets {
  return { left: v.x / v.scale, top: v.y / v.scale, right: (w - v.x) / v.scale - VIEW_W, bottom: (h - v.y) / v.scale - FRAME_H };
}

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * Where the 360x640 game sits on a screen of w x h CSS pixels: as large as fits inside the safe
 * area (clear of the notch, the status bar and the home bar), centred in it.
 */
export function fitView(w: number, h: number, inset: Insets = { top: 0, right: 0, bottom: 0, left: 0 }, height = VIEW_H): { scale: number; x: number; y: number } {
  const aw = Math.max(1, w - inset.left - inset.right);
  const ah = Math.max(1, h - inset.top - inset.bottom);
  const scale = Math.min(aw / VIEW_W, ah / height);
  return { scale, x: inset.left + (aw - VIEW_W * scale) / 2, y: inset.top + (ah - height * scale) / 2 };
}

/** Where everything sits on the board, in logical pixels. */
export class BoardLayout {
  readonly pileX = 30;
  readonly pileY = 150;
  readonly pileW = 300;
  readonly basketBaseY = 140;
  basketGap = 104;
  basketScale = 1.5;
  slotIconSize = 30;
  slotSpread = 31;
  readonly trayY = 562 + ROOM_EXTRA;
  readonly trayGap = 60;
  readonly traySlotScale = 1.4;
  readonly trayItemSize = 42;

  /** Shrinks the baskets a little when four are on screen (Wider counter), so they fit. */
  fit(window: number): this {
    const k = window >= 4 ? 0.8 : 1;
    this.basketGap = 104 * k;
    this.basketScale = 1.5 * k;
    this.slotIconSize = 30 * k;
    this.slotSpread = 31 * k;
    return this;
  }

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
    return { x: (slot - 1) * this.slotSpread, y: -64 * (this.basketScale / 1.5) };
  }

  trayX(index: number, capacity: number): number {
    return VIEW_W / 2 + (index - (capacity - 1) / 2) * this.trayGap;
  }
}
