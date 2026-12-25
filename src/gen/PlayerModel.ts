import { Destination, Level } from '../core/Level';
import { Rng } from './Rng';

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
  ) {}

  move(level: Level, rng: Rng): { itemId: number; dest: Destination } {
    const itemId = this.choose(level, rng);
    const options = level.destinations(itemId);
    if (options.length === 0) return { itemId, dest: 'tray' };
    if (options.length === 1 || !rng.chance(this.closestFirst)) return { itemId, dest: { basket: rng.pick(options) } };
    const open = (id: number) => level.queue.baskets[id]!.openKinds().length;
    return { itemId, dest: { basket: options.reduce((a, b) => (open(b) < open(a) ? b : a)) } };
  }

  choose(level: Level, rng: Rng): number {
    const free = level.pile.freeItems();
    const useful = free.filter((it) => level.queue.wants(it.kind, it.count ?? 1));
    const miss = Math.min(0.25, this.baseMiss + this.missPerFreeItem * free.length);
    if (useful.length > 0 && !rng.chance(miss)) return rng.pick(useful).id;

    const digCands = useful.length === free.length ? free : free.filter((it) => !level.queue.wants(it.kind, it.count ?? 1));
    const onTopOfWanted = new Set<number>();
    for (const under of level.pile.items()) {
      if (level.queue.wants(under.kind, under.count ?? 1)) for (const b of level.pile.blockersOf(under.id)) onTopOfWanted.add(b.id);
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
