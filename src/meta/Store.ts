export interface Store {
  load(key: string): string | null;
  save(key: string, value: string): void;
}

export class MemoryStore implements Store {
  private readonly data = new Map<string, string>();
  load(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  save(key: string, value: string): void {
    this.data.set(key, value);
  }
}

export class LocalStore implements Store {
  constructor(private readonly prefix = 'tidy:') {}
  load(key: string): string | null {
    return localStorage.getItem(this.prefix + key);
  }
  save(key: string, value: string): void {
    localStorage.setItem(this.prefix + key, value);
  }
}
