import { Icons } from '../render/Icons';
import { Point, VIEW_H, VIEW_W } from '../render/Layout';
import { Motion } from '../render/Motion';
import type { App } from './App';
import { Button, ButtonGroup, QUIET } from './Button';
import { Screen } from './Screen';
import { drawHouse, houseArt } from './HouseView';
import { Text } from './Text';

/** The house stands on its hill between the title and the buttons. */
const HOUSE_Y = 76;
const HOUSE_BOTTOM = 474;
const RUN_Y = 486;
const ICONS_Y = 552;

/** A small icon button for the row of extras. */
class IconButton extends Button {
  constructor(
    x: number,
    y: number,
    w: number,
    label: string,
    private readonly icon: string,
    private readonly app: App,
    onClick: () => void,
    private readonly badge = 0,
  ) {
    super(x, y, w, 52, '', onClick, QUIET);
    this.label = '';
    this.text = label;
  }

  private readonly text: string;

  override draw(ctx: CanvasRenderingContext2D): void {
    super.draw(ctx);
    Icons.draw(ctx, this.app.assets, this.icon, this.x + this.w / 2, this.y + 19, 22);
    Text.draw(ctx, this.text, this.x + this.w / 2, this.y + 41, { size: 11, maxW: this.w - 8 });
    if (this.badge > 0) {
      ctx.fillStyle = '#c4471f';
      ctx.beginPath();
      ctx.arc(this.x + this.w - 8, this.y + 6, 10, 0, Math.PI * 2);
      ctx.fill();
      Text.draw(ctx, String(this.badge), this.x + this.w - 8, this.y + 7, { size: 11, color: '#fffdf7' });
    }
  }
}

/** Where every session starts: the house on its hill under a morning sky, one big button into a run, and the extras. */
export class HomeScreen implements Screen {
  private readonly buttons: ButtonGroup;
  /** Where the house picture sits; a tap on it opens the full view. */
  private readonly house = { x: 0, y: HOUSE_Y, s: 1, w: 0, h: 0 };
  private now = 0;

  constructor(private readonly app: App) {
    const run = app.run;
    const runLabel = run ? `Continue run · ${run.state.results.length} of ${run.stopCount} done` : app.firstRun ? 'Start your first run' : 'Start a run';
    const runButton = new Button(32, RUN_Y, VIEW_W - 64, 52, runLabel, () => (run ? app.openRun() : app.startRun()));
    const w = (VIEW_W - 64 - 24) / 4;
    const extras = [
      new IconButton(32, ICONS_Y, w, 'Trinkets', 'ui_trinket_slot', app, () => app.openSetup()),
      new IconButton(32 + (w + 8), ICONS_Y, w, 'House plan', 'ui_house', app, () => app.openPlan(), app.meta.points),
      new IconButton(32 + 2 * (w + 8), ICONS_Y, w, 'Recipes', 'ui_recipe_box', app, () => app.openBox()),
      new IconButton(32 + 3 * (w + 8), ICONS_Y, w, 'Settings', 'ui_settings', app, () => app.openSettings()),
    ];
    this.buttons = new ButtonGroup([runButton, ...extras]);
    const art = houseArt(app);
    if (art) {
      const s = Math.min((HOUSE_BOTTOM - HOUSE_Y) / art.h, (VIEW_W - 40) / art.w);
      Object.assign(this.house, { s, w: art.w * s, h: art.h * s, x: (VIEW_W - art.w * s) / 2, y: HOUSE_BOTTOM - art.h * s });
    }
  }

  update(now: number): void {
    this.now = now;
  }

  private drawSky(ctx: CanvasRenderingContext2D): void {
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    sky.addColorStop(0, '#9fd3ee');
    sky.addColorStop(0.55, '#fbe3c8');
    sky.addColorStop(1, '#f6d2a8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // A soft sun, and clouds that drift by slowly.
    const sun = ctx.createRadialGradient(300, 70, 4, 300, 70, 90);
    sun.addColorStop(0, 'rgba(255, 246, 214, 0.95)');
    sun.addColorStop(1, 'rgba(255, 246, 214, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(200, 0, 160, 170);
    const drift = Motion.reduced ? 0 : this.now * 6;
    ctx.fillStyle = 'rgba(255, 253, 247, 0.85)';
    for (const [x, y, k] of [
      [40, 120, 1],
      [250, 190, 0.8],
      [150, 250, 0.6],
    ] as const) {
      const cx = ((x + drift * k) % (VIEW_W + 120)) - 60;
      ctx.beginPath();
      ctx.ellipse(cx, y, 34 * k, 12 * k, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 18 * k, y + 2, 20 * k, 9 * k, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 16 * k, y - 6 * k, 22 * k, 12 * k, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // The hill the house stands on.
    ctx.fillStyle = '#9ccc73';
    ctx.beginPath();
    ctx.ellipse(VIEW_W / 2, HOUSE_BOTTOM + 150, 330, 160, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b5da8a';
    ctx.beginPath();
    ctx.ellipse(VIEW_W / 2, HOUSE_BOTTOM + 158, 300, 150, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  }

  draw(ctx: CanvasRenderingContext2D): void {
    this.drawSky(ctx);
    Text.draw(ctx, 'Tidy Simulator', VIEW_W / 2, 42, { size: 30, color: '#fffdf7', outline: '#2a1d2c' });
    if (this.house.w > 0) {
      ctx.fillStyle = 'rgba(42, 29, 44, 0.14)';
      ctx.beginPath();
      ctx.ellipse(VIEW_W / 2, HOUSE_BOTTOM, this.house.w * 0.55, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      drawHouse(ctx, this.app, this.house.x, this.house.y, this.house.s);
    }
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
