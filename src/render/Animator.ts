import { Point } from './Layout';
import { LIFT } from './Lift';

const ease = (t: number) => 1 - (1 - t) ** 3;

/** An item sprite moving from one place to another, then handing off to the static view. */
export class Flight {
  constructor(
    readonly kind: string,
    readonly from: Point,
    /** Re-read every frame, because the destination may slide while the item is in the air. */
    readonly to: () => Point,
    readonly fromSize: number,
    readonly toSize: number,
    readonly start: number,
    readonly duration: number,
    readonly onLand: () => void,
    /** It lifts off its spot for this long first, as a picked-up thing does; `duration` counts it in. */
    readonly hop = 0,
  ) {}

  progress(now: number): number {
    return Math.min(1, Math.max(0, (now - this.start) / this.duration));
  }

  position(now: number): { p: Point; size: number } {
    const air = this.duration - this.hop;
    const up = this.hop ? ease(Math.min(1, Math.max(0, (now - this.start) / this.hop))) : 0;
    const t = ease(Math.min(1, Math.max(0, (now - this.start - this.hop) / air)));
    const to = this.to();
    const arc = Math.sin(t * Math.PI) * 30;
    const y = this.from.y - LIFT.up * up;
    const size = this.fromSize * (1 + (LIFT.size - 1) * up);
    return {
      p: { x: this.from.x + (to.x - this.from.x) * t, y: y + (to.y - y) * t - arc },
      size: size + (this.toSize - size) * t,
    };
  }
}

/** Runs flights and timed callbacks against one clock. */
export class Animator {
  private flights: Flight[] = [];
  private timers: { at: number; fn: () => void }[] = [];

  fly(f: Flight): void {
    this.flights.push(f);
  }

  after(at: number, fn: () => void): void {
    this.timers.push({ at, fn });
  }

  update(now: number): void {
    for (const f of this.flights) if (f.progress(now) >= 1) f.onLand();
    this.flights = this.flights.filter((f) => f.progress(now) < 1);
    const due = this.timers.filter((t) => t.at <= now);
    this.timers = this.timers.filter((t) => t.at > now);
    for (const t of due) t.fn();
  }

  /** Every flight, including ones waiting at their start point for their delay. */
  all(): readonly Flight[] {
    return this.flights;
  }

  get busy(): boolean {
    return this.flights.length > 0 || this.timers.length > 0;
  }

  clear(): void {
    this.flights = [];
    this.timers = [];
  }
}

/** A value that eases toward a target, for things that slide when the board shifts. */
export class Glide {
  private readonly values = new Map<string, number>();

  get(key: string, target: number, dt: number): number {
    const cur = this.values.get(key);
    const next = cur === undefined ? target : cur + (target - cur) * Math.min(1, dt * 12);
    this.values.set(key, next);
    return next;
  }

  peek(key: string, fallback: number): number {
    return this.values.get(key) ?? fallback;
  }

  clear(): void {
    this.values.clear();
  }
}
