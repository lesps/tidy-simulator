import { perkById } from '../data/perks';
import { toolById, TOOLS } from '../data/tools';
import { trinketById } from '../data/trinkets';
import { DifficultyCurve, DifficultyProfile } from '../gen/DifficultyCurve';
import { LevelSpec } from '../gen/LevelGenerator';
import { Rng } from '../gen/Rng';
import { SessionState } from '../meta/PlaySession';
import { Area } from '../meta/Room';
import { deal } from './Deck';
import { coinMultiplier, foldConfig, foldProfile, heatOf, LIMITS, Modifier, RunConfig } from './Modifier';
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
  /** Area ids, one per stop; the last is the final stop. */
  areas: string[];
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
}

export interface RunSetup {
  seed: string;
  gentle?: boolean;
  trinkets: string[];
  perk: string | null;
  areas: readonly Area[];
  pool: string[];
}

const curve = new DifficultyCurve();
/** Coins every finished stop pays before stars and combos. */
export const BASE_PAY = 3;
/** Sweet tooth pays a coin for this many sweets put away. */
export const SWEETS_PER_COIN = 3;

/** One trip through the house: a handful of stops that ramp up, a shop between each, then the final stop. */
export class Run {
  private constructor(readonly state: RunState) {}

  static start(s: RunSetup): Run {
    const mods = modsOf(s.trinkets, s.perk);
    const config = foldConfig(mods);
    const areas = deal(s.areas, config.stops + 1, Rng.fromString(`run:${s.seed}:deck`)).map((a) => a.id);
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
      ...(s.gentle ? { gentle: true } : {}),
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
    };
    if (state.status === 'playing' && !state.level) state.status = 'map';
    return new Run(state);
  }

  toState(): RunState {
    return structuredClone(this.state);
  }

  get mods(): Modifier[] {
    return modsOf(this.state.trinkets, this.state.perk);
  }

  get config(): RunConfig {
    return foldConfig(this.mods);
  }

  get heat(): number {
    return heatOf(this.mods);
  }

  get multiplier(): number {
    return coinMultiplier(this.heat);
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

  held(id: string): number {
    return this.state.tools[id] ?? 0;
  }

  /** The difficulty for a stop: a ramp across the run, the final stop a step harder, then the trinkets. */
  profileFor(stop = this.state.stop): DifficultyProfile {
    const n = this.stopCount - 1;
    const ramp = n > 1 ? Math.min(stop, n - 1) / (n - 1) : 0;
    const final = stop >= n;
    const raw = Math.min(1, 0.05 + 0.5 * ramp + this.config.hardness + (final ? 0.12 : 0));
    // A first run stays easy all the way through: the same climb, at half the height.
    const t = this.state.gentle ? Math.max(0, raw * 0.5) : raw;
    const p = curve.profileAt(t);
    // Runs keep levels short, so a stop fits in a few spare minutes.
    // A big, deep heap: more baskets and a denser pile than the curve's own, still sized for a short stop.
    return foldProfile(this.mods, { ...p, baskets: Math.round(10 + 16 * t), kinds: Math.min(p.kinds, Math.round(8 + 14 * t)), density: p.density * 1.25 });
  }

  seedFor(stop = this.state.stop): string {
    return `run:${this.state.seed}:${stop}`;
  }

  /** Bought tools that change the board are applied after the level is made, so they only ever help. */
  withTools(spec: LevelSpec): LevelSpec {
    return {
      ...spec,
      trayCapacity: Math.min(LIMITS.trayMax, spec.trayCapacity + this.held('bigger_tray')),
      window: Math.min(LIMITS.windowMax, spec.window + this.held('wider_counter')),
    };
  }

  beginStop(level: SessionState, layout?: number): void {
    if (this.state.status !== 'map') return;
    this.state.status = 'playing';
    this.state.level = level;
    this.state.scorer = null;
    if (layout === undefined) delete this.state.layout;
    else this.state.layout = layout;
  }

  /** Puts the stop in progress back to its start, so it can be made again. Nothing else changes. */
  restartStop(): void {
    if (this.state.status !== 'playing') return;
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
    let raw = BASE_PAY + t.stars + t.combos;
    if (this.held('neat_freak')) raw += 2 * t.combos - t.parks;
    if (this.held('sweet_tooth')) raw += Math.floor(t.sweets / SWEETS_PER_COIN);
    raw = Math.max(1, raw);
    if (this.isFinal) raw *= this.config.finalPayout;
    return Math.round(raw * this.multiplier);
  }

  finishStop(t: StopTally): number {
    if (this.state.status !== 'playing') return 0;
    const coins = this.coinsFor(t);
    this.state.coins += coins;
    this.state.bestStreak = Math.max(this.state.bestStreak, t.bestStreak);
    this.state.results.push({ area: this.area, stars: t.stars, coins, lost: false });
    this.afterStop();
    return coins;
  }

  /** Ends the run where it stands, as not won. What was found and earned on the way is kept. */
  giveUp(): void {
    if (this.isOver) return;
    this.state.level = null;
    this.state.scorer = null;
    this.state.status = 'lost';
  }

  /** A lost level spends a life if there is one; otherwise the run ends. */
  loseStop(): void {
    if (this.state.status !== 'playing') return;
    this.state.results.push({ area: this.area, stars: 0, coins: 0, lost: true });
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
    this.state.status = 'shop';
    this.state.rerolls = 0;
    this.state.offers = this.rollOffers();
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
    o.sold = true;
    this.state.tools[o.toolId] = this.held(o.toolId) + 1;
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
    this.state.stop++;
    this.state.offers = [];
    this.state.status = 'map';
  }

  private rollOffers(): Offer[] {
    const pool = TOOLS.filter((t) => this.state.pool.includes(t.id));
    const rng = Rng.fromString(`run:${this.state.seed}:shop:${this.state.stop}:${this.state.rerolls}`);
    return makeOffers(pool, this.state.tools, this.config.shopOffers, this.state.stop, this.config.priceBump, rng);
  }

  /** Total stars and coins across the stops played. */
  get totals(): { stars: number; coins: number } {
    return this.state.results.reduce((a, r) => ({ stars: a.stars + r.stars, coins: a.coins + r.coins }), { stars: 0, coins: 0 });
  }
}

export function modsOf(trinkets: readonly string[], perk: string | null): Modifier[] {
  const mods = trinkets.map(trinketById).filter((m): m is Modifier => !!m);
  const p = perk ? perkById(perk) : undefined;
  return p ? [...mods, p] : mods;
}
