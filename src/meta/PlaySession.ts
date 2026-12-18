import { Destination, Level, TapEvent } from '../core/Level';

/** One attempt at a level: wraps the rules with undo and hints. */
export class PlaySession {
  private readonly history: Level[] = [];
  private undosLeft: number;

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

  private record(move: () => TapEvent[]): TapEvent[] {
    const before = this.level.clone();
    const events = move();
    if (events.length > 0 && events[0]!.type !== 'blocked') this.history.push(before);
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

  /** A free item a basket on screen wants, if any. */
  hint(): number | null {
    return this.level.usefulNow()[0]?.id ?? null;
  }
}
