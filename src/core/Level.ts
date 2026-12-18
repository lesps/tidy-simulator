import { Item, ItemData } from './Item';
import { LayeredPile } from './Pile';
import { Basket } from './Basket';
import { BasketQueue } from './BasketQueue';
import { Tray } from './Tray';

export type TapEvent =
  | { type: 'blocked'; itemId: number; blockers: number[] }
  | { type: 'toBasket'; itemId: number; basketId: number; slot: number }
  | { type: 'toTray'; itemId: number }
  | { type: 'trayToBasket'; itemId: number; basketId: number; slot: number }
  | { type: 'basketClosed'; basketId: number }
  | { type: 'overflow'; itemId: number }
  | { type: 'complete'; stars: number };

/** Everything needed to rebuild a level's starting position. */
export interface LevelLayout {
  trayCapacity: number;
  window: number;
  items: ItemData[];
  baskets: string[][];
}

export class Level {
  private overflowCount = 0;
  /** Items sitting in the tray, kept so an overflow can put them back. */
  private readonly parked = new Map<number, Item>();

  constructor(
    readonly pile: LayeredPile,
    readonly queue: BasketQueue,
    readonly tray: Tray,
  ) {}

  static fromSpec(spec: LevelLayout): Level {
    return new Level(
      new LayeredPile(spec.items.map(Item.from)),
      new BasketQueue(spec.baskets.map((w, i) => new Basket(i, w)), spec.window),
      new Tray(spec.trayCapacity),
    );
  }

  /** Snapshot of the starting layout; only meaningful before the first tap. */
  toSpec(): LevelLayout {
    return {
      trayCapacity: this.tray.capacity,
      window: this.queue.window,
      items: this.pile.items().map((i) => i.toData()),
      baskets: this.queue.baskets.map((b) => [...b.wants]),
    };
  }

  get overflows(): number {
    return this.overflowCount;
  }

  get stars(): number {
    return Math.max(1, 3 - this.overflowCount);
  }

  get isComplete(): boolean {
    return this.queue.isDone;
  }

  tap(itemId: number): TapEvent[] {
    if (this.isComplete || !this.pile.has(itemId)) return [];
    const blockers = this.pile.blockersOf(itemId);
    if (blockers.length > 0) return [{ type: 'blocked', itemId, blockers: blockers.map((b) => b.id) }];

    const item = this.pile.remove(itemId);
    const events: TapEvent[] = [];
    const placed = this.queue.accept(item.kind);
    if (placed) {
      events.push({ type: 'toBasket', itemId, basketId: placed.basket.id, slot: placed.slot });
      if (placed.closed) {
        events.push({ type: 'basketClosed', basketId: placed.basket.id });
        this.flushTray(events);
      }
    } else {
      if (this.tray.isFull) {
        const oldest = this.tray.shiftOldest()!;
        const back = this.parked.get(oldest.itemId)!;
        this.parked.delete(oldest.itemId);
        this.pile.restoreOnTop(back);
        this.overflowCount++;
        events.push({ type: 'overflow', itemId: oldest.itemId });
      }
      this.tray.add(itemId, item.kind);
      this.parked.set(itemId, item);
      events.push({ type: 'toTray', itemId });
    }
    if (this.isComplete) events.push({ type: 'complete', stars: this.stars });
    return events;
  }

  /** Free items that a basket on screen wants right now. */
  usefulNow(): Item[] {
    return this.pile.freeItems().filter((it) => this.queue.wants(it.kind));
  }

  private flushTray(events: TapEvent[]): void {
    let moved = true;
    while (moved) {
      moved = false;
      for (const entry of this.tray.contents()) {
        const placed = this.queue.accept(entry.kind);
        if (!placed) continue;
        this.tray.remove(entry.itemId);
        this.parked.delete(entry.itemId);
        events.push({ type: 'trayToBasket', itemId: entry.itemId, basketId: placed.basket.id, slot: placed.slot });
        if (placed.closed) events.push({ type: 'basketClosed', basketId: placed.basket.id });
        moved = true;
        break;
      }
    }
  }

  clone(): Level {
    const copy = new Level(this.pile.clone(), this.queue.clone(), this.tray.clone());
    copy.overflowCount = this.overflowCount;
    for (const [id, it] of this.parked) copy.parked.set(id, it.clone());
    return copy;
  }
}
