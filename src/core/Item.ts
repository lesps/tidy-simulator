import { picturesOverlap } from './Shapes';

/** For art that isn't in yet: the fraction of the summed radii two footprints must overlap before one blocks the other. */
export const OVERLAP = 0.8;

export interface ItemData {
  id: number;
  kind: string;
  x: number;
  y: number;
  z: number;
  r: number;
  /** Covered in dust: the first tap only wipes it (Craft room). */
  dusty?: boolean;
  /** Can't go in the tray (Bathroom). */
  fragile?: boolean;
  /** Drawn mirrored: the second half of a pair (Bedroom). */
  flip?: boolean;
  /** Id of the closed drawer or chest it is in; it can't be seen or tapped until that opens. */
  hidden?: string;
  /** Putting it in a basket opens this container: the Attic's key. */
  opens?: string;
  /** How far it leans as it rests on what's under it, in radians. Looks only. */
  tilt?: number;
  /** Where the surface under it (or under the stack it sits on) meets the floor of the view, in pile y: its shadow and depth. Looks only. */
  ground?: number;
  /** Which of the area's surfaces it rests on, by index. Looks only. */
  surface?: number;
  /** Lying flat at the angled camera: drawn this tall after its lean (the floor's 0.72). Covering and taps follow it. */
  squash?: number;
  /** A bundle, like a stack of plates: picked up as one thing, it fills this many slots of its kind at once. */
  count?: number;
  /** The sprite drawn for it, when it isn't its kind's own (a bundle's stack). */
  look?: string;
  /**
   * At the angled camera: how far back in the room it stands and half its own depth, in room px. A thing
   * covers only what its own depth reaches, so what it rests on or is heaped with, never a thing it merely
   * stands in front of: anything behind with a part showing can be picked.
   */
  rest?: [number, number];
}

export class Item implements ItemData {
  dusty?: boolean;
  fragile?: boolean;
  flip?: boolean;
  hidden?: string;
  opens?: string;
  tilt?: number;
  ground?: number;
  surface?: number;
  squash?: number;
  rest?: [number, number];
  count?: number;
  look?: string;

  constructor(
    readonly id: number,
    readonly kind: string,
    public x: number,
    public y: number,
    public z: number,
    readonly r: number,
  ) {}

  static from(d: ItemData): Item {
    const it = new Item(d.id, d.kind, d.x, d.y, d.z, d.r);
    if (d.dusty) it.dusty = true;
    if (d.fragile) it.fragile = true;
    if (d.flip) it.flip = true;
    if (d.hidden) it.hidden = d.hidden;
    if (d.opens) it.opens = d.opens;
    if (d.tilt) it.tilt = d.tilt;
    if (d.ground !== undefined) it.ground = d.ground;
    if (d.surface !== undefined) it.surface = d.surface;
    if (d.squash) it.squash = d.squash;
    if (d.rest) it.rest = d.rest;
    if (d.count && d.count > 1) it.count = d.count;
    if (d.look) it.look = d.look;
    return it;
  }

  /** Whether the two pictures overlap as drawn; a circle stands in for art that isn't in yet. */
  overlaps(other: Item): boolean {
    if (this.rest && other.rest && Math.abs(this.rest[0] - other.rest[0]) >= this.rest[1] + other.rest[1]) return false;
    const drawn = picturesOverlap(this, other);
    if (drawn !== null) return drawn;
    const reach = (this.r + other.r) * OVERLAP;
    return (this.x - other.x) ** 2 + (this.y - other.y) ** 2 < reach * reach;
  }

  covers(other: Item): boolean {
    return this !== other && this.z > other.z && this.overlaps(other);
  }

  clone(): Item {
    return Item.from(this.toData());
  }

  /** Plain data; room-rule fields only appear when set, so Kitchen levels stay as they were. */
  toData(): ItemData {
    const d: ItemData = { id: this.id, kind: this.kind, x: this.x, y: this.y, z: this.z, r: this.r };
    if (this.dusty) d.dusty = true;
    if (this.fragile) d.fragile = true;
    if (this.flip) d.flip = true;
    if (this.hidden) d.hidden = this.hidden;
    if (this.opens) d.opens = this.opens;
    if (this.tilt) d.tilt = this.tilt;
    if (this.ground !== undefined) d.ground = this.ground;
    if (this.surface !== undefined) d.surface = this.surface;
    if (this.squash) d.squash = this.squash;
    if (this.rest) d.rest = this.rest;
    if (this.count) d.count = this.count;
    if (this.look) d.look = this.look;
    return d;
  }
}
