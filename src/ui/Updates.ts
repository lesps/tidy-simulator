/**
 * A new version of the game has taken over in the background and the page needs a reload to run
 * it. The reload waits for a calm moment: never in the middle of a stop she's looking at, but as
 * soon as she's between stops, on another screen, or has put the app away. Everything is saved after
 * every move, so a reload always lands where she was.
 */
export class Updates {
  private apply: (() => void) | null = null;
  private listener: (() => void) | null = null;

  /** Called when a new version is waiting; `apply` reloads the page into it. */
  ready(apply: () => void): void {
    this.apply = apply;
    this.listener?.();
  }

  get waiting(): boolean {
    return this.apply !== null;
  }

  /** The app's check for a calm moment, run whenever a new version turns up. */
  listen(fn: () => void): void {
    this.listener = fn;
    if (this.apply) fn();
  }

  /** Reloads into the new version now, if one is waiting. */
  applyNow(): boolean {
    const apply = this.apply;
    if (!apply) return false;
    this.apply = null;
    apply();
    return true;
  }
}

export const updates = new Updates();
