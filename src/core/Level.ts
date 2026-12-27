import { Item, ItemData } from './Item';
import { LayeredPile, SeenPile } from './Pile';
import { CoverTable } from './Cover';
import { needsOf, openPlaces, match } from './TwoBaskets';
import { Basket, CATEGORY } from './Basket';
import { BasketQueue, type Accepted } from './BasketQueue';
import { Tray, TrayEntry } from './Tray';

/** Where the rest of a split stack went: so many in this basket, from this slot. */
export interface Spread {
  basketId: number;
  slot: number;
  count: number;
}

/** A move's count and spread: how many went in the basket it landed in, and where the rest of a split stack went. */
function landing(a: Accepted, count: number): { count?: number; spread?: Spread[] } {
  const here = a.count ?? count;
  return {
    ...(here > 1 || a.spread?.length ? { count: here } : {}),
    ...(a.spread?.length ? { spread: a.spread.map((s) => ({ basketId: s.basket.id, slot: s.slot, count: s.count })) } : {}),
  };
}

export type TapEvent =
  | { type: 'blocked'; itemId: number; blockers: number[] }
  | { type: 'toBasket'; itemId: number; basketId: number; slot: number; count?: number; spread?: Spread[] }
  | { type: 'toTray'; itemId: number }
  | { type: 'trayToBasket'; itemId: number; basketId: number; slot: number; count?: number; spread?: Spread[] }
  | { type: 'basketClosed'; basketId: number }
  | { type: 'overflow'; itemId: number }
  | { type: 'complete'; stars: number }
  | { type: 'failed' }
  /** First tap on a dusty item: the dust comes off and it stays put. */
  | { type: 'dusted'; itemId: number }
  /** Baskets that swapped a place to keep the room finishable; `shown` when one of them is on the shelf. */
  | { type: 'reshaped'; basketIds: number[]; shown: boolean }
  /** A move the room's rule doesn't allow: fragile into the tray, tray into a box, a locked chest. */
  | { type: 'refused'; itemId: number; reason: 'fragile' | 'box' | 'locked' }
  /** A drawer or chest opened and its items are now in the pile. */
  | { type: 'opened'; container: string; itemIds: number[] }
  /** A part of a long stop is done: the shop opens before the next. `part` counts from 1. */
  | { type: 'partDone'; part: number };

/** A piece of furniture: drawn under the pile in its box (view pixels), never tapped. */
export interface FurnitureData {
  sprite: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Seen from above (the overhead art); a stand-in is drawn to match. */
  top?: boolean;
  /**
   * A bag or crate: how far down its art (0 to 1) its front starts, drawn again over the things inside
   * it, which are those drawn before `frontZ`.
   */
  front?: number;
  frontZ?: number;
  /**
   * The angled camera's pieces: drawn as layers in among the things by draw order, each over what's
   * behind it and under what's in front of it. Taps and covering treat a layer as solid.
   */
  layers?: FurnitureLayer[];
}

/** One layer of an angled piece: its art (the whole piece's box, so layers line up) or stand-in faces. */
export interface FurnitureLayer {
  /** Draw order among the things: drawn after every thing with a lower z. */
  z: number;
  sprite?: string;
  /** Stand-in faces in view px, until the art is in. */
  faces?: { poly: [number, number][]; fill: string }[];
  /** Under everything, like a rug: never drawn over a thing. */
  under?: boolean;
}

/** One step of a perfect run: tap an item, or open a drawer by its id. */
export type Step = number | string;

/** A Study drawer or the Attic chest, drawn where its hidden items lie. */
export interface ContainerData {
  id: string;
  kind: 'drawer' | 'chest';
  x: number;
  y: number;
  open: boolean;
}

/** Where the player sends an item: a basket on screen, or the tray. */
export type Destination = { basket: number } | 'tray';

/** The tray overflowing this many times loses the level. */
export const MAX_OVERFLOWS = 3;

/** A room one screen wide, in view pixels. */
export const ROOM_W = 360;

/** How tall the room's part of the screen is, between the baskets and the tray, in view pixels. */
export const VIEW_H = 430;

/** Everything needed to rebuild a level's starting position. */
export interface LevelLayout {
  trayCapacity: number;
  window: number;
  items: ItemData[];
  baskets: string[][];
  /** Indexes of baskets that are Garage boxes. */
  boxes?: number[];
  containers?: ContainerData[];
  /** Kind -> category, for slots written `cat:<category>` (Living room). */
  categories?: Record<string, string>;
  /** Kind -> a second category it fits too (new runs from 0.42); the room is kept finishable whichever is used. */
  also?: Record<string, string>;
  furniture?: FurnitureData[];
  /** How wide the room is in view pixels, when it's wider than the screen and scrolls. */
  width?: number;
  /** The room's own backdrop and where its top-left sits in room px (the angled camera's, with its bleed). */
  backdrop?: Backdrop;
  /** How far the room runs on below the tray, in view px: the player drags it up to reach what's there. */
  below?: number;
  /** A room bigger than the screen where finding things is the game: the view moves freely and baskets' things are spread out. */
  search?: boolean;
  /** A long stop's breaks: after this many baskets are full, a part is done and the shop opens. */
  parts?: number[];
  /** 'eye': covered is what the eye sees (`SeenPile`, new runs from 0.38); otherwise what's heaped on it. */
  cover?: 'eye';
}

export interface Backdrop {
  sprite: string;
  x: number;
  y: number;
  /** Drawn this much larger than its art: a room shown zoomed in. */
  scale?: number;
  /** Its bottom this many art px runs on below it, again and again: a floor whose boards line up with themselves after that far. */
  floor?: number;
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
  boxes?: number[];
  containers?: ContainerData[];
  categories?: Record<string, string>;
  also?: Record<string, string>;
  furniture?: FurnitureData[];
  width?: number;
  backdrop?: Backdrop;
  below?: number;
  search?: boolean;
  parts?: number[];
  cover?: 'eye';
  /** How many of the long stop's parts are done. */
  partsDone?: number;
  /** Spills since the long stop's last break. */
  partSpills?: number;
  /** Spills in each of the long stop's finished parts. */
  partLog?: number[];
  /** What went into each basket slot, when a level has category slots. */
  got?: (string | null)[][];
}

type Extras = Pick<LevelLayout, 'boxes' | 'containers' | 'categories' | 'also' | 'furniture' | 'width' | 'backdrop' | 'below' | 'search' | 'parts' | 'cover'>;

export class Level {
  private overflowCount = 0;
  /** Set when a Second chance saved the level; a saved level earns no stars. */
  private wasRescued = false;
  /** Items sitting in the tray, kept so an overflow can put them back. */
  private readonly parked = new Map<number, Item>();
  /** Drawers and the chest, by id. */
  readonly containers = new Map<string, ContainerData>();
  /** The area's furniture; the rules never look at it. */
  furniture: FurnitureData[] = [];
  /** How wide the room is in view pixels: the screen's 360, or more for a room that scrolls. Drawn only. */
  width = ROOM_W;
  /** The room's own backdrop, when it has one; otherwise the area's. Drawn only. */
  backdrop?: Backdrop;
  /** How far the room runs on below the tray, in view px. Drawn and dragged only. */
  below = 0;

  constructor(
    readonly pile: LayeredPile,
    readonly queue: BasketQueue,
    readonly tray: Tray,
    containers: ContainerData[] = [],
  ) {
    for (const c of containers) this.containers.set(c.id, { ...c });
  }

  /** A pile by the eye's rule, measured against the room's furniture. */
  static seen(items: Item[], furniture?: readonly FurnitureData[]): SeenPile {
    return new SeenPile(items, CoverTable.build(items, furniture ?? []));
  }

  static fromSpec(spec: LevelLayout): Level {
    const boxes = new Set(spec.boxes ?? []);
    return new Level(
      spec.cover === 'eye' ? Level.seen(spec.items.map(Item.from), spec.furniture) : new LayeredPile(spec.items.map(Item.from)),
      new BasketQueue(spec.baskets.map((w, i) => new Basket(i, w, undefined, boxes.has(i), spec.categories, undefined, spec.also)), spec.window),
      new Tray(spec.trayCapacity),
      spec.containers,
    ).withFurniture(spec.furniture, spec.width, spec.backdrop, spec.below, spec.search).withParts(spec.parts);
  }

  private withParts(parts?: number[], done = 0): Level {
    if (parts?.length) {
      this.parts = [...parts];
      this.partsDone = Math.min(done, parts.length);
    }
    return this;
  }

  private withFurniture(furniture: FurnitureData[] | undefined, width?: number, backdrop?: Backdrop, below?: number, search?: boolean): Level {
    if (below && below > 0) this.below = below;
    if (search) this.search = true;
    this.furniture = (furniture ?? []).map((f) => ({ ...f }));
    if (backdrop) this.backdrop = { ...backdrop };
    this.width = width && width > ROOM_W ? width : ROOM_W;
    return this;
  }

  private boxIds(): number[] {
    return this.queue.baskets.filter((b) => b.box).map((b) => b.id);
  }

  private containerList(): ContainerData[] {
    return [...this.containers.values()].map((c) => ({ ...c }));
  }

  /** Adds the room-rule fields to a layout or state only when the level has them. */
  private extras(): Extras {
    const out: Extras = {};
    if (this.search) out.search = true;
    if (this.pile instanceof SeenPile) out.cover = 'eye';
    if (this.parts.length) out.parts = [...this.parts];
    if (this.backdrop) out.backdrop = { ...this.backdrop };
    if (this.below > 0) out.below = this.below;
    if (this.furniture.length) out.furniture = this.furniture.map((f) => ({ ...f }));
    if (this.width > ROOM_W) out.width = this.width;
    const boxes = this.boxIds();
    if (boxes.length) out.boxes = boxes;
    if (this.containers.size) out.containers = this.containerList();
    const cats = this.queue.baskets[0]?.categories ?? {};
    if (Object.keys(cats).length) out.categories = { ...cats };
    const also = this.queue.baskets[0]?.also ?? {};
    if (Object.keys(also).length) out.also = { ...also };
    return out;
  }

  /** Snapshot of the starting layout; only meaningful before the first tap. */
  toSpec(): LevelLayout {
    return {
      trayCapacity: this.tray.capacity,
      window: this.queue.window,
      items: this.pile.items().map((i) => i.toData()),
      baskets: this.queue.baskets.map((b) => [...b.wants]),
      ...this.extras(),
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
      ...this.extras(),
      ...(this.partsDone ? { partsDone: this.partsDone } : {}),
      ...(this.partSpills && this.parts.length ? { partSpills: this.partSpills } : {}),
      ...(this.partLog.length ? { partLog: [...this.partLog] } : {}),
      ...(this.queue.baskets.some((b) => b.wants.some((w) => w.startsWith(CATEGORY))) ? { got: this.queue.baskets.map((b) => [...b.got]) } : {}),
    };
  }

  static fromState(s: LevelState): Level {
    const pile = s.pile.map(Item.from);
    const parked = s.parked.map(Item.from);
    // Overlaps are worked out with the tray's items too, since a spill puts them back.
    const neighbors = LayeredPile.buildNeighbors([...pile, ...parked]);
    const boxes = new Set(s.boxes ?? []);
    const level = new Level(
      s.cover === 'eye' ? new SeenPile(pile, CoverTable.build([...pile, ...parked], s.furniture), neighbors) : new LayeredPile(pile, neighbors),
      new BasketQueue(s.baskets.map((b, i) => new Basket(i, b.wants, b.filled, boxes.has(i), s.categories, s.got?.[i], s.also)), s.window),
      new Tray(s.trayCapacity, s.tray.map((e) => ({ ...e }))),
      s.containers,
    ).withFurniture(s.furniture, s.width, s.backdrop, s.below, s.search).withParts(s.parts, s.partsDone ?? 0);
    for (const it of parked) level.parked.set(it.id, it);
    level.overflowCount = s.overflows;
    level.wasRescued = s.rescued;
    level.partSpills = s.partSpills ?? (level.parts.length && !level.partsDone ? s.overflows : 0);
    level.partLog = Array.isArray(s.partLog) ? s.partLog.filter((n) => typeof n === 'number') : [];
    return level;
  }

  /** A room bigger than the screen where finding things is the game. Drawn, dragged and graded only. */
  search = false;
  /** A long stop's breaks, by baskets full, and how many have passed. */
  parts: number[] = [];
  partsDone = 0;
  /** Spills since the last break of a long stop: each part can take two, and a third ends the stop. */
  partSpills = 0;
  /** Spills in each finished part of a long stop. */
  partLog: number[] = [];

  /** After a basket closes: a long stop's part is done once enough baskets are full. */
  private partCheck(events: TapEvent[]): void {
    if (this.partsDone >= this.parts.length || this.isComplete) return;
    const full = this.queue.baskets.filter((b) => b.isFull).length;
    if (full >= this.parts[this.partsDone]!) {
      events.push({ type: 'partDone', part: ++this.partsDone });
      this.partLog.push(this.partSpills);
      this.partSpills = 0;
    }
  }

  /** About how much of the room one screen shows: all of a room that doesn't scroll. */
  get viewShare(): number {
    const across = Math.min(1, ROOM_W / Math.max(ROOM_W, this.width));
    const down = VIEW_H / (VIEW_H + (this.below ?? 0));
    return across * down;
  }

  get rescued(): boolean {
    return this.wasRescued;
  }

  /**
   * Second chance: after the last spill, everything in the tray goes back on the pile and
   * play goes on one spill from losing, for no stars. `fresh` (a spare life in a long stop)
   * forgives the part's spills too, so the part starts over.
   */
  rescue(fresh = false): number[] {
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
    // A long stop keeps its count of spills (a saved stop earns no stars anyway); only this part's start over.
    if (!this.parts.length) this.overflowCount = MAX_OVERFLOWS - 1;
    this.partSpills = fresh && this.parts.length ? 0 : MAX_OVERFLOWS - 1;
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

  /** Spills that count toward losing: in a long stop, only those since its last break. Stars count them all. */
  private get losing(): number {
    return this.parts.length ? this.partSpills : this.overflowCount;
  }

  get isFailed(): boolean {
    return this.losing >= MAX_OVERFLOWS;
  }

  /** Spills left before the stop (or, in a long stop, this part of it) is lost. */
  get spillsLeft(): number {
    return Math.max(0, MAX_OVERFLOWS - this.losing);
  }

  get isOver(): boolean {
    return this.isComplete || this.isFailed;
  }

  private kindOf(itemId: number): string | undefined {
    return this.pile.get(itemId)?.kind ?? this.parked.get(itemId)?.kind;
  }

  /** How many of its kind a thing holds: more than one for a bundle. */
  countOf(itemId: number): number {
    return (this.pile.get(itemId) ?? this.parked.get(itemId))?.count ?? 1;
  }

  /** Ids of baskets on screen that have room for this item, left to right. Boxes don't take tray items. */
  destinations(itemId: number): number[] {
    const kind = this.kindOf(itemId);
    if (kind === undefined) return [];
    const inTray = this.parked.has(itemId);
    const count = this.countOf(itemId);
    // A stack that fits no basket whole splits: it can start in any basket with room for one.
    const split = this.queue.splits(kind, count, inTray);
    return this.queue
      .visible()
      .filter((b) => (split ? b.room(kind) > 0 : b.fits(kind, count)) && !(inTray && b.box))
      .map((b) => b.id);
  }

  /** A perfect-run step: tap an item, or open a drawer. */
  step(s: Step): TapEvent[] {
    return typeof s === 'number' ? this.tap(s) : this.open(s);
  }

  /** Opens a closed drawer; the chest only opens when its key is put away. */
  open(id: string): TapEvent[] {
    const c = this.containers.get(id);
    if (!c || c.open || this.isOver) return [];
    if (c.kind === 'chest') return [{ type: 'refused', itemId: -1, reason: 'locked' }];
    return [this.release(c)];
  }

  private release(c: ContainerData): TapEvent {
    c.open = true;
    const itemIds: number[] = [];
    for (const it of this.pile.items()) {
      if (it.hidden !== c.id) continue;
      delete it.hidden;
      itemIds.push(it.id);
    }
    this.pile.changed();
    return { type: 'opened', container: c.id, itemIds };
  }

  /** After an item lands in a basket: a key opens its chest. */
  private landed(item: Item | undefined, events: TapEvent[]): void {
    const c = item?.opens ? this.containers.get(item.opens) : undefined;
    if (c && !c.open) events.push(this.release(c));
  }

  /** One-tap play: the first basket with room, otherwise the tray. Pile items only. */
  tap(itemId: number): TapEvent[] {
    if (!this.pile.has(itemId)) return [];
    const dests = this.destinations(itemId);
    const first = dests.length > 1 && this.hasAlso ? this.bestOf(itemId, dests) : dests[0];
    return this.place(itemId, first === undefined ? 'tray' : { basket: first });
  }

  /** Whether some things here fit two baskets (new runs from 0.42). */
  get hasAlso(): boolean {
    const b = this.queue.baskets[0];
    return !!b && Object.keys(b.also).length > 0;
  }

  /** Kinds of everything still to put away, in the room and the tray. */
  leftKinds(): string[] {
    return [...this.pile.items().map((it) => it.kind), ...this.tray.contents().map((e) => e.kind)];
  }

  /**
   * Where a tap sends a thing with two baskets on show: one that leaves the room finishable as it is,
   * then the one nearer full, then the left one.
   */
  bestOf(itemId: number, dests: readonly number[]): number {
    const left = (id: number) => this.queue.baskets.find((b) => b.id === id)!.filled.filter((f) => !f).length;
    const keeps = (id: number) => !this.clone().place(itemId, { basket: id }).some((e) => e.type === 'reshaped');
    return [...dests].sort((a, b) => Number(keeps(b)) - Number(keeps(a)) || left(a) - left(b) || dests.indexOf(a) - dests.indexOf(b))[0]!;
  }

  /**
   * After a thing that fits two baskets went in the one the room wasn't planned with: one open place moves
   * from a category nothing left can fill (off its last basket) to one that's short (onto its next), in baskets still to come where it can.
   */
  private keepFinishable(events: TapEvent[]): void {
    if (!this.hasAlso) return;
    for (let guard = 0; guard < 8; guard++) {
      const needs = needsOf(this);
      const total = needs.reduce((a, d) => a + d.n, 0);
      const places = openPlaces(this.queue.baskets);
      const m = match(needs, places);
      if (m.placed >= total) return;
      const spare = m.spare[0];
      const short = m.short.find((c) => this.queue.open().some((b) => b.category === c)) ?? m.short[0];
      if (spare === undefined || short === undefined) return;
      events.push(this.movePlace(spare, short));
    }
  }

  private movePlace(from: string, to: string): TapEvent {
    const q = this.queue;
    const shown = new Set(q.visible().map((b) => b.id));
    const open = q.open();
    const last = <T>(xs: T[]): T | undefined => xs[xs.length - 1];
    const fromB = last(open.filter((b) => b.category === from && !shown.has(b.id))) ?? last(open.filter((b) => b.category === from))!;
    const put = (b: Basket) => {
      const i = q.baskets.findIndex((x) => x.id === b.id);
      (q.baskets as Basket[])[i] = b;
    };
    const ids = [fromB.id];
    if (fromB.wants.length === 1) {
      // Its only place, still empty: the basket turns to the category that's left.
      put(fromB.reshaped([`${CATEGORY}${to}`], [false], [null]));
    } else {
      const k = fromB.wants.findIndex((_, i) => !fromB.filled[i]);
      put(fromB.reshaped(fromB.wants.filter((_, i) => i !== k), fromB.filled.filter((_, i) => i !== k), fromB.got.filter((_, i) => i !== k)));
      // The extra place goes where it's soonest wanted: the next basket of that category to come, so the thing it's for doesn't wait.
      const toB = open.find((b) => b.category === to && !shown.has(b.id)) ?? open.find((b) => b.category === to);
      if (toB) {
        put(toB.reshaped([...toB.wants, `${CATEGORY}${to}`], [...toB.filled, false], [...toB.got, null]));
        ids.push(toB.id);
      } else {
        const b = new Basket(q.baskets.length, [`${CATEGORY}${to}`], undefined, false, fromB.categories, undefined, fromB.also);
        (q.baskets as Basket[]).push(b);
        ids.push(b.id);
      }
    }
    return { type: 'reshaped', basketIds: ids, shown: ids.some((id) => shown.has(id)) };
  }

  /** Moves a pile item to a basket or the tray, or a tray item to a basket. */
  place(itemId: number, dest: Destination): TapEvent[] {
    if (this.isOver) return [];
    const inTray = this.parked.has(itemId);
    if (!inTray && !this.pile.has(itemId)) return [];
    if (!inTray) {
      const it = this.pile.get(itemId)!;
      if (it.hidden) return [];
      const blockers = this.pile.blockersOf(itemId);
      if (blockers.length > 0) return [{ type: 'blocked', itemId, blockers: blockers.map((b) => b.id) }];
      if (it.dusty) {
        delete it.dusty;
        return [{ type: 'dusted', itemId }];
      }
      if (dest === 'tray' && it.fragile) return [{ type: 'refused', itemId, reason: 'fragile' }];
    }
    if (dest === 'tray') return inTray ? [] : this.park(itemId);

    const kind = this.kindOf(itemId)!;
    const basket = this.queue.visible().find((b) => b.id === dest.basket);
    const count = this.countOf(itemId);
    const split = !!basket && this.queue.splits(kind, count, inTray) && basket.room(kind) > 0;
    if (!basket || (!split && !basket.fits(kind, count))) return [];
    if (inTray && basket.box) return [{ type: 'refused', itemId, reason: 'box' }];
    let item: Item | undefined;
    if (inTray) {
      this.tray.remove(itemId);
      item = this.parked.get(itemId);
      this.parked.delete(itemId);
    } else item = this.pile.remove(itemId);
    const into = split ? this.queue.spread(kind, count, basket, inTray) : { basket, slot: basket.fill(kind, count), closed: basket.isFull, ...(basket.units(count) !== count ? { count: 1 } : {}) };
    const events: TapEvent[] = [{ type: inTray ? 'trayToBasket' : 'toBasket', itemId, basketId: basket.id, slot: into.slot, ...landing(into, count) }];
    this.landed(item, events);
    const closed: { basket: Basket }[] = [into, ...(into.spread ?? [])].filter((a) => a.basket.isFull);
    const before = this.hasAlso ? new Set(this.queue.baskets.filter((b) => b.isFull).map((b) => b.id)) : null;
    this.keepFinishable(events);
    // A place moved off a basket on show can leave it full.
    if (before) for (const b of this.queue.baskets) if (b.isFull && !before.has(b.id)) closed.push({ basket: b });
    for (const a of closed) events.push({ type: 'basketClosed', basketId: a.basket.id });
    if (closed.length) {
      this.flushTray(events);
      this.partCheck(events);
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
      this.partSpills++;
      events.push({ type: 'overflow', itemId: oldest.itemId });
    }
    this.tray.add(itemId, item.kind, item.count ?? 1);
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
        const placed = this.queue.accept(entry.kind, true, entry.count ?? 1);
        if (!placed) continue;
        this.tray.remove(entry.itemId);
        const item = this.parked.get(entry.itemId);
        this.parked.delete(entry.itemId);
        events.push({ type: 'trayToBasket', itemId: entry.itemId, basketId: placed.basket.id, slot: placed.slot, ...landing(placed, entry.count ?? 1) });
        this.landed(item, events);
        const before = this.hasAlso ? new Set(this.queue.baskets.filter((b) => b.isFull).map((b) => b.id)) : null;
        this.keepFinishable(events);
        for (const a of [placed, ...(placed.spread ?? [])]) if (a.closed) events.push({ type: 'basketClosed', basketId: a.basket.id });
        if (before) for (const b of this.queue.baskets) if (b.isFull && !before.has(b.id)) events.push({ type: 'basketClosed', basketId: b.id });
        moved = true;
        break;
      }
    }
  }

  clone(): Level {
    const copy = new Level(this.pile.clone(), this.queue.clone(), this.tray.clone(), this.containerList()).withFurniture(this.furniture, this.width, this.backdrop, this.below, this.search).withParts(this.parts, this.partsDone);
    copy.overflowCount = this.overflowCount;
    copy.wasRescued = this.wasRescued;
    copy.partSpills = this.partSpills;
    copy.partLog = [...this.partLog];
    for (const [id, it] of this.parked) copy.parked.set(id, it.clone());
    return copy;
  }
}
