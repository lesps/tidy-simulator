import { Item } from './Item';
import { CoverTable } from './Cover';

/** The cluttered heap. An item is free when no higher item overlaps it. */
export class LayeredPile {
  protected readonly byId = new Map<number, Item>();
  /** Items whose footprints overlap, by id. Positions never change, so this is built once and shared by clones. */
  protected readonly neighbors: Map<number, Item[]>;

  constructor(items: Iterable<Item>, neighbors?: Map<number, Item[]>) {
    for (const it of items) this.byId.set(it.id, it);
    this.neighbors = neighbors ?? LayeredPile.buildNeighbors([...this.byId.values()]);
  }

  static buildNeighbors(all: Item[]): Map<number, Item[]> {
    const map = new Map<number, Item[]>(all.map((i) => [i.id, []]));
    for (let a = 0; a < all.length; a++) {
      for (let b = a + 1; b < all.length; b++) {
        const ia = all[a]!;
        const ib = all[b]!;
        if (ia.overlaps(ib)) {
          map.get(ia.id)!.push(ib);
          map.get(ib.id)!.push(ia);
        }
      }
    }
    return map;
  }

  /** The items bottom to top, kept between changes: the players' models ask for it every move. */
  private sorted: Item[] | null = null;

  private inOrder(): Item[] {
    return (this.sorted ??= [...this.byId.values()].sort((a, b) => a.z - b.z));
  }

  items(): Item[] {
    return this.inOrder().slice();
  }

  get size(): number {
    return this.byId.size;
  }

  has(id: number): boolean {
    return this.byId.has(id);
  }

  get(id: number): Item | undefined {
    return this.byId.get(id);
  }

  get topZ(): number {
    let z = -1;
    for (const it of this.byId.values()) z = Math.max(z, it.z);
    return z;
  }

  blockersOf(id: number): Item[] {
    const target = this.byId.get(id);
    if (!target) return [];
    const out: Item[] = [];
    for (const n of this.neighbors.get(id) ?? []) {
      const live = this.byId.get(n.id);
      if (live && !live.hidden && live.z > target.z) out.push(live);
    }
    return out;
  }

  /** Free: in the pile, not shut away in a drawer or chest, and nothing on top of it. */
  isFree(id: number): boolean {
    const it = this.byId.get(id);
    return it !== undefined && !it.hidden && this.blockersOf(id).length === 0;
  }

  /** Tells the pile that something it can't see changed (a drawer opened and let its things out). */
  changed(): void {}

  /** True when this item lies over at least one other. */
  covering(id: number): boolean {
    const it = this.byId.get(id);
    if (!it) return false;
    return (this.neighbors.get(id) ?? []).some((n) => {
      const live = this.byId.get(n.id);
      return live !== undefined && it.z > live.z;
    });
  }

  freeItems(): Item[] {
    return this.inOrder().filter((it) => !it.hidden && this.blockersOf(it.id).length === 0);
  }

  /** Longest chain of blockers above the item; 0 when free. */
  depthOf(id: number, memo = new Map<number, number>()): number {
    const cached = memo.get(id);
    if (cached !== undefined) return cached;
    const blockers = this.blockersOf(id);
    const d = blockers.length === 0 ? 0 : 1 + Math.max(...blockers.map((b) => this.depthOf(b.id, memo)));
    memo.set(id, d);
    return d;
  }

  maxDepth(): number {
    const memo = new Map<number, number>();
    let d = 0;
    for (const id of this.byId.keys()) d = Math.max(d, this.depthOf(id, memo));
    return d;
  }

  remove(id: number): Item {
    const it = this.byId.get(id);
    if (!it) throw new Error(`item ${id} is not in the pile`);
    this.byId.delete(id);
    if (this.sorted) {
      const at = this.sorted.indexOf(it);
      if (at >= 0) this.sorted.splice(at, 1);
    }
    return it;
  }

  /** Puts an item back where it lay, above everything else. */
  restoreOnTop(item: Item): void {
    item.z = this.topZ + 1;
    this.byId.set(item.id, item);
    this.sorted?.push(item);
  }

  clone(): LayeredPile {
    return new LayeredPile(this.cloneItems(), this.cloneNeighbors());
  }

  protected cloneItems(): Item[] {
    return [...this.byId.values()].map((i) => i.clone());
  }

  /** Neighbor lists hold Item objects only for their ids; z is always read from the live item. */
  protected cloneNeighbors(): Map<number, Item[]> {
    return this.neighbors;
  }
}

/** A pile where nothing blocks anything; the generator uses it to plan a perfect run before placing items. */
export class FlatPile extends LayeredPile {
  override blockersOf(): Item[] {
    return [];
  }

  override clone(): FlatPile {
    return new FlatPile(this.cloneItems(), this.cloneNeighbors());
  }
}

/**
 * A pile by the eye's rule (new runs from 0.38, `LevelLayout.cover` 'eye'): a thing is covered when what
 * is drawn over it, on any surface, hides enough of its picture (`CoverTable`), and what is on it is what
 * hides it. Draw order is the pile's z, one total order, so covering never runs in a ring: whatever is
 * drawn last is always free.
 */
export class SeenPile extends LayeredPile {
  constructor(
    items: Iterable<Item>,
    readonly table: CoverTable = CoverTable.build([...items]),
    neighbors?: Map<number, Item[]>,
  ) {
    // Neighbours only serve things with no outline (art not in yet): skip the count when every thing has one.
    const all = [...items];
    super(all, neighbors ?? (all.every((it) => table.measured(it.id)) ? new Map(all.map((it) => [it.id, []])) : undefined));
  }

  /**
   * What's on each thing, by id, kept until something that hides it leaves or comes back: a playout asks
   * hundreds of times a move, and one move changes only what the moved thing hid.
   */
  private memo = new Map<number, Item[]>();

  override changed(): void {
    this.memo.clear();
  }

  override remove(id: number): Item {
    this.forget(id);
    return super.remove(id);
  }

  override restoreOnTop(item: Item): void {
    super.restoreOnTop(item);
    this.forget(item.id);
  }

  private forget(id: number): void {
    this.memo.delete(id);
    for (const t of this.table.hidesSome(id)) this.memo.delete(t);
  }

  override blockersOf(id: number): Item[] {
    // A thing with no outline goes by its neighbours, the old way, and isn't kept.
    if (!this.table.measured(id)) return super.blockersOf(id);
    let got = this.memo.get(id);
    if (!got) this.memo.set(id, (got = this.measureOn(id)));
    return got;
  }

  override isFree(id: number): boolean {
    const it = this.byId.get(id);
    return it !== undefined && !it.hidden && this.blockersOf(id).length === 0;
  }

  private measureOn(id: number): Item[] {
    const target = this.byId.get(id);
    if (!target) return [];
    if (!this.table.measured(id)) return super.blockersOf(id);
    const over = (by: number) => {
      const it = this.byId.get(by);
      return it !== undefined && !it.hidden && it.z > target.z;
    };
    return this.table.onIt(id, over).map((by) => this.byId.get(by)!);
  }

  override covering(id: number): boolean {
    const it = this.byId.get(id);
    if (!it) return false;
    if (!this.table.measured(id)) return super.covering(id);
    return this.table.hidesSome(id).some((t) => {
      const o = this.byId.get(t);
      return o !== undefined && o.z < it.z && this.blockersOf(t).includes(it);
    });
  }

  override clone(): SeenPile {
    const c = new SeenPile(this.cloneItems(), this.table, this.cloneNeighbors());
    // The same answers, pointing at the clone's own things.
    for (const [id, on] of this.memo) c.memo.set(id, on.map((it) => c.byId.get(it.id)!));
    return c;
  }
}
