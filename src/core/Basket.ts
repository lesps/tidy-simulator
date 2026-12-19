export class Basket {
  readonly filled: boolean[];

  constructor(
    readonly id: number,
    readonly wants: readonly string[],
    filled?: boolean[],
    /** A Garage box: packed straight from the pile, never from the tray. */
    readonly box = false,
  ) {
    this.filled = filled ? [...filled] : wants.map(() => false);
  }

  slotFor(kind: string): number {
    return this.wants.findIndex((w, i) => w === kind && !this.filled[i]);
  }

  /** Fills the first open slot for this kind; returns the slot index or -1. */
  fill(kind: string): number {
    const slot = this.slotFor(kind);
    if (slot >= 0) this.filled[slot] = true;
    return slot;
  }

  get isFull(): boolean {
    return this.filled.every(Boolean);
  }

  openKinds(): string[] {
    return this.wants.filter((_, i) => !this.filled[i]);
  }

  clone(): Basket {
    return new Basket(this.id, this.wants, this.filled, this.box);
  }
}
