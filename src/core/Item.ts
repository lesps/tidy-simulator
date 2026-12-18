/** Fraction of the summed radii two footprints must overlap before one blocks the other. */
export const OVERLAP = 0.8;

export interface ItemData {
  id: number;
  kind: string;
  x: number;
  y: number;
  z: number;
  r: number;
}

export class Item implements ItemData {
  constructor(
    readonly id: number,
    readonly kind: string,
    public x: number,
    public y: number,
    public z: number,
    readonly r: number,
  ) {}

  static from(d: ItemData): Item {
    return new Item(d.id, d.kind, d.x, d.y, d.z, d.r);
  }

  overlaps(other: Item): boolean {
    const reach = (this.r + other.r) * OVERLAP;
    return (this.x - other.x) ** 2 + (this.y - other.y) ** 2 < reach * reach;
  }

  covers(other: Item): boolean {
    return this !== other && this.z > other.z && this.overlaps(other);
  }

  clone(): Item {
    return new Item(this.id, this.kind, this.x, this.y, this.z, this.r);
  }

  toData(): ItemData {
    return { id: this.id, kind: this.kind, x: this.x, y: this.y, z: this.z, r: this.r };
  }
}
