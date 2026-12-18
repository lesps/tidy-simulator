import { Level, TapEvent } from '../core/Level';
import { LevelSpec } from '../gen/LevelGenerator';
import { LevelRef } from '../levels/LevelSource';
import { PlaySession } from '../meta/PlaySession';
import { BoardTarget, BoardView } from '../render/BoardView';
import { Point, VIEW_H, VIEW_W } from '../render/Layout';
import type { App } from './App';
import { Button, ButtonGroup, QUIET } from './Button';
import { Screen } from './Screen';
import { Text } from './Text';

const LONG_PRESS = 0.45;
const IDLE_HINT = 20;
const CLOSE_DELAY = 0.75;

interface Press {
  at: Point;
  t: number;
  target: BoardTarget | null;
  shown: boolean;
}

/** Plays one level: turns taps into rule calls and rule events into animation. */
export class GameScreen implements Screen {
  private readonly session: PlaySession;
  private readonly board: BoardView;
  private readonly hud: ButtonGroup;
  private readonly undoButton: Button;
  private overlay: ButtonGroup | null = null;
  private press: Press | null = null;
  private label: { text: string; at: Point; until: number } | null = null;
  private toast: { text: string; until: number } | null = null;
  private now = 0;
  private lastAction = 0;
  private doneAt: number | null = null;
  /** Watch mode (?demo in the address): the game taps for itself, to check a build by eye. */
  autoplay = false;
  private nextAuto = 0;

  constructor(
    private readonly app: App,
    private readonly ref: LevelRef,
    spec: LevelSpec,
  ) {
    this.session = new PlaySession(Level.fromSpec(spec));
    this.board = new BoardView(app.assets, this.session.level);
    this.undoButton = new Button(16, 600, 110, 32, 'Undo', () => this.undo(), QUIET);
    this.hud = new ButtonGroup([
      new Button(10, 8, 44, 32, '‹', () => app.home(), QUIET),
      this.undoButton,
      new Button(VIEW_W - 126, 600, 110, 32, 'Hint', () => this.showHint(true), QUIET),
    ]);
  }

  private get level(): Level {
    return this.session.level;
  }

  update(now: number): void {
    this.now = now;
    if (!this.lastAction) this.lastAction = now;
    this.board.update(now);
    if (this.press && !this.press.shown && now - this.press.t > LONG_PRESS) this.showName(this.press);
    if (this.board.hintId === null && !this.doneAt && now - this.lastAction > IDLE_HINT) this.showHint(false);
    if (this.autoplay && !this.doneAt && now > this.nextAuto) this.autoTap();
    if (this.doneAt !== null && !this.overlay && now > this.doneAt && !this.board.busy) this.openOverlay();
    this.undoButton.enabled = this.session.canUndo;
    this.undoButton.label = `Undo (${this.session.undos})`;
  }

  // ---- input ----

  pointerDown(p: Point): void {
    if (this.overlay) {
      this.overlay.down(p);
      return;
    }
    if (this.hud.down(p)) return;
    this.press = { at: p, t: this.now, target: this.board.targetAt(p), shown: false };
  }

  pointerMove(p: Point): void {
    if (this.press && Math.hypot(p.x - this.press.at.x, p.y - this.press.at.y) > 12) this.press = null;
  }

  pointerUp(p: Point): void {
    if (this.overlay) {
      this.overlay.up(p);
      return;
    }
    if (this.hud.up(p)) return;
    const press = this.press;
    this.press = null;
    if (!press || press.shown || press.target?.type !== 'item') return;
    this.tap(press.target.id);
  }

  private showName(press: Press): void {
    press.shown = true;
    const t = press.target;
    if (!t) return;
    const at = t.type === 'slot' ? t.at : press.at;
    this.label = { text: this.app.catalog.nameOf(t.kind), at, until: this.now + 1.6 };
  }

  // ---- play ----

  private tap(id: number): void {
    const item = this.level.pile.get(id);
    if (!item) return;
    const from = this.board.itemPoint(item);
    const size = this.board.itemSize(item);
    const preTray = new Map(this.level.tray.contents().map((e) => [e.itemId, { kind: e.kind, at: this.board.trayPoint(e.itemId) }]));
    const events = this.session.tap(id);
    if (events[0]?.type !== 'blocked') {
      this.lastAction = this.now;
      this.board.hintId = null;
    }
    this.animate(events, item.kind, from, size, preTray);
  }

  private animate(
    events: TapEvent[],
    kind: string,
    from: Point,
    size: number,
    preTray: Map<number, { kind: string; at: Point }>,
  ): void {
    const b = this.board;
    const L = b.layout;
    let delay = 0;
    for (const ev of events) {
      switch (ev.type) {
        case 'blocked':
          b.wiggle(ev.blockers);
          break;
        case 'toBasket':
          b.fly(kind, from, size, () => b.slotPoint(ev.basketId, ev.slot), L.slotIconSize, 0, `b${ev.basketId}:${ev.slot}`);
          break;
        case 'toTray':
          b.fly(kind, from, size, () => b.trayPoint(ev.itemId), L.trayItemSize, 0, `t${ev.itemId}`);
          break;
        case 'basketClosed':
          b.closeBasket(ev.basketId, delay + 0.3);
          delay += CLOSE_DELAY;
          break;
        case 'trayToBasket': {
          const src = preTray.get(ev.itemId)!;
          b.fly(src.kind, src.at, L.trayItemSize, () => b.slotPoint(ev.basketId, ev.slot), L.slotIconSize, delay, `b${ev.basketId}:${ev.slot}`);
          delay += 0.08;
          break;
        }
        case 'overflow': {
          const src = preTray.get(ev.itemId)!;
          const it = this.level.pile.get(ev.itemId)!;
          b.fly(src.kind, src.at, L.trayItemSize, () => b.itemPoint(it), b.itemSize(it), 0.15, `p${ev.itemId}`);
          this.toast = { text: 'Tray full! One item went back, and a star with it', until: this.now + 2.2 };
          break;
        }
        case 'complete':
          this.finish(ev.stars);
          break;
      }
    }
  }

  private autoTap(): void {
    this.nextAuto = this.now + 0.7;
    const free = this.level.pile.freeItems();
    const id = this.session.hint() ?? free[Math.floor(Math.random() * free.length)]?.id;
    if (id !== undefined) this.tap(id);
  }

  private undo(): void {
    if (!this.session.undo()) return;
    this.board.reset(this.session.level);
    this.lastAction = this.now;
  }

  private showHint(asked: boolean): void {
    const id = this.session.hint();
    this.board.hintId = id;
    this.lastAction = this.now;
    if (id === null && asked) this.toast = { text: 'Nothing on top fits a basket. Park something in the tray.', until: this.now + 2.4 };
  }

  private finish(stars: number): void {
    this.doneAt = this.now + 0.4;
    if (this.autoplay) return;
    if (this.ref.mode === 'campaign') this.app.progression.record(this.ref.room.id, this.ref.index, stars);
    else this.app.progression.bumpEndless(this.ref.room.id);
  }

  private openOverlay(): void {
    const ref = this.ref;
    const buttons: Button[] = [];
    const y = 400;
    if (ref.mode === 'campaign') {
      const last = ref.index + 1 >= ref.room.levelCount;
      buttons.push(
        new Button(70, y, 220, 44, last ? 'Back to the room' : 'Next level', () =>
          last ? this.app.home() : this.app.play({ ...ref, index: ref.index + 1 }),
        ),
        new Button(70, y + 56, 105, 36, 'Replay', () => this.app.play(ref), QUIET),
        new Button(185, y + 56, 105, 36, 'Rooms', () => this.app.home(), QUIET),
      );
    } else {
      buttons.push(
        new Button(70, y, 220, 44, 'Another', () => this.app.play({ ...ref, counter: ref.counter + 1 })),
        new Button(70, y + 56, 220, 36, 'Rooms', () => this.app.home(), QUIET),
      );
    }
    this.overlay = new ButtonGroup(buttons);
  }

  // ---- drawing ----

  draw(ctx: CanvasRenderingContext2D): void {
    const bgs = this.app.backgroundsFor(this.ref.room);
    const n = this.ref.mode === 'campaign' ? this.ref.index : this.ref.counter;
    this.app.assets.get(bgs[n % bgs.length]!).draw(ctx, 0, 0, 1);
    this.board.draw(ctx);
    this.drawHud(ctx);
    this.hud.draw(ctx);
    if (this.label && this.now < this.label.until) this.drawLabel(ctx, this.label.text, this.label.at);
    if (this.toast && this.now < this.toast.until) this.drawToast(ctx, this.toast.text);
    if (this.overlay) this.drawOverlay(ctx);
  }

  private drawHud(ctx: CanvasRenderingContext2D): void {
    const ref = this.ref;
    const title = ref.mode === 'campaign' ? `${ref.room.name} · ${ref.index + 1}` : `Endless ${ref.room.name} · ${ref.counter + 1}`;
    Text.draw(ctx, title, 70, 24, { size: 17, color: '#fffdf7', outline: '#2a1d2c', align: 'left' });
    const star = this.app.assets.get('ui_star');
    const stars = this.level.stars;
    for (let i = 0; i < 3; i++) {
      ctx.globalAlpha = i < stars ? 1 : 0.25;
      star.draw(ctx, VIEW_W - 72 + i * 26, 24, 1.5);
    }
    ctx.globalAlpha = 1;
    const left = this.level.queue.open().length;
    Text.draw(ctx, left === 1 ? '1 basket to go' : `${left} baskets to go`, VIEW_W - 46, 46, {
      size: 11,
      color: '#fffdf7',
      outline: '#2a1d2c',
    });
  }

  private drawLabel(ctx: CanvasRenderingContext2D, text: string, at: Point): void {
    const w = Text.width(ctx, text, 14) + 20;
    const x = Math.min(VIEW_W - w / 2 - 6, Math.max(w / 2 + 6, at.x));
    const y = Math.max(24, at.y - 38);
    ctx.fillStyle = '#2a1d2c';
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - 14, w, 28, 8);
    ctx.fill();
    Text.draw(ctx, text, x, y, { size: 14, color: '#fffdf7' });
  }

  private drawToast(ctx: CanvasRenderingContext2D, text: string): void {
    ctx.font = '700 13px sans-serif';
    const y = this.board.layout.trayY - 48;
    ctx.fillStyle = 'rgba(42, 29, 44, 0.88)';
    ctx.beginPath();
    ctx.roundRect(16, y - 15, VIEW_W - 32, 30, 10);
    ctx.fill();
    Text.draw(ctx, text, VIEW_W / 2, y, { size: 13, color: '#fffdf7', weight: 700 });
  }

  private drawOverlay(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = 'rgba(42, 29, 44, 0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#fffaec';
    ctx.strokeStyle = '#2a1d2c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(40, 190, VIEW_W - 80, 320, 18);
    ctx.fill();
    ctx.stroke();
    const stars = this.level.stars;
    Text.draw(ctx, stars === 3 ? 'Spotless!' : 'All tidy!', VIEW_W / 2, 230, { size: 28 });
    const star = this.app.assets.get('ui_star');
    for (let i = 0; i < 3; i++) {
      ctx.globalAlpha = i < stars ? 1 : 0.2;
      star.draw(ctx, VIEW_W / 2 + (i - 1) * 56, 300, 3);
    }
    ctx.globalAlpha = 1;
    const note = stars === 3 ? 'Not a single spill.' : stars === 2 ? 'The tray overflowed once.' : 'The tray overflowed a few times.';
    Text.draw(ctx, note, VIEW_W / 2, 355, { size: 14, weight: 600 });
    this.overlay!.draw(ctx);
  }
}
