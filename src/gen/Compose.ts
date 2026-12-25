import { Pose, RoomIntent } from '../data/intent';
import { Rng } from './Rng';
import type { Surface } from './Settle';

/** One little scene in a stop: what it's about, where its middle is, and whose things are in it. */
export interface Scene {
  theme: string;
  surface: number;
  x: number;
  ground: number;
  /** Laid out as a row along a shelf. */
  row: boolean;
  /** The item at its middle, if the stop has one of its anchors. */
  anchor?: number;
  /** How many things it's meant to hold. */
  cap: number;
}

export interface Composition {
  scenes: Scene[];
  /** Each item's scene by id, or -1 for the odd thing left lying about on its own. */
  sceneOf: number[];
}

/** About how many things go in one scene. */
const PER_SCENE = 5;
/** Scene middles at least this far apart, in pile widths: groups with room between them. */
const APART = 0.16;
/** How much more of the stop a table or worktop takes than its area alone would give it. */
const TOP_SHARE = 2;
/** The most things in one group on the open floor. */
const FLOOR_ROW = 6;
/** A stop is about at most this many kinds of scene. */
const MAX_SCENE_KINDS = 5;
/** The most groups on the open floor. */
const FLOOR_SCENES = 4;
/** The share of things left lying about away from any scene: the believable mess. */
const LOOSE = 0;

const purposeOf = (s: Surface) => s.purpose ?? 'floor';

/**
 * Whether a thing stays off a surface on the ground: the floor and the rug hold only what belongs in
 * one of their scenes (pans set down from a cupboard, the washing up on the mat), never food.
 */
export function kept(intent: RoomIntent, kind: string, surface: Surface): boolean {
  const p = purposeOf(surface);
  if (p !== 'floor' && p !== 'rug') return false;
  if (intent.offFloor.includes(kind)) return true;
  const holds = intent.holds[surface.piece ?? 'floor'] ?? intent.holds.floor ?? [];
  return !(intent.themes[kind] ?? []).some((t) => holds.includes(t));
}

/** Whether a thing has to go on the furniture: it belongs in nothing the open floor holds. */
export const upOnly = (intent: RoomIntent, kind: string): boolean =>
  intent.offFloor.includes(kind) || !(intent.themes[kind] ?? []).some((t) => (intent.holds.floor ?? []).includes(t));

/** Whether a thing belongs on a surface for what it's for: shelves hold small upright things, the big pieces stay off them. */
export function fits(pose: Pose | undefined, size: string, purpose: string, offFloor = false): boolean {
  if (offFloor && (purpose === 'floor' || purpose === 'rug')) return false;
  if (purpose === 'shelf') return (size === 'S' || size === 'M') && (pose === 'stand' || pose === 'round' || pose === 'disc');
  if (size === 'XL' || size === 'XXL') return purpose === 'top' || purpose === 'floor' || purpose === 'rug';
  if (purpose === 'small' || purpose === 'seat') return size !== 'XL' && size !== 'XXL';
  return true;
}

/**
 * Plans a stop's scenes: middles spread over the furniture and floor in step with how much each
 * surface holds, each about something its piece is for (baking on the counter, a row of jars on the
 * shelf), then every item given to a scene it belongs in, its anchor in the middle.
 */
export function compose(kinds: readonly string[], surfaces: readonly Surface[], sizeOf: (kind: string) => string, intent: RoomIntent, rng: Rng): Composition {
  const n = kinds.length;
  const holds = (s: Surface) => intent.holds[s.piece ?? 'floor'] ?? intent.holds.floor ?? [];
  const usable = surfaces.map((s, i) => ({ s, i })).filter(({ s }) => holds(s).length > 0);
  const total = usable.reduce((a, { s }) => a + (s.weight ?? s.x1 - s.x0), 0);
  // How many of the stop's things want each scene.
  const demand = new Map<string, number>();
  for (const k of kinds) for (const t of intent.themes[k] ?? []) demand.set(t, (demand.get(t) ?? 0) + 1);
  const want = Math.max(3, Math.round(n / PER_SCENE));
  const scenes: Scene[] = [];
  const used = new Map<string, number>();
  // Every piece of furniture gets a scene of its own first, so no stool or chair stands bare; then the
  // rest go where there's most room.
  const firsts: number[] = [];
  const seen = new Set<string>();
  for (const [at, { s }] of usable.entries()) {
    const key = s.piece ?? 'floor';
    // Each shelf of a dresser or rack is filled along its length, so each gets a row of its own.
    const spot = purposeOf(s) === 'shelf' ? `${key}:${Math.round(s.x0 * 20)}:${Math.round(s.y1 * 20)}` : `${key}:${Math.round(s.x0 * 20)}`;
    if (key === 'floor' || seen.has(spot)) continue;
    seen.add(spot);
    firsts.push(at);
  }
  for (let tries = 0; scenes.length < want && tries < want * 40; tries++) {
    let at = 0;
    if (tries < firsts.length) at = firsts[tries]!;
    else {
      let pick = rng.next() * total;
      while (at < usable.length - 1 && (pick -= usable[at]!.s.weight ?? usable[at]!.s.x1 - usable[at]!.s.x0) > 0) at++;
    }
    const { s, i } = usable[at]!;
    const row = purposeOf(s) === 'shelf';
    const floorRow = purposeOf(s) === 'floor' || purposeOf(s) === 'rug';
    const inset = Math.min(0.05, (s.x1 - s.x0) / 3);
    const x = s.x0 + inset + rng.next() * Math.max(0, s.x1 - s.x0 - 2 * inset);
    const ground = row ? s.y1 : s.y0 + (0.3 + rng.next() * 0.5) * (s.y1 - s.y0);
    const apart = row ? APART * 0.8 : APART;
    // The open floor gets at most a couple of groups, each a proper row or pile, not a sprinkling.
    if (purposeOf(s) === 'floor' && scenes.filter((c) => purposeOf(surfaces[c.surface]!) === 'floor').length >= FLOOR_SCENES) continue;
    if (scenes.some((c) => (row && c.surface === i ? Math.abs(c.x - x) : Math.hypot(c.x - x, c.ground - ground)) < apart)) continue;
    // What it's about: something the piece is for that the stop has things for, the least used first.
    const options = holds(s).filter((t) => (demand.get(t) ?? 0) > 0);
    if (!options.length) continue;
    const weights = options.map((t) => (demand.get(t) ?? 0) / (1 + 2 * (used.get(t) ?? 0)));
    let w = rng.next() * weights.reduce((a, b) => a + b, 0);
    let ti = 0;
    while (ti < options.length - 1 && (w -= weights[ti]!) > 0) ti++;
    const theme = options[ti]!;
    // On the floor, a scene goes next to the furniture it belongs with if there is some: the shopping
    // set down in front of its bag.
    let [sx, sg, si] = [x, ground, i];
    if (purposeOf(s) === 'floor') {
      const home = surfaces.findIndex((o) => purposeOf(o) !== 'floor' && (intent.holds[o.piece ?? ''] ?? []).includes(theme));
      if (home >= 0) {
        const o = surfaces[home]!;
        const near = surfaces
          .map((f, j) => ({ f, j }))
          .filter(({ f }) => purposeOf(f) === 'floor')
          .sort((a, b) => Math.hypot((a.f.x0 + a.f.x1) / 2 - (o.x0 + o.x1) / 2, a.f.y0 - o.y1) - Math.hypot((b.f.x0 + b.f.x1) / 2 - (o.x0 + o.x1) / 2, b.f.y0 - o.y1))[0];
        if (near && scenes.every((c) => c.surface !== near.j)) [sx, sg, si] = [(near.f.x0 + near.f.x1) / 2, (near.f.y0 + near.f.y1) / 2, near.j];
      }
    }
    used.set(theme, (used.get(theme) ?? 0) + 1);
    scenes.push({ theme, surface: si, x: sx, ground: sg, row: row || (floorRow && !!intent.scenes.find((k) => k.id === theme)?.row), cap: 0 });
  }
  // Each scene's share of the things, by how much its surface holds against the others' scenes there.
  const per = new Map<number, number>();
  for (const c of scenes) per.set(c.surface, (per.get(c.surface) ?? 0) + 1);
  // A table or worktop is a dense display, so its scenes take the biggest share.
  const sceneWeight = (c: Scene) => ((surfaces[c.surface]!.weight ?? 1) * (purposeOf(surfaces[c.surface]!) === 'top' ? TOP_SHARE : 1)) / per.get(c.surface)!;
  const sw = scenes.reduce((a, c) => a + sceneWeight(c), 0);
  for (const c of scenes) c.cap = Math.max(2, (n * (1 - LOOSE) * sceneWeight(c)) / sw);
  // A group set down on the open floor stays a short row, close to where it was put down.
  for (const c of scenes) if (purposeOf(surfaces[c.surface]!) === 'floor') c.cap = Math.min(c.cap, FLOOR_ROW);

  const sceneOf = kinds.map(() => -1);
  const members = scenes.map(() => 0);
  const purpose = (c: Scene) => purposeOf(surfaces[c.surface]!);
  // Anchors first: each scene takes the first of its anchors that the stop has and fits its surface.
  const byScene = new Map(intent.scenes.map((s) => [s.id, s]));
  for (let si = 0; si < scenes.length; si++) {
    const c = scenes[si]!;
    for (const a of byScene.get(c.theme)?.anchors ?? []) {
      const id = kinds.findIndex((k, j) => k === a && sceneOf[j] === -1 && fits(intent.pose[k], sizeOf(k), purpose(c), kept(intent, k, surfaces[c.surface]!)));
      if (id < 0) continue;
      sceneOf[id] = si;
      c.anchor = id;
      members[si] = members[si]! + 1;
      break;
    }
  }
  // What can only go on the furniture is given its scene first; the rest fills what room is left, and the floor.
  const ids = rng.shuffle(kinds.map((_, i) => i).filter((i) => sceneOf[i] === -1));
  ids.sort((a, b) => Number(upOnly(intent, kinds[b]!)) - Number(upOnly(intent, kinds[a]!)));
  const floorish = (c: Scene) => purpose(c) === 'floor' || purpose(c) === 'rug';
  for (const id of ids) {
    const kind = kinds[id]!;
    const size = sizeOf(kind);
    const pose = intent.pose[kind];
    const themes = intent.themes[kind] ?? [];
    const off = upOnly(intent, kind);
    const ok = (si: number) => fits(pose, size, purpose(scenes[si]!), kept(intent, kind, surfaces[scenes[si]!.surface]!));
    const room = (si: number) => members[si]! < scenes[si]!.cap;
    const all = scenes.map((_, si) => si).filter(ok);
    const themed = all.filter((si) => themes.includes(scenes[si]!.theme));
    let options = themed.filter(room);
    // Now and then something lies about on its own, the believable mess.
    if (!off && size !== 'XL' && size !== 'XXL' && rng.chance(LOOSE)) options = [];
    else if (!options.length) options = off ? (themed.length ? themed : all) : all.filter((si) => room(si) && floorish(scenes[si]!));
    if (!options.length) continue;
    // A repeat goes to another scene where it can, so the same thing isn't bunched up.
    const has = (si: number) => sceneOf.some((sj, j) => sj === si && kinds[j] === kind);
    const weights = options.map((si) => Math.max(0.15, scenes[si]!.cap - members[si]!) * (themes.includes(scenes[si]!.theme) ? 1 : 0.3) * (has(si) && !scenes[si]!.row ? 0.15 : 1));
    let w = rng.next() * weights.reduce((a, b) => a + b, 0);
    let oi = 0;
    while (oi < options.length - 1 && (w -= weights[oi]!) > 0) oi++;
    sceneOf[id] = options[oi]!;
    members[options[oi]!] = members[options[oi]!]! + 1;
  }
  // A group on the open floor with only one or two things in it reads as something left behind, so its
  // things join another floor group of the same kind, or another group that suits them.
  for (const [si, c] of scenes.entries()) {
    if (purpose(c) !== 'floor') continue;
    const mine = sceneOf.map((sj, id) => (sj === si ? id : -1)).filter((id) => id >= 0);
    if (mine.length === 0 || mine.length >= 3) continue;
    for (const id of mine) {
      const kind = kinds[id]!;
      const fit = (sj: number) => sj !== si && fits(intent.pose[kind], sizeOf(kind), purpose(scenes[sj]!), kept(intent, kind, surfaces[scenes[sj]!.surface]!));
      const same = scenes.map((_, sj) => sj).filter((sj) => fit(sj) && scenes[sj]!.theme === c.theme && sceneOf.filter((x) => x === sj).length >= 2);
      const other = scenes.map((_, sj) => sj).filter((sj) => fit(sj) && (intent.themes[kind] ?? []).includes(scenes[sj]!.theme));
      const to = same[0] ?? other[0];
      if (to !== undefined) sceneOf[id] = to;
    }
  }
  return { scenes, sceneOf };
}

/**
 * Picks the few scenes a stop is about and orders the kind pool so their things come first, each
 * scene's anchor near the front: the stop's things then belong together. Scenes are added until
 * there are enough different things to choose from, each piece of furniture having one it holds.
 * `pieces` is what each piece of furniture holds.
 */
export function themedPool(pool: readonly string[], want: number, intent: RoomIntent, pieces: readonly (readonly string[])[], rng: Rng): string[] {
  const kindsOf = (t: string) => pool.filter((k) => (intent.themes[k] ?? []).includes(t));
  const held = new Set(pieces.flat());
  // Only scenes this room's furniture has somewhere for.
  const ids = intent.scenes.map((s) => s.id).filter((t) => held.has(t) && kindsOf(t).length >= 3);
  const chosen: string[] = [];
  const have = new Set<string>();
  const choose = (from: string[]) => {
    const weights = from.map((t) => kindsOf(t).filter((k) => !have.has(k)).length + 1);
    let w = rng.next() * weights.reduce((a, b) => a + b, 0);
    let i = 0;
    while (i < from.length - 1 && (w -= weights[i]!) > 0) i++;
    const t = from[i]!;
    ids.splice(ids.indexOf(t), 1);
    chosen.push(t);
    for (const k of kindsOf(t)) have.add(k);
  };
  // Every piece of furniture gets a scene it holds, so no shelf or stool is left bare, using as few
  // scenes as do that: each time the one that most bare pieces hold.
  for (;;) {
    const bare = pieces.filter((h) => !h.some((t) => chosen.includes(t)) && h.some((t) => ids.includes(t)));
    if (!bare.length) break;
    const reach = (t: string) => bare.filter((h) => h.includes(t)).length;
    const most = Math.max(...ids.map(reach));
    choose(ids.filter((t) => reach(t) === most));
  }
  while (ids.length && have.size < want * 1.25 && chosen.length < MAX_SCENE_KINDS) choose(ids);
  // Only the chosen scenes' things, so nothing turns up that has no scene to go in; the anchors first.
  const inScene = rng.shuffle(pool.filter((k) => have.has(k)));
  const anchors = chosen.flatMap((t) => intent.scenes.find((s) => s.id === t)!.anchors.filter((a) => inScene.includes(a)).slice(0, 1)).filter(() => rng.chance(0.75));
  return [...anchors, ...inScene.filter((k) => !anchors.includes(k))];
}
