export type SizeClass = 'S' | 'M' | 'L' | 'XL' | 'XXL';

export interface ItemKind {
  id: string;
  name: string;
  size: SizeClass;
  /** Variety family: kinds that look alike and that baskets ask for by name. */
  group?: string;
  /** Broad kind of thing (something to read, something soft), for baskets that take any of them. */
  category?: string;
  /**
   * What a room's own rule would make of this kind once that rule is built: `pair_same` and
   * `pair_mirror` (Bedroom pairs), `fragile` (Bathroom), `key` (Attic). Play ignores them for now.
   */
  traits?: string[];
  /** A lookalike: drawn to pass for this kind (of another category) at a glance, with one giveaway. */
  imitates?: string;
}

/** Footprint radius as a fraction of the pile's width. */
/** Drawn 24, 32, 48, 64 and 80 px: statement pieces (XL, XXL) anchor a pile. */
const RADIUS: Record<SizeClass, number> = { S: 0.065, M: 0.085, L: 0.11, XL: 0.13, XXL: 0.15 };

export class ItemCatalog {
  private readonly kinds = new Map<string, ItemKind>();

  constructor(kinds: ItemKind[]) {
    for (const k of kinds) this.kinds.set(k.id, k);
  }

  get(id: string): ItemKind {
    const k = this.kinds.get(id);
    if (!k) throw new Error(`unknown item kind ${id}`);
    return k;
  }

  has(id: string): boolean {
    return this.kinds.has(id);
  }

  all(): ItemKind[] {
    return [...this.kinds.values()];
  }

  radiusOf(id: string): number {
    return RADIUS[this.get(id).size];
  }

  /** Other kinds in the same variety family, from the given pool. */
  siblings(id: string, pool: readonly string[]): string[] {
    const g = this.get(id).group;
    return g ? pool.filter((k) => k !== id && this.get(k).group === g) : [];
  }

  nameOf(id: string): string {
    return this.get(id).name;
  }
}
