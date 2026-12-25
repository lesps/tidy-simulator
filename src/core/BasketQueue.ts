import { Basket } from './Basket';

export interface Accepted {
  basket: Basket;
  slot: number;
  closed: boolean;
}

/** Baskets arrive in a fixed order; the first `window` open ones are on screen. */
export class BasketQueue {
  constructor(
    readonly baskets: Basket[],
    readonly window: number,
  ) {}

  open(): Basket[] {
    return this.baskets.filter((b) => !b.isFull);
  }

  /** Every basket before this one is full: baskets never empty again, so the scan for open ones starts here. */
  private firstOpen = 0;

  visible(): Basket[] {
    while (this.firstOpen < this.baskets.length && this.baskets[this.firstOpen]!.isFull) this.firstOpen++;
    const out: Basket[] = [];
    for (let i = this.firstOpen; i < this.baskets.length && out.length < this.window; i++) if (!this.baskets[i]!.isFull) out.push(this.baskets[i]!);
    return out;
  }

  /** The baskets that will slide in next, in order. */
  upcoming(count = 1): Basket[] {
    return this.open().slice(this.window, this.window + count);
  }

  wants(kind: string, count = 1): boolean {
    return this.visible().some((b) => b.fits(kind, count));
  }

  /** Fills the first basket on screen with room (for all of a bundle); tray items skip boxes. */
  accept(kind: string, fromTray = false, count = 1): Accepted | null {
    for (const basket of this.visible()) {
      if (fromTray && basket.box) continue;
      const slot = basket.fill(kind, count);
      if (slot >= 0) return { basket, slot, closed: basket.isFull };
    }
    return null;
  }

  get isDone(): boolean {
    return this.baskets.every((b) => b.isFull);
  }

  clone(): BasketQueue {
    return new BasketQueue(
      this.baskets.map((b) => b.clone()),
      this.window,
    );
  }
}
