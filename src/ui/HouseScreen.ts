import { RUN_ROOMS } from '../data/rooms';
import { Point, VIEW_W } from '../render/Layout';
import type { App } from './App';
import { drawHouse, houseArt, roomAt } from './HouseView';
import { MenuScreen } from './MenuScreen';
import { Text } from './Text';

const X = 8;
const W = VIEW_W - 16;
/** Where the house starts in the list. */
const TOP = 34;

/** The whole house, large. A tap on a room you have opens its furniture. */
export class HouseScreen extends MenuScreen {
  private toast: { text: string; until: number } | null = null;

  constructor(app: App) {
    super(app, 'Your house');
    this.refresh();
  }

  protected override back(): void {
    this.app.openPlan();
  }

  protected override drawBackdrop(ctx: CanvasRenderingContext2D): void {
    if (this.app.assets.has('ui_title_bg')) this.app.assets.get('ui_title_bg').draw(ctx, 0, 0, 1);
    else super.drawBackdrop(ctx);
  }

  private get scale(): number {
    return W / (houseArt(this.app)?.w ?? 360);
  }

  protected layout(): void {
    this.contentH = TOP + (houseArt(this.app)?.h ?? 520) * this.scale + 16;
  }

  protected drawContent(ctx: CanvasRenderingContext2D): void {
    const tidy = RUN_ROOMS.filter((r) => r.areas.every((a) => this.app.meta.hasKeepsake(a.id))).length;
    Text.draw(ctx, `${tidy} of ${RUN_ROOMS.length} rooms tidy`, VIEW_W / 2, 14, { size: 15, color: '#3a2230' });
    if (!houseArt(this.app)) {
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
    Text.draw(ctx, t.text, VIEW_W / 2, 607, { size: 14, color: '#fffdf7', maxW: VIEW_W - 100 });
  }

  protected override tap(p: Point): boolean {
    const room = roomAt(this.app, X, TOP, this.scale, p);
    if (!room) return false;
    if (this.app.meta.rooms.includes(room.id)) this.app.openFurnish(room);
    else this.toast = { text: `${room.name} is on the house plan`, until: this.now + 2 };
    return true;
  }
}
