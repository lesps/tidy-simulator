import { RUN_ROOMS } from '../data/rooms';
import { Icons } from '../render/Icons';
import { Point, VIEW_W } from '../render/Layout';
import type { App } from './App';
import { Button, ButtonGroup, QUIET } from './Button';
import { Screen } from './Screen';
import { drawHouse } from './HouseScreen';
import { Text } from './Text';

/** The house picture fills the space under the buttons. */
const HOUSE_Y = 226;
const HOUSE_BOTTOM = 590;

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

/** Where every session starts: one big button into a run, the extras, and the house so far. */
export class HomeScreen implements Screen {
  private readonly buttons: ButtonGroup;
  /** Where the house picture sits; a tap on it opens the full view. */
  private readonly house = { x: 0, y: HOUSE_Y, s: 1, w: 0, h: 0 };

  constructor(private readonly app: App) {
    const run = app.run;
    const runLabel = run ? `Continue run · ${run.state.results.length} of ${run.stopCount} done` : app.firstRun ? 'Start your first run' : 'Start a run';
    const runButton = new Button(36, 100, VIEW_W - 72, 50, runLabel, () => (run ? app.openRun() : app.startRun()));
    const w = (VIEW_W - 72 - 24) / 4;
    const extras = [
      new IconButton(36, 162, w, 'Trinkets', 'ui_trinket_slot', app, () => app.openSetup()),
      new IconButton(36 + (w + 8), 162, w, 'House plan', 'ui_house', app, () => app.openPlan(), app.meta.points),
      new IconButton(36 + 2 * (w + 8), 162, w, 'Recipes', 'ui_recipe_box', app, () => app.openBox()),
      new IconButton(36 + 3 * (w + 8), 162, w, 'Settings', 'ui_settings', app, () => app.openSettings()),
    ];
    this.buttons = new ButtonGroup([runButton, ...extras]);
    const frame = app.assets.info('ui_house_frame');
    if (frame) {
      const s = (HOUSE_BOTTOM - HOUSE_Y) / frame.h;
      Object.assign(this.house, { s, w: frame.w * s, h: frame.h * s, x: (VIEW_W - frame.w * s) / 2 });
    }
  }

  update(): void {}

  draw(ctx: CanvasRenderingContext2D): void {
    const kitchen = RUN_ROOMS[0]!;
    this.app.assets.get(this.app.backgroundsFor(kitchen)[0]!).draw(ctx, 0, 0, 1);
    ctx.fillStyle = 'rgba(255, 250, 236, 0.9)';
    ctx.beginPath();
    ctx.roundRect(16, 16, VIEW_W - 32, 608, 18);
    ctx.fill();
    Text.draw(ctx, 'Tidy Simulator', VIEW_W / 2, 50, { size: 28 });
    Text.draw(ctx, 'Put everything where it belongs', VIEW_W / 2, 78, { size: 12, weight: 600, color: '#76462e' });
    this.buttons.draw(ctx);
    if (this.house.w > 0) drawHouse(ctx, this.app, this.house.x, this.house.y, this.house.s);
    const r = this.app.meta.data.records;
    const line =
      r.runs > 0
        ? `Runs: ${r.runsWon} of ${r.runs} finished · best heat ${Math.max(0, r.bestHeat)}`
        : 'Each run goes through the house, with a shop between stops.';
    Text.draw(ctx, line, VIEW_W / 2, 606, { size: 11, weight: 700, color: '#a76f47', maxW: VIEW_W - 52 });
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
