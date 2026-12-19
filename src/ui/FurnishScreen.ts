import { AREA_FURNITURE, sceneFurniture, STYLES, styleName } from '../data/furniture';
import { Room } from '../meta/Room';
import { drawFurniture } from '../render/Furniture';
import { VIEW_W } from '../render/Layout';
import type { App } from './App';
import { Button, QUIET } from './Button';
import { card, MenuScreen } from './MenuScreen';
import { Text } from './Text';

const X = 16;
const W = VIEW_W - 32;
const ROW = 118;
const PREVIEW_W = 120;

/** Picks how a room is furnished. Styles beyond Classic are bought on the house plan; looks only. */
export class FurnishScreen extends MenuScreen {
  constructor(
    app: App,
    private readonly room: Room,
  ) {
    super(app, room.name);
    this.refresh();
  }

  protected override back(): void {
    this.app.openHouse();
  }

  private get keepsakes(): number {
    return this.room.areas.filter((a) => this.app.meta.hasKeepsake(a.id)).length;
  }

  protected layout(): void {
    const m = this.app.meta;
    const owned = m.stylesFor(this.room.id);
    const now = m.styleFor(this.room.id);
    const buttons: Button[] = [];
    STYLES.forEach((s, i) => {
      const y = 58 + i * (ROW + 10);
      const bx = X + W - 84;
      if (owned.includes(s.id)) {
        const b = new Button(bx, y + ROW / 2 - 18, 76, 36, s.id === now ? 'In use' : 'Use', () => {
          if (m.chooseStyle(this.room.id, s.id)) {
            this.app.sfx.find();
            this.refresh();
          }
        }, s.id === now ? QUIET : { fill: '#3c8545', text: '#fffdf7', size: 15 });
        b.enabled = s.id !== now;
        buttons.push(b);
      } else {
        buttons.push(new Button(bx, y + ROW / 2 - 18, 76, 36, 'Plan', () => this.app.openPlan(), QUIET));
      }
    });
    this.rows.buttons = buttons;
    this.contentH = 58 + STYLES.length * (ROW + 10);
  }

  /** The style's look, from the room's first area: its rug and big piece, shrunk into the card. */
  private name(style: string): string {
    const first = sceneFurniture(this.room.areas[0]!.id, style as never)[1];
    return (first && this.app.assets.info(first.sprite)?.styleName) ?? styleName(style);
  }

  protected drawContent(ctx: CanvasRenderingContext2D): void {
    const m = this.app.meta;
    const owned = m.stylesFor(this.room.id);
    const now = m.styleFor(this.room.id);
    Text.draw(ctx, `${this.keepsakes} of ${this.room.areas.length} keepsakes in this room`, VIEW_W / 2, 14, { size: 13, color: '#76462e', maxW: W });
    Text.draw(ctx, 'Pick how the room is furnished. It changes the look only.', VIEW_W / 2, 34, { size: 11, weight: 700, color: '#76462e', maxW: W });
    const area = this.room.areas[0]!.id;
    const placed = AREA_FURNITURE[area] ?? [];
    STYLES.forEach((s, i) => {
      const y = 58 + i * (ROW + 10);
      const has = owned.includes(s.id);
      card(ctx, X, y, W, ROW, s.id === now ? '#e5f3dc' : '#fffaec');
      // Preview: the area's furniture, scaled to fit a box on the left of the card.
      const pieces = sceneFurniture(area, s.id);
      const x0 = Math.min(...placed.map((f) => f.x));
      const y0 = Math.min(...placed.map((f) => f.y));
      const x1 = Math.max(...placed.map((f) => f.x + f.w));
      const y1 = Math.max(...placed.map((f) => f.y + f.h));
      const k = Math.min(PREVIEW_W / (x1 - x0), (ROW - 16) / (y1 - y0));
      ctx.save();
      ctx.globalAlpha = has ? 1 : 0.5;
      ctx.translate(X + 10 + (PREVIEW_W - (x1 - x0) * k) / 2, y + 8 + (ROW - 16 - (y1 - y0) * k) / 2);
      ctx.scale(k, k);
      ctx.translate(-x0, -y0);
      for (const f of pieces) drawFurniture(ctx, this.app.assets, f);
      ctx.restore();
      const tx = X + PREVIEW_W + 20;
      Text.draw(ctx, this.name(s.id), tx, y + ROW / 2 - 10, { size: 16, align: 'left', maxW: W - PREVIEW_W - 120 });
      const note = s.id === now ? 'In this room now' : has ? 'Yours' : 'On the house plan';
      Text.draw(ctx, note, tx, y + ROW / 2 + 12, { size: 11, weight: 700, color: has ? '#3c8545' : '#76462e', align: 'left', maxW: W - PREVIEW_W - 120 });
    });
  }
}
