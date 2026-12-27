import { Destination, Level } from '../core/Level';
import { CATEGORY } from '../core/Basket';
import { Rng } from './Rng';
import { CATALOG } from '../data/catalog';
import { kitchenCategoryOf } from '../data/categories';

/**
 * A casual player. When a basket's item is in plain sight she usually takes it, missing it more
 * often in a big mess. Otherwise she digs: she lifts things off items she can see a basket wants,
 * or grabs something a basket will want soon, and avoids filling a nearly full tray. When two
 * baskets want an item she often picks the one closest to full, and otherwise either.
 */
export class PlayerModel {
  constructor(
    readonly temperature = 0.7,
    readonly baseMiss = 0.02,
    readonly missPerFreeItem = 0.004,
    readonly closestFirst = 0.5,
    /** How often a lookalike fools her: she takes it for its twin. The grader uses 0, so lookalikes add to a stop's difficulty. */
    readonly fooled = 0,
  ) {}

  /** Lookalikes she has seen in the tray, by stop: she isn't fooled by one twice, even after a spill puts it back. */
  private readonly seen = new WeakMap<Level, Set<number>>();

  /** Whether this lookalike fools her, fixed by its id, until it lands in the tray and she sees what it is. */
  fooledBy(itemId: number, level?: Level): boolean {
    if (this.fooled <= 0 || level?.tray && this.seen.get(level)?.has(itemId)) return false;
    let a = (itemId * 2654435761 + 97) >>> 0;
    a = Math.imul(a ^ (a >>> 15), 1 | a);
    return ((a ^ (a >>> 14)) >>> 0) / 4294967296 < this.fooled;
  }

  move(level: Level, rng: Rng): { itemId: number; dest: Destination } {
    const itemId = this.choose(level, rng);
    const options = level.destinations(itemId);
    if (options.length === 0) return { itemId, dest: 'tray' };
    // A thing that fits two baskets on show: a player taps it again, and the tap picks (`Level.bestOf`).
    if (options.length > 1 && level.hasAlso && level.pile.has(itemId)) return { itemId, dest: { basket: level.bestOf(itemId, options) } };
    if (options.length === 1 || !rng.chance(this.closestFirst)) return { itemId, dest: { basket: rng.pick(options) } };
    const open = (id: number) => level.queue.baskets[id]!.openKinds().length;
    return { itemId, dest: { basket: options.reduce((a, b) => (open(b) < open(a) ? b : a)) } };
  }

  choose(level: Level, rng: Rng): number {
    const free = level.pile.freeItems();
    // What the baskets on show have room for, worked out once a move.
    // Category slots (the Living room's) take kinds by their category, so those levels ask the baskets each time.
    const shown = level.queue.visible();
    const room = new Map<string, number>();
    // Room across the baskets on show: a stack that fits none whole splits across them.
    for (const b of shown) for (const k of new Set(b.openKinds())) room.set(k, (room.get(k) ?? 0) + b.room(k));
    const plain = ![...room.keys()].some((k) => k.startsWith(CATEGORY));
    // Sorting baskets (one category each, never two alike on show): a thing is wanted when its category's basket is up.
    const sorting = !plain && shown.every((b) => b.category !== undefined);
    const cats = shown[0]?.categories ?? {};
    const wants = plain
      ? (kind: string, count = 1) => (room.get(kind) ?? 0) >= count
      : sorting
        ? (kind: string) => (room.get(`${CATEGORY}${cats[kind]}`) ?? 0) > 0
        : (kind: string, count = 1) => level.queue.wants(kind, count);
    // A lookalike that fools her looks wanted while its twin's basket is up.
    if (this.fooled > 0) {
      const seen = this.seen.get(level) ?? this.seen.set(level, new Set()).get(level)!;
      for (const e of level.tray.contents()) seen.add(e.itemId);
    }
    const looksWanted = (it: { id: number; kind: string }) => {
      const twin = this.fooled > 0 && CATALOG.has(it.kind) ? CATALOG.get(it.kind).imitates : undefined;
      return !!twin && this.fooledBy(it.id, level) && (room.get(`${CATEGORY}${cats[twin] ?? kitchenCategoryOf(twin)}`) ?? 0) > 0;
    };
    const useful = free.filter((it) => wants(it.kind, it.count ?? 1) || (sorting && looksWanted(it)));
    // She overlooks things in the mess she can see: in a room for searching, only the share of it on screen.
    const miss = Math.min(0.25, this.baseMiss + this.missPerFreeItem * free.length * (level.search ? level.viewShare : 1));
    if (useful.length > 0 && !rng.chance(miss)) return rng.pick(useful).id;

    const digCands = useful.length === free.length ? free : free.filter((it) => !wants(it.kind, it.count ?? 1));
    const onTopOfWanted = new Set<number>();
    for (const under of level.pile.items()) {
      if (wants(under.kind, under.count ?? 1)) for (const b of level.pile.blockersOf(under.id)) onTopOfWanted.add(b.id);
    }
    const weights = digCands.map((it) => Math.exp(this.digScore(level, it.kind, onTopOfWanted.has(it.id)) / this.temperature));
    let roll = rng.next() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < digCands.length; i++) {
      roll -= weights[i]!;
      if (roll <= 0) return digCands[i]!.id;
    }
    return digCands[digCands.length - 1]!.id;
  }

  private digScore(level: Level, kind: string, uncoversWanted: boolean): number {
    const q = level.queue;
    if (q.wants(kind)) return 4;
    const trayTight = level.tray.size >= level.tray.capacity - 1;
    const soon = q.upcoming(2).some((b) => b.slotFor(kind) >= 0);
    return (uncoversWanted ? 2 : 0) + (soon ? 1 : 0) - (trayTight ? 2 : 0);
  }
}
