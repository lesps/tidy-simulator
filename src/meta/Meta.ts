import { DEFAULT_STYLE, STYLES, StyleId } from '../data/furniture';
import { RUN_ROOMS } from '../data/rooms';
import { PERKS } from '../data/perks';
import { PLAN, planById, PlanNode, SPRING_PREFIX, springCost, springNode } from '../data/plan';
import { STARTER_TOOLS, TOOLS } from '../data/tools';
import { STARTER_TRINKETS, TRINKETS } from '../data/trinkets';
import { type Recent, readRecent } from '../gen/deal/Recent';
import { keepsakesForStars } from './Legacy';
import { readJson, Store } from './Store';

export const META_VERSION = 1;
const KEY = 'meta';

export interface Records {
  runs: number;
  runsWon: number;
  /** Highest heat of a finished run; -99 before any. */
  bestHeat: number;
  bestStreak: number;
  bestCoins: number;
}

/** What lasts between runs. Nothing here makes a level easier; it only widens choice. */
export interface MetaData {
  version: number;
  bought: string[];
  equipped: string[];
  perk: string | null;
  /** Item kinds she has put away at least once: the recipe box. */
  found: string[];
  /** `${areaId}@${heat tier}`: earned by 3-starring an area at that heat. */
  keepsakes: string[];
  /** Keepsakes earned by finishing runs, beyond the area ones. */
  bonusKeepsakes: number;
  /** Keepsakes carried over from the stars of the fixed Kitchen levels earlier versions had. */
  fromStars: number;
  records: Records;
  sound: boolean;
  /** How much the faces move: left out until picked, then the pick wins over the phone's reduce-motion. */
  movement?: 'none' | 'some' | 'lots';
  /** Room id -> the furniture style picked for it; rooms not listed use Classic. */
  furniture: Record<string, string>;
  /** Spring cleaning levels bought, and the level picked for the next run. */
  spring: number;
  springOn: number;
  /** What the last Kitchens were dealt, so that the next one is another room. */
  dealt?: Recent;
  /** When a backup was last exported, in ms. */
  lastExport: number | null;
}

export type BuyCheck = 'ok' | 'bought' | 'locked' | 'feat' | 'soon' | 'points';

/** Workload (heat) tiers for keepsakes: 3 stars at workload 4 earns the 0, 2 and 4 keepsakes for that area; spring cleaning takes them past 8. */
export const heatTiers = (heat: number) => Array.from({ length: Math.max(0, Math.floor(heat / 2)) + 1 }, (_, i) => i * 2);

export function emptyMeta(): MetaData {
  return {
    version: META_VERSION,
    bought: [],
    equipped: [],
    perk: null,
    found: [],
    keepsakes: [],
    bonusKeepsakes: 0,
    fromStars: 0,
    records: { runs: 0, runsWon: 0, bestHeat: -99, bestStreak: 0, bestCoins: 0 },
    sound: true,
    spring: 0,
    springOn: 0,
    lastExport: null,
    furniture: {},
  };
}

/** Keeps only known rooms and known styles. */
function cleanStyles(x: unknown): Record<string, string> {
  if (!x || typeof x !== 'object') return {};
  const rooms = new Set(RUN_ROOMS.map((r) => r.id));
  const out: Record<string, string> = {};
  for (const [room, style] of Object.entries(x as Record<string, unknown>)) if (rooms.has(room) && STYLES.some((s) => s.id === style)) out[room] = style as string;
  return out;
}

const strings = (x: unknown): string[] => (Array.isArray(x) ? [...new Set(x.filter((s): s is string => typeof s === 'string'))] : []);
const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? x : d);

export class Meta {
  data: MetaData;

  constructor(
    private readonly store: Store,
    /** Whether a room's art is all here, so it can be offered. */
    private readonly roomReady: (roomId: string) => boolean = () => true,
    /** Whether a furniture style's art is all here for a room. */
    private readonly styleReady: (roomId: string, style: string) => boolean = () => true,
  ) {
    this.data = Meta.clean(readJson(store, KEY));
    this.fitEquipped();
  }

  /** Keeps whatever is readable and known in saved data; ids this version doesn't know are dropped. */
  static clean(raw: unknown): MetaData {
    const d = emptyMeta();
    if (!raw || typeof raw !== 'object') return d;
    const r = raw as Partial<MetaData>;
    const rec = (r.records ?? {}) as Partial<Records>;
    const dealt = readRecent(r.dealt);
    return {
      version: META_VERSION,
      bought: strings(r.bought).filter((id) => planById(id)),
      equipped: strings(r.equipped).filter((id) => TRINKETS.some((t) => t.id === id)),
      perk: typeof r.perk === 'string' && PERKS.some((p) => p.id === r.perk) ? r.perk : null,
      found: strings(r.found),
      keepsakes: strings(r.keepsakes),
      bonusKeepsakes: Math.max(0, num(r.bonusKeepsakes, 0)),
      fromStars: Math.max(0, num(r.fromStars, 0)),
      records: {
        runs: num(rec.runs, 0),
        runsWon: num(rec.runsWon, 0),
        bestHeat: num(rec.bestHeat, -99),
        bestStreak: num(rec.bestStreak, 0),
        bestCoins: num(rec.bestCoins, 0),
      },
      sound: r.sound !== false,
      ...(r.movement === 'none' || r.movement === 'some' || r.movement === 'lots' ? { movement: r.movement } : {}),
      ...(dealt ? { dealt } : {}),
      lastExport: typeof r.lastExport === 'number' ? r.lastExport : null,
      furniture: cleanStyles(r.furniture),
      spring: Math.max(0, Math.floor(num(r.spring, 0))),
      springOn: Math.max(0, Math.min(Math.floor(num(r.springOn, 0)), Math.floor(num(r.spring, 0)))),
    };
  }

  /** Combines two saves without losing anything either one earned. */
  static merge(a: MetaData, b: MetaData): MetaData {
    const x = Meta.clean(a);
    const y = Meta.clean(b);
    return {
      ...x,
      ...(x.movement ?? y.movement ? { movement: x.movement ?? y.movement } : {}),
      bought: [...new Set([...x.bought, ...y.bought])],
      found: [...new Set([...x.found, ...y.found])],
      keepsakes: [...new Set([...x.keepsakes, ...y.keepsakes])],
      bonusKeepsakes: Math.max(x.bonusKeepsakes, y.bonusKeepsakes),
      furniture: { ...y.furniture, ...x.furniture },
      fromStars: Math.max(x.fromStars, y.fromStars),
      spring: Math.max(x.spring, y.spring),
      records: {
        runs: Math.max(x.records.runs, y.records.runs),
        runsWon: Math.max(x.records.runsWon, y.records.runsWon),
        bestHeat: Math.max(x.records.bestHeat, y.records.bestHeat),
        bestStreak: Math.max(x.records.bestStreak, y.records.bestStreak),
        bestCoins: Math.max(x.records.bestCoins, y.records.bestCoins),
      },
    };
  }

  save(): boolean {
    return this.store.save(KEY, JSON.stringify(this.data));
  }

  // ---- house plan ----

  get earned(): number {
    return this.data.keepsakes.length + this.data.bonusKeepsakes + this.data.fromStars;
  }

  /** Turns stars from the old fixed levels into keepsakes. Safe to call every start: it only ever adds. */
  absorbStars(stars: number): number {
    const due = keepsakesForStars(stars);
    if (due <= this.data.fromStars) return 0;
    const added = due - this.data.fromStars;
    this.data.fromStars = due;
    this.save();
    return added;
  }

  get spent(): number {
    let spring = 0;
    for (let i = 0; i < this.data.spring; i++) spring += springCost(i);
    return this.data.bought.reduce((s, id) => s + (planById(id)?.cost ?? 0), 0) + spring;
  }

  /** The next spring cleaning level to buy. */
  get springNode(): PlanNode {
    return springNode(this.data.spring);
  }

  /** Picks the spring cleaning level for the next run, from none up to what's bought. */
  setSpring(level: number): void {
    this.data.springOn = Math.max(0, Math.min(this.data.spring, Math.floor(level)));
    this.save();
  }

  /** Keepsakes free to spend on the plan. */
  get points(): number {
    return Math.max(0, this.earned - this.spent);
  }

  isBought(id: string): boolean {
    return this.data.bought.includes(id);
  }

  check(node: PlanNode): BuyCheck {
    if (node.unlock.type === 'spring') return node.id !== this.springNode.id ? 'bought' : this.points < node.cost ? 'points' : 'ok';
    if (this.isBought(node.id)) return 'bought';
    if (node.unlock.type === 'room' && !this.roomReady(node.unlock.id)) return 'soon';
    if (node.unlock.type === 'style' && !this.styleReady(node.unlock.room, node.unlock.style)) return 'soon';
    if (!node.requires.every((r) => this.isBought(r))) return 'locked';
    if (node.feat && this.data.records[node.feat.stat] < node.feat.min) return 'feat';
    if (this.points < node.cost) return 'points';
    return 'ok';
  }

  buy(id: string): boolean {
    if (id.startsWith(SPRING_PREFIX)) {
      if (id !== this.springNode.id || this.check(this.springNode) !== 'ok') return false;
      this.data.spring++;
      this.data.springOn = this.data.spring;
      this.save();
      return true;
    }
    const node = planById(id);
    if (!node || this.check(node) !== 'ok') return false;
    this.data.bought.push(id);
    this.save();
    return true;
  }

  private unlocked(type: string): string[] {
    return this.data.bought.flatMap((id) => {
      const u = planById(id)?.unlock;
      return u && u.type === type && 'id' in u ? [u.id] : [];
    });
  }

  get slots(): number {
    return 1 + this.data.bought.filter((id) => planById(id)?.unlock.type === 'slot').length;
  }

  get trinkets(): string[] {
    const open = new Set([...STARTER_TRINKETS, ...this.unlocked('trinket')]);
    return TRINKETS.filter((t) => open.has(t.id)).map((t) => t.id);
  }

  get tools(): string[] {
    const open = new Set([...STARTER_TOOLS, ...this.unlocked('tool')]);
    return TOOLS.filter((t) => open.has(t.id)).map((t) => t.id);
  }

  get perks(): string[] {
    const open = new Set(this.unlocked('perk'));
    return PERKS.filter((p) => open.has(p.id)).map((p) => p.id);
  }

  /** Rooms in the run deck: the Kitchen always, others once bought and drawn. */
  get rooms(): string[] {
    return ['kitchen', ...this.unlocked('room').filter((id) => this.roomReady(id))];
  }

  // ---- furniture ----

  /** Styles a room can use: Classic, plus any bought. */
  stylesFor(roomId: string): StyleId[] {
    const bought = new Set(
      this.data.bought.flatMap((id) => {
        const u = planById(id)?.unlock;
        return u?.type === 'style' && u.room === roomId ? [u.style] : [];
      }),
    );
    return STYLES.filter((s) => s.id === DEFAULT_STYLE || bought.has(s.id)).map((s) => s.id);
  }

  /** The style a room is furnished in now. */
  styleFor(roomId: string): StyleId {
    const pick = this.data.furniture[roomId] as StyleId | undefined;
    return pick && this.stylesFor(roomId).includes(pick) ? pick : DEFAULT_STYLE;
  }

  chooseStyle(roomId: string, style: string): boolean {
    if (!this.stylesFor(roomId).includes(style as StyleId)) return false;
    if (style === DEFAULT_STYLE) delete this.data.furniture[roomId];
    else this.data.furniture[roomId] = style;
    this.save();
    return true;
  }

  // ---- trinkets and perk for the next run ----

  toggleTrinket(id: string): boolean {
    const eq = this.data.equipped;
    if (eq.includes(id)) this.data.equipped = eq.filter((x) => x !== id);
    else if (this.trinkets.includes(id) && eq.length < this.slots) eq.push(id);
    else return false;
    this.save();
    return true;
  }

  /** Hangs a charm, or takes it off if it's on. A full rail swaps the last one hung for it, so it always goes on. */
  wear(id: string): boolean {
    const eq = this.data.equipped;
    if (!eq.includes(id) && this.trinkets.includes(id) && eq.length >= this.slots) eq.length = this.slots - 1;
    return this.toggleTrinket(id);
  }

  setPerk(id: string | null): void {
    this.data.perk = id && this.perks.includes(id) ? id : null;
    this.save();
  }

  private fitEquipped(): void {
    this.data.equipped = this.data.equipped.filter((id) => this.trinkets.includes(id)).slice(0, this.slots);
    if (this.data.perk && !this.perks.includes(this.data.perk)) this.data.perk = null;
  }

  // ---- recipe box, keepsakes and records ----

  /** Adds kinds to the recipe box; returns the ones that are new. */
  find(kinds: readonly string[]): string[] {
    const fresh = kinds.filter((k) => !this.data.found.includes(k));
    if (fresh.length === 0) return [];
    this.data.found.push(...fresh);
    this.save();
    return fresh;
  }

  isFound(kind: string): boolean {
    return this.data.found.includes(kind);
  }

  /** 3 stars at an area earns its keepsakes up to the run's heat tier. Returns how many are new. */
  /** Keepsakes for 3 stars at an area: one per workload tier, and a big room's worth of short stops' as many again. */
  awardKeepsakes(areaId: string, stars: number, heat: number, worth = 1): number {
    if (stars < 3) return 0;
    const ids = heatTiers(heat).flatMap((t) => Array.from({ length: Math.max(1, worth) }, (_, k) => (k === 0 ? `${areaId}@${t}` : `${areaId}#${k + 1}@${t}`)));
    const fresh = ids.filter((id) => !this.data.keepsakes.includes(id));
    if (fresh.length === 0) return 0;
    this.data.keepsakes.push(...fresh);
    this.save();
    return fresh.length;
  }

  hasKeepsake(areaId: string, tier = 0): boolean {
    return this.data.keepsakes.includes(`${areaId}@${tier}`);
  }

  noteStreak(streak: number): void {
    if (streak <= this.data.records.bestStreak) return;
    this.data.records.bestStreak = streak;
    this.save();
  }

  /** A finished run: a keepsake for getting through it, and records. */
  recordRun(won: boolean, heat: number, coins: number): number {
    const r = this.data.records;
    r.runs++;
    r.bestCoins = Math.max(r.bestCoins, coins);
    let bonus = 0;
    if (won) {
      r.runsWon++;
      r.bestHeat = Math.max(r.bestHeat, heat);
      bonus = 1;
      this.data.bonusKeepsakes += bonus;
    }
    this.save();
    return bonus;
  }

  setMovement(m: 'none' | 'some' | 'lots'): void {
    this.data.movement = m;
    this.save();
  }

  toggleSound(): boolean {
    this.data.sound = !this.data.sound;
    this.save();
    return this.data.sound;
  }

  markExported(at: number): void {
    this.data.lastExport = at;
    this.save();
  }

  /** All plan nodes, for the plan screen. */
  get plan(): readonly PlanNode[] {
    return [...PLAN, this.springNode];
  }
}
