import { Room } from '../meta/Room';
import { Icons } from '../render/Icons';
import { Point, VIEW_W } from '../render/Layout';
import type { App } from './App';
import { Button, ButtonGroup, QUIET } from './Button';
import { Screen } from './Screen';
import { Text } from './Text';

const COLS = 4;
const TILE = 58;
const GAP = 12;
const GRID_Y = 270;

/** A level button that shows its number, best stars and whether it's open. */
class LevelTile extends Button {
  constructor(
    x: number,
    y: number,
    private readonly n: number,
    private readonly stars: number,
    private readonly app: App,
    onClick: () => void,
  ) {
    super(x, y, TILE, TILE, String(n + 1), onClick, QUIET);
  }

  override draw(ctx: CanvasRenderingContext2D): void {
    super.draw(ctx);
    if (!this.enabled) return;
    const star = this.app.assets.get('ui_star');
    for (let i = 0; i < 3; i++) {
      ctx.globalAlpha = i < this.stars ? 1 : 0.2;
      star.draw(ctx, this.x + this.w / 2 + (i - 1) * 14, this.y + this.h - 9, 0.8);
    }
    ctx.globalAlpha = 1;
    if (this.n === 9) Text.draw(ctx, 'easy', this.x + this.w / 2, this.y + 11, { size: 9, color: '#3c8545' });
  }
}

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
    Text.draw(ctx, this.text, this.x + this.w / 2, this.y + 41, { size: 11 });
    if (this.badge > 0) {
      ctx.fillStyle = '#c4471f';
      ctx.beginPath();
      ctx.arc(this.x + this.w - 8, this.y + 6, 10, 0, Math.PI * 2);
      ctx.fill();
      Text.draw(ctx, String(this.badge), this.x + this.w - 8, this.y + 7, { size: 11, color: '#fffdf7' });
    }
  }
}

/** Runs, the extras, and the room's levels. */
export class HomeScreen implements Screen {
  private readonly buttons: ButtonGroup;

  constructor(
    private readonly app: App,
    private readonly room: Room,
  ) {
    const p = app.progression;
    const run = app.run;
    const runLabel = run ? `Continue run · ${run.state.results.length} of ${run.stopCount} done` : 'Start a run';
    const runButton = new Button(36, 100, VIEW_W - 72, 50, runLabel, () => (run ? app.openRun() : app.openSetup()));
    const w = (VIEW_W - 72 - 16) / 3;
    const extras = [
      new IconButton(36, 162, w, 'House plan', 'ui_house', app, () => app.openPlan(), app.meta.points),
      new IconButton(36 + w + 8, 162, w, 'Recipe box', 'ui_recipe_box', app, () => app.openBox()),
      new IconButton(36 + 2 * (w + 8), 162, w, 'Settings', 'ui_settings', app, () => app.openSettings()),
    ];
    const tiles: Button[] = [];
    const x0 = (VIEW_W - (COLS * TILE + (COLS - 1) * GAP)) / 2;
    for (let n = 0; n < room.levelCount; n++) {
      const tile = new LevelTile(x0 + (n % COLS) * (TILE + GAP), GRID_Y + Math.floor(n / COLS) * (TILE + GAP + 2), n, p.starsFor(room.id, n), app, () =>
        app.playCampaign(room, n),
      );
      tile.enabled = p.isLevelUnlocked(room.id, n);
      tiles.push(tile);
    }
    const endless = new Button(50, 492, VIEW_W - 100, 40, `Endless ${room.name}`, () => app.playEndless(room, p.endlessCounter(room.id)), QUIET);
    endless.enabled = this.endlessOpen;
    this.buttons = new ButtonGroup([runButton, ...extras, ...tiles, endless]);
  }

  private get endlessOpen(): boolean {
    return this.app.progression.starsFor(this.room.id, this.room.levelCount - 1) > 0;
  }

  update(): void {}

  draw(ctx: CanvasRenderingContext2D): void {
    const bgs = this.app.backgroundsFor(this.room);
    this.app.assets.get(bgs[0]!).draw(ctx, 0, 0, 1);
    ctx.fillStyle = 'rgba(255, 250, 236, 0.88)';
    ctx.beginPath();
    ctx.roundRect(16, 16, VIEW_W - 32, 608, 18);
    ctx.fill();
    Text.draw(ctx, 'Tidy Simulator', VIEW_W / 2, 50, { size: 28 });
    Text.draw(ctx, 'Put everything where it belongs', VIEW_W / 2, 78, { size: 12, weight: 600, color: '#76462e' });
    const p = this.app.progression;
    Text.draw(ctx, `${this.room.name} levels`, 40, 250, { size: 16, align: 'left' });
    Text.draw(ctx, `${p.roomStars(this.room.id)} / ${this.room.maxStars}`, VIEW_W - 58, 250, { size: 14, align: 'right' });
    this.app.assets.get('ui_star').draw(ctx, VIEW_W - 44, 250, 1.1);
    this.buttons.draw(ctx);
    const sub = this.endlessOpen ? `New piles every time · ${p.endlessCounter(this.room.id)} played` : 'Finish level 12 to open';
    Text.draw(ctx, sub, VIEW_W / 2, 546, { size: 11, weight: 600, color: '#76462e' });
    const r = this.app.meta.data.records;
    if (r.runs > 0) Text.draw(ctx, `Runs: ${r.runsWon} of ${r.runs} finished · best heat ${Math.max(0, r.bestHeat)}`, VIEW_W / 2, 580, { size: 11, weight: 700, color: '#a76f47' });
    else Text.draw(ctx, 'Runs go through the house, with a shop between stops.', VIEW_W / 2, 580, { size: 11, weight: 700, color: '#a76f47' });
  }

  pointerDown(p: Point): void {
    this.buttons.down(p);
  }

  pointerMove(): void {}

  pointerUp(p: Point): void {
    this.buttons.up(p);
  }
}
