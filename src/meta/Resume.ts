import { SessionState } from './PlaySession';
import { readJson, Store } from './Store';

/** Where the game was left, so opening it again lands in the same place, mid-level included. */
export type ResumePoint =
  | { screen: 'level'; mode: 'campaign'; room: string; index: number; session: SessionState }
  | { screen: 'level'; mode: 'endless'; room: string; counter: number; session: SessionState }
  | { screen: 'run' }
  | { screen: 'home' }
  | { screen: 'plan' }
  | { screen: 'box' }
  | { screen: 'house' }
  | { screen: 'setup' }
  | { screen: 'settings' };

const KEY = 'resume';
const SCREENS = ['level', 'run', 'home', 'plan', 'house', 'box', 'setup', 'settings'];

export class Resume {
  constructor(private readonly store: Store) {}

  load(): ResumePoint {
    const raw = readJson(this.store, KEY) as ResumePoint | null;
    if (!raw || typeof raw !== 'object' || !SCREENS.includes(raw.screen)) return { screen: 'home' };
    if (raw.screen === 'level' && (!raw.session || !raw.session.level)) return { screen: 'home' };
    return raw;
  }

  save(p: ResumePoint): boolean {
    return this.store.save(KEY, JSON.stringify(p));
  }
}
