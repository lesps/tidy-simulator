import { DecorData } from '../core/Level';
import { ItemCatalog } from '../core/ItemCatalog';
import { LevelSpec, PILE_HEIGHT } from './LevelGenerator';
import { Rng } from './Rng';

/**
 * Scenery clutter: things from the same room that no basket wants this time, scattered under the
 * pile so the room looks lived in. They are drawn only; the rules never see them, so a level
 * stays exactly as winnable as it was.
 */
export function addClutter(spec: LevelSpec, roomKinds: readonly string[], catalog: ItemCatalog, rng: Rng, share = 0.6): LevelSpec {
  const used = new Set(spec.items.map((it) => it.kind));
  const spare = roomKinds.filter((k) => !used.has(k) && catalog.has(k));
  if (spare.length === 0 || spec.items.length === 0) return spec;
  // Draw clutter at the same scale the generator chose for this pile.
  const scale = spec.items.reduce((s, it) => s + it.r / catalog.radiusOf(it.kind), 0) / spec.items.length;
  const count = Math.min(40, Math.round(spec.items.length * share));
  const decor: DecorData[] = [];
  for (let i = 0; i < count; i++) {
    const kind = spare[i % spare.length]!;
    const r = catalog.radiusOf(kind) * scale;
    // Mostly spread across the floor, a little thicker toward the middle of the heap.
    const x = r + (1 - 2 * r) * (rng.chance(0.5) ? rng.next() : (rng.next() + rng.next()) / 2);
    const y = r + (PILE_HEIGHT - 2 * r) * (rng.chance(0.5) ? rng.next() : (rng.next() + rng.next()) / 2);
    decor.push({ kind, x, y, r, flip: rng.chance(0.5) });
  }
  return { ...spec, decor: rng.shuffle(decor) };
}
