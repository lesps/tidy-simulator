import { Destination, Level, LevelState, TapEvent } from '../core/Level';

/** A session saved mid-level. Undo history isn't kept: it starts again from here. */
export interface SessionState {
  level: LevelState;
  undos: number;
  /** Where the view was in a room wider than the screen, in view pixels from the left. */
  camX?: number;
  camY?: number;
}

/** One attempt at a level: wraps the rules with undo and hints. */
export class PlaySession {
  private readonly history: Level[] = [];
  private undosLeft: number;
  /** Where the view was in a wide room; kept so the room reopens where it was left. */
  camX?: number;
  camY?: number;

  constructor(
    public level: Level,
    freeUndos = 1,
  ) {
    this.undosLeft = freeUndos;
  }

  tap(itemId: number): TapEvent[] {
    return this.record(() => this.level.tap(itemId));
  }

  place(itemId: number, dest: Destination): TapEvent[] {
    return this.record(() => this.level.place(itemId, dest));
  }

  /** Opens a drawer. */
  open(id: string): TapEvent[] {
    return this.record(() => this.level.open(id));
  }

  private record(move: () => TapEvent[]): TapEvent[] {
    const before = this.level.clone();
    const events = move();
    const t = events[0]?.type;
    if (t && t !== 'blocked' && t !== 'refused') this.history.push(before);
    return events;
  }

  get canUndo(): boolean {
    return this.undosLeft > 0 && this.history.length > 0 && !this.level.isComplete;
  }

  get undos(): number {
    return this.undosLeft;
  }

  undo(): boolean {
    if (!this.canUndo) return false;
    this.level = this.history.pop()!;
    this.undosLeft--;
    return true;
  }

  /** Second chance after the last spill; there is no undoing back past it. */
  rescue(): number[] {
    const back = this.level.rescue();
    if (back.length > 0 || this.level.rescued) this.history.length = 0;
    return back;
  }

  /** Gives the session more undos (a run's Undo charges). */
  set undos(n: number) {
    this.undosLeft = Math.max(0, n);
  }

  toState(): SessionState {
    return { level: this.level.toState(), undos: this.undosLeft, ...(this.camX !== undefined ? { camX: this.camX } : {}), ...(this.camY !== undefined ? { camY: this.camY } : {}) };
  }

  static fromState(s: SessionState): PlaySession {
    const session = new PlaySession(Level.fromState(s.level), s.undos);
    if (typeof s.camX === 'number' && Number.isFinite(s.camX)) session.camX = s.camX;
    if (typeof s.camY === 'number' && Number.isFinite(s.camY)) session.camY = s.camY;
    return session;
  }

  /** A free item a basket on screen wants, if any. */
  hint(): number | null {
    return this.level.usefulNow()[0]?.id ?? null;
  }
}
