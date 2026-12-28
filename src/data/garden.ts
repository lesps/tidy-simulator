/**
 * The garden in front of the cottage: where keepsakes go once the upgrade tree is done. Every piece
 * planted adds a little to every score, and the lawn never fills.
 */

/** Everything that can be planted, in the order it turns up. Each is drawn in render/GardenArt.ts. */
export const GARDEN_KINDS = ['tulips', 'sunflower', 'roses', 'mushrooms', 'lantern', 'lavender', 'birdbath', 'pinwheel', 'bench', 'beehive', 'apple', 'veg', 'pumpkins', 'pond'] as const;
export type GardenKind = (typeof GARDEN_KINDS)[number];
/** How many sets of colours each comes in. */
export const TINTS = 3;

/** One piece as it can be picked: what it is, and in which colours. Saved as `tulips`, `tulips:1`. */
export interface Seed {
  readonly id: string;
  readonly kind: GardenKind;
  readonly tint: number;
}

/** All of them in the order they arrive: every kind first, then each again in new colours. */
export const SEEDS: readonly Seed[] = Array.from({ length: TINTS }, (_, tint) => GARDEN_KINDS.map((kind) => ({ id: tint ? `${kind}:${tint}` : kind, kind, tint }))).flat();
const byId = new Map(SEEDS.map((s) => [s.id, s]));
export const seedById = (id: string): Seed | undefined => byId.get(id);

export const GARDEN = {
  /** Kinds there are from the start, and how many pieces planted bring one more. */
  first: 6,
  every: 2,
  /** The first piece's price; each `every` pieces make the next cost one more. */
  price: 8,
  /** Patches in a row. */
  row: 4,
};

/** How many of SEEDS can be planted once `n` pieces are in. */
export const seedsOpen = (n: number): number => Math.min(SEEDS.length, GARDEN.first + Math.floor(n / GARDEN.every));
/** What the next piece costs once `n` are in. */
export const priceOf = (n: number): number => GARDEN.price + Math.floor(n / GARDEN.every);
/** Patches there are once `n` pieces are in: when a row is full, the path runs one row further. */
export const plotsFor = (n: number): number => GARDEN.row * (Math.floor(n / GARDEN.row) + 1);
