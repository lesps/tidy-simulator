/**
 * A new version of the game: found, on its way, and then waiting to be loaded. Once its files are in it
 * has taken over in the background and the page needs a reload to run it. The reload waits for a calm
 * moment: never in the middle of a stop, but as soon as the game is between stops, on another screen, or
 * put away. Everything is saved after every move, so a reload always lands where the game was.
 */
export class Updates {
  private apply: (() => void) | null = null;
  private listener: (() => void) | null = null;
  private watcher: (() => void) | null = null;
  private loading = false;
  /** How much of it has arrived, 0 to 1; null while that isn't known. */
  progress: number | null = null;

  get phase(): 'none' | 'loading' | 'ready' {
    return this.apply ? 'ready' : this.loading ? 'loading' : 'none';
  }

  /** A new version turned up and its files are on their way. */
  found(): void {
    this.loading = true;
    this.progress = null;
    this.watcher?.();
  }

  /** This much of it is in. */
  at(k: number): void {
    this.loading = true;
    this.progress = k;
    this.watcher?.();
  }

  /** Its download failed or stands still: nothing to show. It is tried again later. */
  gone(): void {
    this.loading = false;
    this.progress = null;
    this.watcher?.();
  }

  /** Called when a new version is waiting; `apply` reloads the page into it. */
  ready(apply: () => void): void {
    this.apply = apply;
    this.watcher?.();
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

  /** Told of every change. */
  watch(fn: () => void): void {
    this.watcher = fn;
  }

  /** Reloads into the new version now, if one is waiting. */
  applyNow(): boolean {
    const apply = this.apply;
    if (!apply) return false;
    this.apply = null;
    this.loading = false;
    apply();
    return true;
  }
}

export const updates = new Updates();
