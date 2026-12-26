import { Icons } from '../render/Icons';
import { Point, VIEW_H, VIEW_W } from '../render/Layout';
import type { App } from './App';
import { Button, ButtonGroup, QUIET } from './Button';
import { Screen } from './Screen';
import { drawHouse, houseArt } from './HouseView';
import { Text } from './Text';

/** The art's layout for the title screen (title-screen.md in the art folder). */
const HOUSE_TOP = 122;
const HOUSE_SCALE = 0.79;
const PLAY = { y: 571, w: 220, h: 50 };
const INK = '#3a2230';
const SOFT_SHADOW = 'rgba(58, 34, 48, 0.25)';

/** The big coral pill that starts or carries on a run. */
class PlayButton extends Button {
  override draw(ctx: CanvasRenderingContext2D): void {
    const r = this.h / 2;
    ctx.fillStyle = SOFT_SHADOW;
    ctx.beginPath();
    ctx.roundRect(this.x, this.y + 4, this.w, this.h, r);
    ctx.fill();
    ctx.fillStyle = '#e8705e';
    ctx.beginPath();
    ctx.roundRect(this.x, this.y, this.w, this.h, r);
    ctx.fill();
    Text.draw(ctx, this.label, this.x + this.w / 2, this.y + this.h / 2, { size: 19, weight: 900, color: '#fffdf7', maxW: this.w - 24 });
  }
}

/** A round cream button with an icon, a label under it if it has one, and a points badge. */
class RoundButton extends Button {
  constructor(
    cx: number,
    cy: number,
    private readonly d: number,
    private readonly text: string,
    private readonly icon: string,
    private readonly app: App,
    onClick: () => void,
    private readonly badge = 0,
  ) {
    super(cx - d / 2, cy - d / 2, d, d, '', onClick, QUIET);
  }

  override draw(ctx: CanvasRenderingContext2D): void {
    const cx = this.x + this.w / 2;
    const cy = this.y + this.h / 2;
    const r = this.d / 2;
    ctx.fillStyle = SOFT_SHADOW;
    ctx.beginPath();
    ctx.arc(cx, cy + 3, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffaec';
    ctx.strokeStyle = 'rgba(58, 34, 48, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    Icons.draw(ctx, this.app.assets, this.icon, cx, cy, Math.min(24, this.d * 0.62));
    if (this.text) Text.draw(ctx, this.text, cx, cy + r + 10, { size: 11, color: INK, maxW: 76 });
    if (this.badge > 0) {
      ctx.fillStyle = '#c4471f';
      ctx.beginPath();
      ctx.arc(cx + r * 0.75, cy - r * 0.75, 9, 0, Math.PI * 2);
      ctx.fill();
      Text.draw(ctx, String(this.badge), cx + r * 0.75, cy - r * 0.75 + 1, { size: 10, color: '#fffdf7' });
    }
  }

  override contains(p: Point): boolean {
    // A little more than the circle, for fingers.
    return Math.hypot(p.x - (this.x + this.w / 2), p.y - (this.y + this.h / 2)) <= Math.max(22, this.d / 2 + 4);
  }
}

/** Where every session starts: the house as the picture, one button into a run, and the extras around it. */
export class HomeScreen implements Screen {
  private readonly buttons: ButtonGroup;
  /** Where the house picture sits; a tap on it opens the full view. */
  private readonly house = { x: 0, y: HOUSE_TOP, s: HOUSE_SCALE, w: 0, h: 0 };

  constructor(private readonly app: App) {
    const run = app.run;
    const runLabel = run ? (run.onlyBig ? 'Back to the Kitchen' : `Continue run · ${run.state.results.length} of ${run.stopCount}`) : app.firstRun ? 'Start your first run' : 'Play';
    const play = new PlayButton((VIEW_W - PLAY.w) / 2, PLAY.y, PLAY.w, PLAY.h, runLabel, () => (run ? app.openRun() : app.startRun()));
    this.buttons = new ButtonGroup([
      play,
      new RoundButton(40, 596, 44, 'House rules', 'ui_trinket_slot', app, () => app.openSetup()),
      new RoundButton(320, 596, 44, 'House plan', 'ui_house', app, () => app.openPlan(), app.meta.points),
      new RoundButton(22, 22, 28, '', 'ui_recipe_box', app, () => app.openBox()),
      new RoundButton(338, 22, 28, '', 'ui_settings', app, () => app.openSettings()),
    ]);
    const art = houseArt(app);
    if (art) {
      const s = HOUSE_SCALE;
      Object.assign(this.house, { s, w: art.w * s, h: art.h * s, x: (VIEW_W - art.w * s) / 2 });
    }
  }

  update(): void {}

  /** The art's sky and lawn, or a drawn sky until it's in. */
  private drawBackdrop(ctx: CanvasRenderingContext2D): void {
    const a = this.app.assets;
    if (a.has('ui_title_bg')) {
      a.get('ui_title_bg').draw(ctx, 0, 0, 1);
      return;
    }
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    sky.addColorStop(0, '#9fd3ee');
    sky.addColorStop(0.6, '#fbe3c8');
    sky.addColorStop(1, '#b5da8a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const a = this.app.assets;
    this.drawBackdrop(ctx);
    if (a.has('ui_logo')) {
      const logo = a.get('ui_logo');
      logo.draw(ctx, (VIEW_W - logo.w) / 2 + logo.anchor[0], 4 + logo.anchor[1], 1);
    } else Text.draw(ctx, 'Tidy Simulator', VIEW_W / 2, 56, { size: 30, color: '#fffdf7', outline: INK });
    if (this.house.w > 0) drawHouse(ctx, this.app, this.house.x, this.house.y, this.house.s);
    this.buttons.draw(ctx);
  }

  pointerDown(p: Point): void {
    this.buttons.down(p);
  }

  pointerMove(): void {}

  pointerUp(p: Point): void {
    if (this.buttons.up(p)) return;
    const h = this.house;
    if (h.w > 0 && p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h) this.app.openHouse();
  }
}
