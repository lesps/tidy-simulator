import { Basket } from './Basket';

export interface Accepted {
  basket: Basket;
  slot: number;
  closed: boolean;
  /** How many went in this basket, when a stack split. */
  count?: number;
  /** The rest of a split stack, basket by basket. */
  spread?: { basket: Basket; slot: number; count: number; closed: boolean }[];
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

  /**
   * The first `window` open baskets. A sorting basket waits off screen while one for the same category is
   * on show, so a thing always has one place to go.
   */
  visible(): Basket[] {
    while (this.firstOpen < this.baskets.length && this.baskets[this.firstOpen]!.isFull) this.firstOpen++;
    return this.shownWithout();
  }

  /** What is on screen, or would be with one basket gone. */
  private shownWithout(gone?: Basket): Basket[] {
    const out: Basket[] = [];
    const cats = new Set<string>();
    for (let i = this.firstOpen; i < this.baskets.length && out.length < this.window; i++) {
      const b = this.baskets[i]!;
      if (b.isFull || b === gone) continue;
      const c = b.category;
      if (c !== undefined) {
        if (cats.has(c)) continue;
        cats.add(c);
      }
      out.push(b);
    }
    return out;
  }

  /** The baskets that will slide in next, in order. */
  upcoming(count = 1): Basket[] {
    return this.open().slice(this.window, this.window + count);
  }

  /**
   * What slides in next. That can hang on which basket closes first, since one waits while another of its
   * category is on show: so each that could, the one behind the basket nearest to full first.
   */
  next(): Basket[] {
    const shown = this.visible();
    const left = (b: Basket) => b.wants.length - b.filled.filter(Boolean).length;
    const out: Basket[] = [];
    for (const b of [...shown].sort((p, q) => left(p) - left(q))) {
      const n = this.shownWithout(b).find((x) => !shown.includes(x));
      if (n && !out.includes(n)) out.push(n);
    }
    return out;
  }

  wants(kind: string, count = 1): boolean {
    return this.visible().some((b) => b.fits(kind, count)) || this.splits(kind, count);
  }

  /**
   * Whether a stack has to split to go in: no basket on screen has room for all of it, but together they
   * do. Loose ones of its kind can take a slot in each basket it might have gone in whole, and it must
   * never be stranded by that.
   */
  splits(kind: string, count: number, fromTray = false): boolean {
    if (count <= 1) return false;
    const shown = this.visible().filter((b) => !(fromTray && b.box));
    return !shown.some((b) => b.fits(kind, count)) && shown.reduce((a, b) => a + b.room(kind), 0) >= count;
  }

  /** Puts a split stack in: as many as `first` has room for, the rest in the baskets on screen left to right. */
  spread(kind: string, count: number, first: Basket, fromTray = false): Accepted {
    const here = Math.min(count, first.room(kind));
    const slot = first.fill(kind, here);
    let left = count - here;
    const spread: NonNullable<Accepted['spread']> = [];
    for (const b of this.visible()) {
      if (left <= 0) break;
      if (b === first || (fromTray && b.box) || b.room(kind) === 0) continue;
      const n = Math.min(left, b.room(kind));
      spread.push({ basket: b, slot: b.fill(kind, n), count: n, closed: false });
      left -= n;
    }
    for (const s of spread) s.closed = s.basket.isFull;
    return { basket: first, slot, closed: first.isFull, count: here, spread };
  }

  /** Fills the first basket on screen with room (for all of a bundle, or split when it must); tray items skip boxes. */
  accept(kind: string, fromTray = false, count = 1): Accepted | null {
    for (const basket of this.visible()) {
      if (fromTray && basket.box) continue;
      const slot = basket.fill(kind, count);
      if (slot >= 0) return { basket, slot, closed: basket.isFull, ...(basket.units(count) !== count ? { count: 1 } : {}) };
    }
    if (this.splits(kind, count, fromTray)) {
      const first = this.visible().find((b) => !(fromTray && b.box) && b.room(kind) > 0)!;
      return this.spread(kind, count, first, fromTray);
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
