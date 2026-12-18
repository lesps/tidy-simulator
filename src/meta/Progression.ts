import { Room } from './Room';
import { readJson, Store } from './Store';

export interface SaveData {
  version: 1;
  /** Best stars per room, indexed by level. */
  stars: Record<string, number[]>;
  endless: Record<string, number>;
}

const KEY = 'progress';

export class Progression {
  private data: SaveData;

  constructor(
    readonly rooms: readonly Room[],
    private readonly store: Store,
  ) {
    this.data = Progression.clean(readJson(store, KEY));
  }

  /** Keeps whatever is readable in saved progress; anything else starts empty. */
  static clean(raw: unknown): SaveData {
    const data: SaveData = { version: 1, stars: {}, endless: {} };
    if (!raw || typeof raw !== 'object') return data;
    const r = raw as Partial<SaveData>;
    for (const [room, list] of Object.entries(r.stars ?? {})) {
      if (Array.isArray(list)) data.stars[room] = list.map((n) => (typeof n === 'number' ? Math.max(0, Math.min(3, n)) : 0));
    }
    for (const [room, n] of Object.entries(r.endless ?? {})) if (typeof n === 'number') data.endless[room] = Math.max(0, n);
    return data;
  }

  /** Best of both: the higher stars on every level and the longer endless count. */
  static merge(a: SaveData, b: SaveData): SaveData {
    const out = Progression.clean(a);
    for (const [room, list] of Object.entries(b.stars)) {
      const mine = (out.stars[room] ??= []);
      list.forEach((n, i) => (mine[i] = Math.max(mine[i] ?? 0, n ?? 0)));
    }
    for (const [room, n] of Object.entries(b.endless)) out.endless[room] = Math.max(out.endless[room] ?? 0, n);
    return out;
  }

  /** Stars earned across every room. */
  get totalStars(): number {
    return Object.values(this.data.stars).reduce((s, l) => s + l.reduce((a, n) => a + (n ?? 0), 0), 0);
  }

  room(id: string): Room {
    const r = this.rooms.find((x) => x.id === id);
    if (!r) throw new Error(`unknown room ${id}`);
    return r;
  }

  starsFor(roomId: string, level: number): number {
    return this.data.stars[roomId]?.[level] ?? 0;
  }

  record(roomId: string, level: number, stars: number): void {
    const list = (this.data.stars[roomId] ??= []);
    list[level] = Math.max(list[level] ?? 0, stars);
    this.persist();
  }

  roomStars(roomId: string): number {
    return (this.data.stars[roomId] ?? []).reduce((a, b) => a + (b ?? 0), 0);
  }

  isRoomUnlocked(roomId: string): boolean {
    const i = this.rooms.findIndex((r) => r.id === roomId);
    if (i <= 0) return i === 0;
    const prev = this.rooms[i - 1]!;
    return this.roomStars(prev.id) >= prev.starsToPass;
  }

  isLevelUnlocked(roomId: string, level: number): boolean {
    if (!this.isRoomUnlocked(roomId)) return false;
    return level === 0 || this.starsFor(roomId, level - 1) > 0;
  }

  /** First unplayed level in the room, or the last one when all are done. */
  nextLevel(roomId: string): number {
    const room = this.room(roomId);
    for (let n = 0; n < room.levelCount; n++) if (this.starsFor(roomId, n) === 0) return n;
    return room.levelCount - 1;
  }

  endlessCounter(roomId: string): number {
    return this.data.endless[roomId] ?? 0;
  }

  bumpEndless(roomId: string): void {
    this.data.endless[roomId] = this.endlessCounter(roomId) + 1;
    this.persist();
  }

  private persist(): void {
    this.store.save(KEY, JSON.stringify(this.data));
  }
}
