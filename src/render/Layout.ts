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

/** The shelf the baskets stand on: the top of its plank, and how thick it is. Everything above it is wall. */
export const SHELF_Y = 90;
export const SHELF_H = 12;
/** The tray: one board, this far down the frame and this tall. */
export const TRAY_TOP = 590;
export const TRAY_H = 52;
export const TRAY_X = 10;
/** The middle of the row under the tray: pause on the left, tools on the right. */
export const BAR_Y = 668;

/**
 * The part of a play screen where the room shows and takes touches: under the shelf, above the tray.
 * This is all the controls and the room's camera need to know of each other. The room is still drawn
 * past it, behind the shelf and on under the tray.
 */
export interface RoomWindow {
  readonly top: number;
  readonly bottom: number;
}
export const ROOM_WINDOW: RoomWindow = { top: SHELF_Y + SHELF_H, bottom: TRAY_TOP };

/** A wanted thing's icon over its basket, from the middle of the basket's base. */
export interface WantSpot {
  x: number;
  y: number;
  size: number;
}

/** Where everything sits on the board, in logical pixels. */
export class BoardLayout {
  readonly pileX = 30;
  readonly pileY = 150;
  readonly pileW = 300;
  readonly basketBaseY = SHELF_Y - 1;
  basketGap = 87;
  /** How big baskets and their icons are drawn: 1 with four on the shelf. */
  basketK = 1;
  readonly trayY = TRAY_TOP + TRAY_H / 2;
  readonly trayItemSize = 38;

  /** Spaces the baskets along the shelf: up to a hand apart, a little bigger when there are fewer. */
  fit(window: number): this {
    this.basketGap = Math.min(112, (VIEW_W - 12) / Math.max(1, window));
    this.basketK = Math.min(1.1, this.basketGap / 87);
    return this;
  }

  get basketScale(): number {
    return 1.02 * this.basketK;
  }

  /** Where the i-th of n things still wanted floats over its basket. The fewer left, the bigger. */
  wantSpot(i: number, n: number, inside = 0): WantSpot {
    const k = this.basketK;
    const size = (n >= 3 ? 27 : n === 2 ? 33 : 38) * k;
    const gap = (n >= 3 ? 23.5 : 35) * k;
    const lift = n >= 3 ? (i === 1 ? -12 : 1) : 0;
    return { x: (i - (n - 1) / 2) * gap, y: (-53 - (inside > 0 ? 6 : 0) + lift) * k, size };
  }

  /** Where the i-th of n things already in a basket peeks out of it. */
  insideSpot(i: number, n: number): WantSpot {
    const k = this.basketK;
    return { x: (i - (n - 1) / 2) * 20 * k, y: -31 * k, size: 26 * k };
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

  /** How wide one slot of the tray's board is. */
  trayPitch(capacity: number): number {
    return (VIEW_W - TRAY_X * 2 - 10) / capacity;
  }

  trayX(index: number, capacity: number): number {
    return TRAY_X + 5 + this.trayPitch(capacity) * (index + 0.5);
  }
}
