import { RUN_ROOMS } from '../data/rooms';
import { Room } from '../meta/Room';
import { Icons } from '../render/Icons';
import { Point, VIEW_W } from '../render/Layout';
import type { App } from './App';
import { MenuScreen } from './MenuScreen';
import { Text } from './Text';

const FRAME = 'ui_house_frame';
const X = 16;
const W = VIEW_W - 32;
/** Where the frame starts in the list, below the caption. */
const TOP = 52;

/**
 * The house picture: each room shows its messy "before" scene until every part of it has a
 * keepsake, then its tidy "after" scene. Earned keepsakes stand in the room either way.
 * Room positions come from the frame's manifest entry, so new art needs no code.
 */
export class HouseScreen extends MenuScreen {
  private toast: { text: string; until: number } | null = null;

  constructor(app: App) {
    super(app, 'Your house');
    this.refresh();
  }

  protected override back(): void {
    this.app.openPlan();
  }

  private get scale(): number {
    return W / (this.app.assets.info(FRAME)?.w ?? 360);
  }

  protected layout(): void {
    const info = this.app.assets.info(FRAME);
    this.contentH = TOP + (info?.h ?? 640) * this.scale + 24;
  }

  private earned(room: Room): boolean[] {
    return room.areas.map((a) => this.app.meta.hasKeepsake(a.id));
  }

  private slot(roomId: string): { x: number; y: number; w: number; h: number } | null {
    const info = this.app.assets.info(FRAME);
    const at = info?.slots?.[roomId];
    if (!info || !at) return null;
    const [w, h] = info.slotSize ?? [160, 112];
    const s = this.scale;
    return { x: X + at[0] * s, y: TOP + at[1] * s, w: w * s, h: h * s };
  }

  protected drawContent(ctx: CanvasRenderingContext2D): void {
    const a = this.app.assets;
    const tidy = RUN_ROOMS.filter((r) => this.earned(r).every(Boolean)).length;
    Text.draw(ctx, `${tidy} of ${RUN_ROOMS.length} rooms tidied`, VIEW_W / 2, 14, { size: 16 });
    Text.draw(ctx, 'A keepsake from every part of a room tidies it up.', VIEW_W / 2, 36, { size: 11, weight: 700, color: '#76462e' });
    if (!a.has(FRAME)) {
      Text.draw(ctx, 'The house picture is coming soon.', VIEW_W / 2, 120, { size: 14, color: '#76462e' });
      return;
    }
    drawHouse(ctx, this.app, X, TOP, this.scale);
  }

  protected override drawHeader(ctx: CanvasRenderingContext2D): void {
    const t = this.toast;
    if (!t || this.now > t.until) return;
    ctx.fillStyle = 'rgba(42, 29, 44, 0.85)';
    ctx.beginPath();
    ctx.roundRect(40, 590, VIEW_W - 80, 34, 17);
    ctx.fill();
    Text.draw(ctx, t.text, VIEW_W / 2, 607, { size: 14, color: '#fffdf7' });
  }

  /** A tap on a room says how far along it is. */
  protected override tap(p: Point): boolean {
    for (const room of RUN_ROOMS) {
      const box = this.slot(room.id);
      if (!box || p.x < box.x || p.x > box.x + box.w || p.y < box.y || p.y > box.y + box.h) continue;
      const got = this.earned(room).filter(Boolean).length;
      const open = this.app.meta.rooms.includes(room.id);
      const text = !open ? `${room.name}: get it on the house plan` : `${room.name}: ${got} of ${room.areas.length} keepsakes`;
      this.toast = { text, until: this.now + 2 };
      return true;
    }
    return false;
  }
}

/** Each room shows "before" until every part of it has a keepsake, then "after", with its keepsakes standing in it. */
export function drawHouse(ctx: CanvasRenderingContext2D, app: App, x0: number, y0: number, s: number): void {
  const a = app.assets;
  const m = app.meta;
  const frame = a.info(FRAME);
  if (!frame) return;
  const [sw, sh] = frame.slotSize ?? [160, 112];
  for (const room of RUN_ROOMS) {
    const at = frame.slots?.[room.id];
    if (!at) continue;
    const box = { x: x0 + at[0] * s, y: y0 + at[1] * s, w: sw * s, h: sh * s };
    const got = room.areas.map((ar) => m.hasKeepsake(ar.id));
    const id = `${got.every(Boolean) ? 'after' : 'before'}_${room.id}`;
    const open = m.rooms.includes(room.id);
    ctx.globalAlpha = open ? 1 : 0.45;
    if (a.has(id)) a.get(id).draw(ctx, box.x, box.y, s);
    ctx.globalAlpha = 1;
    const spots = a.info(id)?.keepsakeSpots ?? [];
    room.areas.forEach((area, i) => {
      const spot = spots[i];
      const icon = `keepsake_${area.id.split(':')[1]}`;
      if (got[i] && spot && a.has(icon)) a.get(icon).draw(ctx, box.x + spot[0] * s, box.y + spot[1] * s, s);
    });
    if (!open) Icons.draw(ctx, a, 'ui_lock', box.x + box.w / 2, box.y + box.h / 2, Math.max(12, 22 * s));
  }
  a.get(FRAME).draw(ctx, x0, y0, s);
}
