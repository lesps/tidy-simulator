import type { Point } from './Layout';
import { easeBack } from './Motion';

/** How long a tapped thing takes to lift off its spot before it flies. */
export const HOP = 0.12;

/** Times in seconds; distances in points on screen, whatever the zoom. */
export const LIFT = {
  /** A finger has to rest this long on a free thing to lift it; moved further than `slop` before that, it moves the room. */
  press: 0.15,
  slop: 10,
  /** The thing gives a little under the finger first, from this moment on, down to this size. */
  dipFrom: 0.05,
  dip: 0.95,
  rise: 0.18,
  up: 24,
  size: 1.12,
  /** Held: how long its middle takes to come over the finger, and how far above it rides. */
  toFinger: 0.12,
  above: 28,
  ring: 0.28,
  /** Floating: how far it bobs, how long one bob takes, and how far it leans. */
  bob: 2.5,
  beat: 1.8,
  lean: 0.026,
  land: 0.16,
  settle: 0.1,
  squash: 0.94,
  /** However far out the room is zoomed, a floating thing is drawn at least this wide. */
  least: 34,
};

export interface Pose {
  /** How far above its spot it's drawn. */
  up: number;
  size: number;
  /** Its height against its width, for the landing. */
  squash: number;
  lean: number;
  /** How far up it is, 0 to 1: its shadow is out by this much. */
  k: number;
  /** The ring that says it's been picked up, 0 to 1 as it spreads; null when there is none. */
  ring: number | null;
}

const REST: Pose = { up: 0, size: 1, squash: 1, lean: 0, k: 0, ring: null };
const ease = (t: number): number => 1 - (1 - t) ** 3;
const clamp = (t: number): number => Math.max(0, Math.min(1, t));

/** The thing that's picked up: pressed, held under a finger or floating over its spot, and the last ones on their way down. */
export class Lift {
  /** Nothing dips, rises or bobs: a lifted thing is simply up. */
  still = false;
  id: number | null = null;
  held = false;
  private at = 0;
  private from: Point | null = null;
  finger: Point | null = null;
  private pressed: { id: number; t: number } | null = null;
  private readonly landing = new Map<number, { t: number; up: number; size: number }>();

  press(id: number, now: number): void {
    this.pressed = { id, t: now };
  }

  /** The press came to nothing: the finger moved the room, or left. */
  unpress(): void {
    this.pressed = null;
  }

  /** Up it goes, from where it's drawn (`from`, on screen), under a finger or floating. */
  take(id: number, from: Point, now: number, finger: Point | null = null): void {
    if (this.id !== null && this.id !== id) this.drop(now);
    if (this.id !== id) this.at = now;
    this.id = id;
    this.held = finger !== null;
    this.finger = finger;
    this.from = from;
    this.pressed = null;
    this.landing.delete(id);
  }

  /** The finger let go of it over its spot: it floats. */
  float(): void {
    this.held = false;
    this.finger = null;
  }

  /** Back down on its spot. */
  drop(now: number): void {
    if (this.id === null) return;
    const p = this.pose(this.id, now);
    if (!this.still) this.landing.set(this.id, { t: now, up: p.up, size: p.size });
    this.clear();
  }

  /** Gone without landing: it's on its way to a basket, or the room changed. */
  clear(): void {
    this.id = null;
    this.held = false;
    this.finger = null;
    this.pressed = null;
  }

  /** Lifted or still coming down: drawn over the room, with its shadow left on its spot. */
  isUp(id: number, now: number): boolean {
    const l = this.landing.get(id);
    if (l && now - l.t >= LIFT.land + LIFT.settle) this.landing.delete(id);
    return this.id === id || this.landing.has(id);
  }

  up(now: number): number[] {
    return [...this.landing.keys(), ...(this.id === null ? [] : [this.id])].filter((id) => this.isUp(id, now));
  }

  /** Where a held thing's middle is: from its spot to over the finger. */
  heldAt(now: number): Point | null {
    if (!this.finger || !this.from) return null;
    const k = this.still ? 1 : ease(clamp((now - this.at) / LIFT.toFinger));
    return { x: this.from.x + (this.finger.x - this.from.x) * k, y: this.from.y + (this.finger.y - LIFT.above - this.from.y) * k };
  }

  pose(id: number, now: number): Pose {
    const l = this.landing.get(id);
    if (l && this.id !== id) {
      const t = (now - l.t) / LIFT.land;
      if (t < 1) return { ...REST, up: l.up * (1 - t * t), size: 1 + (l.size - 1) * (1 - t * t), k: 1 - t * t };
      const s = clamp((now - l.t - LIFT.land) / LIFT.settle);
      return { ...REST, squash: LIFT.squash + (1 - LIFT.squash) * ease(s) };
    }
    if (this.id === id) {
      if (this.still) return { ...REST, up: LIFT.up, size: LIFT.size, k: 1 };
      const t = now - this.at;
      const k = easeBack(clamp(t / LIFT.rise));
      const settled = clamp((t - LIFT.rise) / 0.4) * (this.held ? 0 : 1);
      const turn = ((t - LIFT.rise) / LIFT.beat) * Math.PI * 2;
      return {
        up: LIFT.up * k + LIFT.bob * settled * Math.sin(turn),
        size: LIFT.dip + (LIFT.size - LIFT.dip) * k,
        squash: 1,
        lean: LIFT.lean * settled * Math.sin(turn - Math.PI / 2),
        k: clamp(t / LIFT.rise),
        ring: this.held && t < LIFT.ring ? t / LIFT.ring : null,
      };
    }
    if (this.pressed?.id === id && !this.still) return { ...REST, size: 1 - (1 - LIFT.dip) * clamp((now - this.pressed.t - LIFT.dipFrom) / (LIFT.press - LIFT.dipFrom)) };
    return REST;
  }
}
