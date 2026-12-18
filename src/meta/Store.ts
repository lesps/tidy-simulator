export interface Store {
  load(key: string): string | null;
  /** False when the save didn't stick (storage full or blocked). */
  save(key: string, value: string): boolean;
  remove(key: string): void;
}

export class MemoryStore implements Store {
  private readonly data = new Map<string, string>();
  load(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  save(key: string, value: string): boolean {
    this.data.set(key, value);
    return true;
  }
  remove(key: string): void {
    this.data.delete(key);
  }
}

/** localStorage that never throws: if storage is blocked it keeps things in memory for this visit. */
export class LocalStore implements Store {
  private readonly fallback = new MemoryStore();
  private readonly ok: boolean;

  constructor(private readonly prefix = 'tidy:') {
    try {
      localStorage.setItem(`${prefix}probe`, '1');
      localStorage.removeItem(`${prefix}probe`);
      this.ok = true;
    } catch {
      this.ok = false;
    }
  }

  load(key: string): string | null {
    if (!this.ok) return this.fallback.load(key);
    try {
      return localStorage.getItem(this.prefix + key);
    } catch {
      return null;
    }
  }

  save(key: string, value: string): boolean {
    if (!this.ok) return this.fallback.save(key, value);
    try {
      localStorage.setItem(this.prefix + key, value);
      return true;
    } catch {
      return false;
    }
  }

  remove(key: string): void {
    try {
      if (this.ok) localStorage.removeItem(this.prefix + key);
      else this.fallback.remove(key);
    } catch {
      /* storage blocked */
    }
  }
}

/** Reads a JSON value; a missing or unreadable one gives null, and a broken one is kept aside so nothing is lost. */
export function readJson(store: Store, key: string): unknown {
  const raw = store.load(key);
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    store.save(`${key}:unreadable`, raw);
    return null;
  }
}
