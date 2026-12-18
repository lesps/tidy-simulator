import { PlaySession } from '../meta/PlaySession';
import { Room } from '../meta/Room';
import { Run } from '../run/Run';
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
 * How a level is played and what it's for: a campaign level, an endless one, or a stop on a run.
 * The play screen asks its mode about tools, saving and what happens at the end.
 */
export interface PlayMode {
  readonly title: string;
  readonly background: string;
  /** Tool buttons along the bottom, left to right. */
  readonly bar: readonly ToolId[];
  /** Whether a hint shows by itself after a while with no move. */
  readonly idleHints: boolean;
  /** Charges left of a tool, or null when it is free (the campaign's hint). */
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
}

export class CampaignMode implements PlayMode {
  readonly bar: readonly ToolId[] = ['undo', 'magnifier'];
  readonly idleHints = true;
  readonly scorer = null;

  constructor(
    private readonly app: App,
    private readonly room: Room,
    private readonly index: number,
  ) {}

  get title(): string {
    return `${this.room.name} · ${this.index + 1}`;
  }

  get background(): string {
    const bgs = this.app.backgroundsFor(this.room);
    return bgs[this.index % bgs.length]!;
  }

  left(tool: ToolId): number | null {
    return tool === 'magnifier' ? null : tool === 'undo' ? 1 : 0;
  }

  used(): void {}

  save(session: PlaySession): void {
    this.app.resume.save({ screen: 'level', mode: 'campaign', room: this.room.id, index: this.index, session: session.toState() });
  }

  win(t: StopTally): Ending {
    this.app.progression.record(this.room.id, this.index, t.stars);
    this.app.resume.save({ screen: 'home' });
    const last = this.index + 1 >= this.room.levelCount;
    return {
      lines: [],
      actions: [
        { label: last ? 'Back to the room' : 'Next level', run: () => (last ? this.app.home() : this.app.playCampaign(this.room, this.index + 1)) },
        { label: 'Replay', run: () => this.app.playCampaign(this.room, this.index), quiet: true },
        { label: 'Rooms', run: () => this.app.home(), quiet: true },
      ],
    };
  }

  canRescue(): boolean {
    return false;
  }

  rescue(): void {}

  lose(): Ending {
    return {
      lines: ['Try choosing baskets that free up the tray.'],
      actions: [
        { label: 'Try again', run: () => this.app.playCampaign(this.room, this.index) },
        { label: 'Rooms', run: () => this.app.home(), quiet: true },
      ],
    };
  }

  back(): void {
    this.app.home();
  }
}

export class EndlessMode extends CampaignMode {
  constructor(
    private readonly a: App,
    private readonly r: Room,
    private readonly counter: number,
  ) {
    super(a, r, counter);
  }

  override get title(): string {
    return `Endless ${this.r.name} · ${this.counter + 1}`;
  }

  override save(session: PlaySession): void {
    this.a.resume.save({ screen: 'level', mode: 'endless', room: this.r.id, counter: this.counter, session: session.toState() });
  }

  override win(): Ending {
    this.a.progression.bumpEndless(this.r.id);
    this.a.resume.save({ screen: 'home' });
    return {
      lines: [],
      actions: [
        { label: 'Another', run: () => this.a.playEndless(this.r, this.counter + 1) },
        { label: 'Rooms', run: () => this.a.home(), quiet: true },
      ],
    };
  }

  override lose(): Ending {
    return {
      lines: ['Try choosing baskets that free up the tray.'],
      actions: [
        { label: 'Try again', run: () => this.a.playEndless(this.r, this.counter) },
        { label: 'Rooms', run: () => this.a.home(), quiet: true },
      ],
    };
  }
}

export class RunMode implements PlayMode {
  readonly bar: readonly ToolId[] = ['undo', 'magnifier', 'peek'];
  readonly idleHints = false;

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
    const coins = r.finishStop(t);
    const meta = this.app.meta;
    const keepsakes = meta.awardKeepsakes(area, t.stars, r.heat);
    meta.noteStreak(t.bestStreak);
    this.app.saveRun();
    const lines = [`+${coins} coins`];
    if (t.combos > 0) lines.push(t.combos === 1 ? 'One combo' : `${t.combos} combos`);
    if (keepsakes > 0) lines.push(keepsakes === 1 ? 'New keepsake for the house plan!' : `${keepsakes} new keepsakes for the house plan!`);
    return {
      lines,
      actions: [{ label: r.isOver ? 'See how it went' : 'To the shop', run: () => this.app.openRun() }],
    };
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
