import { readJson, Store } from './Store';

/** Where the game was left, so opening it again lands in the same place, mid-level included. */
export type ResumePoint =
  | { screen: 'run' }
  | { screen: 'home' }
  | { screen: 'plan' }
  | { screen: 'box' }
  | { screen: 'house' }
  | { screen: 'garden' }
  | { screen: 'setup' }
  | { screen: 'settings' };

const KEY = 'resume';
/** A place left in the old fixed levels (`level`) isn't one any more, so it opens at home. */
const SCREENS = ['run', 'home', 'plan', 'house', 'garden', 'box', 'setup', 'settings'];

export class Resume {
  constructor(private readonly store: Store) {}

  load(): ResumePoint {
    const raw = readJson(this.store, KEY) as ResumePoint | null;
    if (!raw || typeof raw !== 'object' || !SCREENS.includes(raw.screen)) return { screen: 'home' };
    return raw;
  }

  save(p: ResumePoint): boolean {
    return this.store.save(KEY, JSON.stringify(p));
  }
}
