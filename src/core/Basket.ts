/** A slot that takes any kind in a category (Living room) is written `cat:<category>`. */
export const CATEGORY = 'cat:';

export class Basket {
  readonly filled: boolean[];
  /** What went into each slot, for category slots that take more than one kind. */
  readonly got: (string | null)[];

  constructor(
    readonly id: number,
    readonly wants: readonly string[],
    filled?: boolean[],
    /** A Garage box: packed straight from the pile, never from the tray. */
    readonly box = false,
    /** Kind -> category, for the level's category slots. */
    readonly categories: Readonly<Record<string, string>> = {},
    got?: (string | null)[],
    /** Kind -> a second category it fits as honestly as its own (new runs from 0.42). */
    readonly also: Readonly<Record<string, string>> = {},
  ) {
    this.filled = filled ? [...filled] : wants.map(() => false);
    this.got = got ? [...got] : wants.map(() => null);
  }

  /** The one category a sorting basket asks for ("Fruit, 4"), or undefined for a basket of kinds. */
  get category(): string | undefined {
    const w = this.wants[0];
    return w?.startsWith(CATEGORY) && this.wants.every((x) => x === w) ? w.slice(CATEGORY.length) : undefined;
  }

  private takes(want: string, kind: string): boolean {
    if (want === kind) return true;
    if (!want.startsWith(CATEGORY)) return false;
    const cat = want.slice(CATEGORY.length);
    return this.categories[kind] === cat || (this.categories[kind] !== undefined && this.also[kind] === cat);
  }

  slotFor(kind: string): number {
    const exact = this.wants.findIndex((w, i) => w === kind && !this.filled[i]);
    return exact >= 0 ? exact : this.wants.findIndex((w, i) => !this.filled[i] && this.takes(w, kind));
  }

  /** How many slots a thing of `count` fills here: a stack counts as one thing in a sorting basket. */
  units(count: number): number {
    return this.category !== undefined ? 1 : count;
  }

  /** How many open slots would take this kind. */
  room(kind: string): number {
    return this.wants.filter((w, i) => !this.filled[i] && this.takes(w, kind)).length;
  }

  /** Whether it has room for `count` of this kind at once (a bundle needs room for all of it). */
  fits(kind: string, count = 1): boolean {
    count = this.units(count);
    return count <= 1 ? this.slotFor(kind) >= 0 : this.room(kind) >= count;
  }

  /** Fills the first open slot for this kind, or `count` of them for a bundle; returns the first slot or -1. */
  fill(kind: string, count = 1): number {
    if (!this.fits(kind, count)) return -1;
    count = this.units(count);
    const first = this.slotFor(kind);
    for (let n = 0; n < count; n++) {
      const slot = this.slotFor(kind);
      this.filled[slot] = true;
      this.got[slot] = kind;
    }
    return first;
  }

  get isFull(): boolean {
    return this.filled.every(Boolean);
  }

  openKinds(): string[] {
    return this.wants.filter((_, i) => !this.filled[i]);
  }

  clone(): Basket {
    return new Basket(this.id, this.wants, this.filled, this.box, this.categories, this.got, this.also);
  }

  /** The same basket asking for `wants` instead, keeping what's in it (slots line up from the start). */
  reshaped(wants: readonly string[], filled: boolean[], got: (string | null)[]): Basket {
    return new Basket(this.id, wants, filled, this.box, this.categories, got, this.also);
  }
}
