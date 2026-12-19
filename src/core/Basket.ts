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
  ) {
    this.filled = filled ? [...filled] : wants.map(() => false);
    this.got = got ? [...got] : wants.map(() => null);
  }

  private takes(want: string, kind: string): boolean {
    return want === kind || (want.startsWith(CATEGORY) && this.categories[kind] === want.slice(CATEGORY.length));
  }

  slotFor(kind: string): number {
    const exact = this.wants.findIndex((w, i) => w === kind && !this.filled[i]);
    return exact >= 0 ? exact : this.wants.findIndex((w, i) => !this.filled[i] && this.takes(w, kind));
  }

  /** Fills the first open slot for this kind; returns the slot index or -1. */
  fill(kind: string): number {
    const slot = this.slotFor(kind);
    if (slot >= 0) {
      this.filled[slot] = true;
      this.got[slot] = kind;
    }
    return slot;
  }

  get isFull(): boolean {
    return this.filled.every(Boolean);
  }

  openKinds(): string[] {
    return this.wants.filter((_, i) => !this.filled[i]);
  }

  clone(): Basket {
    return new Basket(this.id, this.wants, this.filled, this.box, this.categories, this.got);
  }
}
