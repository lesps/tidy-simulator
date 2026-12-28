import { DEFAULT_STYLE, STYLES, StyleId } from '../data/furniture';
import { RUN_ROOMS } from '../data/rooms';
import { plotsFor, priceOf, seedById, SEEDS, seedsOpen } from '../data/garden';
import { PLAN, planById, PlanNode } from '../data/plan';
import { SHOP_STOCK } from '../data/tools';
import { helpersIn, levelIn, TREE, treeById, TreeLevel, TreeNode } from '../data/tree';
import { STARTER_TRINKETS, TRINKETS } from '../data/trinkets';
import { type Recent, readRecent } from '../gen/deal/Recent';
import { keepsakesForStars } from './Legacy';
import { fromOldPlan, mergeOwned, type Owned } from './OldPlan';
import { readJson, Store } from './Store';

/** 2 since the upgrade tree (0.44): what the house plan sold moved there. */
export const META_VERSION = 2;
const KEY = 'meta';

export interface Records {
  runs: number;
  runsWon: number;
  /** Highest heat of a finished run; -99 before any. */
  bestHeat: number;
  bestStreak: number;
  /** The best score of a run, as it was played: the garden is added when it's shown. */
  bestScore: number;
}

/** What lasts between runs. */
export interface MetaData {
  version: number;
  bought: string[];
  /** Upgrade tree: levels owned, and keepsakes paid, by node. */
  tree: Record<string, number>;
  paid: Record<string, number>;
  /** The garden: what is planted on each patch, and the keepsakes it all cost. */
  garden: Record<string, string>;
  gardenPaid: number;
  /** The tree was done once, so the way to the garden stays open. */
  gate?: boolean;
  equipped: string[];
  /** Item kinds she has put away at least once: the recipe box. */
  found: string[];
  /** `${areaId}@${heat tier}`: a keepsake each, for 3 stars there in a run from before the upgrade tree. */
  keepsakes: string[];
  /** Areas left with 3 stars since: they flower in the window box, and pay nothing by themselves. */
  tidied: string[];
  /** Keepsakes paid by runs, beyond the area ones. */
  bonusKeepsakes: number;
  /** Keepsakes carried over from the stars of the fixed Kitchen levels earlier versions had. */
  fromStars: number;
  records: Records;
  sound: boolean;
  /** How much the faces move: left out until picked, then the pick wins over the phone's reduce-motion. */
  movement?: 'none' | 'some' | 'lots';
  /** Room id -> the furniture style picked for it; rooms not listed use Classic. */
  furniture: Record<string, string>;
  /** What the last Kitchens were dealt, so that the next one is another room. */
  dealt?: Recent;
  /** When a backup was last exported, in ms. */
  lastExport: number | null;
}

export type BuyCheck = 'ok' | 'bought' | 'locked' | 'soon' | 'points';

/** Workload (heat) tiers for keepsakes: 3 stars at workload 4 earns the 0, 2 and 4 keepsakes for that area; spring cleaning takes them past 8. */
export const heatTiers = (heat: number) => Array.from({ length: Math.max(0, Math.floor(heat / 2)) + 1 }, (_, i) => i * 2);

export function emptyMeta(): MetaData {
  return {
    version: META_VERSION,
    bought: [],
    tree: {},
    paid: {},
    garden: {},
    gardenPaid: 0,
    equipped: [],
    found: [],
    keepsakes: [],
    tidied: [],
    bonusKeepsakes: 0,
    fromStars: 0,
    records: { runs: 0, runsWon: 0, bestHeat: -99, bestStreak: 0, bestScore: 0 },
    sound: true,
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

/** Levels owned on the tree, as far as this version's tree goes. */
function cleanOwned(tree: unknown, paid: unknown): Owned {
  const out: Owned = { tree: {}, paid: {} };
  for (const n of TREE) {
    const level = Math.min(n.levels.length, Math.floor(num((tree as Record<string, unknown> | null)?.[n.id], 0)));
    if (level <= 0) continue;
    out.tree[n.id] = level;
    const cost = num((paid as Record<string, unknown> | null)?.[n.id], 0);
    if (cost > 0) out.paid[n.id] = cost;
  }
  return out;
}

/** Known pieces on patches the garden has, and what they cost. */
function cleanGarden(raw: unknown, paid: unknown): Pick<MetaData, 'garden' | 'gardenPaid'> {
  const all = raw && typeof raw === 'object' ? Object.entries(raw as Record<string, unknown>).filter(([, id]) => typeof id === 'string' && seedById(id)) : [];
  const last = plotsFor(all.length);
  const garden = Object.fromEntries(all.filter(([k]) => /^\d+$/.test(k) && Number(k) < last)) as Record<string, string>;
  return { garden, gardenPaid: Object.keys(garden).length ? Math.max(0, num(paid, 0)) : 0 };
}

const strings = (x: unknown): string[] => (Array.isArray(x) ? [...new Set(x.filter((s): s is string => typeof s === 'string'))] : []);
const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? x : d);

const gardenOf = (d: MetaData) => ({ garden: d.garden, gardenPaid: d.gardenPaid });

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
    this.openGate();
  }

  /** Keeps whatever is readable and known in saved data; ids this version doesn't know are dropped. */
  static clean(raw: unknown): MetaData {
    const d = emptyMeta();
    if (!raw || typeof raw !== 'object') return d;
    const r = raw as Partial<MetaData>;
    const rec = (r.records ?? {}) as Partial<Records>;
    const dealt = readRecent(r.dealt);
    const owned = r.tree && typeof r.tree === 'object' ? { tree: r.tree, paid: r.paid ?? {} } : fromOldPlan(strings(r.bought), num(rec.runs, 0));
    return {
      version: META_VERSION,
      bought: strings(r.bought).filter((id) => planById(id)),
      ...cleanOwned(owned.tree, owned.paid),
      ...cleanGarden(r.garden, r.gardenPaid),
      ...(r.gate === true ? { gate: true } : {}),
      equipped: strings(r.equipped).filter((id) => TRINKETS.some((t) => t.id === id)),
      found: strings(r.found),
      keepsakes: strings(r.keepsakes),
      tidied: strings(r.tidied),
      bonusKeepsakes: Math.max(0, num(r.bonusKeepsakes, 0)),
      fromStars: Math.max(0, num(r.fromStars, 0)),
      records: {
        runs: num(rec.runs, 0),
        runsWon: num(rec.runsWon, 0),
        bestHeat: num(rec.bestHeat, -99),
        bestStreak: num(rec.bestStreak, 0),
        bestScore: Math.max(0, num(rec.bestScore, 0)),
      },
      sound: r.sound !== false,
      ...(r.movement === 'none' || r.movement === 'some' || r.movement === 'lots' ? { movement: r.movement } : {}),
      ...(dealt ? { dealt } : {}),
      lastExport: typeof r.lastExport === 'number' ? r.lastExport : null,
      furniture: cleanStyles(r.furniture),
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
      ...mergeOwned(x, y),
      // Two gardens can't be planted on one lawn: the fuller one stays, with what it cost.
      ...gardenOf(Object.keys(y.garden).length > Object.keys(x.garden).length ? y : x),
      ...(x.gate || y.gate ? { gate: true } : {}),
      found: [...new Set([...x.found, ...y.found])],
      keepsakes: [...new Set([...x.keepsakes, ...y.keepsakes])],
      tidied: [...new Set([...x.tidied, ...y.tidied])],
      bonusKeepsakes: Math.max(x.bonusKeepsakes, y.bonusKeepsakes),
      furniture: { ...y.furniture, ...x.furniture },
      fromStars: Math.max(x.fromStars, y.fromStars),
      records: {
        runs: Math.max(x.records.runs, y.records.runs),
        runsWon: Math.max(x.records.runsWon, y.records.runsWon),
        bestHeat: Math.max(x.records.bestHeat, y.records.bestHeat),
        bestStreak: Math.max(x.records.bestStreak, y.records.bestStreak),
        bestScore: Math.max(x.records.bestScore, y.records.bestScore),
      },
    };
  }

  save(): boolean {
    return this.store.save(KEY, JSON.stringify(this.data));
  }

  // ---- keepsakes ----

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
    const tree = Object.values(this.data.paid).reduce((sum, n) => sum + n, 0);
    return this.data.bought.reduce((sum, id) => sum + (planById(id)?.cost ?? 0), 0) + tree + this.data.gardenPaid;
  }

  /** Keepsakes free to spend. */
  get points(): number {
    return Math.max(0, this.earned - this.spent);
  }

  // ---- upgrade tree ----

  /** The level owned of a node on the upgrade tree. */
  level(id: string): number {
    const n = treeById(id);
    return n ? levelIn(this.data.tree, n) : 0;
  }

  /** Whether a node has grown far enough to be seen: it's owned, or what it grows from is. */
  shown(n: TreeNode): boolean {
    return this.level(n.id) > 0 || !n.from || this.level(n.from) > 0;
  }

  /** What a node grows into next, or null when it's fully grown. */
  nextLevel(n: TreeNode): TreeLevel | null {
    return n.levels[this.level(n.id)] ?? null;
  }

  canGrow(n: TreeNode): boolean {
    const next = this.nextLevel(n);
    return !!next && this.shown(n) && this.points >= next.cost;
  }

  /** Spends keepsakes on a node's next level. A new charm goes on by itself while there's a hook free. */
  grow(id: string): boolean {
    const n = treeById(id);
    if (!n || !this.canGrow(n)) return false;
    const { cost } = this.nextLevel(n)!;
    this.data.tree[id] = this.level(id) + 1;
    this.data.paid[id] = (this.data.paid[id] ?? 0) + cost;
    if (n.charm && this.data.equipped.length < this.slots) this.data.equipped.push(n.charm);
    this.openGate();
    this.save();
    return true;
  }

  /** The helpers a run starts with. */
  get helpers(): Record<string, number> {
    return helpersIn(this.data.tree);
  }

  // ---- garden ----

  /** Whether everything on the tree that can be had is. */
  get treeDone(): boolean {
    return TREE.every((n) => this.level(n.id) >= n.levels.length);
  }

  /** The garden opens once every helper and charm is grown, and then stays open. Furniture doesn't count, so new pieces never push it further away. */
  private openGate(): void {
    if (TREE.every((n) => n.bough === 'kitchen' || this.level(n.id) >= n.levels.length)) this.data.gate = true;
  }

  get gardenOpen(): boolean {
    return this.data.gate === true;
  }

  /** Pieces in the garden: each adds to every score. */
  get planted(): number {
    return Object.keys(this.data.garden).length;
  }

  get plots(): number {
    return plotsFor(this.planted);
  }

  get plantPrice(): number {
    return priceOf(this.planted);
  }

  /** The first patch with nothing on it: there always is one. */
  get nextPlot(): number {
    for (let i = 0; ; i++) if (!(i in this.data.garden)) return i;
  }

  /** Puts a piece on a patch. A new one is paid for; one patch's piece can be swapped for another for nothing. */
  plant(plot: number, seed: string): boolean {
    const n = this.planted;
    const i = SEEDS.findIndex((s) => s.id === seed);
    if (!this.gardenOpen || i < 0 || i >= seedsOpen(n) || !Number.isInteger(plot) || plot < 0 || plot >= this.plots) return false;
    if (!(plot in this.data.garden)) {
      if (this.points < this.plantPrice) return false;
      this.data.gardenPaid += this.plantPrice;
    }
    this.data.garden[plot] = seed;
    this.save();
    return true;
  }

  // ---- house plan (rooms and furniture styles, for the old square-on game) ----

  isBought(id: string): boolean {
    return this.data.bought.includes(id);
  }

  check(node: PlanNode): BuyCheck {
    if (this.isBought(node.id)) return 'bought';
    if (node.unlock.type === 'room' && !this.roomReady(node.unlock.id)) return 'soon';
    if (node.unlock.type === 'style' && !this.styleReady(node.unlock.room, node.unlock.style)) return 'soon';
    if (!node.requires.every((r) => this.isBought(r))) return 'locked';
    if (this.points < node.cost) return 'points';
    return 'ok';
  }

  buy(id: string): boolean {
    const node = planById(id);
    if (!node || this.check(node) !== 'ok') return false;
    this.data.bought.push(id);
    this.save();
    return true;
  }

  /** Hooks for charms. */
  get slots(): number {
    return 1 + TREE.reduce((sum, n) => sum + (n.hooks ? this.level(n.id) : 0), 0);
  }

  /** Charms owned: two from the start, the rest from the tree. */
  get trinkets(): string[] {
    const open = new Set([...STARTER_TRINKETS, ...TREE.flatMap((n) => (n.charm && this.level(n.id) > 0 ? [n.charm] : []))]);
    return TRINKETS.filter((t) => open.has(t.id)).map((t) => t.id);
  }

  /** What the shop can offer. */
  get tools(): string[] {
    return [...SHOP_STOCK];
  }

  /** Rooms in the run deck: the Kitchen always, others once bought and drawn. */
  get rooms(): string[] {
    const open = this.data.bought.flatMap((id) => {
      const u = planById(id)?.unlock;
      return u?.type === 'room' ? [u.id] : [];
    });
    return ['kitchen', ...open.filter((id) => this.roomReady(id))];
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

  // ---- charms for the next run ----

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

  private fitEquipped(): void {
    this.data.equipped = this.data.equipped.filter((id) => this.trinkets.includes(id)).slice(0, this.slots);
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

  /** Keepsakes for 3 stars at an area, for a run from before the upgrade tree: one per workload tier, and a big room's worth of short stops' as many again. */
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
    return this.data.keepsakes.includes(`${areaId}@${tier}`) || (tier === 0 && this.data.tidied.includes(areaId));
  }

  /** An area left with 3 stars: it flowers in the window box from then on. */
  noteTidied(areaId: string, stars: number): void {
    if (stars < 3 || this.hasKeepsake(areaId)) return;
    this.data.tidied.push(areaId);
    this.save();
  }

  noteStreak(streak: number): void {
    if (streak <= this.data.records.bestStreak) return;
    this.data.records.bestStreak = streak;
    this.save();
  }

  /** A run that's over: its records, its score as it was played, and what it pays. One from before the upgrade tree pays a keepsake for getting through it. */
  recordRun(won: boolean, workload: number, pay: number = won ? 1 : 0, score = 0): number {
    const r = this.data.records;
    r.runs++;
    if (won) {
      r.runsWon++;
      r.bestHeat = Math.max(r.bestHeat, workload);
    }
    r.bestScore = Math.max(r.bestScore, score);
    this.data.bonusKeepsakes += pay;
    this.save();
    return pay;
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
    return PLAN;
  }
}
