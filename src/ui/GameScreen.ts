import { Destination, Level, MAX_OVERFLOWS, TapEvent } from '../core/Level';
import { PlaySession } from '../meta/PlaySession';
import { BoardTarget, BoardView } from '../render/BoardView';
import { Fx } from '../render/Fx';
import { Icons } from '../render/Icons';
import { Insets, Point, ROOM_EXTRA, VIEW_H, VIEW_W } from '../render/Layout';
import { COMBO, Scorer } from '../run/Scorer';
import type { App } from './App';
import { CATEGORY } from '../core/Basket';
import { easeBack, Motion } from '../render/Motion';
import { categoryName } from '../data/catalog';
import { Button, ButtonGroup, MenuButton, QUIET } from './Button';
import { Ending, PlayMode, ToolId } from './PlayMode';
import { Screen } from './Screen';
import { Text } from './Text';

const LONG_PRESS = 0.45;
const IDLE_HINT = 20;
/** Seconds the Undo on an ended run stays. */
const UNDO_END = 5;
const CLOSE_DELAY = 0.75;
const DRAG_START = 12;
/** Seconds, from the pointer events' own clock: frames can lag behind a quick flick. */
const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
/** In a wide room a press in this band of the screen can pan: below the baskets, above the tray. */
const PAN_TOP = 190;
const PAN_BOTTOM = 532;

interface Press {
  at: Point;
  t: number;
  target: BoardTarget | null;
  shown: boolean;
  dragging: boolean;
  /** Set once the press turned into a sideways pan of a wide room: where the view started, and the finger's speed. */
  pan?: { from: number; lastX: number; lastT: number; v: number; fromY: number; vertical: boolean; lastY: number; vy: number };
}

type Movable = Extract<BoardTarget, { id: number }>;

/** How tall a band of floor is carried on below a 640-tall backdrop. */
const FLOOR_BAND = 80;
const FRAME_TOTAL = VIEW_H + ROOM_EXTRA;

const TOOL_LABEL: Record<ToolId, string> = { undo: 'Undo', magnifier: 'Hint', peek: 'Peek' };
const PEEK_TIME = 3;

/** Plays one level: turns taps into rule calls and rule events into animation. What the level is for comes from its mode. */
export class GameScreen implements Screen {
  /** Uses the whole frame, its room drawn out to the screen's edges. */
  readonly tall = true;
  bleed?: Insets;
  private readonly board: BoardView;
  private readonly hud: ButtonGroup;
  private readonly toolButtons = new Map<ToolId, Button>();
  private readonly scorer: Scorer;
  private readonly fx = new Fx();
  private overlay: ButtonGroup | null = null;
  private ending: Ending | null = null;
  private rescueOffered = false;
  private press: Press | null = null;
  private label: { text: string; at: Point; until: number } | null = null;
  private toast: { text: string; until: number } | null = null;
  private now = 0;
  private lastAction = 0;
  private doneAt: number | null = null;
  /** When the empty room started to show, after the last basket closed. */
  private revealAt: number | null = null;
  private get revealFor(): number {
    return Motion.reduced ? 0.6 : 1.3;
  }
  private lost = false;
  /** Watch mode (?demo in the address): the game taps for itself, to check a build by eye. */
  autoplay = false;
  private nextAuto = 0;

  constructor(
    private readonly app: App,
    readonly mode: PlayMode,
    private readonly session: PlaySession,
  ) {
    this.board = new BoardView(app.assets, this.session.level);
    // A wide room opens where it was left, or in the middle, with mess out of sight on both sides.
    this.board.camX = this.session.camX ?? this.board.maxCam / 2;
    this.board.camY = this.session.camY ?? 0;
    for (const b of this.session.level.queue.baskets) {
      for (const kind of b.wants) {
        const traits = app.catalog.has(kind) ? (app.catalog.get(kind).traits ?? []) : [];
        if (traits.includes('pair_same')) this.board.pairs.set(kind, false);
        if (traits.includes('pair_mirror')) this.board.pairs.set(kind, true);
      }
    }
    const kinds = new Map<number, string>();
    const st = this.session.level.toState();
    for (const it of [...st.pile, ...st.parked]) kinds.set(it.id, it.kind);
    const level = this.session.level;
    const groupOf = (kind: string | null) => (kind && app.catalog.has(kind) ? app.catalog.get(kind).group : undefined);
    this.scorer = new Scorer((id) => kinds.get(id), mode.scorer ?? undefined, {
      parkKeepsStreak: mode.parkKeepsStreak ?? false,
      // Filled from one family: every slot got a kind from the same variety group.
      isSet: (id) => {
        const b = level.queue.baskets[id];
        const g = b ? groupOf(b.got[0] ?? null) : undefined;
        return !!b && g !== undefined && b.got.every((k) => groupOf(k) === g);
      },
    });
    const n = mode.bar.length;
    const w = n === 3 ? 104 : 110;
    const xs = n === 3 ? [12, 128, 244] : [16, VIEW_W - 126];
    mode.bar.forEach((tool, i) => {
      const b = new Button(xs[i]!, 600 + ROOM_EXTRA, w, 32, TOOL_LABEL[tool], () => this.useTool(tool), QUIET);
      this.toolButtons.set(tool, b);
    });
    // With a run to end, the corner button opens a small menu (Home, End run); otherwise it goes home.
    const corner = mode.endRun ? new MenuButton(10, 8, 44, 32, '☰', () => this.openMenu(), QUIET) : new Button(10, 8, 44, 32, '‹', () => this.leave(), QUIET);
    this.hud = new ButtonGroup([corner, ...this.toolButtons.values()]);
    // A level picked up already lost or won goes straight to its ending card.
    if (this.level.isFailed) this.lose();
    // One picked up past a break it hasn't taken takes it now.
    else if (this.mode.partDone && this.level.partsDone > (this.mode.breaksTaken ?? 0)) this.takeBreak(this.level.partsDone);
    this.persist();
  }

  /** Saves where the level stands, so closing the app mid-move loses nothing. */
  persist(): void {
    if (this.autoplay || this.level.isComplete) return;
    if (this.board.maxCam > 0) this.session.camX = Math.round(this.board.camX);
    if (this.board.maxCamY > 0) this.session.camY = Math.round(this.board.camY);
    this.mode.save(this.session, this.scorer.toState());
  }

  private leave(): void {
    this.persist();
    this.mode.back();
  }

  // ---- the corner menu, and ending the run from the room ----

  /** The small menu under the corner button, while open. */
  menu: ButtonGroup | null = null;
  /** The run was just ended from the menu: Undo puts it back until `until`, when it's settled for good. */
  ended: { until: number; settled: boolean; buttons: ButtonGroup } | null = null;

  private openMenu(): void {
    if (this.doneAt !== null) return;
    this.board.clearChoice();
    this.menu = new ButtonGroup([
      new Button(12, 46, 150, 38, 'Home', () => ((this.menu = null), this.leave()), QUIET),
      new Button(12, 88, 150, 38, 'End run', () => ((this.menu = null), this.endRun()), QUIET),
    ]);
  }

  /**
   * Ends the run at once, with no question: a card offers a fresh run or home, and for a few seconds
   * an Undo that puts everything back. Only once that time is up (or a way on is picked) is it settled.
   */
  private endRun(): void {
    this.persist();
    const go = (then: () => void) => () => {
      this.settleEnd();
      then();
    };
    this.ended = {
      until: this.now + UNDO_END,
      settled: false,
      buttons: new ButtonGroup([
        new Button(70, 318, 220, 44, 'Start a new run', go(() => this.mode.newRun?.())),
        new Button(70, 370, 105, 36, 'Home', go(() => this.app.home()), QUIET),
        new Button(185, 370, 105, 36, 'Undo', () => this.undoEnd(), QUIET),
      ]),
    };
    this.fx.clearWords();
    this.toast = null;
  }

  private undoEnd(): void {
    if (!this.ended || this.ended.settled) return;
    this.ended = null;
    this.lastAction = this.now;
  }

  private settleEnd(): void {
    if (!this.ended || this.ended.settled) return;
    this.ended.settled = true;
    this.mode.endRun?.();
    // Undo goes once the run is settled.
    this.ended.buttons.buttons = this.ended.buttons.buttons.filter((b) => b.label !== 'Undo');
  }

  private get level(): Level {
    return this.session.level;
  }

  update(now: number): void {
    this.now = now;
    if (this.ended && !this.ended.settled && now > this.ended.until) this.settleEnd();
    if (this.ended) {
      const undo = this.ended.buttons.buttons.find((b) => b.label.startsWith('Undo'));
      if (undo) undo.label = `Undo (${Math.max(1, Math.ceil(this.ended.until - now))})`;
      return;
    }
    if (!this.lastAction) this.lastAction = now;
    this.board.update(now);
    const tips = this.mode.tips ?? [];
    if (this.tipsShown === 0 && !this.autoplay) {
      const fresh = this.scorer.result().kinds.length === 0;
      if (tips[0]) {
        this.tipsShown = 1;
        if (fresh) this.toast = { text: tips[0], until: now + 5 };
      } else if (fresh && this.board.maxCam > 0 && !this.panned) {
        // A room wider than the screen says so once, at the start.
        this.tipsShown = 1;
        this.toast = { text: this.level.search ? 'Drag to look around the room. Tap a thing to put it away.' : 'Swipe sideways to see the rest of the room.', until: now + 4 };
      }
    }
    if (this.press && !this.press.shown && now - this.press.t > LONG_PRESS) this.showName(this.press);
    this.fx.update(now);
    if (this.mode.idleHints && this.board.hintId === null && !this.doneAt && now - this.lastAction > IDLE_HINT) this.showHint(false);
    if (this.autoplay && !this.doneAt && now > this.nextAuto) this.autoTap();
    if (this.doneAt !== null && !this.overlay && now > this.doneAt && !this.board.busy) {
      // A tidied room shows itself, empty and furnished, before the card.
      if (!this.lost && !this.autoplay && !this.breakPart && this.revealAt === null) this.reveal();
      if (this.lost || this.autoplay || this.breakPart || now > this.revealAt! + this.revealFor) this.openOverlay();
    }
    for (const [tool, b] of this.toolButtons) {
      const left = tool === 'undo' ? this.session.undos : this.mode.left(tool);
      b.label = left === null ? TOOL_LABEL[tool] : `${TOOL_LABEL[tool]} (${left})`;
      b.enabled = !this.doneAt && (tool === 'undo' ? this.session.canUndo : left === null || left > 0);
    }
  }

  private useTool(tool: ToolId): void {
    if (tool === 'undo') this.undo();
    else if (tool === 'magnifier') this.showHint(true);
    else if (tool === 'peek' && this.mode.left('peek')! > 0) {
      this.board.peekUntil = this.now + PEEK_TIME;
      this.mode.used('peek');
    }
  }

  // ---- input ----

  pointerDown(p: Point): void {
    this.app.sfx.unlock();
    if (this.ended) {
      this.ended.buttons.down(p);
      return;
    }
    if (this.menu) {
      // A tap anywhere off the menu closes it and does nothing else.
      if (!this.menu.down(p)) this.menu = null;
      return;
    }
    if (this.overlay) {
      this.overlayAt = -9;
      this.overlay.down(p);
      return;
    }
    if (this.hud.down(p)) return;
    const edge = this.board.pickerAt(p) === null ? this.board.edgeAt(p) : null;
    if (edge) {
      this.board.clearChoice();
      this.board.stepView(edge);
      this.lastAction = this.now;
      this.press = null;
      return;
    }
    // A press on a choice card beside a lifted item is only that choice, never a drag of what's under it.
    const target = this.board.pickerAt(p) !== null ? null : this.board.targetAt(p);
    this.press = { at: p, t: this.now, target, shown: false, dragging: false };
    this.board.pressedId = target?.type === 'item' && this.level.pile.isFree(target.id) ? target.id : null;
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
    if (press.pan) return this.panTo(press, p);
    const dx = p.x - press.at.x;
    const dy = p.y - press.at.y;
    if (Math.hypot(dx, dy) <= DRAG_START) return;
    const t = press.target;
    const carry = (t?.type === 'item' && this.level.pile.isFree(t.id)) || t?.type === 'tray';
    // In a wide room a sideways drag in the room pans it, even from an item: baskets are above and the
    // tray below, so carrying something goes up or down. Off an item, any drag in the room pans.
    const inRoom = press.at.y > PAN_TOP && press.at.y < PAN_BOTTOM && t?.type !== 'tray';
    // A room that runs on under the tray also drags up and down, but only off a free item: up or down
    // from one carries it to a basket or the tray.
    // In a room for searching every drag in the room moves the view, any way, and a tap picks things up:
    // looking around never lifts something by accident.
    const search = this.level.search && inRoom;
    if (search || ((this.board.maxCam > 0 || (this.board.maxCamY > 0 && !carry)) && inRoom && (Math.abs(dx) > Math.abs(dy) * 1.1 || !carry))) {
      this.board.clearChoice();
      this.board.pressedId = null;
      this.toast = null;
      press.shown = true;
      press.pan = { from: this.board.camX, lastX: p.x, lastT: clock(), v: 0, fromY: this.board.camY, vertical: (search || !carry) && this.board.maxCamY > 0, lastY: p.y, vy: 0 };
      this.panned = true;
      return this.panTo(press, p);
    }
    if (carry) this.startDrag(press, t, p);
    else this.press = null;
  }

  pointerUp(p: Point): void {
    this.board.pressedId = null;
    if (this.ended) {
      this.ended.buttons.up(p);
      return;
    }
    if (this.menu) {
      this.menu.up(p);
      return;
    }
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
    if (press.pan) {
      this.panTo(press, p);
      this.board.fling(-press.pan.v, press.pan.vertical ? -press.pan.vy : 0);
      this.persist();
      return;
    }
    if (press.shown) return;
    const t = press.target;
    if (this.board.lifted !== null && this.chooseFor(this.board.lifted, t, p)) return;
    if (t?.type === 'item') this.tapItem(t.id);
    else if (t?.type === 'tray') this.tapTray(t.id);
    else if (t?.type === 'container') this.openContainer(t.id);
  }

  /** Moves a wide room's view with the finger, and keeps track of how fast it's going for a fling. */
  private panTo(press: Press, p: Point): void {
    const pan = press.pan!;
    this.board.camX = pan.from - (p.x - press.at.x);
    if (pan.vertical) this.board.camY = pan.fromY - (p.y - press.at.y);
    const t = clock();
    const dt = t - pan.lastT;
    if (dt > 0.004) {
      pan.v = 0.5 * pan.v + 0.5 * ((p.x - pan.lastX) / dt);
      pan.vy = 0.5 * pan.vy + 0.5 * ((p.y - pan.lastY) / dt);
      pan.lastX = p.x;
      pan.lastY = p.y;
      pan.lastT = t;
    }
    this.lastAction = this.now;
  }

  /** A tap on a drawer opens it; the chest waits for its key. */
  private openContainer(id: string): void {
    const events = this.session.open(id);
    if (events[0]?.type === 'opened') {
      this.lastAction = this.now;
      this.board.hintId = null;
      this.persist();
    }
    this.animate(events, '', { x: 0, y: 0 }, 0, new Map());
  }

  private showName(press: Press): void {
    press.shown = true;
    const t = press.target;
    if (!t) return;
    const at = t.type === 'item' ? press.at : t.at;
    const name =
      t.type === 'container'
        ? t.id === 'chest'
          ? 'Locked chest'
          : 'Drawer'
        : t.kind.startsWith(CATEGORY)
          ? categoryName(t.kind.slice(CATEGORY.length))
          : this.app.catalog.nameOf(t.kind);
    this.label = { text: name, at, until: this.now + 1.6 };
  }

  // ---- choosing where an item goes ----

  /** A tap on a free pile item: straight in when there is one place for it, otherwise pick it up. */
  private tapItem(id: number): void {
    if (!this.level.pile.isFree(id) || this.level.pile.get(id)?.dusty) {
      this.send(id, () => this.session.tap(id));
      return;
    }
    const dests = this.level.destinations(id);
    if (dests.length >= 2) this.lift(id, dests);
    else this.send(id, () => this.session.tap(id));
  }

  private tapTray(id: number): void {
    const dests = this.level.destinations(id);
    const kind = this.level.tray.contents().find((e) => e.itemId === id)?.kind ?? '';
    const box = this.level.queue.visible().some((b) => b.box && b.slotFor(kind) >= 0);
    if (dests.length === 0) this.say(box ? 'Boxes are packed straight from the pile, not from the tray.' : 'No basket on screen wants that yet.');
    else if (dests.length === 1) this.send(id, () => this.session.place(id, { basket: dests[0]! }));
    else this.lift(id, dests);
  }

  /** Picks an item up and shows, right beside it, a card for each basket that wants it. */
  private lift(id: number, baskets: number[]): void {
    this.board.lifted = id;
    this.board.liftedAt = this.now;
    this.board.choices = new Set(baskets);
    this.toast = null;
  }

  /** The tap after a lift. Returns true when it was used up choosing. */
  private chooseFor(id: number, t: BoardTarget | null, p: Point): boolean {
    const basket = this.board.pickerAt(p) ?? this.board.basketAt(p);
    const fromPile = this.level.pile.get(id) !== undefined;
    const sameItem = t !== null && (t.type === 'item' || t.type === 'tray') && t.id === id;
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
    b.pressedId = null;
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
    // Once a stop is done, lost or at a break, no more moves until its card is dealt with.
    if (this.doneAt !== null) return [];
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
    const combo = this.scorer.record(events);
    const gift = combo === COMBO ? (this.mode.combo?.() ?? null) : null;
    if (gift) this.toast = { text: gift, until: this.now + 1.6 };
    this.animate(events, kind, start, size, preTray, combo);
    if (events.length > 0 && events[0]!.type !== 'blocked') {
      this.noteFinds(events);
      this.persist();
    }
    return events;
  }

  private animate(
    events: TapEvent[],
    kind: string,
    from: Point,
    size: number,
    preTray: Map<number, { kind: string; at: Point }>,
    combo: number | null = null,
  ): void {
    const b = this.board;
    const L = b.layout;
    const sfx = this.app.sfx;
    const fx = this.fx;
    const streak = this.scorer.currentStreak;
    let delay = 0;
    let pops = 0;
    const land = () => {
      const step = streak + pops++;
      return (at: Point) => {
        fx.sparkle(at, 6);
        sfx.pop(step);
        Motion.buzz(8, sfx.enabled);
      };
    };
    for (const ev of events) {
      switch (ev.type) {
        case 'blocked':
          b.wiggle(ev.blockers);
          sfx.blocked();
          break;
        case 'toBasket':
          b.fly(kind, from, size, () => b.slotPoint(ev.basketId, ev.slot), L.slotIconSize, 0, `b${ev.basketId}:${ev.slot}`, land());
          break;
        case 'toTray': {
          b.fly(kind, from, size, () => b.trayPoint(ev.itemId), L.trayItemSize, 0, `t${ev.itemId}`, () => sfx.park());
          const tip = this.mode.tips?.[1];
          if (tip && this.tipsShown === 1) {
            this.tipsShown = 2;
            this.toast = { text: tip, until: this.now + 4.5 };
          }
          break;
        }
        case 'basketClosed': {
          const at = b.slotPoint(ev.basketId, 1);
          b.closeBasket(ev.basketId, delay + 0.3);
          const d = delay + 0.3;
          this.later(d, () => {
            sfx.lid();
            fx.puff({ x: at.x, y: L.basketBaseY });
            fx.ring({ x: at.x, y: L.basketBaseY - 30 });
            Motion.buzz(18, sfx.enabled);
          });
          if (combo !== null && ev === events.filter((e) => e.type === 'basketClosed').at(-1)) {
            this.later(d + 0.1, () => {
              fx.say(combo === COMBO ? 'Combo!' : `Combo ×${combo}!`, { x: at.x, y: L.basketBaseY - 70 }, '#ffe08a', 20);
              sfx.combo(combo - 3);
            });
          }
          delay += CLOSE_DELAY;
          break;
        }
        case 'trayToBasket': {
          const src = preTray.get(ev.itemId)!;
          b.fly(src.kind, src.at, L.trayItemSize, () => b.slotPoint(ev.basketId, ev.slot), L.slotIconSize, delay, `b${ev.basketId}:${ev.slot}`, land());
          delay += 0.08;
          break;
        }
        case 'overflow': {
          const src = preTray.get(ev.itemId)!;
          const it = this.level.pile.get(ev.itemId)!;
          b.fly(src.kind, src.at, L.trayItemSize, () => b.itemPoint(it), b.itemSize(it), 0.15, `p${ev.itemId}`);
          sfx.spill();
          fx.puff({ x: VIEW_W / 2, y: L.trayY }, 10);
          this.shakeUntil = this.now + 0.3;
          Motion.buzz(40, sfx.enabled);
          const left = this.level.spillsLeft;
          const before = this.level.parts.length && this.level.partsDone < this.level.parts.length ? ' before the next break' : '';
          if (left > 0) this.say(left === 1 ? `Tray spilled! One more spill${before} ends the stop.` : `Tray spilled! ${left} more spills${before} end the stop.`);
          break;
        }
        case 'dusted': {
          const it = this.level.pile.get(ev.itemId);
          const at = it ? b.itemPoint(it) : from;
          b.puff(at);
          sfx.park();
          if (!this.dustSeen) this.say('Dusted off! Tap it again to put it away.');
          this.dustSeen = true;
          break;
        }
        case 'refused': {
          sfx.blocked();
          if (ev.reason === 'fragile') {
            b.wiggle([ev.itemId]);
            b.trayBlockedUntil = this.now + 0.9;
            this.say("That's fragile, so it can't go in the tray. Wait for its basket.");
          } else if (ev.reason === 'box') this.say('Boxes are packed straight from the pile, not from the tray.');
          else this.say('The chest opens when its key goes in a basket.');
          break;
        }
        case 'opened': {
          const c = this.level.containers.get(ev.container);
          const at = c ? b.itemPoint(c) : from;
          b.bounceOpen(ev.container);
          this.later(delay, () => {
            fx.sparkle(at, 12);
            fx.puff(at, 8);
            sfx.find();
          });
          if (ev.container === 'chest') this.later(delay + 0.2, () => fx.say('The chest is open!', { x: at.x, y: at.y - 40 }, '#ffe08a', 18));
          break;
        }
        case 'complete':
          this.finish(ev.stars);
          break;
        case 'partDone':
          this.takeBreak(ev.part);
          break;
        case 'failed':
          this.lose();
          break;
      }
    }
  }

  private readonly timers: { at: number; run: () => void }[] = [];
  private dustSeen = false;
  /** How many of the mode's first-run tips have shown. */
  private tipsShown = 0;
  /** Whether the room has been panned on this screen yet. */
  private panned = false;
  private nextFindAt = 0;

  private later(delay: number, run: () => void): void {
    this.timers.push({ at: this.now + delay, run });
  }

  private runTimers(): void {
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i]!;
      if (this.now >= t.at) {
        this.timers.splice(i, 1);
        t.run();
      }
    }
  }

  /** First time an item goes in a basket, it joins the recipe box. */
  private noteFinds(events: TapEvent[]): void {
    if (this.autoplay) return;
    const kinds: string[] = [];
    for (const ev of events) {
      if (ev.type !== 'toBasket' && ev.type !== 'trayToBasket') continue;
      const k = this.scorer.kindOf(ev.itemId);
      if (k) kinds.push(k);
    }
    const fresh = this.app.meta.find(kinds);
    if (fresh.length === 0) return;
    // Several at once (often on the first level) make one line, so nothing piles up.
    const text = fresh.length === 1 ? `New for the recipe box: ${this.app.catalog.nameOf(fresh[0]!)}` : `${fresh.length} new for the recipe box`;
    // One after another, so quick moves don't stack them on top of each other.
    const at = Math.max(this.now + 0.35, this.nextFindAt);
    this.nextFindAt = at + 1.1;
    this.later(at - this.now, () => {
      this.fx.say(text, { x: VIEW_W / 2, y: 200 }, '#ffe08a', 15);
      this.app.sfx.find();
    });
  }

  private autoTap(): void {
    this.nextAuto = this.now + 0.7;
    const drawer = [...this.level.containers.values()].find((c) => c.kind === 'drawer' && !c.open);
    if (drawer && this.session.hint() === null) return this.openContainer(drawer.id);
    const free = this.level.pile.freeItems();
    const id = this.session.hint() ?? free[Math.floor(Math.random() * free.length)]?.id;
    if (id === undefined) return;
    const it = this.level.pile.get(id);
    if (it) this.board.bringIntoView(it);
    const dests = this.level.destinations(id);
    const dest: Destination = dests.length ? { basket: dests[Math.floor(Math.random() * dests.length)]! } : 'tray';
    this.send(id, () => this.session.place(id, dest));
  }

  private undo(): void {
    if (!this.session.undo()) return;
    this.mode.used('undo');
    this.board.reset(this.session.level);
    this.lastAction = this.now;
    this.overlay = null;
    this.ending = null;
    this.doneAt = null;
    this.revealAt = null;
    this.lost = false;
    this.persist();
  }

  private lose(): void {
    this.lost = true;
    this.doneAt = this.now + 0.6;
    this.app.sfx.lose();
  }

  private rescue(life = false): void {
    if (life) this.mode.carryOn?.();
    else this.mode.rescue();
    const back = this.session.rescue(life);
    this.board.reset(this.session.level);
    for (const id of back) {
      const it = this.level.pile.get(id);
      if (it) this.fx.sparkle(this.board.itemPoint(it), 4);
    }
    this.say(life ? 'Second wind! The tray went back, and this part starts over.' : 'Second chance! The tray went back on the pile.');
    this.overlay = null;
    this.ending = null;
    this.doneAt = null;
    this.lost = false;
    this.rescueOffered = false;
    this.lastAction = this.now;
    this.persist();
  }

  private showHint(asked: boolean): void {
    const id = this.session.hint();
    if (asked && id !== null) {
      const left = this.mode.left('magnifier');
      if (left !== null) {
        if (left <= 0) return;
        this.mode.used('magnifier');
      }
    }
    this.board.hintId = id;
    const hinted = id !== null ? this.level.pile.get(id) : undefined;
    // An asked-for hint goes to the thing wherever it is; one that comes up by itself never moves the view.
    if (hinted && (asked || !this.level.search)) this.board.bringIntoView(hinted);
    this.lastAction = this.now;
    const drawer = [...this.level.containers.values()].some((c) => c.kind === 'drawer' && !c.open);
    if (id === null && asked) this.toast = { text: drawer ? 'Nothing on top fits a basket. Try opening a drawer.' : 'Nothing on top fits a basket. Park something in the tray.', until: this.now + 2.4 };
  }

  /** A part of a long stop is done: a card, then the shop, then back here. */
  private takeBreak(part: number): void {
    if (this.autoplay || !this.mode.partDone) return;
    this.persist();
    this.breakPart = part;
    this.doneAt = this.now + 0.5;
    this.ending = this.mode.partDone(this.scorer.result(), this.level.partLog[part - 1]);
  }

  /** The part of a long stop just done, while its card shows. */
  private breakPart = 0;

  private finish(stars: number): void {
    this.doneAt = this.now + 0.4;
    this.app.sfx.win();
    if (this.autoplay) return;
    this.ending = this.mode.win({ ...this.scorer.result(), stars });
  }

  private reveal(): void {
    this.revealAt = this.now;
    if (Motion.reduced) return;
    // A sparkle on every surface that held clutter.
    for (const f of this.level.furniture) this.fx.sparkle({ x: f.x + f.w / 2, y: f.y + Math.min(f.h / 2, 24) }, 8);
  }

  /** A soft shine sweeping across the tidy room. */
  private drawReveal(ctx: CanvasRenderingContext2D): void {
    if (this.revealAt === null || this.overlay || Motion.reduced) return;
    const k = (this.now - this.revealAt) / this.revealFor;
    if (k < 0 || k > 1) return;
    const x = -80 + k * (VIEW_W + 160);
    const g = ctx.createLinearGradient(x - 60, 0, x + 60, 0);
    g.addColorStop(0, 'rgba(255, 253, 247, 0)');
    g.addColorStop(0.5, 'rgba(255, 253, 247, 0.35)');
    g.addColorStop(1, 'rgba(255, 253, 247, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, this.board.layout.pileY - 10, VIEW_W, this.board.layout.pileH + 20);
  }

  private openOverlay(): void {
    const buttons: Button[] = [];
    let y = this.lost ? 410 : Math.max(410, 372 + (this.ending?.lines.length ?? 0) * 19 + 16);
    if (this.lost) {
      if (this.autoplay) this.ending = { lines: [], actions: [{ label: 'Rooms', run: () => this.app.home() }] };
      else if (!this.ending) this.ending = this.mode.lose();
      this.rescueOffered = this.mode.canRescue() || !!this.mode.canCarryOn;
      if (this.mode.canCarryOn) {
        buttons.push(new Button(70, y, 220, 44, 'Carry on with Second wind', () => this.rescue(true)));
        y += 52;
      } else if (this.rescueOffered) {
        buttons.push(new Button(70, y, 220, 44, 'Use Second chance', () => this.rescue()));
        y += 52;
      }
      if (this.session.canUndo) {
        buttons.push(new Button(70, y, 220, 36, `Undo (${this.session.undos})`, () => this.undo(), QUIET));
        y += 46;
      }
    } else if (this.autoplay || !this.ending) {
      this.ending = { lines: [], actions: [{ label: 'Rooms', run: () => this.app.home() }] };
    }
    const acts = this.ending!.actions;
    acts.forEach((a, i) => {
      if (!a.quiet) {
        buttons.push(new Button(70, y, 220, this.lost ? 36 : 44, a.label, a.run, this.lost && i > 0 ? QUIET : undefined));
        y += this.lost ? 46 : 56;
      }
    });
    const quiet = acts.filter((a) => a.quiet);
    if (quiet.length === 1) buttons.push(new Button(70, y, 220, 36, quiet[0]!.label, quiet[0]!.run, QUIET));
    else quiet.forEach((a, i) => buttons.push(new Button(70 + i * 115, y, 105, 36, a.label, a.run, QUIET)));
    this.overlay = new ButtonGroup(buttons);
    this.overlayAt = this.now;
    // Nothing floats behind a card: words still in the air go, and none show while it's open.
    this.fx.clearWords();
    this.toast = null;
    if (!this.lost && !this.autoplay && !this.breakPart && !Motion.reduced) this.fx.confetti(VIEW_W);
    this.overlayBottom = Math.max(...buttons.map((b) => b.y + b.h)) + 22;
  }

  private overlayBottom = 510;
  /** When the end card opened: its stars pop in one by one, quickly, and a tap shows them all. */
  private overlayAt = 0;
  private starsShown = 0;
  /** Until this time the board shakes a little (the tray spilled). */
  private shakeUntil = 0;
  private toastBorn = 0;
  private toastText = '';

  // ---- drawing ----

  draw(ctx: CanvasRenderingContext2D): void {
    this.runTimers();
    this.drawRoom(ctx);
    const shake = this.now < this.shakeUntil && !Motion.reduced ? Math.sin(this.now * 70) * 3 * ((this.shakeUntil - this.now) / 0.3) : 0;
    ctx.save();
    ctx.translate(shake, 0);
    this.board.draw(ctx);
    ctx.restore();
    // Words that come due after a card opened (a find, a combo) never float behind it.
    if (this.overlay) this.fx.clearWords();
    this.fx.draw(ctx, (t, x, y, size, color) => {
      // Floating words stay on screen, shrunk a little if a long name needs it.
      const maxW = VIEW_W - 24;
      const half = Math.min(maxW, Text.width(ctx, t, size)) / 2;
      Text.draw(ctx, t, Math.min(VIEW_W - 12 - half, Math.max(12 + half, x)), y, { size, color, outline: '#2a1d2c', maxW });
    });
    this.drawHud(ctx);
    this.hud.draw(ctx);
    if (this.now < this.board.peekUntil) Text.draw(ctx, 'Peeking…', VIEW_W / 2, 584 + ROOM_EXTRA, { size: 12, color: '#fffdf7', outline: '#2a1d2c' });
    if (this.label && this.now < this.label.until) this.drawLabel(ctx, this.label.text, this.label.at);
    if (this.toast && this.now < this.toast.until) this.drawToast(ctx, this.toast.text);
    this.drawReveal(ctx);
    if (this.overlay) this.drawOverlay(ctx);
    if (this.menu) this.drawMenu(ctx);
    if (this.ended) this.drawEnded(ctx);
  }

  private drawMenu(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = 'rgba(42, 29, 44, 0.25)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#fffaec';
    ctx.strokeStyle = '#2a1d2c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(6, 42, 162, 88, 12);
    ctx.fill();
    ctx.stroke();
    this.menu!.draw(ctx);
  }

  private drawEnded(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = 'rgba(42, 29, 44, 0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#fffaec';
    ctx.strokeStyle = '#2a1d2c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(40, 200, VIEW_W - 80, 228, 18);
    ctx.fill();
    ctx.stroke();
    Text.draw(ctx, 'Run ended', VIEW_W / 2, 238, { size: 26 });
    Text.para(ctx, 'Your finds and keepsakes are kept.', VIEW_W / 2, 276, VIEW_W - 110, { size: 13, weight: 600 });
    this.ended!.buttons.draw(ctx);
  }

  /**
   * The room's backdrop at the view's place in it, out to the screen's edges. Narrower art (until a wide
   * room's is drawn) repeats. Art drawn 640 tall has its floor carried on below, and its top and bottom
   * rows run on into the status bar and home bar areas, until art with room for them is drawn.
   */
  private drawRoom(ctx: CanvasRenderingContext2D): void {
    const cam = this.board.camX;
    const b: Insets = this.bleed ?? { top: 0, right: 0, bottom: 0, left: 0 };
    const own = this.level.backdrop;
    if (own) {
      // The room's own backdrop, bleed and all, scrolled with the room; its edges run on past the bleed.
      const art = this.app.assets.get(own.sprite);
      const k = own.scale ?? 1;
      const x = Math.round(own.x - cam);
      const top = Math.round(own.y - this.board.camY);
      art.drawSlice(ctx, 0, 0, art.w, art.h, x, top, art.w * k, art.h * k);
      const below = top + art.h * k;
      if (below < FRAME_TOTAL + b.bottom) art.drawSlice(ctx, 0, art.h - 2, art.w, 2, x, below - 1, art.w * k, FRAME_TOTAL + b.bottom - below + 2);
      if (top > -b.top) art.drawSlice(ctx, 0, 0, art.w, 2, x, -b.top - 2, art.w * k, top + b.top + 4);
      return;
    }
    const bg = this.app.assets.get(this.mode.background);
    const step = Math.max(VIEW_W, bg.w || VIEW_W);
    const h = bg.h || VIEW_H;
    const bottom = FRAME_TOTAL + b.bottom;
    for (let x = -(cam % step) - Math.ceil(b.left / step) * step; x < VIEW_W + b.right; x += step) {
      const X = Math.round(x);
      bg.draw(ctx, X, 0, 1);
      // The floor carries on: its last band again, as many times as it takes.
      for (let y = h; y < bottom; y += FLOOR_BAND) bg.drawSlice(ctx, 0, h - FLOOR_BAND, bg.w || VIEW_W, FLOOR_BAND, X, y);
      // Above the room, its top row runs on.
      if (b.top > 0) bg.drawSlice(ctx, 0, 0, bg.w || VIEW_W, 2, X, -b.top - 2, bg.w || VIEW_W, b.top + 4);
    }
  }

  private drawHud(ctx: CanvasRenderingContext2D): void {
    Text.draw(ctx, this.mode.title, 64, 24, { size: 16, color: '#fffdf7', outline: '#2a1d2c', align: 'left', maxW: VIEW_W - 64 - 100 });
    const streak = this.scorer.currentStreak;
    if (streak >= 2 && !this.doneAt) Text.draw(ctx, `${streak} in a row`, 64, 46, { size: 11, color: '#ffe08a', outline: '#2a1d2c', align: 'left' });
    const star = this.app.assets.get('ui_star');
    const stars = this.level.stars;
    for (let i = 0; i < 3; i++) {
      ctx.globalAlpha = i < stars ? 1 : 0.25;
      star.draw(ctx, VIEW_W - 72 + i * 26, 24, 1.5);
    }
    ctx.globalAlpha = 1;
    const left = this.level.queue.open().length;
    Text.draw(ctx, left === 1 ? '1 basket to go' : `${left} baskets to go`, VIEW_W - 8, 46, {
      size: 11,
      align: 'right',
      maxW: 100,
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
    if (text !== this.toastText) {
      this.toastText = text;
      this.toastBorn = this.now;
    }
    // Slides up and fades in quickly.
    const k = Motion.reduced ? 1 : Math.min(1, (this.now - this.toastBorn) / 0.15);
    // Above the tab at the room's lower edge, where the room runs on under the tray.
    const y = this.board.layout.trayY - (this.board.maxCamY > 0 ? 84 : 48) + (1 - k) * 10;
    ctx.globalAlpha = k;
    ctx.fillStyle = 'rgba(42, 29, 44, 0.88)';
    ctx.beginPath();
    ctx.roundRect(16, y - 15, VIEW_W - 32, 30, 10);
    ctx.fill();
    Text.draw(ctx, text, VIEW_W / 2, y, { size: 13, color: '#fffdf7', weight: 700, maxW: VIEW_W - 52 });
    ctx.globalAlpha = 1;
  }

  private drawOverlay(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = 'rgba(42, 29, 44, 0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#fffaec';
    ctx.strokeStyle = '#2a1d2c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(40, 190, VIEW_W - 80, this.overlayBottom - 190, 18);
    ctx.fill();
    ctx.stroke();
    const lines = this.ending?.lines ?? [];
    if (this.lost) {
      Text.draw(ctx, 'Out of room', VIEW_W / 2, 230, { size: 28 });
      const left = this.level.queue.open().length;
      Text.draw(ctx, `The tray spilled ${MAX_OVERFLOWS} times.`, VIEW_W / 2, 272, { size: 14, weight: 600 });
      Text.draw(ctx, left === 1 ? 'Just 1 basket was left!' : `${left} baskets were left.`, VIEW_W / 2, 296, { size: 14, weight: 600, color: '#76462e' });
      let y = 330;
      for (const l of this.rescueOffered ? [this.mode.canCarryOn ? 'Second wind can keep the room going.' : 'You have a Second chance.'] : lines) y = Text.para(ctx, l, VIEW_W / 2, y, VIEW_W - 110, { size: 13 }) + 4;
      this.overlay!.draw(ctx);
      return;
    }
    if (this.breakPart) {
      const parts = this.level.parts.length + 1;
      Text.draw(ctx, this.breakPart === parts - 1 ? 'Nearly there!' : 'A good start!', VIEW_W / 2, 230, { size: 28 });
      Text.draw(ctx, `${this.breakPart} of ${parts} parts of the room tidied.`, VIEW_W / 2, 272, { size: 14, weight: 600 });
      const spills = this.level.overflows;
      Text.draw(ctx, spills === 0 ? 'Not a single spill yet.' : spills === 1 ? 'The tray has spilled once. The next part starts with three to spare.' : `The tray has spilled ${spills} times. The next part starts with three to spare.`, VIEW_W / 2, 296, { size: 13, weight: 600, color: '#76462e', maxW: VIEW_W - 100 });
      let y = 330;
      for (const l of lines) y = Text.para(ctx, l, VIEW_W / 2, y, VIEW_W - 110, { size: 13 }) + 4;
      this.overlay!.draw(ctx);
      return;
    }
    const stars = this.level.stars;
    Text.draw(ctx, stars === 3 ? 'Spotless!' : 'All tidy!', VIEW_W / 2, 230, { size: 28 });
    const star = this.app.assets.get('ui_star');
    for (let i = 0; i < 3; i++) {
      const t = Motion.reduced ? 1 : Math.min(1, Math.max(0, (this.now - this.overlayAt - 0.15 - i * 0.2) / 0.25));
      if (i < stars && t > 0 && i >= this.starsShown) {
        this.starsShown = i + 1;
        if (this.now - this.overlayAt < 2) this.app.sfx.pop(4 + i * 3);
      }
      ctx.globalAlpha = 0.2;
      star.draw(ctx, VIEW_W / 2 + (i - 1) * 56, 300, 3);
      if (i < stars && t > 0) {
        ctx.globalAlpha = 1;
        star.draw(ctx, VIEW_W / 2 + (i - 1) * 56, 300, 3 * easeBack(t));
      }
    }
    ctx.globalAlpha = 1;
    const spilt = this.level.overflows;
    const note = this.level.rescued ? 'Saved by a Second chance.' : spilt === 0 ? 'Not a single spill.' : spilt === 1 ? 'The tray spilled once.' : spilt === 2 ? 'The tray spilled twice.' : `The tray spilled ${spilt} times.`;
    Text.draw(ctx, note, VIEW_W / 2, 345, { size: 14, weight: 600 });
    lines.forEach((l, i) => {
      if (i === 0 && l.startsWith('+')) {
        Icons.draw(ctx, this.app.assets, 'ui_coin', VIEW_W / 2 - Text.width(ctx, l, 16) / 2 - 14, 372, 18);
        Text.draw(ctx, l, VIEW_W / 2 + 4, 372, { size: 16, color: '#a8701c' });
      } else Text.draw(ctx, l, VIEW_W / 2, 372 + i * 19, { size: 12, weight: 700, color: '#3c8545' });
    });
    this.overlay!.draw(ctx);
  }
}
