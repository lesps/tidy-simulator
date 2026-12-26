import { RUN_ROOMS } from '../data/rooms';
import { Room } from '../meta/Room';
import { Point, VIEW_W } from '../render/Layout';
import { INK, SOFT, WHITE } from '../render/Paint';
import type { App } from './App';
import { Sheet } from './Sheet';
import { Text } from './Text';

const COLS = 6;
const CELL = 54;
const X0 = (VIEW_W - COLS * CELL) / 2;
const HEAD = 64;

/** The recipe box: everything put away at least once, the rest as shapes still to be found. */
export class BoxSheet extends Sheet {
  private picked: { room: Room; i: number; until: number } | null = null;
  private readonly rooms: { room: Room; y: number }[] = [];
  private readonly length: number;

  constructor(
    private readonly app: App,
    closed: () => void,
  ) {
    super(closed);
    let y = HEAD;
    for (const room of RUN_ROOMS) {
      // Rooms waiting to be redrawn only show once something of theirs was found.
      const found = room.kinds.some((k) => app.meta.isFound(k));
      if (room.id !== 'kitchen' && !(app.angled ? found : app.roomReady(room.id))) continue;
      this.rooms.push({ room, y });
      y += 34 + Math.ceil(room.kinds.length / COLS) * CELL + 14;
    }
    this.length = y - HEAD + 10;
  }

  protected get height(): number {
    return 612;
  }

  protected override get contentH(): number {
    return this.length;
  }

  protected override get headH(): number {
    return HEAD;
  }

  protected tap(p: Point): void {
    this.picked = null;
    for (const { room, y } of this.rooms) {
      const col = Math.floor((p.x - X0) / CELL);
      const row = Math.floor((p.y - y - 34) / CELL);
      const i = row * COLS + col;
      if (col < 0 || col >= COLS || row < 0 || i >= room.kinds.length) continue;
      this.picked = { room, i, until: this.now + 2 };
      this.app.sfx.pop(2);
      return;
    }
  }

  protected drawBody(ctx: CanvasRenderingContext2D): void {
    const { meta, assets } = this.app;
    for (const { room, y } of this.rooms) {
      if (y - this.scroll > this.height) break;
      const got = room.kinds.filter((k) => meta.isFound(k)).length;
      Text.draw(ctx, room.name, X0 + 8, y + 14, { size: 17, weight: 900, align: 'left', color: INK });
      Text.draw(ctx, `${got} of ${room.kinds.length}`, VIEW_W - X0 - 8, y + 14, { size: 14, weight: 800, align: 'right', color: SOFT });
      room.kinds.forEach((k, i) => {
        const cy = y + 34 + Math.floor(i / COLS) * CELL + CELL / 2;
        if (cy - this.scroll < HEAD - CELL || cy - this.scroll > this.height + CELL) return;
        const cx = X0 + (i % COLS) * CELL + CELL / 2;
        const s = assets.get(k);
        if (meta.isFound(k)) s.drawIcon(ctx, cx, cy, CELL - 12);
        else {
          ctx.save();
          ctx.globalAlpha *= 0.4;
          s.drawSilhouette(ctx, cx, cy, s.fit(CELL - 20));
          ctx.restore();
        }
      });
    }
    this.drawName(ctx);
  }

  /** The name of the thing touched, just over it. */
  private drawName(ctx: CanvasRenderingContext2D): void {
    const p = this.picked;
    if (!p || this.now > p.until) return;
    const k = p.room.kinds[p.i]!;
    const name = this.app.meta.isFound(k) ? this.app.catalog.nameOf(k) : 'Not found yet';
    const w = Text.width(ctx, name, 14, 800) + 24;
    const cx = X0 + (p.i % COLS) * CELL + CELL / 2;
    const x = Math.max(w / 2 + 8, Math.min(VIEW_W - w / 2 - 8, cx));
    const y = this.rooms.find((r) => r.room === p.room)!.y + 34 + Math.floor(p.i / COLS) * CELL - 6;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - 14, w, 28, 14);
    ctx.fill();
    Text.draw(ctx, name, x, y + 1, { size: 14, weight: 800, color: '#fff' });
  }

  protected override drawHead(ctx: CanvasRenderingContext2D): void {
    const g = ctx.createLinearGradient(0, HEAD - 2, 0, HEAD + 12);
    g.addColorStop(0, WHITE);
    g.addColorStop(1, 'rgba(255, 254, 251, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, HEAD - 2, VIEW_W, 14);
    this.app.assets.get('ui_recipe_box').drawIcon(ctx, X0 + 24, 36, 34);
    Text.draw(ctx, 'Recipe box', X0 + 50, 37, { size: 24, weight: 900, align: 'left', color: INK });
  }
}
