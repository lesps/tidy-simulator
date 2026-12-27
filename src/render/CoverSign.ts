/** The sign's times, in seconds. */
export const SIGN = {
  /** A finger has to rest this long before the edges show, so a flick to look around lights nothing. */
  wait: 0.08,
  rise: 0.06,
  fade: 0.2,
  /** How long the edges stay after a tap, and once a drag from the thing starts to move the room. */
  tapHold: 0.85,
  dragHold: 0.4,
  hop: 0.35,
  shiver: 0.3,
};

/**
 * What a touch on a covered thing shows: the things lying on it get a yellow edge, and after a tap they hop.
 * It only keeps the times; the board draws it.
 */
export class CoverSign {
  private id: number | null = null;
  private on: ReadonlySet<number> = new Set();
  /** When the edges come up, and when they start to go. */
  private from = Infinity;
  private until = Infinity;
  private tapped = -Infinity;

  /** A finger came down on a covered thing. */
  press(id: number, on: Iterable<number>, now: number): void {
    this.id = id;
    this.on = new Set(on);
    this.from = now + SIGN.wait;
    this.until = Infinity;
    this.tapped = -Infinity;
  }

  /** It was a tap: the edges show at once and hold a moment. */
  tap(id: number, on: Iterable<number>, now: number): void {
    const up = this.id === id && this.from <= now;
    this.id = id;
    this.on = new Set(on);
    if (!up) this.from = now - SIGN.rise;
    this.until = now + SIGN.tapHold;
    this.tapped = now;
  }

  /** The finger began to move the room instead. */
  drag(now: number): void {
    if (now < this.from) return this.clear();
    this.until = Math.min(this.until, now + SIGN.dragHold);
  }

  /** The finger lifted, and it wasn't a tap. */
  release(now: number): void {
    if (now < this.from) return this.clear();
    this.until = Math.min(this.until, now);
  }

  clear(): void {
    this.id = null;
    this.on = new Set();
    this.from = this.until = Infinity;
    this.tapped = -Infinity;
  }

  /** How plainly a thing's edge shows now, 0 to 1. */
  edge(id: number, now: number): number {
    if (!this.on.has(id) || now < this.from) return 0;
    const up = Math.min(1, (now - this.from) / SIGN.rise);
    return Math.max(0, now <= this.until ? up : 1 - (now - this.until) / SIGN.fade);
  }

  /** How high a thing on top has hopped, 0 to 1. */
  hop(id: number, now: number): number {
    const t = (now - this.tapped) / SIGN.hop;
    return this.on.has(id) && t > 0 && t < 1 ? Math.sin(t * Math.PI) : 0;
  }

  /** The covered thing's own small shiver, -1 to 1. */
  shiver(id: number, now: number): number {
    const t = now - this.tapped;
    return this.id === id && t > 0 && t < SIGN.shiver ? Math.sin(t * 45) * (1 - t / SIGN.shiver) : 0;
  }
}
