import { Room } from '../meta/Room';
import { Point, VIEW_W } from '../render/Layout';
import type { App } from './App';
import { Button, ButtonGroup, QUIET } from './Button';
import { Screen } from './Screen';
import { Text } from './Text';

const COLS = 4;
const TILE = 64;
const GAP = 12;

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
      star.draw(ctx, this.x + this.w / 2 + (i - 1) * 15, this.y + this.h - 10, 0.9);
    }
    ctx.globalAlpha = 1;
    if (this.n === 9) Text.draw(ctx, 'easy', this.x + this.w / 2, this.y + 12, { size: 9, color: '#3c8545' });
  }
}

/** Picks a room and a level. */
export class HomeScreen implements Screen {
  private readonly buttons: ButtonGroup;

  constructor(
    private readonly app: App,
    private readonly room: Room,
  ) {
    const p = app.progression;
    const tiles: Button[] = [];
    const x0 = (VIEW_W - (COLS * TILE + (COLS - 1) * GAP)) / 2;
    for (let n = 0; n < room.levelCount; n++) {
      const tile = new LevelTile(x0 + (n % COLS) * (TILE + GAP), 190 + Math.floor(n / COLS) * (TILE + GAP + 4), n, p.starsFor(room.id, n), app, () =>
        app.play({ mode: 'campaign', room, index: n }),
      );
      tile.enabled = p.isLevelUnlocked(room.id, n);
      tiles.push(tile);
    }
    const endless = new Button(50, 480, VIEW_W - 100, 44, `Endless ${room.name}`, () =>
      app.play({ mode: 'endless', room, counter: p.endlessCounter(room.id) }),
    );
    endless.enabled = this.endlessOpen;
    const next = p.nextLevel(room.id);
    const cont = new Button(50, 120, VIEW_W - 100, 44, p.starsFor(room.id, 0) ? `Continue: level ${next + 1}` : 'Start tidying', () =>
      app.play({ mode: 'campaign', room, index: next }),
    );
    this.buttons = new ButtonGroup([cont, ...tiles, endless]);
  }

  private get endlessOpen(): boolean {
    return this.app.progression.starsFor(this.room.id, this.room.levelCount - 1) > 0;
  }

  update(): void {}

  draw(ctx: CanvasRenderingContext2D): void {
    const bgs = this.app.backgroundsFor(this.room);
    this.app.assets.get(bgs[0]!).draw(ctx, 0, 0, 1);
    ctx.fillStyle = 'rgba(255, 250, 236, 0.86)';
    ctx.beginPath();
    ctx.roundRect(16, 16, VIEW_W - 32, 608, 18);
    ctx.fill();
    Text.draw(ctx, 'Tidy Simulator', VIEW_W / 2, 56, { size: 30 });
    Text.draw(ctx, 'Put everything where it belongs', VIEW_W / 2, 88, { size: 13, weight: 600, color: '#76462e' });
    const p = this.app.progression;
    Text.draw(ctx, this.room.name, 40, 176, { size: 18, align: 'left' });
    Text.draw(ctx, `${p.roomStars(this.room.id)} / ${this.room.maxStars}`, VIEW_W - 58, 176, { size: 15, align: 'right' });
    this.app.assets.get('ui_star').draw(ctx, VIEW_W - 44, 176, 1.2);
    this.buttons.draw(ctx);
    const sub = this.endlessOpen ? `New rooms every time · ${p.endlessCounter(this.room.id)} played` : 'Finish level 12 to open';
    Text.draw(ctx, sub, VIEW_W / 2, 540, { size: 12, weight: 600, color: '#76462e' });
    const more = p.roomStars(this.room.id) >= this.room.starsToPass ? 'More rooms are on the way' : `${this.room.starsToPass} stars opens the next room`;
    Text.draw(ctx, more, VIEW_W / 2, 590, { size: 12, weight: 600, color: '#a76f47' });
  }

  pointerDown(p: Point): void {
    this.buttons.down(p);
  }

  pointerMove(): void {}

  pointerUp(p: Point): void {
    this.buttons.up(p);
  }
}
