import { perkById } from '../data/perks';
import { toolById } from '../data/tools';
import { trinketById } from '../data/trinkets';
import type { Meta } from '../meta/Meta';
import { PlaySession } from '../meta/PlaySession';
import { Room } from '../meta/Room';
import { iconFor, perkIcon, workloadIcon } from '../render/Icons';
import type { Point } from '../render/Layout';
import { Run } from '../run/Run';
import { gardenTimes, withGarden } from '../run/Score';
import { StopTally } from '../run/Scorer';
import type { App } from './App';
import { Stall } from './Stall';

export type ToolId = 'undo' | 'magnifier' | 'peek';

/** Where the end of a level leads. */
export interface Ending {
  /** What the one coral button says and does. */
  go: string;
  run(from: Point): void;
  /** The run ended with it: the charms and the house can be reached from here too. */
  over: boolean;
  /** Keepsakes it earned. */
  keepsakes?: number;
  score?: ScoreCard;
}

/** What a run scored, with today's garden in it, and the best before it with the same. */
export interface ScoreCard {
  readonly total: number;
  readonly best: number;
  /** It beats every run before it, garden aside. */
  readonly record: boolean;
  readonly baskets: number;
  readonly parts: number;
  /** What each of these multiplies it by; 1 for nothing. */
  readonly workload: number;
  readonly garden: number;
}

/** A run's score as the end of it shows it; nothing for one that earned none, or from before there were scores. */
function cardOf(run: Run, meta: Meta): { score?: ScoreCard } {
  const s = run.score;
  if (!s || s.bare <= 0) return {};
  const best = meta.data.records.bestScore;
  const n = meta.planted;
  return { score: { total: withGarden(s.bare, n), best: withGarden(best, n), record: s.bare > best, baskets: s.baskets, parts: s.parts, workload: s.workload, garden: gardenTimes(n) } };
}

/** A house rule, head start or lasting tool, as the pause screen lists it. */
export interface Gear {
  icon: string;
  name: string;
  effect: string;
}

/**
 * How a level is played and what it's for: a stop on a run, or a demo.
 * The play screen asks its mode about tools, saving and what happens at the end.
 */
export interface PlayMode {
  readonly background: string;
  /** The room it's in, for the wall behind the baskets. */
  readonly roomId?: string;
  /** Tool buttons along the bottom, left to right. */
  readonly bar: readonly ToolId[];
  /** Whether a hint shows by itself after a while with no move. */
  readonly idleHints: boolean;
  /** Charges left of a tool, or null when it is free. */
  left(tool: ToolId): number | null;
  /** Called after a tool was used. */
  used(tool: ToolId): void;
  /** Saved combo count for a level picked up part-way. */
  readonly scorer: (StopTally & { streak: number }) | null;
  /** Called after every move and on leaving, so nothing is lost if the app closes. */
  save(session: PlaySession, scorer: StopTally & { streak: number }): void;
  win(tally: StopTally): Ending;
  canRescue(): boolean;
  rescue(): void;
  /** A spare life that keeps a lost big room going where it was, spent when used. */
  carryOn?(): boolean;
  readonly canCarryOn?: boolean;
  /** What that life is: the Broom from the upgrade tree, or Second wind in a run from before it. */
  readonly spare?: { readonly name: string; readonly icon: string };
  /** What the next basket wants is shown (Shopping list). */
  readonly showsNext?: boolean;
  /** The level is lost; `saved` when something held could still save it. */
  lose(saved: boolean): Ending;
  back(): void;
  /** Parking an item keeps the streak (Sorting tray). */
  readonly parkKeepsStreak?: boolean;
  /** Called when a move makes a new combo (Clean streak). Returns a line to show, if anything was given. */
  combo?(): string | null;
  /** Tips for a first-timer: the first shows as the level opens, the second the first time something goes in the tray. */
  readonly tips?: readonly string[];
  /** A tap only lifts a thing, and a second one sends it (Second look). */
  readonly confirms?: boolean;
  /** Parts of a long stop already counted: a level picked up past one it hasn't counted counts it now. */
  readonly breaksTaken?: number;
  /** Parts done are keepsakes on the shelf, and nothing stops for them; without it each opens the shop. */
  readonly flows?: boolean;
  /** So many parts of a long stop are done now, in a run that flows. */
  passPart?(parts: number, tally: StopTally): void;
  /** A part of a long stop is done, and the shop opens. Returns the coins it paid. */
  partDone?(tally: StopTally, spills?: number): number;
  /** The shop is open over the room: a level picked up now shows it at once. */
  readonly atStall?: boolean;
  /** The stall to roll up over the room; `leave` is called when the player is done with it. */
  openStall?(earned: number | undefined, leave: () => void): Stall;
  /** Closes the shop and gives the level back with what was bought fitted to it. */
  leaveStall?(): PlaySession;
  /** Leaves this run for a fresh one at once, from a point on screen. Absent when there's no run. */
  newRun?(from: Point): void;
  /** Whether the run before this one can still be gone back to: until something is put away. */
  readonly canGoBack?: boolean;
  goBack?(from: Point): void;
  /** Something was put away or parked. */
  moved?(): void;
  /** What's shaping this run: its house rules, head start and lasting tools. */
  gear?(): Gear[];
}

/** `?demo` or `?demo=<room>` in the address: a throwaway level that plays itself, for checking a build by eye. Nothing is saved. */
export class DemoMode implements PlayMode {
  readonly bar: readonly ToolId[] = ['undo'];
  readonly idleHints = false;
  readonly scorer = null;

  constructor(
    private readonly app: App,
    private readonly room: Room,
  ) {}

  get roomId(): string {
    return this.room.id;
  }

  get background(): string {
    return this.room.areas[0]?.background ?? 'bg_kitchen';
  }

  left(): null {
    return null;
  }

  used(): void {}
  save(): void {}

  win(): Ending {
    return { go: 'Home', run: () => this.app.home(), over: false };
  }

  canRescue(): boolean {
    return false;
  }

  rescue(): void {}

  lose(): Ending {
    return this.win();
  }

  back(): void {
    this.app.home();
  }
}

export class RunMode implements PlayMode {
  readonly bar: readonly ToolId[] = ['undo', 'magnifier', 'peek'];

  /** The first run's first stop teaches the basics and nudges with hints. */
  get idleHints(): boolean {
    return this.run.state.gentle === true && this.run.state.stop === 0;
  }

  get tips(): readonly string[] {
    if (!this.idleHints) return [];
    return [this.confirms ? 'Tap a thing to pick it up, then tap it again to put it away.' : 'Tap a thing to put it away.', 'No basket wants it yet, so it waits in the tray. Three spills end the stop.'];
  }

  constructor(
    private readonly app: App,
    private readonly run: Run,
  ) {}

  get roomId(): string | undefined {
    return this.app.roomOf(this.run.area)?.id;
  }

  get background(): string {
    return this.app.area(this.run.area)?.background ?? 'bg_kitchen';
  }

  get scorer() {
    return this.run.state.scorer;
  }

  get parkKeepsStreak(): boolean {
    return this.run.held('sorting_tray') > 0;
  }

  combo(): string | null {
    if (this.run.held('clean_streak') <= 0 || !this.run.gain('magnifier')) return null;
    this.app.saveRun();
    return '+1 Magnifier';
  }

  left(tool: ToolId): number {
    return this.run.held(tool);
  }

  used(tool: ToolId): void {
    this.run.use(tool);
    this.app.saveRun();
  }

  save(session: PlaySession, scorer: StopTally & { streak: number }): void {
    this.run.saveLevel(session.toState(), scorer);
    this.app.saveRun();
    this.app.resume.save({ screen: 'run' });
  }

  win(t: StopTally): Ending {
    const r = this.run;
    const area = r.area;
    const worth = r.keepsakeWorth;
    // The big Kitchen's keepsakes are earned for each of its plans, so all three are worth tidying.
    const plan = r.isBig ? r.planFor() : undefined;
    r.finishStop(t);
    const meta = this.app.meta;
    const where = plan ? `${area}/${plan}` : area;
    let keepsakes = 0;
    // Its parts and its workload pay keepsakes when the run is over; one from before the upgrade tree pays by its stars.
    if (r.pay) meta.noteTidied(where, t.stars);
    else keepsakes = meta.awardKeepsakes(where, t.stars, r.heat, worth);
    meta.noteStreak(t.bestStreak);
    this.app.saveRun();
    if (!r.isOver) return { go: 'Next room', run: () => this.app.openRun(), over: false };
    const card = cardOf(r, meta);
    keepsakes += this.app.finishRun();
    return { go: 'Play again', run: (from) => this.app.newRun(from), over: true, keepsakes, ...card };
  }

  get confirms(): boolean {
    return this.run.config.confirm;
  }

  get breaksTaken(): number {
    return this.run.state.breaks ?? 0;
  }

  get flows(): boolean {
    return this.run.flows;
  }

  passPart(parts: number, t: StopTally): void {
    if (!this.run.passPart(parts, t)) return;
    this.app.meta.noteStreak(t.bestStreak);
    this.app.saveRun();
  }

  partDone(t: StopTally, spills?: number): number {
    const coins = this.run.breakStop(t, spills);
    this.app.meta.noteStreak(t.bestStreak);
    this.app.saveRun();
    return coins;
  }

  get atStall(): boolean {
    return this.run.state.status === 'shop' && this.run.state.midway === true;
  }

  openStall(earned: number | undefined, leave: () => void): Stall {
    const { app, run } = this;
    return new Stall({ run, assets: app.assets, sfx: app.sfx, save: () => app.saveRun(), go: 'Keep tidying', leave, ...(earned ? { earned } : {}) });
  }

  leaveStall(): PlaySession {
    this.run.leaveShop();
    this.app.saveRun();
    return PlaySession.fromState(this.run.state.level!);
  }

  canRescue(): boolean {
    return this.run.held('second_chance') > 0;
  }

  rescue(): void {
    this.run.use('second_chance');
    this.app.saveRun();
  }

  get canCarryOn(): boolean {
    return this.run.canCarryOn;
  }

  get spare(): { name: string; icon: string } {
    return this.run.state.trinkets.includes('second_wind') ? { name: 'Second wind', icon: 'trinket_second_wind' } : { name: 'Broom', icon: 'tool_neat_freak' };
  }

  get showsNext(): boolean {
    return this.run.showsNext;
  }

  carryOn(): boolean {
    const ok = this.run.carryOn();
    if (ok) this.app.saveRun();
    return ok;
  }

  lose(saved: boolean): Ending {
    const r = this.run;
    // On a route of short stops a spare life skips the lost one. In the big room alone it keeps the room
    // going, and is offered as one of the ways to save it.
    if (r.state.lives > 0 && !r.onlyBig) {
      return {
        go: 'Carry on',
        over: false,
        run: () => {
          r.loseStop();
          this.app.saveRun();
          this.app.openRun();
        },
      };
    }
    // With nothing left that could save it, the run is over now. Otherwise it waits, and leaving it for a
    // new one keeps the way back open.
    let keepsakes = 0;
    const card = cardOf(r, this.app.meta);
    if (!saved) {
      r.loseStop();
      this.app.saveRun();
      keepsakes = this.app.finishRun();
    }
    return { go: 'New run', over: true, run: (from) => this.app.newRun(from), keepsakes, ...card };
  }

  back(): void {
    this.app.home();
  }

  newRun(from: Point): void {
    this.app.newRun(from);
  }

  get canGoBack(): boolean {
    return this.app.canGoBack;
  }

  goBack(from: Point): void {
    this.app.goBack(from);
  }

  moved(): void {
    this.app.firstMove();
  }

  gear(): Gear[] {
    const s = this.run.state;
    const out: Gear[] = [];
    const add = (icon: string, d: { name: string; blurb: string; short?: string } | undefined) => d && out.push({ icon, name: d.name, effect: d.short ?? d.blurb });
    for (const id of s.trinkets) add(iconFor('trinket', id), trinketById(id));
    if (s.spring) out.push({ icon: workloadIcon(s.spring), name: 'Spring cleaning', effect: `${s.spring} more workload` });
    if (s.perk) add(perkIcon(s.perk), perkById(s.perk));
    for (const id of Object.keys(s.tools)) {
      const t = toolById(id);
      if (t && !(this.bar as readonly string[]).includes(id)) add(t.icon, t);
    }
    return out;
  }
}
