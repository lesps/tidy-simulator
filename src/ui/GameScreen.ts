import { Destination, Level, MAX_OVERFLOWS, TapEvent } from '../core/Level';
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
const DRAG_START = 12;

interface Press {
  at: Point;
  t: number;
  target: BoardTarget | null;
  shown: boolean;
  dragging: boolean;
}

type Movable = Extract<BoardTarget, { id: number }>;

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
  private lost = false;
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
    this.press = { at: p, t: this.now, target: this.board.targetAt(p), shown: false, dragging: false };
  }

  pointerMove(p: Point): void {
    const press = this.press;
    if (!press) return;
    if (p.x < -1000) {
      // The browser took the pointer away (a system gesture): put everything back.
      if (press.dragging) this.dropBack(press.target as Movable, press.at);
      this.press = null;
      return;
    }
    if (press.dragging) {
      this.board.drag!.at = p;
      return;
    }
    if (Math.hypot(p.x - press.at.x, p.y - press.at.y) <= DRAG_START) return;
    const t = press.target;
    if ((t?.type === 'item' && this.level.pile.isFree(t.id)) || t?.type === 'tray') this.startDrag(press, t, p);
    else this.press = null;
  }

  pointerUp(p: Point): void {
    if (this.overlay) {
      this.overlay.up(p);
      return;
    }
    if (this.hud.up(p)) return;
    const press = this.press;
    this.press = null;
    if (!press) return;
    if (press.dragging) {
      this.endDrag(press.target as Movable, p);
      return;
    }
    if (press.shown) return;
    const t = press.target;
    if (this.board.lifted !== null && this.chooseFor(this.board.lifted, t, p)) return;
    if (t?.type === 'item') this.tapItem(t.id);
    else if (t?.type === 'tray') this.tapTray(t.id);
  }

  private showName(press: Press): void {
    press.shown = true;
    const t = press.target;
    if (!t) return;
    const at = t.type === 'item' ? press.at : t.at;
    this.label = { text: this.app.catalog.nameOf(t.kind), at, until: this.now + 1.6 };
  }

  // ---- choosing where an item goes ----

  /** A tap on a free pile item: straight in when there is one place for it, otherwise pick it up. */
  private tapItem(id: number): void {
    if (!this.level.pile.isFree(id)) {
      this.send(id, () => this.session.tap(id));
      return;
    }
    const dests = this.level.destinations(id);
    if (dests.length >= 2) this.lift(id, dests);
    else this.send(id, () => this.session.tap(id));
  }

  private tapTray(id: number): void {
    const dests = this.level.destinations(id);
    if (dests.length === 0) this.say('No basket on screen wants that yet.');
    else if (dests.length === 1) this.send(id, () => this.session.place(id, { basket: dests[0]! }));
    else this.lift(id, dests);
  }

  private lift(id: number, baskets: number[]): void {
    this.board.lifted = id;
    this.board.choices = new Set(baskets);
    this.say(`${baskets.length} baskets want this. Tap the one to fill.`);
  }

  /** The tap after a lift. Returns true when it was used up choosing. */
  private chooseFor(id: number, t: BoardTarget | null, p: Point): boolean {
    const basket = this.board.basketAt(p);
    const fromPile = this.level.pile.get(id) !== undefined;
    const sameItem = t !== null && t.type !== 'slot' && t.id === id;
    this.board.clearChoice();
    this.toast = null;
    if (sameItem) return true;
    if (basket !== null && this.level.destinations(id).includes(basket)) {
      this.send(id, () => this.session.place(id, { basket }));
      return true;
    }
    if (fromPile && t?.type !== 'tray' && this.board.overTray(p)) {
      this.send(id, () => this.session.place(id, 'tray'));
      return true;
    }
    return t?.type !== 'item' && t?.type !== 'tray';
  }

  private startDrag(press: Press, t: Movable, p: Point): void {
    const b = this.board;
    b.clearChoice();
    this.toast = null;
    press.dragging = true;
    press.shown = true;
    const item = t.type === 'item' ? this.level.pile.get(t.id)! : null;
    b.hide(this.keyOf(t));
    b.drag = { kind: t.kind, at: p, size: item ? b.itemSize(item) : b.layout.trayItemSize };
    b.choices = new Set(this.level.destinations(t.id));
  }

  private endDrag(t: Movable, p: Point): void {
    const b = this.board;
    b.show(this.keyOf(t));
    b.clearChoice();
    const basket = b.basketAt(p);
    if (basket !== null) {
      const events = this.send(t.id, () => this.session.place(t.id, { basket }), p);
      if (events.length === 0) {
        this.dropBack(t, p);
        this.say("That basket doesn't want it.");
      }
      return;
    }
    if (t.type === 'item' && b.overTray(p)) {
      this.send(t.id, () => this.session.place(t.id, 'tray'), p);
      return;
    }
    this.dropBack(t, p);
  }

  /** Floats a dragged item back to where it was picked up. */
  private dropBack(t: Movable, from: Point): void {
    const b = this.board;
    b.clearChoice();
    const item = t.type === 'item' ? this.level.pile.get(t.id) : undefined;
    if (t.type === 'item' && !item) return;
    const key = this.keyOf(t);
    b.hide(key);
    const size = item ? b.itemSize(item) : b.layout.trayItemSize;
    const to = item ? () => b.itemPoint(item) : () => b.trayPoint(t.id);
    b.fly(t.kind, from, size, to, size, 0, key);
  }

  private keyOf(t: Movable): string {
    return t.type === 'item' ? `p${t.id}` : `t${t.id}`;
  }

  private say(text: string): void {
    this.toast = { text, until: this.now + 2.2 };
  }

  // ---- play ----

  /** Runs one move on the item and animates what happened. `from` is where a drag let go. */
  private send(id: number, move: () => TapEvent[], from?: Point): TapEvent[] {
    const b = this.board;
    const item = this.level.pile.get(id);
    const inTray = this.level.tray.contents().find((e) => e.itemId === id);
    if (!item && !inTray) return [];
    const kind = item ? item.kind : inTray!.kind;
    const start = from ?? (item ? b.itemPoint(item) : b.trayPoint(id));
    const size = item ? b.itemSize(item) : b.layout.trayItemSize;
    const preTray = new Map(this.level.tray.contents().map((e) => [e.itemId, { kind: e.kind, at: b.trayPoint(e.itemId) }]));
    if (from && inTray) preTray.set(id, { kind, at: from });
    const events = move();
    if (events.length > 0 && events[0]!.type !== 'blocked') {
      this.lastAction = this.now;
      b.hintId = null;
      b.clearChoice();
    }
    this.animate(events, kind, start, size, preTray);
    return events;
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
          const left = MAX_OVERFLOWS - this.level.overflows;
          if (left > 0) this.say(left === 1 ? 'Tray spilled! One more spill ends the level.' : `Tray spilled! ${left} more spills end the level.`);
          break;
        }
        case 'complete':
          this.finish(ev.stars);
          break;
        case 'failed':
          this.lose();
          break;
      }
    }
  }

  private autoTap(): void {
    this.nextAuto = this.now + 0.7;
    const free = this.level.pile.freeItems();
    const id = this.session.hint() ?? free[Math.floor(Math.random() * free.length)]?.id;
    if (id === undefined) return;
    const dests = this.level.destinations(id);
    const dest: Destination = dests.length ? { basket: dests[Math.floor(Math.random() * dests.length)]! } : 'tray';
    this.send(id, () => this.session.place(id, dest));
  }

  private undo(): void {
    if (!this.session.undo()) return;
    this.board.reset(this.session.level);
    this.lastAction = this.now;
    this.overlay = null;
    this.doneAt = null;
    this.lost = false;
  }

  private lose(): void {
    this.lost = true;
    this.doneAt = this.now + 0.6;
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
    if (this.lost) {
      buttons.push(new Button(70, y, 220, 44, 'Try again', () => this.app.play(ref)));
      if (this.session.canUndo) {
        buttons.push(
          new Button(70, y + 56, 105, 36, 'Undo', () => this.undo(), QUIET),
          new Button(185, y + 56, 105, 36, 'Rooms', () => this.app.home(), QUIET),
        );
      } else buttons.push(new Button(70, y + 56, 220, 36, 'Rooms', () => this.app.home(), QUIET));
    } else if (ref.mode === 'campaign') {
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
    if (this.lost) {
      Text.draw(ctx, 'Out of room', VIEW_W / 2, 240, { size: 28 });
      Text.draw(ctx, `The tray spilled ${MAX_OVERFLOWS} times.`, VIEW_W / 2, 300, { size: 14, weight: 600 });
      Text.draw(ctx, 'Try choosing baskets that free up the tray.', VIEW_W / 2, 330, { size: 13 });
      this.overlay!.draw(ctx);
      return;
    }
    const stars = this.level.stars;
    Text.draw(ctx, stars === 3 ? 'Spotless!' : 'All tidy!', VIEW_W / 2, 230, { size: 28 });
    const star = this.app.assets.get('ui_star');
    for (let i = 0; i < 3; i++) {
      ctx.globalAlpha = i < stars ? 1 : 0.2;
      star.draw(ctx, VIEW_W / 2 + (i - 1) * 56, 300, 3);
    }
    ctx.globalAlpha = 1;
    const note = stars === 3 ? 'Not a single spill.' : stars === 2 ? 'The tray spilled once.' : 'The tray spilled twice.';
    Text.draw(ctx, note, VIEW_W / 2, 355, { size: 14, weight: 600 });
    this.overlay!.draw(ctx);
  }
}
