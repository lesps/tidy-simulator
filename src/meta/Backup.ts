import { Meta, MetaData } from './Meta';
import { keepsakesForStars, oldStars } from './Legacy';
import { readJson, Store } from './Store';

export const BACKUP_FORMAT = 'tidy-save';
export const BACKUP_VERSION = 1;

/** Every key the game saves. A backup holds them all; `progress` is the old fixed levels' stars, kept so they always count. */
export const SAVE_KEYS = ['progress', 'meta', 'run', 'lastrun', 'resume'] as const;
type SaveKey = (typeof SAVE_KEYS)[number];

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  exported: string;
  progress: unknown;
  meta: unknown;
  run: unknown;
  /** The run set aside for a new one, while going back to it is still offered. */
  lastrun: unknown;
  resume: unknown;
}

export function makeBackup(store: Store, now: Date): BackupFile {
  const file = { format: BACKUP_FORMAT, version: BACKUP_VERSION, exported: now.toISOString() } as BackupFile;
  for (const key of SAVE_KEYS) file[key] = readJson(store, key);
  return file;
}

export function backupName(now: Date): string {
  const d = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return `tidy-${d}.json`;
}

export type Parsed = { ok: true; file: BackupFile } | { ok: false; error: string };

export function parseBackup(text: string): Parsed {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "That file isn't a Tidy backup." };
  }
  const f = raw as Partial<BackupFile>;
  if (!f || typeof f !== 'object' || f.format !== BACKUP_FORMAT) return { ok: false, error: "That file isn't a Tidy backup." };
  if (f.version !== BACKUP_VERSION) return { ok: false, error: 'That backup is from a newer version. Update the game first.' };
  return { ok: true, file: { format: BACKUP_FORMAT, version: BACKUP_VERSION, exported: String(f.exported ?? ''), progress: f.progress ?? null, meta: f.meta ?? null, run: f.run ?? null, lastrun: f.lastrun ?? null, resume: f.resume ?? null } };
}

export interface Summary {
  found: number;
  keepsakes: number;
  runInProgress: boolean;
  exported: string;
}

export function summarize(file: BackupFile): Summary {
  const m = Meta.clean(file.meta);
  const run = file.run as { status?: string } | null;
  return {
    found: m.found.length,
    keepsakes: m.keepsakes.length + m.bonusKeepsakes + Math.max(m.fromStars, keepsakesForStars(oldStars(file.progress))),
    runInProgress: !!run && run.status !== 'won' && run.status !== 'lost',
    exported: file.exported,
  };
}

/**
 * Merge keeps the best of both: everything found or earned, and the run and
 * place in progress on this device if there is one. Replace makes this device exactly the file.
 */
export function applyBackup(store: Store, file: BackupFile, mode: 'merge' | 'replace'): void {
  const write = (key: SaveKey, value: unknown) => (value == null ? store.remove(key) : store.save(key, JSON.stringify(value)));
  if (mode === 'replace') {
    for (const key of SAVE_KEYS) write(key, file[key]);
    return;
  }
  const localProgress = readJson(store, 'progress');
  if (oldStars(file.progress) > oldStars(localProgress)) write('progress', file.progress);
  const local = readJson(store, 'meta');
  write('meta', Meta.merge(Meta.clean(local), Meta.clean(file.meta) as MetaData));
  if (readJson(store, 'run') == null && file.run != null) write('lastrun', file.lastrun);
  for (const key of ['run', 'resume'] as const) if (readJson(store, key) == null && file[key] != null) write(key, file[key]);
}
