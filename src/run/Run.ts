import { perkById } from '../data/perks';
import { MAX_LIVES, StopTag, stopTag, YARD_SALE } from '../data/route';
import { toolById, TOOLS } from '../data/tools';
import { furnishingsIn } from '../data/furnishings';
import { helpersIn, TreeLevels, withHelpers } from '../data/tree';
import { trinketById } from '../data/trinkets';
import type { BigStopShape } from '../gen/BigStop';
import { type Recent, readRecent } from '../gen/deal/Recent';
import { DifficultyCurve, DifficultyProfile } from '../gen/DifficultyCurve';
import { LevelSpec } from '../gen/LevelGenerator';
import { Rng } from '../gen/Rng';
import { SessionState } from '../meta/PlaySession';
import { Area } from '../meta/Room';
import { makeRoute, RouteNode } from './Route';
import { BIG_LIMITS, coinMultiplier, foldConfig, foldProfile, heatOf, LIMITS, Modifier, RunConfig, springModifier, workloadOf } from './Modifier';
import { Pay, payFor } from './Pay';
import { type Marks, type Score, scoreOf } from './Score';
import { StopTally } from './Scorer';
import { makeOffers, Offer, rerollCost } from './Shop';

/**
 * The saved-run format. Bump it only when an older save can't be read as is, and add a step to
 * RUN_MIGRATIONS that turns the old shape into the new one. A save with no path up to this
 * version (or from a newer one) is erased on load; keepsakes and unlocks live elsewhere and stay.
 */
export const RUN_VERSION = 1;

type Migration = (s: Record<string, unknown>) => Record<string, unknown>;

/** Step N turns a version-N save into a version N+1 save. Every save since runs began is version 1, so there are none yet. */
export const RUN_MIGRATIONS: Readonly<Record<number, Migration>> = {};

/** Brings a saved run up to RUN_VERSION one step at a time, or null when it can't get there. */
export function migrateRun(raw: unknown, steps: Readonly<Record<number, Migration>> = RUN_MIGRATIONS): unknown {
  if (!raw || typeof raw !== 'object') return null;
  let s = raw as Record<string, unknown>;
  let v = s.version;
  if (typeof v !== 'number' || v > RUN_VERSION) return null;
  while (v < RUN_VERSION) {
    const step = steps[v];
    if (!step) return null;
    s = step(s);
    v++;
    s = { ...s, version: v };
  }
  return s;
}

/**
 * map: looking at the next stop. playing: in a level. shop: between stops.
 * won: every stop done. lost: a level was lost with no lives left.
 */
export type RunStatus = 'map' | 'playing' | 'shop' | 'won' | 'lost';

export interface StopResult {
  area: string;
  /** The stop's badge, when it had one. */
  tag?: string;
  stars: number;
  coins: number;
  lost: boolean;
}

/** Everything about a run, as plain data, saved after every change. */
export interface RunState {
  version: number;
  seed: string;
  trinkets: string[];
  perk: string | null;
  /** Tools the shop can offer, fixed when the run starts. */
  pool: string[];
  /** Area ids, one per stop; the last is the final stop. Stops not reached yet hold their row's first choice. */
  areas: string[];
  /** The route: a row of stops to choose from for each stop of the run. Absent in runs from before 0.15. */
  route?: RouteNode[][];
  /** Which stop of each row was chosen, as far as the run has got. */
  path?: number[];
  /** Spring cleaning level the run was started at: workload on top of the house rules. */
  spring?: number;
  /** One tool at this shop is free (an Heirloom stop with 3 stars); gone once it's bought or the shop is left. */
  freebie?: boolean;
  stop: number;
  coins: number;
  tools: Record<string, number>;
  lives: number;
  status: RunStatus;
  offers: Offer[];
  rerolls: number;
  results: StopResult[];
  bestStreak: number;
  /** The level in progress, saved after every move. */
  level: SessionState | null;
  /** Which version of the level maker laid out the stop in progress; absent before 0.12.3. */
  layout?: number;
  scorer: (StopTally & { streak: number }) | null;
  /** A first run: easier stops, and the first one teaches the basics. */
  gentle?: boolean;
  /** The area played as a big room, a long stop worth several short ones, when the run has one. */
  big?: string;
  /** The shop is open partway through the stop in progress; leaving it goes back to the stop. */
  midway?: boolean;
  /** Breaks taken in the stop in progress. */
  breaks?: number;
  /** What the stop in progress has already paid for at its breaks, so the end pays only the rest. */
  paid?: Pick<StopTally, 'combos' | 'sweets' | 'fromTray' | 'sets' | 'parks'>;
  /** Coins the stop in progress has paid at its breaks. */
  partCoins?: number;
  /** How far through the run, in short stops: a big room counts as BIG_UNITS, a third at a time. */
  progress?: number;
  /** The big room's plan for each stop, when the run is only the big room. */
  plans?: string[];
  /** The big room is a smaller cut of its plan (Quick tidy). */
  small?: boolean;
  /** Nothing has been put away in it yet: it can be swapped for another, or for the run before it, as if it never was. */
  fresh?: boolean;
  /** How many of the tools that change the board (Bigger tray, Wider counter) the stop in progress already has. */
  fitted?: { tray: number; window: number };
  /** The run's one free tool for a spotless third has been given. */
  heirloomGiven?: boolean;
  /** Its big room is at the higher, turned camera (runs from 0.27 on); older runs keep the square-on room. */
  turned?: boolean;
  /** Which set of turned plans it started on, from the second (0.28) on; a turned run without one keeps the first. */
  turnedSet?: number;
  /** Its baskets ask for a category and a number (runs from 0.29 on); older runs keep baskets of kinds to the end. */
  sorting?: boolean;
  /** A drawn stack's place holds one thing of its kind, not a stack of three (runs from 0.35 on). */
  singles?: boolean;
  /** Covered is what the eye sees (runs from 0.38 on); older runs keep the rule they began with. */
  eye?: boolean;
  /** Some things fit two baskets (runs of 0.42 to 0.44); all others keep one basket for each. */
  two?: boolean;
  /** Its Kitchens are dealt from the deck of scenes (runs from 0.43 on); older runs keep the art side's plans. */
  dealt?: boolean;
  /** What was dealt lately, for its next Kitchen to differ from. */
  recent?: Recent;
  /**
   * The helpers owned on the upgrade tree when it started (runs from 0.44 on, even with none): its parts and
   * workload pay keepsakes, and coins are the same at any workload. Older runs keep the rules they began with.
   */
  tree?: Record<string, number>;
  /** Parts of its Kitchens finished: a keepsake each. */
  parts?: number;
  /** Nothing stops it and nothing is for sale: no shop and no coins (runs from 0.45 on). Older runs keep both. */
  flows?: boolean;
  /** It's scored when it's over (runs from 0.46 on), and what each Kitchen finished or lost earned. */
  scores?: boolean;
  marks?: Marks[];
}

export interface RunSetup {
  seed: string;
  gentle?: boolean;
  trinkets: string[];
  perk: string | null;
  areas: readonly Area[];
  pool: string[];
  /** Spring cleaning level, 0 or absent for none. */
  spring?: number;
  /** An area to play as one big room: the run then has fewer, longer stops. */
  big?: string;
  /** The run is only the big room: one stop, or two with Long lease. */
  only?: boolean;
  /** Which of the big room's plans each stop uses, in turn. */
  plans?: string[];
  /** The big room is at the turned camera. */
  turned?: boolean;
  /** Which set of turned plans. */
  turnedSet?: number;
  /** Baskets ask for a category and a number. */
  sorting?: boolean;
  /** No stacks of three: each drawn stack's place holds one thing. */
  singles?: boolean;
  /** Covered is what the eye sees. */
  eye?: boolean;
  /** Some things fit two baskets (runs of 0.42 to 0.44). */
  two?: boolean;
  /** Kitchens dealt from the deck of scenes. */
  dealt?: boolean;
  /** What was dealt lately, in earlier runs. */
  recent?: Recent;
  /** Levels owned on the upgrade tree. */
  tree?: TreeLevels;
  /** No shop and no coins. */
  flows?: boolean;
  /** Scored when it's over. */
  scores?: boolean;
}

/** A big room is as long as this many short stops; a run with one has that many fewer rows less one. */
export const BIG_UNITS = 4;

/** How hard the big room is when it is the whole run, and how much harder a second one (Long lease). */
export { DEEP_CLEAN_HARDER } from '../data/trinkets';
export const BIG_T = 0.42;
/** The turned Kitchen leaves out things hidden behind others, so it starts this much harder to match. */
export const TURNED_HARDER = 0.13;
export const BIG_STEP = 0.05;
/** The smaller cut of the room (Quick tidy) is easier for its size, so it's made this much messier on top. */
export const SMALL_HARDER = 0.12;
/** Two Kitchens (Long lease) are long: both start this much less messy. */
export const LONG_EASIER = 0.14;
/** The same two with sorting baskets, which leave more of a small room wanted at once and grade easier in a long one. */
export const SORT_SMALL_HARDER = 0.14;
export const SORT_LONG_EASIER = 0.06;
/**
 * Covered by the eye's rule (runs from 0.38) frees more things at the start, so the stop grades easier
 * and the generator makes it harder in ways a casual run feels more: it starts this much easier to match.
 * Kept small enough that the tray stays as it was (4 slots from workload 0.3).
 */
export const EYE_EASIER = 0;
/**
 * Runs where some things fit two baskets: easier by this much, since moving a place between baskets to
 * keep the room finishable costs the simulated player a little. Not in a dealt Kitchen, which is easy enough.
 */
export const TWO_EASIER = 0.04;
/** The grade those stops aim for, this much easier: the room builder holds a stop to its grade, so the grade is what moves wins. */
export const EYE_BAND = 0;
/** Those stops' baskets ask for things more in the order they come free, and plan for a slot of slack in the tray. */
export const EYE_ORDER = 1;
export const EYE_SLACK = 0;
/**
 * Tray slots those runs add to the curve's (4 in an ordinary Kitchen run): clearing what stands in front of a
 * wanted thing goes to the tray, which the old rule never asked. 0 switches back to 4. A first run keeps its 6.
 */
export const EYE_TRAY = 1;
/**
 * How messy a dealt Kitchen is, 0 calm to 1 chaotic: a first run, an ordinary one, this much more for a
 * second Kitchen (Long lease), and this much more for each point of `hardness` house rules and spring cleaning add.
 */
export const MESS = { first: 0.1, plain: 0.7, second: 0.15, perHardness: 0.8 };
/** The grade a dealt Kitchen aims for before house rules: an ordinary run is easy, and house rules are where the challenge is. */
export const DEALT_BAND: [number, number] = [0.55, 1];
/** The stop count runs start from; house rules that add or take away stops are read against it. */
const BASE_STOPS = 5;

const curve = new DifficultyCurve();
/** Coins every finished stop pays before stars and combos. */
export const BASE_PAY = 3;
/** Sweet tooth pays a coin for this many sweets put away. */
export const SWEETS_PER_COIN = 3;

const earnedBy = (t: StopTally): Marks => ({ baskets: t.points ?? 0, clean: t.clean ?? 0 });
const marksOf = (raw: unknown): Marks[] => (Array.isArray(raw) ? raw : []).flatMap((m) => (m && typeof m.baskets === 'number' && typeof m.clean === 'number' ? [{ baskets: m.baskets, clean: m.clean }] : []));

/** One trip through the house: the big Kitchen, or two; before 0.22 a handful of stops that ramp up, and before 0.45 a shop between each. */
export class Run {
  private constructor(readonly state: RunState) {}

  static start(s: RunSetup): Run {
    const tree = s.tree && helpersIn(s.tree);
    const mods = modsOf(s.trinkets, s.perk, s.spring ?? 0, tree);
    const config = foldConfig(mods);
    // With a big room the run keeps about its length in moves: the big room takes the place of
    // BIG_UNITS short stops, in the middle row, and short stops come before and after it.
    const only = !!s.only && !!s.big && s.areas.some((a) => a.id === s.big);
    const big = only || (s.big && s.areas.some((a) => a.id === s.big) && s.areas.some((a) => a.id !== s.big)) ? s.big : undefined;
    // A run that is only the big room: one stop, a second (harder, paying double) with more stops,
    // a smaller cut of the room with fewer. No route to choose: Play goes straight in.
    const kitchens = config.stops >= BASE_STOPS + 2 ? 2 : 1;
    // Otherwise the big room takes the place of BIG_UNITS short stops, in the middle row.
    const rows = big ? Math.max(2, config.stops + 1 - (BIG_UNITS - 1)) : config.stops + 1;
    const route: RouteNode[][] = only
      ? Array.from({ length: kitchens }, (_, i) => [{ area: big!, tag: 'plain' as const, next: i + 1 < kitchens ? [0] : [] }])
      : makeRoute(s.areas, rows, Rng.fromString(`run:${s.seed}:deck`), s.gentle, big ? { area: big, at: rows === 2 ? 1 : Math.floor((rows - 1) / 2) } : undefined);
    const areas = route.map((row) => row[0]!.area);
    const tools: Record<string, number> = {};
    for (const [id, n] of Object.entries(config.startTools)) {
      const t = toolById(id);
      if (t) tools[id] = Math.min(t.max, n);
    }
    return new Run({
      version: RUN_VERSION,
      seed: s.seed,
      trinkets: [...s.trinkets],
      perk: s.perk,
      pool: s.pool.filter((id) => toolById(id)),
      areas,
      route,
      path: [0],
      ...(s.spring ? { spring: s.spring } : {}),
      stop: 0,
      coins: config.startCoins,
      tools,
      lives: config.lives,
      status: 'map',
      offers: [],
      rerolls: 0,
      results: [],
      bestStreak: 0,
      level: null,
      scorer: null,
      fresh: true,
      ...(tree ? { tree } : {}),
      ...(s.gentle ? { gentle: true } : {}),
      ...(big ? { big } : {}),
      ...(only && s.plans?.length ? { plans: areas.map((_, i) => s.plans![i % s.plans!.length]!) } : {}),
      ...(only && config.stops < BASE_STOPS ? { small: true } : {}),
      ...(only && s.turned ? { turned: true, ...(s.turnedSet ? { turnedSet: s.turnedSet } : {}) } : {}),
      ...(only && s.turned && s.sorting ? { sorting: true } : {}),
      ...(only && s.turned && s.singles ? { singles: true } : {}),
      ...(only && s.turned && s.eye ? { eye: true } : {}),
      ...(only && s.turned && s.eye && s.two ? { two: true } : {}),
      ...(only && s.turned && s.dealt ? { dealt: true, ...(s.recent ? { recent: s.recent } : {}) } : {}),
      ...(only && s.flows && tree ? { flows: true, ...(s.scores ? { scores: true } : {}) } : {}),
    });
  }

  /** Rebuilds a saved run, or null when the data isn't a run this version can read. */
  static fromState(raw: unknown, knownAreas: ReadonlySet<string>): Run | null {
    const s = migrateRun(raw) as Partial<RunState> | null;
    if (!s) return null;
    if (s.version !== RUN_VERSION || typeof s.seed !== 'string' || !Array.isArray(s.areas) || typeof s.stop !== 'number') return null;
    if (!s.areas.every((a) => knownAreas.has(a))) return null;
    const statuses: RunStatus[] = ['map', 'playing', 'shop', 'won', 'lost'];
    if (!statuses.includes(s.status as RunStatus)) return null;
    const state: RunState = {
      version: RUN_VERSION,
      seed: s.seed,
      trinkets: (s.trinkets ?? []).filter((id) => trinketById(id)),
      perk: s.perk && perkById(s.perk) ? s.perk : null,
      pool: (s.pool ?? []).filter((id) => toolById(id)),
      areas: s.areas,
      ...routeOf(s, knownAreas),
      ...(s.freebie === true ? { freebie: true } : {}),
      ...(typeof s.spring === 'number' && s.spring > 0 ? { spring: Math.floor(s.spring) } : {}),
      stop: Math.max(0, Math.min(s.stop, s.areas.length - 1)),
      coins: Math.max(0, s.coins ?? 0),
      tools: Object.fromEntries(Object.entries(s.tools ?? {}).filter(([id, n]) => toolById(id) && typeof n === 'number' && n > 0)),
      lives: Math.max(0, s.lives ?? 0),
      status: s.status as RunStatus,
      offers: (s.offers ?? []).filter((o) => toolById(o.toolId)),
      rerolls: s.rerolls ?? 0,
      results: s.results ?? [],
      bestStreak: s.bestStreak ?? 0,
      level: s.level ?? null,
      ...(typeof s.layout === 'number' ? { layout: s.layout } : {}),
      scorer: s.scorer ?? null,
      ...(s.gentle === true ? { gentle: true } : {}),
      ...(typeof s.big === 'string' && knownAreas.has(s.big) ? { big: s.big } : {}),
      ...(s.midway === true && s.level ? { midway: true } : {}),
      ...(typeof s.breaks === 'number' && s.breaks > 0 ? { breaks: s.breaks } : {}),
      ...(s.paid && typeof s.paid === 'object' ? { paid: s.paid } : {}),
      ...(typeof s.partCoins === 'number' && s.partCoins > 0 ? { partCoins: s.partCoins } : {}),
      ...(typeof s.progress === 'number' && s.progress > 0 ? { progress: s.progress } : {}),
      ...(Array.isArray(s.plans) && s.plans.every((p) => typeof p === 'string') && s.plans.length ? { plans: s.plans } : {}),
      ...(s.small === true ? { small: true } : {}),
      ...(s.fresh === true ? { fresh: true } : {}),
      ...(s.heirloomGiven === true ? { heirloomGiven: true } : {}),
      ...(s.turned === true ? { turned: true } : {}),
      ...(s.turned === true && typeof s.turnedSet === 'number' && s.turnedSet > 1 ? { turnedSet: Math.floor(s.turnedSet) } : {}),
      ...(s.turned === true && s.sorting === true ? { sorting: true } : {}),
      ...(s.turned === true && s.singles === true ? { singles: true } : {}),
      ...(s.turned === true && s.eye === true ? { eye: true } : {}),
      ...(s.turned === true && s.eye === true && s.two === true ? { two: true } : {}),
      ...(s.turned === true && s.dealt === true ? { dealt: true, ...recentOf(s.recent) } : {}),
      ...(s.tree && typeof s.tree === 'object' ? { tree: helpersIn(s.tree) } : {}),
      ...(typeof s.parts === 'number' && s.parts > 0 ? { parts: Math.floor(s.parts) } : {}),
      ...(s.flows === true ? { flows: true } : {}),
      ...(s.flows === true && s.scores === true ? { scores: true, marks: marksOf(s.marks) } : {}),
    };
    if (state.level) {
      // Before 0.23.1, what was bought at a break never reached the room in progress. In a run's first big
      // room that is every one held, so those are still to be fitted.
      const all = !state.big || state.stop > 0;
      const n = (id: string) => (all ? (state.tools[id] ?? 0) : 0);
      state.fitted = s.fitted && typeof s.fitted.tray === 'number' && typeof s.fitted.window === 'number' ? { ...s.fitted } : { tray: n('bigger_tray'), window: n('wider_counter') };
    }
    if (state.status === 'playing' && !state.level) state.status = 'map';
    const run = new Run(state);
    if (state.big && !s.fitted && state.status === 'playing') run.fitLevel();
    return run;
  }

  toState(): RunState {
    return structuredClone(this.state);
  }

  get mods(): Modifier[] {
    return modsOf(this.state.trinkets, this.state.perk, this.state.spring ?? 0, this.state.tree);
  }

  get config(): RunConfig {
    return foldConfig(this.mods);
  }

  get heat(): number {
    return heatOf(this.mods);
  }

  /** What its charms add up to, as players see it. */
  get workload(): number {
    return this.state.tree ? workloadOf(this.mods) : this.heat;
  }

  /** What coins are multiplied by: workload pays keepsakes instead since the upgrade tree. */
  get multiplier(): number {
    return this.state.tree ? 1 : coinMultiplier(this.heat);
  }

  /** The keepsakes it pays once it's over, won or not; null for a run from before the upgrade tree. */
  get pay(): Pay | null {
    const s = this.state;
    if (!s.tree) return null;
    const won = s.status === 'won';
    // In the big Kitchen alone each Kitchen tidied pays its workload; a run of short stops pays it once.
    const kitchens = this.onlyBig ? s.results.filter((r) => !r.lost).length : won ? 1 : 0;
    return payFor({ parts: s.parts ?? 0, kitchens, workload: this.workload, coins: won ? s.coins : 0, jar: this.config.jar });
  }

  /** Whether it runs from start to end with no shop and no coins. */
  get flows(): boolean {
    return this.state.flows === true;
  }

  /** What it has scored so far, the Kitchen under way included; null for a run from before there were scores. */
  get score(): Score | null {
    const s = this.state;
    if (!s.scores) return null;
    return scoreOf([...(s.marks ?? []), ...(s.scorer ? [earnedBy(s.scorer)] : [])], this.workload);
  }

  /** Keeps what a Kitchen earned, for the score at the end. */
  private mark(t: StopTally | null): void {
    if (this.state.scores && t) (this.state.marks ??= []).push(earnedBy(t));
  }

  /** Whether what the next basket wants is shown. */
  get showsNext(): boolean {
    return this.config.list;
  }

  get stopCount(): number {
    return this.state.areas.length;
  }

  get isFinal(): boolean {
    return this.state.stop === this.stopCount - 1;
  }

  get isOver(): boolean {
    return this.state.status === 'won' || this.state.status === 'lost';
  }

  get area(): string {
    return this.state.areas[this.state.stop]!;
  }

  /** Stops in a row of the route that the path so far can reach; one, the stop itself, without a route. */
  choicesAt(stop = this.state.stop): number[] {
    const route = this.state.route;
    if (!route) return [0];
    if (stop === 0) return route[0]!.map((_, i) => i);
    const before = route[stop - 1]![this.state.path?.[stop - 1] ?? 0];
    return before ? before.next : [0];
  }

  /** The stop chosen in a row (or the first it can reach), if the run has a route. */
  nodeAt(stop = this.state.stop): RouteNode | null {
    const route = this.state.route;
    if (!route) return null;
    return route[stop]?.[this.state.path?.[stop] ?? this.choicesAt(stop)[0]!] ?? null;
  }

  /** The badge on a stop. */
  tagAt(stop = this.state.stop): StopTag {
    return stopTag(this.nodeAt(stop)?.tag);
  }

  /** Picks the next stop from those the path can reach. */
  choose(i: number): boolean {
    const s = this.state;
    if (s.status !== 'map' || !s.route || !this.choicesAt().includes(i)) return false;
    (s.path ??= [])[s.stop] = i;
    s.areas[s.stop] = s.route[s.stop]![i]!.area;
    return true;
  }

  held(id: string): number {
    return this.state.tools[id] ?? 0;
  }

  /** Keepsakes 3 stars at this stop earns per workload tier: a big room stands for BIG_UNITS stops, its smaller cut for half. */
  get keepsakeWorth(): number {
    return this.isBig ? (this.state.small ? BIG_UNITS / 2 : BIG_UNITS) : 1;
  }

  /** Whether nothing has been put away in this run yet. */
  get fresh(): boolean {
    return this.state.fresh === true;
  }

  /** The first thing was put away: the run counts from here. */
  begin(): void {
    delete this.state.fresh;
  }

  /** Whether the run is only the big room, with no short stops. */
  get onlyBig(): boolean {
    return !!this.state.big && this.state.areas.every((a) => a === this.state.big);
  }

  /** The big room's plan at a stop, when the run chose them. */
  planFor(stop = this.state.stop): string | undefined {
    return this.state.plans?.[stop];
  }

  /** How messy a dealt Kitchen is at a stop. */
  messFor(stop = this.state.stop): number {
    if (this.state.gentle) return MESS.first;
    return Math.min(1, Math.max(0, MESS.plain + MESS.second * stop + MESS.perHardness * this.config.hardness + this.config.mess));
  }

  /** How the big room at a stop is made: its camera, plan, rules and, for a dealt one, the deal. */
  bigShape(stop = this.state.stop): BigStopShape {
    const s = this.state;
    const owns = furnishingsIn(s.tree ?? {});
    return {
      plan: this.planFor(stop),
      small: s.small,
      turned: s.turned,
      set: s.turnedSet,
      categories: s.sorting,
      singles: s.singles,
      eye: s.eye,
      two: s.two,
      ...(s.dealt ? { deal: { seed: this.seedFor(stop), layout: this.planFor(stop) ?? 'a', mess: this.messFor(stop), ...(s.recent ? { recent: s.recent } : {}), ...(owns.length ? { owns } : {}) } } : {}),
    };
  }

  /** Remembers what its Kitchen was dealt, so that a second one is another room. */
  noteDealt(recent?: Recent): void {
    if (this.state.dealt && recent) this.state.recent = recent;
  }

  /** The difficulty for a stop: a ramp across the run, the final stop a step harder, then the trinkets. */
  profileFor(stop = this.state.stop): DifficultyProfile {
    const n = this.stopCount - 1;
    const ramp = n > 1 ? Math.min(stop, n - 1) / (n - 1) : 0;
    const final = stop >= n;
    const raw = this.onlyBig
      ? Math.min(1, Math.max(0, BIG_T + (this.state.turned ? TURNED_HARDER : 0) + BIG_STEP * stop + this.config.hardness + (this.state.small && !this.state.dealt ? (this.state.sorting ? SORT_SMALL_HARDER : SMALL_HARDER) : 0) - (this.state.areas.length > 1 ? (this.state.sorting ? SORT_LONG_EASIER : LONG_EASIER) : 0) - (this.state.eye ? EYE_EASIER : 0) - (this.state.two && !this.state.dealt ? TWO_EASIER : 0)))
      : Math.min(1, Math.max(0, 0.05 + 0.5 * ramp + this.config.hardness + this.tagAt(stop).hardness + (final ? 0.12 : 0)));
    // A first run stays easy all the way through: the same climb, at half the height.
    const t = this.state.gentle ? Math.max(0, raw * 0.5) : raw;
    const p = curve.profileAt(t);
    // Runs keep levels short, so a stop fits in a few spare minutes.
    // A big, deep heap: more baskets and a denser pile than the curve's own, still sized for a short stop.
    const band: [number, number] = this.state.dealt ? DEALT_BAND : this.state.eye ? [Math.min(1, p.targetBand[0] + EYE_BAND), Math.min(1, p.targetBand[1] + EYE_BAND)] : p.targetBand;
    const eye = this.state.eye ? { outOfOrder: p.outOfOrder * EYE_ORDER, traySlack: p.traySlack + EYE_SLACK, trayCapacity: p.trayCapacity + (this.state.gentle ? 0 : EYE_TRAY) } : {};
    return foldProfile(this.mods, { ...p, ...eye, targetBand: band, baskets: Math.round(10 + 16 * t), kinds: Math.min(p.kinds, Math.round(8 + 14 * t)), density: p.density * 1.25 });
  }

  seedFor(stop = this.state.stop): string {
    return `run:${this.state.seed}:${stop}`;
  }

  /** Helpers from the upgrade tree and bought tools that change the board are applied after the level is made, so they only ever help (never below what the level was made with). */
  withTools(spec: LevelSpec): LevelSpec {
    const { tray, baskets } = this.config;
    return {
      ...spec,
      trayCapacity: this.widen(spec.trayCapacity, tray + this.held('bigger_tray'), this.most.tray),
      window: this.widen(spec.window, baskets + this.held('wider_counter'), this.most.window),
    };
  }

  private widen(from: number, by: number, most: number): number {
    return Math.max(from, Math.min(most, from + by));
  }

  /** The most tray slots and baskets that bought tools can take the stop to. */
  private get most(): { tray: number; window: number } {
    return this.isBig ? BIG_LIMITS : { tray: LIMITS.trayMax, window: LIMITS.windowMax };
  }

  /** Fits what was bought at a break into the stop in progress: more tray, more baskets, more undos. */
  private fitLevel(): void {
    const { level, fitted = { tray: 0, window: 0 } } = this.state;
    if (!level) return;
    const tray = this.held('bigger_tray');
    const window = this.held('wider_counter');
    level.level.trayCapacity = this.widen(level.level.trayCapacity, tray - fitted.tray, this.most.tray);
    level.level.window = this.widen(level.level.window, window - fitted.window, this.most.window);
    level.undos = this.held('undo');
    this.state.fitted = { tray, window };
  }

  /** Whether buying a tool now would do anything: a board already as big as it gets has no use for another. */
  private helps(id: string): boolean {
    const { level, fitted = { tray: 0, window: 0 } } = this.state;
    if (!this.state.midway || !level) return true;
    if (id === 'bigger_tray') return level.level.trayCapacity + this.held(id) - fitted.tray < this.most.tray;
    if (id === 'wider_counter') return level.level.window + this.held(id) - fitted.window < this.most.window;
    return true;
  }

  beginStop(level: SessionState, layout?: number): void {
    if (this.state.status !== 'map') return;
    this.state.status = 'playing';
    this.state.level = level;
    this.state.fitted = { tray: this.held('bigger_tray'), window: this.held('wider_counter') };
    this.state.scorer = null;
    if (layout === undefined) delete this.state.layout;
    else this.state.layout = layout;
  }

  /** Puts the stop in progress back to its start, so it can be made again. Nothing else changes. */
  restartStop(): void {
    if (this.state.status !== 'playing') return;
    // Coins paid at breaks stay paid; the stop starts over from its first part.
    if (this.state.breaks) this.state.progress = (this.state.progress ?? this.state.stop) - this.state.breaks * (BIG_UNITS / 3);
    // Its parts are done again, and pay their keepsakes once.
    if (this.state.breaks) this.state.parts = Math.max(0, (this.state.parts ?? 0) - this.state.breaks);
    this.clearParts();
    this.state.status = 'map';
    this.state.level = null;
    this.state.scorer = null;
    delete this.state.layout;
  }

  /** Saves the level in progress. */
  saveLevel(level: SessionState, scorer: StopTally & { streak: number }): void {
    if (this.state.status !== 'playing') return;
    this.state.level = level;
    this.state.scorer = scorer;
  }

  /** Coins a finished stop pays. */
  coinsFor(t: StopTally): number {
    if (this.flows) return 0;
    let raw = BASE_PAY + t.stars + t.combos;
    if (this.held('neat_freak')) raw += 2 * t.combos - t.parks;
    if (this.held('sweet_tooth')) raw += Math.floor(t.sweets / SWEETS_PER_COIN);
    if (this.held('pack_rat')) raw += Math.floor((t.fromTray ?? 0) / 2);
    if (this.held('matching_set')) raw += 3 * (t.sets ?? 0);
    const tag = this.tagAt();
    raw = Math.max(1, raw * (tag.id === 'messy' && this.held('elbow_grease') ? 2 : tag.pay));
    // In the big Kitchen alone there are no messy stops: Elbow grease pays for a heavy workload instead.
    if (this.onlyBig && this.held('elbow_grease') && this.heat >= 4) raw *= 1.5;
    if (this.isFinal) raw *= this.config.finalPayout;
    // Overtime's coin per point of workload comes after the workload bonus, so it grows evenly with workload.
    return Math.round(raw * this.multiplier) + (this.held('overtime') ? Math.max(0, this.heat) : 0);
  }

  /** Whether the stop in progress is the run's big room. */
  get isBig(): boolean {
    return !!this.state.big && this.area === this.state.big;
  }

  /** What the stop has done since its last break, for paying. */
  private unpaid(t: StopTally): StopTally {
    const p = this.state.paid;
    if (!p) return t;
    return {
      ...t,
      combos: Math.max(0, t.combos - p.combos),
      sweets: Math.max(0, t.sweets - p.sweets),
      parks: Math.max(0, t.parks - p.parks),
      fromTray: Math.max(0, (t.fromTray ?? 0) - (p.fromTray ?? 0)),
      sets: Math.max(0, (t.sets ?? 0) - (p.sets ?? 0)),
    };
  }

  /**
   * Parts of the stop in progress are done, in a run that flows: each is a keepsake, counted once however
   * often it's undone and done again, and nothing stops.
   */
  passPart(parts: number, t: StopTally): boolean {
    const s = this.state;
    const more = parts - (s.breaks ?? 0);
    if (!this.flows || s.status !== 'playing' || more <= 0) return false;
    s.breaks = parts;
    s.parts = (s.parts ?? 0) + more;
    s.progress = (s.progress ?? s.stop) + (more * BIG_UNITS) / 3;
    s.bestStreak = Math.max(s.bestStreak, t.bestStreak);
    return true;
  }

  /**
   * A part of a long stop is done, in a run with shops: it pays for what was done in it, without stars, and
   * the shop opens. Leaving the shop goes back to the stop.
   */
  breakStop(t: StopTally, spills?: number): number {
    if (this.state.status !== 'playing' || !this.state.level) return 0;
    // When the room is the whole run, its breaks are all the shops there are: each pays one more base.
    const coins = this.coinsFor({ ...this.unpaid(t), stars: 0 }) + (this.onlyBig ? Math.round(BASE_PAY * this.multiplier) : 0);
    const s = this.state;
    s.coins += coins;
    s.partCoins = (s.partCoins ?? 0) + coins;
    s.paid = { combos: t.combos, sweets: t.sweets, parks: t.parks, fromTray: t.fromTray ?? 0, sets: t.sets ?? 0 };
    s.breaks = (s.breaks ?? 0) + 1;
    s.parts = (s.parts ?? 0) + 1;
    s.progress = (s.progress ?? s.stop) + BIG_UNITS / 3;
    s.bestStreak = Math.max(s.bestStreak, t.bestStreak);
    s.status = 'shop';
    s.midway = true;
    s.rerolls = 0;
    // A third with no spill earns the run's Heirloom: one tool free at this shop, once a run.
    if (this.onlyBig && spills === 0 && !s.heirloomGiven) {
      s.freebie = true;
      s.heirloomGiven = true;
    }
    s.offers = this.rollOffers();
    return coins;
  }

  finishStop(t: StopTally): number {
    if (this.state.status !== 'playing') return 0;
    // A big room pays one more base at its end: it stands for BIG_UNITS stops and pays at three breaks.
    const coins = this.flows ? 0 : this.coinsFor(this.unpaid(t)) + (this.isBig ? Math.round(BASE_PAY * this.multiplier) : 0);
    const total = coins + (this.state.partCoins ?? 0);
    this.state.progress = this.isBig ? (this.state.progress ?? this.state.stop) + BIG_UNITS / 3 : (this.state.progress ?? this.state.stop) + 1;
    this.clearParts();
    this.state.parts = (this.state.parts ?? 0) + 1;
    this.state.coins += coins;
    this.state.bestStreak = Math.max(this.state.bestStreak, t.bestStreak);
    this.mark(t);
    const tag = this.tagAt();
    this.state.results.push({ area: this.area, stars: t.stars, coins: total, lost: false, ...(tag.id !== 'plain' ? { tag: tag.id } : {}) });
    if (tag.id === 'helper') this.state.lives = Math.min(MAX_LIVES, this.state.lives + 1);
    this.afterStop();
    return coins;
  }

  private clearParts(): void {
    delete this.state.midway;
    delete this.state.breaks;
    delete this.state.paid;
    delete this.state.partCoins;
  }

  /** Ends the run where it stands, as not won. What was found and earned on the way is kept. */
  giveUp(): void {
    if (this.isOver) return;
    this.mark(this.state.scorer);
    this.clearParts();
    this.state.level = null;
    this.state.scorer = null;
    this.state.status = 'lost';
  }

  /** Whether a lost big room can go on: a spare life, when the room is the whole run. */
  get canCarryOn(): boolean {
    return this.onlyBig && this.state.status === 'playing' && this.state.lives > 0;
  }

  /** Spends a spare life to keep the big room going where it was lost (the level is rescued by the caller). */
  carryOn(): boolean {
    if (!this.canCarryOn) return false;
    this.state.lives--;
    return true;
  }

  /** A lost level spends a life if there is one; otherwise the run ends. */
  loseStop(): void {
    if (this.state.status !== 'playing') return;
    this.state.results.push({ area: this.area, stars: 0, coins: this.state.partCoins ?? 0, lost: true, ...(this.tagAt().id !== 'plain' ? { tag: this.tagAt().id } : {}) });
    const whole = this.isBig ? BIG_UNITS - (this.state.breaks ?? 0) * (BIG_UNITS / 3) : 1;
    this.state.progress = (this.state.progress ?? this.state.stop) + whole;
    this.mark(this.state.scorer);
    this.clearParts();
    if (this.state.lives > 0) {
      this.state.lives--;
      this.afterStop();
    } else {
      this.state.level = null;
      this.state.scorer = null;
      this.state.status = 'lost';
    }
  }

  private afterStop(): void {
    this.state.level = null;
    this.state.scorer = null;
    delete this.state.layout;
    if (this.isFinal) {
      this.state.status = 'won';
      return;
    }
    if (this.flows) return this.nextStop();
    this.state.status = 'shop';
    this.state.rerolls = 0;
    if (this.heirloomEarned) this.state.freebie = true;
    this.state.offers = this.rollOffers();
  }

  /** Gives one charge of a tool, up to what a run can hold (Clean streak). */
  gain(id: string): boolean {
    const t = toolById(id);
    if (!t || this.held(id) >= t.max) return false;
    this.state.tools[id] = this.held(id) + 1;
    return true;
  }

  /** What a tool works well with that this run already has: tools held, house rules worn, badges on the route. */
  pairsHeld(id: string): string[] {
    const t = toolById(id);
    const badges = new Set((this.state.route ?? []).flat().map((n) => n.tag));
    return (t?.pairs ?? []).filter((p) => this.held(p) > 0 || this.state.trinkets.includes(p) || badges.has(p as never));
  }

  /** Uses one charge of a tool; false when there is none. */
  use(id: string): boolean {
    if (this.held(id) <= 0 || toolById(id)?.kind !== 'charge') return false;
    this.state.tools[id] = this.held(id) - 1;
    if (this.state.tools[id] === 0) delete this.state.tools[id];
    return true;
  }

  canBuy(i: number): boolean {
    const o = this.state.offers[i];
    const t = o && toolById(o.toolId);
    return this.state.status === 'shop' && !!o && !!t && !o.sold && this.state.coins >= o.price && this.held(t.id) < t.max;
  }

  buy(i: number): boolean {
    if (!this.canBuy(i)) return false;
    const o = this.state.offers[i]!;
    this.state.coins -= o.price;
    o.paid = o.price;
    if (o.price === 0 && this.state.freebie) {
      delete this.state.freebie;
      // The rest of the shop goes back to its prices.
      for (const x of this.state.offers) if (!x.sold && x.free !== undefined) x.price = x.free;
    }
    o.sold = true;
    this.state.tools[o.toolId] = this.held(o.toolId) + 1;
    return true;
  }

  /** Gives a thing bought at this shop back for what it cost. A free one gives its free pick back too. */
  giveBack(i: number): boolean {
    const o = this.state.offers[i];
    if (this.state.status !== 'shop' || !o?.sold || o.paid === undefined || this.held(o.toolId) <= 0) return false;
    const left = this.held(o.toolId) - 1;
    if (left > 0) this.state.tools[o.toolId] = left;
    else delete this.state.tools[o.toolId];
    this.state.coins += o.paid;
    if (o.paid === 0 && o.free !== undefined) {
      this.state.freebie = true;
      for (const x of this.state.offers) if (x === o || !x.sold) [x.free, x.price] = [x.free ?? x.price, 0];
    } else if (this.state.freebie) [o.free, o.price] = [o.free ?? o.price, 0];
    o.sold = false;
    delete o.paid;
    return true;
  }

  get rerollPrice(): number {
    return rerollCost(this.state.rerolls, this.config.freeRerolls);
  }

  reroll(): boolean {
    if (this.state.status !== 'shop' || this.state.coins < this.rerollPrice) return false;
    this.state.coins -= this.rerollPrice;
    this.state.rerolls++;
    this.state.offers = this.rollOffers();
    return true;
  }

  leaveShop(): void {
    if (this.state.status !== 'shop') return;
    if (this.state.midway) {
      // Back to the stop in progress, where it was left.
      this.fitLevel();
      delete this.state.midway;
      delete this.state.freebie;
      this.state.offers = [];
      this.state.status = 'playing';
      return;
    }
    this.nextStop();
  }

  private nextStop(): void {
    this.state.stop++;
    this.state.offers = [];
    delete this.state.freebie;
    this.state.status = 'map';
    // The next stop starts as the first one the path can reach; the route screen can change it.
    if (this.state.route) this.choose(this.choicesAt()[0]!);
  }

  /** Whether the stop just finished earns its Heirloom reward: a free tool at this shop. */
  get heirloomEarned(): boolean {
    const last = this.state.results[this.state.results.length - 1];
    return !!last && !last.lost && last.tag === 'heirloom' && last.stars >= 3;
  }

  private rollOffers(): Offer[] {
    const pool = TOOLS.filter((t) => this.state.pool.includes(t.id) && this.helps(t.id));
    const part = this.state.midway ? `:${this.state.breaks ?? 0}` : '';
    const rng = Rng.fromString(`run:${this.state.seed}:shop:${this.state.stop}${part}:${this.state.rerolls}`);
    // A yard sale's offers come at the shop after the whole stop, not at its breaks.
    const sale = this.tagAt().id === 'yard_sale' && !this.state.midway;
    const offers = this.config.shopOffers + (sale ? YARD_SALE.offers : 0);
    // Prices creep up with how far through the run it is, in short stops: a big room's breaks count a share each.
    const step = this.state.progress !== undefined ? Math.max(0, Math.floor(this.state.progress) - 1) : this.state.stop;
    const made = makeOffers(pool, this.state.tools, offers, step, this.config.priceBump - (sale ? YARD_SALE.discount : 0), rng);
    // Heirloom: everything on offer is free to pick, once; the first one bought sets the rest back.
    if (this.state.freebie) for (const o of made) [o.free, o.price] = [o.price, 0];
    return made;
  }

  /** Total stars and coins across the stops played. */
  get totals(): { stars: number; coins: number } {
    return this.state.results.reduce((a, r) => ({ stars: a.stars + r.stars, coins: a.coins + r.coins }), { stars: 0, coins: 0 });
  }
}

/** The helpers owned on the upgrade tree, as one thing that changes a run. */
export function treeModifier(levels: TreeLevels): Modifier {
  return { id: 'tree', name: 'Helpers', blurb: 'What the upgrade tree gives every run.', heat: 0, config: (c) => withHelpers(levels, c) };
}

export function modsOf(trinkets: readonly string[], perk: string | null, spring = 0, tree?: TreeLevels): Modifier[] {
  const mods = trinkets.map(trinketById).filter((m): m is Modifier => !!m);
  const p = perk ? perkById(perk) : undefined;
  return [...mods, ...(p ? [p] : []), ...(spring > 0 ? [springModifier(spring)] : []), ...(tree ? [treeModifier(tree)] : [])];
}

const recentOf = (x: unknown): Pick<RunState, 'recent'> => {
  const recent = readRecent(x);
  return recent ? { recent } : {};
};

/** A saved route, kept only when every row is well formed and the path stays on it. */
function routeOf(s: Partial<RunState>, known: ReadonlySet<string>): Pick<RunState, 'route' | 'path'> {
  const route = s.route;
  const areas = s.areas ?? [];
  if (!Array.isArray(route) || route.length !== areas.length) return {};
  const ok = route.every(
    (row, i) =>
      Array.isArray(row) &&
      row.length > 0 &&
      row.every((n) => n && known.has(n.area) && Array.isArray(n.next) && n.next.every((k) => i + 1 < route.length && Number.isInteger(k) && k >= 0 && k < route[i + 1]!.length)),
  );
  if (!ok) return {};
  const path = Array.isArray(s.path) ? s.path.filter((k, i) => Number.isInteger(k) && k >= 0 && k < route[i]!.length) : [];
  return { route, path };
}
