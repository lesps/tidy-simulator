import { CATEGORY } from '../core/Basket';
import { ContainerData, Level, Step } from '../core/Level';
import { ItemData } from '../core/Item';
import { ItemCatalog } from '../core/ItemCatalog';
import { LevelSpec } from './LevelGenerator';
import { Rng } from './Rng';

/** Each room's twist on the core rules. The Kitchen has none. */
export type RoomRule = 'categories' | 'pairs' | 'drawers' | 'fragile' | 'dust' | 'chest' | 'boxes';

export interface RuledLevel {
  spec: LevelSpec;
  witness: Step[];
}

interface Landing {
  basket: number;
  slot: number;
  /** Arrived from the tray rather than straight from the pile. */
  fromTray: boolean;
  /** Ever sat in the tray. */
  parked: boolean;
  /** Position in the perfect run. */
  at: number;
}

/** Plays the perfect run and records where every item went, or null if it doesn't clear with 3 stars. */
export function replay(spec: LevelSpec, witness: Step[]): Map<number, Landing> | null {
  const lv = Level.fromSpec(spec);
  const out = new Map<number, Landing>();
  const parked = new Set<number>();
  witness.forEach((s, at) => {
    for (const e of lv.step(s)) {
      if (e.type === 'toTray') parked.add(e.itemId);
      if (e.type === 'toBasket' || e.type === 'trayToBasket') {
        out.set(e.itemId, { basket: e.basketId, slot: e.slot, fromTray: e.type === 'trayToBasket', parked: parked.has(e.itemId), at });
      }
    }
  });
  return lv.isComplete && lv.overflows === 0 ? out : null;
}

/**
 * Applies a room's twist to a generated level by rewriting the level around its perfect run, then
 * replays that run to prove it still clears with 3 stars. If it doesn't, the level is returned
 * as it was, so a twist can never make a level unsolvable.
 */
export function applyRule(
  rule: RoomRule | undefined,
  level: RuledLevel,
  catalog: ItemCatalog,
  /** All of the room's kinds; the twist draws pairs, the key or extra glass from these. */
  roomKinds: readonly string[],
  rng: Rng,
): RuledLevel {
  if (!rule) return level;
  const landings = replay(level.spec, level.witness);
  if (!landings) return level;
  const spec: LevelSpec = structuredClone(level.spec);
  let witness = [...level.witness];
  const items = new Map(spec.items.map((it) => [it.id, it]));
  const sizeOf = (kind: string) => catalog.get(kind).size;
  const order = (id: number) => landings.get(id)!.at;
  const has = (k: string, trait: string) => catalog.get(k).traits?.some((t) => t.startsWith(trait)) ?? false;

  switch (rule) {
    case 'categories': {
      // One or two categories ("something to read") where the level has at least two kinds:
      // every slot for those kinds takes any of them, so all the kinds stay interchangeable.
      const kindsOf = new Map<string, Set<string>>();
      for (const it of spec.items) {
        const cat = catalog.get(it.kind).category;
        if (cat) (kindsOf.get(cat) ?? kindsOf.set(cat, new Set()).get(cat)!).add(it.kind);
      }
      const cats = rng.shuffle([...kindsOf].filter(([, k]) => k.size >= 2).map(([c]) => c)).slice(0, rng.chance(0.5) ? 2 : 1);
      if (cats.length === 0) break;
      spec.categories = {};
      for (const c of cats) for (const k of kindsOf.get(c)!) spec.categories[k] = c;
      spec.baskets = spec.baskets.map((w) => w.map((k) => (spec.categories![k] ? `${CATEGORY}${spec.categories![k]}` : k)));
      break;
    }
    case 'dust': {
      // About a third of the pile starts dusty; the perfect run taps each one twice.
      const dusty = new Set(spec.items.filter(() => rng.chance(0.35)).map((it) => it.id));
      for (const id of dusty) items.get(id)!.dusty = true;
      witness = witness.flatMap((s) => (typeof s === 'number' && dusty.has(s) ? [s, s] : [s]));
      break;
    }
    case 'fragile': {
      // Glass and china only where the perfect run never parks them.
      for (const it of spec.items) if (has(it.kind, 'fragile') && !landings.get(it.id)!.parked) it.fragile = true;
      // Too few in this mix: turn a few never-parked items into glass kinds the level doesn't use,
      // one item each, so only one basket slot wants it and the perfect run is unchanged.
      const unused = rng.shuffle(roomKinds.filter((k) => has(k, 'fragile') && !spec.baskets.flat().includes(k)));
      for (const it of rng.shuffle(spec.items.filter((x) => !x.fragile && !landings.get(x.id)!.parked))) {
        if (spec.items.filter((x) => x.fragile).length >= 3) break;
        const k = unused.findIndex((u) => sizeOf(u) === sizeOf(it.kind));
        if (k < 0) continue;
        const kind = unused.splice(k, 1)[0]!;
        const l = landings.get(it.id)!;
        spec.baskets[l.basket]![l.slot] = kind;
        it.kind = kind;
        it.fragile = true;
      }
      break;
    }
    case 'boxes': {
      // Up to a third of the baskets become boxes, only where the perfect run packs them from the pile.
      const ok = spec.baskets.map((_, b) => b).filter((b) => ![...landings.values()].some((l) => l.basket === b && l.fromTray));
      spec.boxes = rng.shuffle(ok).slice(0, Math.max(1, Math.floor(spec.baskets.length / 3))).sort((a, b) => a - b);
      break;
    }
    case 'pairs': {
      // Some baskets ask for a pair: two slots, both halves of one pair kind, each pair kind used once.
      const pairs = rng.shuffle(roomKinds.filter((k) => has(k, 'pair_')));
      let want = Math.max(1, Math.round(spec.baskets.length * 0.3));
      for (const b of rng.shuffle(spec.baskets.map((_, i) => i))) {
        if (pairs.length === 0 || want <= 0) break;
        const inBasket = [...landings].filter(([, l]) => l.basket === b).map(([id]) => items.get(id)!);
        const found = pairs.findIndex((p) => inBasket.filter((it) => sizeOf(it.kind) === sizeOf(p)).length >= 2);
        if (found < 0) continue;
        const p = pairs.splice(found, 1)[0]!;
        want--;
        const [a, c] = inBasket.filter((it) => sizeOf(it.kind) === sizeOf(p));
        const wants = spec.baskets[b]!;
        wants[landings.get(a!.id)!.slot] = p;
        wants[landings.get(c!.id)!.slot] = p;
        spec.baskets[b] = [p, p, ...wants.filter((_, i) => i !== landings.get(a!.id)!.slot && i !== landings.get(c!.id)!.slot)];
        a!.kind = p;
        c!.kind = p;
        // The half picked up second is drawn as the other one of the pair.
        const later = order(a!.id) > order(c!.id) ? a! : c!;
        if (catalog.get(p).traits?.includes('pair_mirror')) later.flip = true;
      }
      break;
    }
    case 'drawers': {
      // One or two drawers, each holding two or three items that sit on nothing.
      const groups = pickHidden(spec.items, 2, 3, rng, () => true);
      groups.forEach((group, i) => {
        const id = `drawer:${i}`;
        for (const it of group) it.hidden = id;
        (spec.containers ??= []).push({ id, kind: 'drawer', ...centre(group), open: false });
        const first = Math.min(...group.map((it) => witness.indexOf(it.id)));
        witness.splice(first, 0, id);
      });
      break;
    }
    case 'chest': {
      // A small item early in the run becomes the key; items picked up after it start in the chest.
      const keyKind = roomKinds.find((k) => has(k, 'key'));
      if (!keyKind) break;
      const n = witness.length;
      const cands = spec.items.filter((it) => sizeOf(it.kind) === sizeOf(keyKind) && order(it.id) < n * 0.5);
      if (cands.length === 0) break;
      const key = rng.pick(cands);
      const landing = landings.get(key.id)!;
      if (spec.baskets.some((w) => w.includes(keyKind))) break;
      spec.baskets[landing.basket]![landing.slot] = keyKind;
      key.kind = keyKind;
      key.opens = 'chest';
      const [group] = pickHidden(spec.items, 1, 3, rng, (it) => it.id !== key.id && order(it.id) > landing.at);
      if (!group) break;
      for (const it of group) it.hidden = 'chest';
      (spec.containers ??= []).push({ id: 'chest', kind: 'chest', ...centre(group), open: false });
      break;
    }
  }

  const ruled = { spec, witness };
  return replay(spec, witness) ? ruled : level;
}

function centre(group: ItemData[]): { x: number; y: number } {
  return { x: group.reduce((s, it) => s + it.x, 0) / group.length, y: group.reduce((s, it) => s + it.y, 0) / group.length };
}

/**
 * Picks groups of items that can be shut away without changing what blocks what: items that lie
 * on nothing (so hiding them uncovers nothing), grouped with their nearest such neighbours.
 */
function pickHidden(items: ItemData[], groups: number, size: number, rng: Rng, ok: (it: ItemData) => boolean): ItemData[][] {
  const overlaps = (a: ItemData, b: ItemData) => {
    const reach = (a.r + b.r) * 0.8;
    return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < reach * reach;
  };
  const free = items.filter((it) => ok(it) && !it.hidden && !items.some((o) => o !== it && o.z < it.z && overlaps(it, o)));
  const out: ItemData[][] = [];
  const used = new Set<number>();
  for (let g = 0; g < groups; g++) {
    const left = free.filter((it) => !used.has(it.id));
    if (left.length < 2) break;
    const seed = rng.pick(left);
    const near = left
      .filter((it) => it !== seed)
      .sort((a, b) => (a.x - seed.x) ** 2 + (a.y - seed.y) ** 2 - ((b.x - seed.x) ** 2 + (b.y - seed.y) ** 2))
      .slice(0, size - 1);
    const group = [seed, ...near];
    for (const it of group) used.add(it.id);
    out.push(group);
  }
  return out;
}

export type { ContainerData };
