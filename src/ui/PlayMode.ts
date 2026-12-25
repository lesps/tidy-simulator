import { PlaySession } from '../meta/PlaySession';
import { Room } from '../meta/Room';
import { BIG_UNITS, Run } from '../run/Run';
import { StopTally } from '../run/Scorer';
import type { App } from './App';

export type ToolId = 'undo' | 'magnifier' | 'peek';

export interface EndAction {
  label: string;
  run: () => void;
  quiet?: boolean;
}

/** What the end-of-level card shows. */
export interface Ending {
  lines: string[];
  actions: EndAction[];
}

/**
 * How a level is played and what it's for: a stop on a run, or a demo.
 * The play screen asks its mode about tools, saving and what happens at the end.
 */
export interface PlayMode {
  readonly title: string;
  readonly background: string;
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
  lose(): Ending;
  back(): void;
  /** Parking an item keeps the streak (Sorting tray). */
  readonly parkKeepsStreak?: boolean;
  /** Called when a move makes a new combo (Clean streak). Returns a line to show, if anything was given. */
  combo?(): string | null;
  /** Tips for a first-timer: the first shows as the level opens, the second the first time something goes in the tray. */
  readonly tips?: readonly string[];
  /** Breaks of a long stop already taken: a level picked up past one it hasn't taken takes it now. */
  readonly breaksTaken?: number;
  /** A part of a long stop is done: what the break card says and where it leads. */
  partDone?(tally: StopTally): Ending;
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

  get title(): string {
    return `Demo · ${this.room.name}`;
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
    return { lines: [], actions: [{ label: 'Home', run: () => this.app.home() }] };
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
    return ['Tap an item to put it in a basket that wants it.', 'No basket wants it yet, so it waits in the tray. Three spills end the stop.'];
  }

  constructor(
    private readonly app: App,
    private readonly run: Run,
  ) {}

  get title(): string {
    const r = this.run;
    const area = this.app.area(r.area);
    return r.isFinal ? `Final stop · ${area?.name ?? ''}` : `Stop ${r.state.stop + 1} · ${area?.name ?? ''}`;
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
    const worth = r.isBig ? BIG_UNITS : 1;
    const coins = r.finishStop(t);
    const meta = this.app.meta;
    const keepsakes = meta.awardKeepsakes(area, t.stars, r.heat, worth);
    meta.noteStreak(t.bestStreak);
    this.app.saveRun();
    const lines = [`+${coins} coins`];
    if (t.combos > 0) lines.push(t.combos === 1 ? 'One combo' : `${t.combos} combos`);
    if (r.heirloomEarned) lines.push('Heirloom: pick one tool free at the shop!');
    if (keepsakes > 0) lines.push(keepsakes === 1 ? 'New keepsake for the house plan!' : `${keepsakes} new keepsakes for the house plan!`);
    return {
      lines,
      actions: [{ label: r.isOver ? 'See how it went' : 'To the shop', run: () => this.app.openRun() }],
    };
  }

  get breaksTaken(): number {
    return this.run.state.breaks ?? 0;
  }

  partDone(t: StopTally): Ending {
    const coins = this.run.breakStop(t);
    this.app.meta.noteStreak(t.bestStreak);
    this.app.saveRun();
    const lines = [`+${coins} coins`];
    if (t.combos > 0) lines.push(t.combos === 1 ? 'One combo so far' : `${t.combos} combos so far`);
    lines.push('Stars come at the end, for the whole room.');
    return { lines, actions: [{ label: 'To the shop', run: () => this.app.openRun() }] };
  }

  canRescue(): boolean {
    return this.run.held('second_chance') > 0;
  }

  rescue(): void {
    this.run.use('second_chance');
    this.app.saveRun();
  }

  lose(): Ending {
    const r = this.run;
    const life = r.state.lives > 0;
    return {
      lines: [life ? 'Second wind keeps the run going, with no coins for this stop.' : 'That ends the run. Your finds and keepsakes are kept.'],
      actions: [
        {
          label: life ? 'Carry on' : 'End the run',
          run: () => {
            r.loseStop();
            this.app.saveRun();
            this.app.openRun();
          },
        },
      ],
    };
  }

  back(): void {
    this.app.home();
  }
}
