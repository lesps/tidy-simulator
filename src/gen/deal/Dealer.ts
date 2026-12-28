/**
 * Deals a room: picks the kind of day, then a hand of scenes from the deck, each at its own level of mess,
 * and has them staged in the order they happened. The same seed, mess, furniture and recent deals always
 * give the same room.
 */
import type { AngledSet } from '../AngledStop';
import type { Furnishing } from '../../data/furnishings';
import { Rng } from '../Rng';
import { drawOrder } from './DrawOrder';
import type { Kinds } from './Kinds';
import { KEPT, type Recent } from './Recent';
import { Room, type Spot } from './Room';
import { BEATS, type Host, type Scene, type Thread } from './Scene';
import { type Hand, Stager, type Thing } from './Stager';

/** A kind of day: what happened in it, in order, and which of those the room is mostly about. */
export interface Day {
  id: string;
  order: Thread[];
  lead: Thread;
}

/** What a room is dealt from. Another room is another one of these: the dealing is the same. */
export interface RoomDeck {
  set: AngledSet;
  scenes: readonly Scene[];
  days: readonly Day[];
  /** How many of a thing the house has, where not plenty: one kettle, a couple of whisks. */
  owned: Readonly<Record<string, number>>;
  /** Big, bright or odd things a player remembers a room by: once in a room, one sits out the next few (`KEPT.loud`). */
  loud: readonly string[];
  /** Where people walk, as a line over the floor: kept clear in a calm room, trodden over in a chaotic one. */
  way: readonly (readonly [number, number])[];
  /** How many things a calm and a chaotic room hold. */
  things: { calm: number; chaotic: number };
  /** Furniture that can be bought: each brings scenes and things of its own once a room has it. */
  furnishings?: readonly Furnishing[];
}

export interface Ask {
  seed: string;
  /** 0 calm to 1 chaotic. */
  mess: number;
  layout: string;
  /** Furniture not owned yet. */
  without?: string[];
  /** Furniture bought on the upgrade tree, by its id there. */
  owns?: string[];
  /** What was dealt lately: drawn again last. */
  recent?: Recent;
  day?: string;
}
export interface Dealt { ask: Ask; day: Day; hands: { scene: string; level: number; spot: string }[]; things: Thing[]; room: Room }

/** The odds of a scene dealt one to six rooms ago against a fresh one's. */
const AWAY = [1e-7, 1e-6, 1e-5, 1e-3, 0.02, 0.15];

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export class Dealer {
  constructor(private readonly from: RoomDeck, private readonly kinds: Kinds) {}

  /** How many things a room is dealt at a level of mess. */
  thingsAt(mess: number): number {
    return Math.round(lerp(this.from.things.calm, this.from.things.chaotic, mess));
  }

  deal(ask: Ask): Dealt {
    const rng = Rng.fromString(`deal:${ask.seed}`);
    const mess = Math.min(1, Math.max(0, ask.mess));
    const day = this.from.days.find((d) => d.id === ask.day) ?? this.pickDay(rng, ask);
    const want = this.thingsAt(mess);
    const pick = rng.fork('pick');
    const hands = this.hand(pick, day, mess, ask);
    let made = this.stage(ask, hands, mess);
    // Bring the count to what the level of mess asks for, a beat or a scene at a time.
    const tune = rng.fork('tune');
    for (let i = 0; i < 60 && Math.abs(made.things.length - want) > want * 0.06; i++) {
      const short = made.things.length < want;
      const movable = hands.filter((h) => (short ? h.level < h.most : h.level > 0));
      const extra = short ? this.another(tune, day, mess, hands, ask) : undefined;
      if (short && extra && (!movable.length || tune.chance(0.75))) hands.push(extra);
      else if (movable.length) tune.pick(movable).level += short ? 1 : -1;
      else if (!short) { const spare = hands.filter((h) => !h.keep && (h.spot.host !== 'shelf' || hands.some((o) => o !== h && o.spot.piece === h.spot.piece))); if (spare.length > 6) hands.splice(hands.indexOf(tune.pick(spare)), 1); }
      else continue;
      made = this.stage(ask, hands, mess);
    }
    return { ask, day, hands: hands.map((h) => ({ scene: h.scene.id, level: h.level, spot: h.spot.key })), ...made };
  }

  private owned(ask: Ask): Furnishing[] {
    return (this.from.furnishings ?? []).filter((f) => ask.owns?.includes(f.id) && f.at[ask.layout]);
  }

  private room(ask: Ask): Room {
    const more = this.owned(ask);
    return new Room(this.from.set, ask.layout, [...(ask.without ?? []), ...more.flatMap((f) => f.instead?.[ask.layout] ?? [])], more.map((f) => [f.piece, ...f.at[ask.layout]!] as const));
  }

  /** Every scene this room can hold: the deck's, and those of the furniture that was bought. */
  private scenes(ask: Ask): readonly Scene[] {
    const more = this.owned(ask).flatMap((f) => f.scenes);
    return more.length ? [...this.from.scenes, ...more] : this.from.scenes;
  }

  private pickDay(rng: Rng, ask: Ask): Day {
    const late = ask.recent?.days ?? [];
    const fresh = this.from.days.filter((d) => !late.slice(-Math.max(0, this.from.days.length - 2)).includes(d.id));
    return rng.pick(fresh.length ? fresh : [...this.from.days]);
  }

  private weight(s: Scene, day: Day, ask: Ask, spot?: Spot): number {
    // A messier room had a longer day: other things happened in it too.
    const other = Math.max(0, ask.mess - 0.45) * 1.6;
    const fits = s.threads.some((t) => day.order.includes(t)) || this.owned(ask).some((f) => f.scenes.includes(s));
    // One from another kind of day is still better than one the player has just put away.
    const base = s.threads.includes(day.lead) ? 6 : fits ? 2 : Math.max(0.05, other);
    // Never back in the place it had in the last few rooms, unless nothing else fits there.
    const back = spot && ask.recent?.places.includes(`${spot.key}|${s.id}`) ? 0.002 : 1;
    const out = this.sitsOut(ask);
    const dull = s.spec.beats[0].some((q) => out.includes(q.kind) && !q.or) ? 1e-4 : 1;
    const stale = spot && this.stoodAt(spot, ask).includes(s.spec.beats[0][0]!.kind) ? 0.01 : 1;
    return base * back * dull * stale * (AWAY[this.ago(s, ask) - 1] ?? 1);
  }

  /** How many rooms ago a scene was dealt: 1 for the last one, 0 for not lately. */
  private ago(s: Scene, ask: Ask): number {
    return [...(ask.recent?.rooms ?? [])].reverse().findIndex((r) => r.includes(s.id)) + 1;
  }

  /** What the last two scenes in a place began with: a saucepan on the hob three runs running is noticed, whatever is around it. */
  private stoodAt(spot: Spot, ask: Ask): string[] {
    const here = (ask.recent?.places ?? []).filter((q) => q.startsWith(`${spot.key}|`)).slice(-2).map((q) => q.split('|')[1]);
    return this.scenes(ask).filter((s) => here.includes(s.id)).map((s) => s.spec.beats[0][0]!.kind);
  }

  private sitsOut(ask: Ask): string[] {
    return ask.recent?.loud.flat() ?? [];
  }

  /** Mostly the way its scene has it; on the floor any way round, on a top now and then the other way about. */
  private turn(rng: Rng, s: Scene, spot: Spot): number {
    const roll = rng.next();
    if (spot.host === 'floor') return s.spec.prop ? (roll - 0.5) * 0.7 : roll * Math.PI * 2;
    return (spot.host === 'table' || spot.host === 'worktop') && roll < 0.5 ? Math.PI : 0;
  }

  /** Whether a scene's calm version has the height it needs there. */
  private stands(s: Scene, spot: Spot): boolean {
    return s.spec.beats[0].every((q) => this.kinds.of(q.kind).h <= spot.tallest);
  }

  private when(s: Scene, day: Day): number {
    // A cat gets up to things once everyone else is done.
    if (s.threads.includes('cat')) return day.order.length + s.when;
    // The plants are watered and the mail comes before anyone else is up.
    if (s.threads.includes('garden') || s.threads.includes('mail')) return s.when - 1;
    const t: Thread = s.threads.includes(day.lead) ? day.lead : s.threads.find((x) => day.order.includes(x)) ?? 'breakfast';
    if (!day.order.includes(t)) return 0.9;
    return day.order.indexOf(t) + s.when;
  }

  private draw(rng: Rng, pool: Scene[], day: Day, ask: Ask, spot?: Spot): Scene | undefined {
    const w = pool.map((s) => this.weight(s, day, ask, spot));
    let roll = rng.next() * w.reduce((a, b) => a + b, 0);
    return pool.find((_, i) => w[i]! > 0 && (roll -= w[i]!) <= 0);
  }

  private levels(rng: Rng, s: Scene, day: Day, mess: number): { level: number; most: number } {
    const level = this.level(rng, s, day, mess);
    return { level, most: Math.min(BEATS - 1, level + (rng.chance(0.25 + mess * 0.6) ? 1 : 0)) };
  }

  private level(rng: Rng, s: Scene, day: Day, mess: number): number {
    // Never even: what the day was about got further along than the rest, and some corners stay neat.
    const lead = s.threads.includes(day.lead) ? 0.7 : -0.25;
    return Math.min(BEATS - 1, Math.max(0, Math.round(mess * 2.6 + lead + (rng.next() - 0.5) * 1.6)));
  }

  private hand(rng: Rng, day: Day, mess: number, ask: Ask): Hand[] {
    const room = this.room(ask);
    const spots = room.spots();
    const hands: Hand[] = [];
    const used = new Set<string>();
    const take = (spot: Spot, scene: Scene | undefined) => {
      if (!scene) return;
      used.add(scene.id);
      hands.push({ scene, spot: this.shifted(rng, spot), ...this.levels(rng, scene, day, mess), mirror: rng.chance(0.5), turn: this.turn(rng, scene, spot), when: this.when(scene, day) });
    };
    const fits = (host: Host, spot?: Spot) => this.scenes(ask).filter((s) => !used.has(s.id) && s.fits(host) && (!spot || this.stands(s, spot)));
    // What the room is about, on the table first; a second one overlaps it once the room is messier.
    const by = (h: Host) => rng.shuffle(spots.filter((s) => s.host === h));
    const tables = by('table');
    tables.slice(0, mess < 0.25 ? 2 : 3).forEach((s, i) => {
      const lead = fits('table').filter((x) => x.threads.includes(day.lead) && !this.ago(x, ask));
      take(s, this.draw(rng, i === 0 && lead.length ? lead : fits('table'), day, ask, s));
    });
    for (const s of by('hob')) take(s, this.draw(rng, fits('hob'), day, ask, s));
    const work = by('worktop');
    work.slice(0, Math.round(lerp(1, work.length, mess * 1.2 > 1 ? 1 : mess * 1.2))).forEach((s) => take(s, this.draw(rng, fits('worktop', s), day, ask, s)));
    // No cupboard stands bare: one board of each first, then more as the room gets messier.
    const first = new Set<string>();
    const shelves = by('shelf').map((s) => ({ s, k: first.has(s.piece) ? 1 : (first.add(s.piece), 0) })).sort((a, b) => a.k - b.k).map((o) => o.s);
    const units = first.size;
    shelves.slice(0, Math.round(lerp(units, shelves.length * 0.9, mess))).forEach((s) => take(s, this.draw(rng, fits('shelf', s), day, ask, s)));
    // One whose board was too low for what was left gets another board.
    for (const u of first) for (const s of shelves.filter((q) => q.piece === u)) if (!hands.some((h) => h.spot.piece === u)) take(s, this.draw(rng, fits('shelf', s), day, ask, s));
    for (const s of by('lowshelf')) if (rng.chance(0.4 + mess * 0.6)) take(s, this.draw(rng, fits('lowshelf', s), day, ask, s));
    for (const s of by('seat')) if (rng.chance(0.25 + mess * 0.6)) take(s, this.draw(rng, fits('seat', s), day, ask, s));
    const floors = Math.round(lerp(1, 12, mess ** 1.15));
    for (const f of this.owned(ask)) {
      for (const s of spots.filter((q) => q.piece === f.piece)) take(s, this.draw(rng, f.scenes.filter((x) => !used.has(x.id) && x.fits(s.host)), day, ask, s));
      for (const h of hands) if (h.spot.piece === f.piece) h.keep = true;
      for (let i = 0; i < Math.round(lerp(f.least[0], f.least[1], mess)); i++) { const h = this.floorHand(rng, room, day, mess, hands, ask, f.scenes); if (h) hands.push({ ...h, keep: true }); }
    }
    for (let i = 0; i < floors; i++) { const h = this.floorHand(rng, room, day, mess, hands, ask); if (h) hands.push(h); }
    return hands;
  }

  /** Nobody puts a thing down in exactly the same place twice: a scene starts a little to one side of its spot. */
  private shifted(rng: Rng, spot: Spot): Spot {
    if (spot.host === 'seat') return spot;
    if (spot.host === 'floor') return { ...spot, x: spot.x + (rng.next() - 0.5) * 40, y: spot.y + (rng.next() - 0.5) * 44 };
    const [x0, y0, x1, y1] = spot.box;
    const far = spot.host === 'table' ? 0.09 : spot.host === 'hob' ? 0.1 : spot.host === 'worktop' ? 0.14 : 0.08;
    return { ...spot, x: spot.x + (rng.next() - 0.5) * 2 * far * (x1 - x0), y: spot.y + (rng.next() - 0.5) * (y1 - y0) * 0.24 };
  }

  private floorHand(rng: Rng, room: Room, day: Day, mess: number, hands: readonly Hand[], ask: Ask, from = this.scenes(ask)): Hand | undefined {
    const used = new Set(hands.map((h) => h.scene.id));
    const scene = this.draw(rng, from.filter((s) => !used.has(s.id) && s.fits('floor')), day, ask);
    if (!scene) return undefined;
    const taken = hands.filter((h) => h.spot.host === 'floor');
    if (taken.length >= 2 + mess * 13) return undefined;
    const gap = lerp(120, 58, mess);
    const near = room.floorSpots().filter((s) => scene.spec.by!.includes(s.by as never));
    // Not where it lay in the last few rooms, where it can lie elsewhere.
    const was = (ask.recent?.places ?? []).filter((q) => q.startsWith('floor.') && q.endsWith(`|${scene.id}`)).map((q) => q.split('|')[0]!.split('.').slice(-2).map(Number));
    const anew = near.filter((s) => was.every(([x, y]) => Math.hypot(s.x - x!, s.y - y!) > 80));
    const spots = rng.shuffle(anew.length ? anew : near);
    const clear = (s: Spot) => Math.min(1e9, ...taken.map((h) => Math.hypot(h.spot.x - s.x, h.spot.y - s.y)));
    const spot = spots.find((s) => clear(s) > gap) ?? (mess > 0.5 ? spots.sort((a, b) => clear(b) - clear(a))[0] : undefined);
    return spot && { scene, spot: this.shifted(rng, spot), ...this.levels(rng, scene, day, mess), mirror: rng.chance(0.5), turn: this.turn(rng, scene, spot), when: this.when(scene, day) };
  }

  private another(rng: Rng, day: Day, mess: number, hands: readonly Hand[], ask: Ask): Hand | undefined {
    const room = this.room(ask);
    const used = new Set(hands.map((h) => h.scene.id));
    const full = new Set(hands.map((h) => h.spot.key));
    const open = rng.shuffle(room.spots().filter((s) => !full.has(s.key)));
    if (open.length && rng.chance(0.6 - mess * 0.3)) {
      const spot = open[0]!;
      const scene = this.draw(rng, this.scenes(ask).filter((s) => !used.has(s.id) && s.fits(spot.host) && this.stands(s, spot)), day, ask, spot);
      if (scene) return { scene, spot: this.shifted(rng, spot), ...this.levels(rng, scene, day, mess), mirror: rng.chance(0.5), turn: this.turn(rng, scene, spot), when: this.when(scene, day) };
    }
    return this.floorHand(rng, room, day, mess, hands, ask);
  }

  private stage(ask: Ask, hands: readonly Hand[], mess: number): { room: Room; things: Thing[] } {
    const room = this.room(ask);
    const wide = lerp(34, 0, Math.min(1, mess * 1.25));
    const way = (x: number, y: number) => {
      const line = this.from.way;
      for (let i = 1; i < line.length; i++) {
        const [[ax, ay], [bx, by]] = [line[i - 1]!, line[i]!];
        const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
        const d = Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay));
        if (d < wide) return wide - d;
      }
      return 0;
    };
    const more = this.owned(ask);
    const st = new Stager(room, this.kinds, { ...this.from.owned, ...Object.assign({}, ...more.map((f) => f.owned)), ...Object.fromEntries(more.flatMap((f) => f.clashes).map((k) => [k, 0])), ...Object.fromEntries(this.sitsOut(ask).map((k) => [k, 0])) }, way);
    // Each scene draws its own chance from its name, so adding one doesn't reshuffle the others.
    for (const h of [...hands].sort((a, b) => a.when - b.when || (a.scene.id < b.scene.id ? -1 : 1))) st.stage(h, Rng.fromString(`${ask.seed}:${h.scene.id}:${h.spot.key}`));
    return { room, things: st.things };
  }

  /** What to deal the next room with, so that it's another room. */
  remember(was: Recent | undefined, d: Dealt): Recent {
    return {
      days: [...(was?.days ?? []), d.day.id].slice(-KEPT.days),
      rooms: [...(was?.rooms ?? []), d.hands.map((h) => h.scene)].slice(-KEPT.rooms),
      places: [...(was?.places ?? []), ...d.hands.map((h) => `${h.spot}|${h.scene}`)].slice(-KEPT.places),
      loud: [...(was?.loud ?? []), this.from.loud.filter((k) => d.things.some((t) => t.kind === k))].slice(-KEPT.loud),
    };
  }

  /** The dealt room as a furniture set with one plan, which the stop builder takes like the art side's own. */
  asSet(d: Dealt): AngledSet {
    const { set } = this.from;
    const { ranks, rankOf } = drawOrder(d.room, d.things);
    const n = new Map(d.things.map((t, i) => [t, i]));
    const slots = d.things.map((t, i) => {
      const k = this.kinds.of(t.kind);
      return {
        piece: t.piece, surface: t.surface, id: t.kind, pose: k.pose, lean: t.rot, px: k.px, accepts: [t.kind],
        world: [t.x, t.y, t.z], screen: d.room.toScreen(t.x, t.y, t.z), n: i, scene: '', rank: rankOf.get(t)!,
        ...(t.on ? { host: n.get(t.on)! } : {}), ...(k.look ? { look: k.look, lookPx: k.lookPx } : {}), ...(t.flip ? { flip: true } : {}),
      } as unknown as AngledSet['slots'][string][number];
    });
    const pieces = Object.fromEntries([...d.room.pieces.values()].map((p) => [p.name, { x: p.x, y: p.y, ranks: ranks.get(p.name)! }]));
    return { ...set, plans: { [DEALT]: { ...set.plans[d.ask.layout]!, name: DEALT, pieces } }, slots: { [DEALT]: slots } };
  }
}

/** The name of the one plan in a dealt room's set. */
export const DEALT = 'dealt';
