import { Room } from './Room';
import { Store } from './Store';

interface SaveData {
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
    const raw = store.load(KEY);
    this.data = raw ? (JSON.parse(raw) as SaveData) : { version: 1, stars: {}, endless: {} };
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
