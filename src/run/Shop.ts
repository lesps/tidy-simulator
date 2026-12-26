import { RARITY_WEIGHT, ToolDef } from '../data/tools';
import { Rng } from '../gen/Rng';

export interface Offer {
  toolId: string;
  price: number;
  sold: boolean;
  /** Its usual price, while an Heirloom makes it free. */
  free?: number;
  /** What was paid for it, so it can be given back for exactly that until the shop is left. */
  paid?: number;
}

/** What a tool costs at a given stop: prices creep up as the run goes on. */
export function priceOf(tool: ToolDef, stop: number, bump: number): number {
  return tool.basePrice + Math.floor(stop / 2) + bump;
}

/** Rerolling costs 2, then 4, then 6 at the same shop; free rerolls come first. */
export function rerollCost(rerolls: number, free: number): number {
  return rerolls < free ? 0 : 2 * (rerolls - free + 1);
}

/**
 * Picks the shop's offers: no tool the run already holds the most of, no repeats, rarer tools
 * less often, and at least one charge and one passive when both are available.
 */
export function makeOffers(pool: readonly ToolDef[], held: Readonly<Record<string, number>>, count: number, stop: number, bump: number, rng: Rng): Offer[] {
  const open = pool.filter((t) => (held[t.id] ?? 0) < t.max);
  const picked: ToolDef[] = [];
  const take = (from: ToolDef[]) => {
    const left = from.filter((t) => !picked.includes(t));
    if (left.length === 0) return;
    const total = left.reduce((s, t) => s + RARITY_WEIGHT[t.rarity], 0);
    let r = rng.next() * total;
    for (const t of left) {
      r -= RARITY_WEIGHT[t.rarity];
      if (r < 0) {
        picked.push(t);
        return;
      }
    }
    picked.push(left[left.length - 1]!);
  };
  if (count >= 2) {
    take(open.filter((t) => t.kind === 'charge'));
    take(open.filter((t) => t.kind === 'passive'));
  }
  while (picked.length < Math.min(count, open.length)) take(open);
  // Shuffle so the charge isn't always first.
  for (let i = picked.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [picked[i], picked[j]] = [picked[j]!, picked[i]!];
  }
  return picked.map((t) => ({ toolId: t.id, price: priceOf(t, stop, bump), sold: false }));
}
