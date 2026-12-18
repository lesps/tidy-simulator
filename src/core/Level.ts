import { Item, ItemData } from './Item';
import { LayeredPile } from './Pile';
import { Basket } from './Basket';
import { BasketQueue } from './BasketQueue';
import { Tray, TrayEntry } from './Tray';

export type TapEvent =
  | { type: 'blocked'; itemId: number; blockers: number[] }
  | { type: 'toBasket'; itemId: number; basketId: number; slot: number }
  | { type: 'toTray'; itemId: number }
  | { type: 'trayToBasket'; itemId: number; basketId: number; slot: number }
  | { type: 'basketClosed'; basketId: number }
  | { type: 'overflow'; itemId: number }
  | { type: 'complete'; stars: number }
  | { type: 'failed' };

/** Where the player sends an item: a basket on screen, or the tray. */
export type Destination = { basket: number } | 'tray';

/** The tray overflowing this many times loses the level. */
export const MAX_OVERFLOWS = 3;

/** Everything needed to rebuild a level's starting position. */
export interface LevelLayout {
  trayCapacity: number;
  window: number;
  items: ItemData[];
  baskets: string[][];
}

/** A level part-way through, as plain data, so it can be saved and picked up again later. */
export interface LevelState {
  trayCapacity: number;
  window: number;
  pile: ItemData[];
  parked: ItemData[];
  tray: TrayEntry[];
  baskets: { wants: string[]; filled: boolean[] }[];
  overflows: number;
  rescued: boolean;
}

export class Level {
  private overflowCount = 0;
  /** Set when a Second chance saved the level; a saved level earns no stars. */
  private wasRescued = false;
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

  /** The whole position as data; fromState gives back an equal level. */
  toState(): LevelState {
    return {
      trayCapacity: this.tray.capacity,
      window: this.queue.window,
      pile: this.pile.items().map((i) => i.toData()),
      parked: [...this.parked.values()].map((i) => i.toData()),
      tray: this.tray.contents().map((e) => ({ ...e })),
      baskets: this.queue.baskets.map((b) => ({ wants: [...b.wants], filled: [...b.filled] })),
      overflows: this.overflowCount,
      rescued: this.wasRescued,
    };
  }

  static fromState(s: LevelState): Level {
    const pile = s.pile.map(Item.from);
    const parked = s.parked.map(Item.from);
    // Overlaps are worked out with the tray's items too, since a spill puts them back.
    const neighbors = LayeredPile.buildNeighbors([...pile, ...parked]);
    const level = new Level(
      new LayeredPile(pile, neighbors),
      new BasketQueue(s.baskets.map((b, i) => new Basket(i, b.wants, b.filled)), s.window),
      new Tray(s.trayCapacity, s.tray.map((e) => ({ ...e }))),
    );
    for (const it of parked) level.parked.set(it.id, it);
    level.overflowCount = s.overflows;
    level.wasRescued = s.rescued;
    return level;
  }

  get rescued(): boolean {
    return this.wasRescued;
  }

  /**
   * Second chance: after the last spill, everything in the tray goes back on the pile and
   * play goes on one spill from losing, for no stars.
   */
  rescue(): number[] {
    if (!this.isFailed || this.isComplete) return [];
    const back: number[] = [];
    let entry = this.tray.shiftOldest();
    while (entry) {
      const item = this.parked.get(entry.itemId)!;
      this.parked.delete(entry.itemId);
      this.pile.restoreOnTop(item);
      back.push(entry.itemId);
      entry = this.tray.shiftOldest();
    }
    this.overflowCount = MAX_OVERFLOWS - 1;
    this.wasRescued = true;
    return back;
  }

  get overflows(): number {
    return this.overflowCount;
  }

  get stars(): number {
    return this.wasRescued ? 0 : Math.max(0, 3 - this.overflowCount);
  }

  get isComplete(): boolean {
    return this.queue.isDone;
  }

  get isFailed(): boolean {
    return this.overflowCount >= MAX_OVERFLOWS;
  }

  get isOver(): boolean {
    return this.isComplete || this.isFailed;
  }

  private kindOf(itemId: number): string | undefined {
    return this.pile.get(itemId)?.kind ?? this.parked.get(itemId)?.kind;
  }

  /** Ids of baskets on screen that have room for this item, left to right. */
  destinations(itemId: number): number[] {
    const kind = this.kindOf(itemId);
    if (kind === undefined) return [];
    return this.queue
      .visible()
      .filter((b) => b.slotFor(kind) >= 0)
      .map((b) => b.id);
  }

  /** One-tap play: the first basket with room, otherwise the tray. Pile items only. */
  tap(itemId: number): TapEvent[] {
    if (!this.pile.has(itemId)) return [];
    const [first] = this.destinations(itemId);
    return this.place(itemId, first === undefined ? 'tray' : { basket: first });
  }

  /** Moves a pile item to a basket or the tray, or a tray item to a basket. */
  place(itemId: number, dest: Destination): TapEvent[] {
    if (this.isOver) return [];
    const inTray = this.parked.has(itemId);
    if (!inTray && !this.pile.has(itemId)) return [];
    if (!inTray) {
      const blockers = this.pile.blockersOf(itemId);
      if (blockers.length > 0) return [{ type: 'blocked', itemId, blockers: blockers.map((b) => b.id) }];
    }
    if (dest === 'tray') return inTray ? [] : this.park(itemId);

    const kind = this.kindOf(itemId)!;
    const basket = this.queue.visible().find((b) => b.id === dest.basket);
    if (!basket || basket.slotFor(kind) < 0) return [];
    if (inTray) {
      this.tray.remove(itemId);
      this.parked.delete(itemId);
    } else this.pile.remove(itemId);
    const slot = basket.fill(kind);
    const events: TapEvent[] = [{ type: inTray ? 'trayToBasket' : 'toBasket', itemId, basketId: basket.id, slot }];
    if (basket.isFull) {
      events.push({ type: 'basketClosed', basketId: basket.id });
      this.flushTray(events);
    }
    if (this.isComplete) events.push({ type: 'complete', stars: this.stars });
    return events;
  }

  private park(itemId: number): TapEvent[] {
    const events: TapEvent[] = [];
    const item = this.pile.remove(itemId);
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
    if (this.isFailed) events.push({ type: 'failed' });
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
    copy.wasRescued = this.wasRescued;
    for (const [id, it] of this.parked) copy.parked.set(id, it.clone());
    return copy;
  }
}
