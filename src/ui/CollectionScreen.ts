import { RUN_ROOMS } from '../data/rooms';
import { Point, VIEW_W } from '../render/Layout';
import { Room } from '../meta/Room';
import type { App } from './App';
import { card, MenuScreen } from './MenuScreen';
import { Text } from './Text';

const COLS = 6;
const CELL = 52;
const X0 = (VIEW_W - COLS * CELL) / 2;

/** The recipe box: every item she has put away at least once, room by room. */
export class CollectionScreen extends MenuScreen {
  private grids: { room: Room; y: number; ready: boolean }[] = [];
  private picked: { text: string; until: number } | null = null;

  constructor(app: App) {
    super(app, 'Recipe box');
    this.refresh();
  }

  protected layout(): void {
    let y = 20;
    this.grids = [];
    for (const room of RUN_ROOMS) {
      const ready = room.id === 'kitchen' || this.app.roomReady(room.id);
      this.grids.push({ room, y, ready });
      y += 34 + (ready ? Math.ceil(room.kinds.length / COLS) * CELL : 24) + 16;
    }
    this.contentH = y;
  }

  protected drawContent(ctx: CanvasRenderingContext2D): void {
    const m = this.app.meta;
    const a = this.app.assets;
    for (const { room, y, ready } of this.grids) {
      const found = room.kinds.filter((k) => m.isFound(k)).length;
      Text.draw(ctx, room.name, 20, y + 10, { size: 17, align: 'left' });
      Text.draw(ctx, ready ? `${found} of ${room.kinds.length}` : 'Coming soon', VIEW_W - 20, y + 10, { size: 13, color: '#76462e', align: 'right' });
      if (!ready) {
        Text.draw(ctx, 'Its items join the box once the room is drawn.', 20, y + 40, { size: 12, weight: 600, color: '#4a3a46', align: 'left' });
        continue;
      }
      card(ctx, X0 - 6, y + 26, COLS * CELL + 12, Math.ceil(room.kinds.length / COLS) * CELL + 8);
      room.kinds.forEach((k, i) => {
        const cx = X0 + (i % COLS) * CELL + CELL / 2;
        const cy = y + 30 + Math.floor(i / COLS) * CELL + CELL / 2;
        const s = a.get(k);
        if (m.isFound(k)) s.draw(ctx, cx, cy, s.fit(CELL - 10));
        else s.drawSilhouette(ctx, cx, cy, s.fit(CELL - 14));
      });
    }
  }

  protected override tap(p: Point): boolean {
    for (const { room, y, ready } of this.grids) {
      if (!ready) continue;
      const col = Math.floor((p.x - X0) / CELL);
      const row = Math.floor((p.y - y - 30) / CELL);
      const i = row * COLS + col;
      if (col < 0 || col >= COLS || row < 0 || i >= room.kinds.length) continue;
      const k = room.kinds[i]!;
      this.picked = { text: this.app.meta.isFound(k) ? this.app.catalog.nameOf(k) : 'Not found yet', until: this.now + 1.8 };
      return true;
    }
    return false;
  }

  protected override drawHeader(ctx: CanvasRenderingContext2D): void {
    const p = this.picked;
    if (!p || this.now > p.until) return;
    ctx.fillStyle = 'rgba(42, 29, 44, 0.85)';
    ctx.beginPath();
    ctx.roundRect(60, 590, VIEW_W - 120, 34, 17);
    ctx.fill();
    Text.draw(ctx, p.text, VIEW_W / 2, 607, { size: 14, color: '#fffdf7' });
  }
}
