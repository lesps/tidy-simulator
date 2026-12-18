export interface TrayEntry {
  itemId: number;
  kind: string;
}

export class Tray {
  constructor(
    readonly capacity: number,
    private entries: TrayEntry[] = [],
  ) {}

  get size(): number {
    return this.entries.length;
  }

  get isFull(): boolean {
    return this.entries.length >= this.capacity;
  }

  contents(): readonly TrayEntry[] {
    return this.entries;
  }

  add(itemId: number, kind: string): void {
    this.entries.push({ itemId, kind });
  }

  shiftOldest(): TrayEntry | undefined {
    return this.entries.shift();
  }

  remove(itemId: number): void {
    this.entries = this.entries.filter((e) => e.itemId !== itemId);
  }

  clone(): Tray {
    return new Tray(this.capacity, this.entries.map((e) => ({ ...e })));
  }
}
