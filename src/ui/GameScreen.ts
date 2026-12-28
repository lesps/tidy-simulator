import { HOP, LIFT } from '../render/Lift';
import { ZoomTiles } from '../render/ZoomTiles';
import { outside } from '../core/outside';
import { Destination, Level, MAX_OVERFLOWS, TapEvent } from '../core/Level';
import { PlaySession } from '../meta/PlaySession';
import { BoardTarget, BoardView } from '../render/BoardView';
import { Fx } from '../render/Fx';
import { BAR_Y, Insets, Point, ROOM_EXTRA, ROOM_WINDOW, TRAY_TOP, VIEW_H, VIEW_W } from '../render/Layout';
import { FONT, GOLD, INK, paper, shade, studX, wallOf } from '../render/Paint';
import { COMBO, Scorer } from '../run/Scorer';
import type { App } from './App';
import { CATEGORY } from '../core/Basket';
import { Motion } from '../render/Motion';
import { CATALOG, categoryName } from '../data/catalog';
import { KITCHEN_CATEGORIES, kitchenCategoryName, kitchenCategoryOf } from '../data/categories';
import { Ending, PlayMode, ToolId } from './PlayMode';
import { RoomControls } from './RoomControls';
import type { Extra } from './Doors';
import { EndView } from './EndView';
import { Stall, STALL_BAR } from './Stall';
import { Screen } from './Screen';
import { Text } from './Text';
import { isMatchingSet } from '../run/Scorer';
import { Faces, movementFor, thingFacesOn } from '../render/Faces';

/** Between the two words of a thing that fits two baskets. */
const TAG_GAP = 5;
const LONG_PRESS = 0.45;
const IDLE_HINT = 20;
/** With no move for this long and nothing wanted on screen, an arrow shows the way to something that is. */
const GUIDE_AFTER = 10;
/** How long the tag for a new find stays. */
const FOUND_TIME = 1.5;
/** The line on how to look around shows for this many runs. */
const LEARNING_RUNS = 2;
const CLOSE_DELAY = 0.75;
const DRAG_START = 12;
/**
 * A free thing is picked up once the finger has moved this far (points) and been down this long
 * (seconds); 0 means at once: free things lift, everything else moves the room. Only the distance
 * tells a carry from a tap that slid a little.
 */
const CARRY_START = 8;
/**
 * A free thing in the room lifts only once the finger has rested on it this long (seconds) without moving
 * more than CARRY_START: moving sooner moves the room, wherever the finger began. Things in the tray lift
 * at once, since a drag there can only be a carry.
 */
export const LIFT_PRESS = LIFT.press;
/** Moved further than this (points) before LIFT_PRESS, a touch is a pan, for good. */
const PRESS_SLOP = LIFT.slop;
/** Held still on a lifted thing this long from the touch, its name shows. */
const NAME_HELD = 0.6;
/** A second tap this soon after one that sent a thing, and this near, is the same tap: what lay under it isn't sent too. */
const SAME_TAP = { time: 0.3, far: 24 };
/** How far above the finger a carried thing rides. */
const CARRY_LIFT = 28;
/** A carry let go this near where it began, over nothing it could go to, was a tap that slid. */
const TAP_SLOP = 18;
/**
 * A carry let go over the tray or a basket goes there only if the finger was this slow (points a
 * second) or had rested over it this long (seconds): a flick that passes over puts the thing back.
 */
const DROP_SPEED = 700;
const DROP_REST = 0.12;
/** How far down a big room opens: past the bare wall above its top shelf. */
const OPEN_AT = 46;

interface Press {
  at: Point;
  t: number;
  target: BoardTarget | null;
  shown: boolean;
  dragging: boolean;
  /** Where the finger is now, and the furthest it has been from where it went down. */
  last?: Point;
  moved?: number;
  /** Its name has shown while it was held up. */
  named?: boolean;
  /** Began on the floating thing: it's already up, so moving carries it at once. */
  onFloat?: boolean;
  /** Only stopped a room that was still gliding: no lift, no tap. */
  stopper?: boolean;
  /** Set once the press turned into a sideways pan of a wide room: where the view started, and the finger's speed. */
  pan?: { from: number; lastX: number; lastT: number; v: number; fromY: number; vertical: boolean; lastY: number; vy: number; px: number; py: number };
  /** The finger it belongs to. */
  id: number;
  /** While carrying: the finger's last place and time, its speed, and since when it's been over the drop target. */
  carry?: { lastAt: Point; lastT: number; speed: number; overSince: number };
}

/**
 * A point from the screen, with the finger it came from (0 where only one is told apart) and whether
 * it's the first finger down of a touch (the browser's `isPrimary`: no other finger is down).
 */
type Touch = Point & { id?: number; primary?: boolean };

/**
 * Zoomed out further than this, things are smaller than a finger: a tap zooms in to today's view at that
 * spot rather than putting something away, and a drag only moves the room.
 */
export const TAP_SORTS_FROM = 0.75;

/** Two taps on an empty spot within this long and this far apart go between today's view and the whole room. */
const DOUBLE_TAP = { time: 0.35, far: 30 };

type Movable = Extract<BoardTarget, { id: number }>;

/** How tall a band of floor is carried on below a 640-tall backdrop. */
const FLOOR_BAND = 80;
const FRAME_TOTAL = VIEW_H + ROOM_EXTRA;

const PEEK_TIME = 3;
/** About when a thing flying to a basket lands, for its face's hop. */
const FLIGHT_LAND = 0.38;

/** Plays one level: turns taps into rule calls and rule events into animation. What the level is for comes from its mode. */
export class GameScreen implements Screen {
  /** Uses the whole frame, its room drawn out to the screen's edges. */
  readonly tall = true;
  bleed?: Insets;
  /** The room's wall runs on up behind the phone's status bar. */
  get barColor(): string {
    return this.board.wall;
  }
  private readonly board: BoardView;
  readonly controls: RoomControls;
  private readonly scorer: Scorer;
  private readonly fx = new Fx();
  /** How it ended, once it has. */
  private end: EndView | null = null;
  private ending: Ending | null = null;
  private press: Press | null = null;
  /** A tap only lifts a thing, and a second one sends it (Second look); otherwise one tap sends it. */
  confirms = false;
  /** A name shown while something is held: a thing (with its basket's word when sorting) or a sorting basket's panel. */
  private label: { text: string; at: Point; until: number; kind?: string; signs?: readonly string[]; basket?: number } | null = null;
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
    private session: PlaySession,
  ) {
    this.confirms = mode.confirms === true;
    this.board = new BoardView(app.assets, this.session.level);
    this.board.keepsakes = mode.flows === true;
    // Living faces: the baskets' always, the things' once the kawaii art is in.
    this.board.faces = new Faces(movementFor(app.meta.data.movement, Motion.reduced), thingFacesOn());
    this.board.still = this.board.faces.level === 'none';
    // A wide room opens where it was left, or in the middle, with mess out of sight on both sides.
    this.board.camX = this.session.camX ?? this.board.maxCam / 2;
    this.board.camY = this.session.camY ?? (this.session.level.search ? Math.min(OPEN_AT, this.board.maxCamY) : 0);
    this.board.wall = wallOf(mode.roomId);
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
    this.scorer = new Scorer((id) => kinds.get(id), mode.scorer ?? undefined, {
      get parkKeepsStreak() {
        return mode.parkKeepsStreak ?? false;
      },
      // Filled from one family, or all of one kind.
      isSet: (id) => {
        const b = this.level.queue.baskets[id];
        return !!b && isMatchingSet(b, app.catalog);
      },
    });
    this.controls = new RoomControls(app.assets, {
      tools: () => this.heldTools(),
      useTool: (tool) => this.useTool(tool),
      ...(mode.newRun ? { newRun: (from: Point) => this.newRun(from) } : {}),
      canGoBack: () => mode.canGoBack === true && this.doneAt === null && !this.shopping,
      goBack: (from) => mode.goBack?.(from),
      home: () => this.leave(),
      sound: () => app.sfx.enabled,
      toggleSound: () => (app.sfx.enabled = app.meta.toggleSound()),
      gear: () => mode.gear?.() ?? [],
      coming: () => (mode.showsNext ? this.coming() : []),
      notice: () => app.notice,
      update: () => app.updateNow(),
    });
    // A level picked up already lost or won goes straight to its ending card.
    if (this.level.isFailed) this.lose();
    else if (this.mode.atStall) this.openStall();
    else if (this.mode.flows) this.mode.passPart?.(this.level.partsDone, this.scorer.result());
    // One picked up past a break it hasn't taken takes it now.
    else if (this.mode.partDone && this.level.partsDone > (this.mode.breaksTaken ?? 0)) this.takeBreak(this.level.partsDone);
    this.persist();
  }

  /** The signs of the baskets that can slide in next, the likeliest first: two at the most. */
  private coming(): string[] {
    return this.level.queue.next().flatMap((b) => (b.category !== undefined ? [this.board.signOf(b.category)] : [])).slice(0, 2);
  }

  /** Saves where the level stands, so closing the app mid-move loses nothing. */
  persist(): void {
    if (this.autoplay || this.level.isComplete) return;
    if (this.board.maxCam > 0) this.session.camX = Math.round(this.board.camX);
    if (this.board.maxCamY > 0) this.session.camY = Math.round(this.board.camY);
    this.mode.save(this.session, this.scorer.toState());
  }

  /** The shop, while it's up over the room (or rolling down). */
  private stall: Stall | null = null;

  private openStall(earned?: number): void {
    this.stall = this.mode.openStall!(earned, () => this.keepTidying());
    this.controls.barY = STALL_BAR;
    this.doneAt = null;
    this.toast = null;
    this.found = null;
    this.fx.clearWords();
  }

  /** Back into the room, with what was bought in it. */
  private keepTidying(): void {
    this.session = this.mode.leaveStall!();
    this.board.reset(this.session.level);
    this.stall?.close();
    this.controls.barY = BAR_Y;
    this.lastAction = this.now;
    this.persist();
  }

  /** The shop is open: the room under it waits. */
  private get shopping(): boolean {
    return this.stall !== null && !this.stall.closing;
  }

  private leave(): void {
    this.persist();
    this.mode.back();
  }

  /** Only the tools held show, each with how many are left; one that can't help this moment is faded. */
  private heldTools(): { id: ToolId; left: number | null; ready: boolean }[] {
    if (this.shopping) return [];
    return this.mode.bar.flatMap((id) => {
      const left = id === 'undo' ? this.session.undos : this.mode.left(id);
      if (left !== null && left <= 0) return [];
      return [{ id, left, ready: this.doneAt === null && (id !== 'undo' || this.session.canUndo) }];
    });
  }

  /** Leaves for a fresh run, opening from the point pressed. The room is saved first, so it can be gone back to. */
  private newRun(from: Point): void {
    this.persist();
    this.mode.newRun?.(from);
  }

  private get level(): Level {
    return this.session.level;
  }

  update(now: number): void {
    this.now = now;
    this.controls.update(now);
    if (this.controls.paused) {
      // Time stands still while paused: nothing fades, hints or points.
      this.lastAction = now;
      return;
    }
    if (!this.lastAction) this.lastAction = now;
    this.board.update(now);
    this.stall?.update(now);
    this.end?.update(now);
    // A tidied room is left to itself: the shelf and the tray slide away.
    this.board.away = this.revealAt === null ? 0 : Motion.reduced ? 1 : Math.min(1, (now - this.revealAt) / 0.5) ** 2;
    if (this.stall?.closed) this.stall = null;
    if (this.shopping) {
      this.fx.update(now);
      this.lastAction = now;
      return;
    }
    const tips = this.mode.tips ?? [];
    if (this.tipsShown === 0 && !this.autoplay) {
      const fresh = this.scorer.result().kinds.length === 0;
      if (tips[0]) {
        this.tipsShown = 1;
        if (fresh) this.toast = { text: tips[0], until: now + 5 };
      } else if (fresh && this.board.maxCam > 0 && !this.panned && this.app.meta.data.records.runs < LEARNING_RUNS) {
        // A room wider than the screen says so once, at the start.
        this.tipsShown = 1;
        this.toast = { text: this.level.search ? `Drag to look around. Tap a thing${this.confirms ? ' twice' : ''} to put it away.` : 'Swipe sideways to see the rest of the room.', until: now + 4 };
      }
    }
    this.liftByRest(now);
    if (!this.press && !this.pinch && this.board.floatGone()) this.board.clearChoice();
    if (this.press && !this.press.shown && now - this.press.t > LONG_PRESS) this.showName(this.press);
    this.fx.update(now);
    if (this.mode.idleHints && this.board.hintId === null && !this.doneAt && now - this.lastAction > IDLE_HINT) this.showHint(false);
    if (this.autoplay && !this.doneAt && now > this.nextAuto) this.autoTap();
    if (this.doneAt !== null && !this.end && now > this.doneAt && !this.board.busy) {
      // A tidied room shows itself, empty and furnished, before the card.
      if (this.earned !== null) {
        this.openStall(this.earned);
        this.earned = null;
        return;
      }
      if (!this.lost && !this.autoplay && this.revealAt === null) this.reveal();
      if (this.lost || this.autoplay || now > this.revealAt! + this.revealFor) this.openEnd();
    }
    this.board.guide = !this.doneAt && now - this.lastAction > GUIDE_AFTER;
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

  pointerDown(p: Touch): void {
    this.app.sfx.unlock();
    const id = p.id ?? 0;
    // The first finger of a touch means no other is down, whatever was missed: start from nothing, so a
    // finger whose lift or cancel never reached the room can't leave the next touch taken for a pinch.
    if (p.primary) this.resetGestures();
    this.touches.set(id, p);
    // A second finger in the room is a pinch: whatever the first was doing is let go, as if it never happened.
    if (this.pinch || (this.touches.size === 2 && this.canZoom(p) && [...this.touches.values()].every((q) => this.inRoom(q)))) {
      if (!this.pinch) this.startPinch();
      return;
    }
    if (this.touches.size > 1) return;
    if (this.end) {
      this.end.down(p);
      return;
    }
    if (this.controls.down(p)) return;
    if (this.shopping) return this.stall!.down(p);
    // The shop is about to open: the room is already saved as it stands.
    if (this.earned !== null) return;
    const edge = this.board.pickerAt(p) === null ? this.board.edgeAt(p) : null;
    if (edge) {
      this.board.clearChoice();
      this.board.stepView(edge);
      this.lastAction = this.now;
      this.press = null;
      return;
    }
    // A press on a choice card beside a lifted item is only that choice, never a drag of what's under it.
    const floating = this.board.lift.id !== null && !this.board.lift.held && this.board.onFloat(p) ? this.level.pile.get(this.board.lift.id) : undefined;
    const target = floating ? this.board.targetOf(floating) : this.board.pickerAt(p) !== null ? null : this.board.targetAt(p);
    const stopper = this.board.gliding();
    if (stopper) this.board.fling(0, 0);
    this.press = { at: p, t: this.now, target, shown: false, dragging: false, id, ...(floating ? { onFloat: true } : {}), ...(stopper ? { stopper } : {}) };
    this.board.pressedId = target?.type === 'item' && this.level.pile.isFree(target.id) ? target.id : null;
    if (this.board.pressedId !== null && !floating && !stopper) this.board.lift.press(this.board.pressedId, this.now);
    const on = target?.type === 'item' ? this.level.pile.blockersOf(target.id) : [];
    if (on.length) this.board.sign.press((target as { id: number }).id, on.map((o) => o.id), this.now);
    else this.board.sign.clear();
  }

  pointerMove(p: Touch): void {
    const id = p.id ?? 0;
    if (p.x < -1000) {
      // The browser took this finger away: it's no longer down.
      this.touches.delete(id);
      if (this.pinch) {
        if (!this.touches.size) this.endPinch();
        else this.pinch = this.pinch.filter((f) => f !== id);
        return;
      }
    } else if (this.touches.has(id)) this.touches.set(id, p);
    if (this.pinch) return this.movePinch();
    if (this.press && this.press.id !== id) return;
    if (this.end) return this.end.move(p);
    this.controls.move(p);
    if (this.shopping) return this.stall!.move(p);
    const press = this.press;
    if (!press) return;
    if (p.x < -1000) {
      // The browser took the pointer away (a system gesture): put everything back.
      if (press.dragging) this.dropBack(press.target as Movable, press.at);
      this.press = null;
      this.board.sign.clear();
      return;
    }
    const dx = p.x - press.at.x;
    const dy = p.y - press.at.y;
    press.last = p;
    press.moved = Math.max(press.moved ?? 0, Math.hypot(dx, dy));
    if (press.dragging) return this.carryTo(press, p);
    if (press.pan) return this.panTo(press, p);
    const t = press.target;
    // Only a thing in the tray goes with the finger straight away: a drag from there can only be a carry.
    // One in the room lifts by resting the finger on it (liftByRest); moving first moves the room.
    const carry = t?.type === 'tray' || (press.onFloat === true && t?.type === 'item');
    if (carry && Math.hypot(dx, dy) > CARRY_START) return this.startDrag(press, t, p);
    if (Math.hypot(dx, dy) <= (t?.type === 'item' ? PRESS_SLOP : DRAG_START)) return;
    this.board.lift.unpress();
    // Any drag in the room moves it, wherever it began, when the room can move.
    const inRoom = press.at.y > ROOM_WINDOW.top && press.at.y < ROOM_WINDOW.bottom && !carry;
    if (inRoom && (this.level.search || this.board.zoom.on || this.board.maxCam > 0 || this.board.maxCamY > 0)) {
      this.board.pressedId = null;
      this.toast = null;
      press.shown = true;
      // From where the finger is now, so the room doesn't jump by the slop.
      press.pan = { from: this.board.camX, lastX: p.x, lastT: outside.clock(), v: 0, fromY: this.board.camY, vertical: this.board.maxCamY > 0, lastY: p.y, vy: 0, px: p.x, py: p.y };
      this.panned = true;
      // Begun on a thing that can't be picked up yet: the covered sign says why it didn't lift.
      if (t?.type === 'item' && !this.level.pile.isFree(t.id)) this.onCovered(t.id);
      return this.panTo(press, p);
    }
    this.board.pressedId = null;
    this.press = null;
  }

  pointerUp(p: Touch): void {
    const id = p.id ?? 0;
    this.touches.delete(id);
    if (this.pinch) {
      if (this.pinch.includes(id)) this.pinch = this.pinch.filter((f) => f !== id) as [number, number];
      if (!this.touches.size) this.endPinch();
      return;
    }
    if (this.press && this.press.id !== id) return;
    this.board.pressedId = null;
    if (this.end) {
      this.end.up(p);
      return;
    }
    if (this.controls.up(p)) return;
    if (this.shopping) return this.stall!.up(p);
    const press = this.press;
    this.press = null;
    this.board.lift.unpress();
    if (this.label?.basket !== undefined) this.label = null;
    if (!press) return;
    // It only stopped a gliding room.
    if (press.stopper && !press.pan && !press.dragging) return;
    if (press.dragging) {
      this.endDrag(press.target as Movable, p, press);
      return;
    }
    if (press.pan) {
      this.panTo(press, p);
      if (!this.board.zoom.on) this.board.fling(-press.pan.v, press.pan.vertical ? -press.pan.vy : 0);
      this.persist();
      return;
    }
    this.board.sign.release(this.now);
    if (press.shown) return;
    const t = press.target;
    if (this.board.zoom.z < TAP_SORTS_FROM && this.inRoom(press.at) && t?.type !== 'tray') {
      // Zoomed far out, things are smaller than a finger: a tap goes in to today's view right there.
      this.emptyTap = null;
      this.board.resetZoom(p);
      return;
    }
    if (!t && this.board.lifted === null && this.inRoom(press.at)) {
      if (this.board.strokeCat(press.at)) return this.app.sfx.pop(5);
      // Two taps on an empty spot: between today's view and the whole room; zoomed in, back to today's.
      const last = this.emptyTap;
      this.emptyTap = { t: this.now, at: p };
      if (last && this.now - last.t < DOUBLE_TAP.time && Math.hypot(p.x - last.at.x, p.y - last.at.y) < DOUBLE_TAP.far) {
        this.emptyTap = null;
        if (this.board.zoom.on) this.board.resetZoom();
        else this.board.showWholeRoom();
      }
      return;
    }
    if (this.board.lifted !== null && this.chooseFor(this.board.lifted, t, p)) return;
    if (t?.type === 'item') {
      const last = this.sentTap;
      if (last && this.now - last.t < SAME_TAP.time && Math.hypot(p.x - last.at.x, p.y - last.at.y) < SAME_TAP.far) return;
      this.tapItem(t.id);
      if (!this.level.pile.get(t.id)) this.sentTap = { t: this.now, at: p };
    } else if (t?.type === 'tray') this.tapTray(t.id);
    else if (t?.type === 'container') this.openContainer(t.id);
  }

  /** Moves a wide room's view with the finger, and keeps track of how fast it's going for a fling. */
  private panTo(press: Press, p: Point): void {
    const pan = press.pan!;
    // Zoomed in, the zoomed view moves first, and the room itself only once it reaches today's view's edge.
    const over = this.board.zoom.pan(p.x - pan.px, pan.vertical || this.board.zoom.on ? p.y - pan.py : 0);
    pan.px = p.x;
    pan.py = p.y;
    this.board.camX += over.x;
    if (pan.vertical) this.board.camY += over.y;
    // Not the frames' time: frames can lag behind a quick flick.
    const t = outside.clock();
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

  /** A drag that moves the room began on a covered thing: what lies on it stays lit a moment longer. */
  onCovered: (itemId: number) => void = () => this.board.sign.drag(this.now);
  /** Where each finger on the screen is, by its id. */
  private readonly touches = new Map<number, Point>();
  /** The two fingers pinching the room, while they are. */
  private pinch: [number, number] | number[] | null = null;
  private pinchAt: [Point, Point] | null = null;
  /** The last tap that sent a thing. */
  private sentTap: { t: number; at: Point } | null = null;
  /** The last tap on an empty spot in the room, for a double tap. */
  private emptyTap: { t: number; at: Point } | null = null;

  private inRoom(p: Point): boolean {
    return p.y > ROOM_WINDOW.top && p.y < ROOM_WINDOW.bottom;
  }

  /** The room can be zoomed: it's the play screen, with nothing over it. */
  private canZoom(_p: Point): boolean {
    return !this.end && !this.shopping && !this.controls.paused && this.earned === null && this.revealAt === null;
  }

  private startPinch(): void {
    const press = this.press;
    // Whatever the first finger began is undone: a carried thing goes back, a held name goes, nothing is tapped.
    if (press?.dragging) this.dropBack(press.target as Movable, press.at);
    this.press = null;
    this.label = null;
    this.board.pressedId = null;
    this.board.sign.clear();
    const ids = [...this.touches.keys()].slice(0, 2) as [number, number];
    this.pinch = ids;
    this.pinchAt = [this.touches.get(ids[0])!, this.touches.get(ids[1])!];
    this.emptyTap = null;
  }

  private movePinch(): void {
    const ids = this.pinch!;
    if (ids.length < 2 || !this.pinchAt) return;
    const now: [Point, Point] = [this.touches.get(ids[0]!)!, this.touches.get(ids[1]!)!];
    if (!now[0] || !now[1]) return;
    const over = this.board.zoom.pinch(this.pinchAt, now);
    this.board.camX += over.x;
    if (this.board.maxCamY > 0) this.board.camY += over.y;
    this.pinchAt = now;
    this.lastAction = this.now;
  }

  /** Lets go of every finger and gesture, as if none had ever touched: a carried thing goes back. */
  resetGestures(): void {
    const press = this.press;
    if (press?.dragging) this.dropBack(press.target as Movable, press.at);
    this.press = null;
    this.pinch = null;
    this.pinchAt = null;
    this.touches.clear();
    this.board.sign.clear();
    this.board.pressedId = null;
    if (this.label?.basket !== undefined || this.label?.until === Infinity) this.label = null;
  }

  private endPinch(): void {
    // Let go close to today's view, it settles there.
    if (this.board.zoom.on && Math.abs(this.board.zoom.z - 1) < 0.06) this.board.resetZoom();
    this.pinch = null;
    this.pinchAt = null;
    this.touches.clear();
    this.press = null;
    this.persist();
  }

  private showName(press: Press): void {
    press.shown = true;
    const t = press.target;
    if (!t) return;
    if (t.type === 'basket') {
      // Held until the finger lifts.
      this.label = { text: '', at: t.at, until: Infinity, basket: t.basket };
      return;
    }
    const at = t.type === 'item' ? press.at : t.at;
    const name =
      t.type === 'container'
        ? t.id === 'chest'
          ? 'Locked chest'
          : 'Drawer'
        : t.kind.startsWith(CATEGORY)
          ? categoryName(t.kind.slice(CATEGORY.length))
          : this.app.catalog.nameOf(t.kind);
    // Sorting: the thing big, with the word of the basket it goes in.
    const cat = (t.type === 'item' || t.type === 'tray') && this.board.sorting ? this.level.queue.baskets[0]!.categories[t.kind] : undefined;
    this.label = { text: name, at, until: this.now + 1.6, ...(cat && t.type !== 'container' && t.type !== 'slot' ? { kind: t.kind, signs: [cat, ...this.alsoOf(t.kind)].map((c) => this.board.signOf(c)) } : {}) };
  }

  /** A thing's second category, in a run whose baskets take both (new runs from 0.42): its usual one comes first. */
  private alsoOf(kind: string): string[] {
    const also = this.level.queue.baskets[0]?.also[kind];
    return also ? [also] : [];
  }

  // ---- choosing where an item goes ----

  /**
   * A tap on a pile item sends it straight off, with a small hop. It's picked up to float instead when a
   * second tap is to send it, or two baskets on show each ask for that very thing and one has to be picked.
   */
  private tapItem(id: number, from?: Point): void {
    const free = this.level.pile.isFree(id) && !this.level.pile.get(id)?.dusty;
    const dests = free ? this.level.destinations(id) : [];
    if (free && (this.confirms || (dests.length > 1 && !this.board.sorting))) return this.lift(id, dests);
    this.send(id, () => this.session.tap(id), from, !from);
  }

  /** Sends the floating pile thing where a tap would: its one basket on show, or the tray. Two baskets wait for a card. */
  private sendFloat(id: number): void {
    // Two baskets on show: sorting sends it where the room keeps finishable (`Level.tap`); otherwise a card is picked.
    if (this.level.destinations(id).length >= 2 && !this.board.sorting) return;
    const from = this.board.floatPoint() ?? undefined;
    this.board.lift.clear();
    this.board.clearChoice();
    this.send(id, () => this.session.tap(id), from);
  }

  /**
   * A finger resting on a free thing in the room, unmoved, picks it up once LIFT_PRESS has passed; held on
   * until its name shows, it says what it is, and let go there it only goes back.
   */
  private liftByRest(now: number): void {
    const press = this.press;
    if (!press || press.pan || press.stopper || this.pinch || this.touches.size > 1) return;
    const t = press.target;
    if (t?.type !== 'item') return;
    const last = press.last ?? press.at;
    if (press.dragging) {
      if (!press.named && now - press.t > NAME_HELD && Math.hypot(last.x - press.at.x, last.y - press.at.y) <= PRESS_SLOP && this.board.drag) {
        const drag = this.board.drag;
        this.showName({ ...press, shown: false });
        press.named = true;
        this.board.drag = drag;
      }
      return;
    }
    if (press.onFloat || (press.moved ?? 0) > PRESS_SLOP || now - press.t < LIFT_PRESS || press.shown) return;
    if (!this.level.pile.isFree(t.id) || this.board.zoom.z < TAP_SORTS_FROM) return;
    this.startDrag(press, t, last);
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
    const b = this.board;
    b.lifted = id;
    b.liftedAt = this.now;
    // Sorting: no basket lights up for what's lifted, or a look-alike would give itself away.
    b.choices = b.sorting ? new Set() : new Set(baskets);
    this.toast = null;
    const item = this.level.pile.get(id);
    if (!item) return;
    if (b.lift.id === id) b.lift.float();
    else b.lift.take(id, b.itemPoint(item), this.now);
  }

  /** The tap after a lift. Returns true when it was used up choosing. */
  private chooseFor(id: number, t: BoardTarget | null, p: Point): boolean {
    const basket = this.board.pickerAt(p) ?? this.board.basketAt(p);
    const fromPile = this.level.pile.get(id) !== undefined;
    const sameItem = (t !== null && (t.type === 'item' || t.type === 'tray') && t.id === id) || this.board.onFloat(p);
    this.toast = null;
    this.emptyTap = null;
    if (sameItem && fromPile) {
      // The floating thing tapped again: sent, unless it only floats for one of two cards to be picked: then it's put back.
      if (this.confirms) this.sendFloat(id);
      else this.board.clearChoice();
      return true;
    }
    if (fromPile && basket !== null) {
      // A basket tapped while it floats: as if it were dropped there.
      const from = this.board.floatPoint() ?? undefined;
      this.board.lift.clear();
      this.board.clearChoice();
      const events = this.send(id, () => this.session.place(id, { basket }), from);
      if (events.length === 0 && this.board.sorting) this.send(id, () => this.session.place(id, 'tray'), from);
      return true;
    }
    if (fromPile && t?.type !== 'tray' && this.board.overTray(p)) {
      const from = this.board.floatPoint() ?? undefined;
      this.board.lift.clear();
      this.board.clearChoice();
      this.send(id, () => this.session.place(id, 'tray'), from);
      return true;
    }
    this.board.clearChoice();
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
    const item = t.type === 'item' ? this.level.pile.get(t.id)! : null;
    b.clearChoice(item !== null && b.lift.id === t.id);
    this.toast = null;
    press.dragging = true;
    b.pressedId = null;
    press.shown = true;
    // A pile thing is drawn by the lift, over the shadow it leaves on its spot; a tray thing is hidden and drawn as carried.
    if (item) b.lift.take(t.id, b.itemPoint(item), this.now, p);
    else b.hide(this.keyOf(t));
    b.drag = { kind: t.kind, at: { x: p.x, y: p.y }, size: item ? b.itemSize(item) * this.board.zoom.z : b.layout.trayItemSize, lift: CARRY_LIFT, ...(item ? { lifted: true } : {}) };
    press.carry = { lastAt: p, lastT: outside.clock(), speed: 0, overSince: this.now };
    b.dropTarget = this.dropAt(t, p);
    // Sorting: no basket lights up for what's carried, or a look-alike would give itself away.
    b.choices = b.sorting ? new Set() : new Set(this.level.destinations(t.id));
  }

  /** Moves a carried thing with the finger, keeps its speed, and lights what it would go to. */
  private carryTo(press: Press, p: Point): void {
    const b = this.board;
    b.drag!.at = { x: p.x, y: p.y };
    if (b.drag!.lifted) b.lift.finger = p;
    const c = press.carry!;
    const now = outside.clock();
    const dt = now - c.lastT;
    if (dt > 0.004) {
      c.speed = 0.5 * c.speed + 0.5 * (Math.hypot(p.x - c.lastAt.x, p.y - c.lastAt.y) / dt);
      c.lastAt = p;
      c.lastT = now;
    } else if (dt <= 0 && Math.hypot(p.x - c.lastAt.x, p.y - c.lastAt.y) > 0) c.lastAt = p;
    const target = this.dropAt(press.target as Movable, p);
    if (target !== b.dropTarget) c.overSince = this.now;
    b.dropTarget = target;
  }

  /**
   * What a carried thing would go to, from where it is drawn (above the finger): anywhere over the shelf
   * is the nearest basket across, the whole tray strip is the tray, and near a basket is that basket.
   */
  private dropAt(t: Movable, finger: Point): number | 'tray' | null {
    const b = this.board;
    const q = { x: finger.x, y: finger.y - CARRY_LIFT };
    if (t.type === 'item' && q.y > TRAY_TOP - 16) return 'tray';
    if (q.y < ROOM_WINDOW.top + 16) return b.nearestBasket(q.x);
    return b.basketAt(q);
  }

  private endDrag(t: Movable, p: Point, press?: Press): void {
    const b = this.board;
    b.show(this.keyOf(t));
    const held = t.type === 'item' && b.lift.id === t.id ? b.lift.heldAt(this.now) : null;
    b.clearChoice();
    const target = this.dropAt(t, p);
    b.dropTarget = null;
    if (press && t.type === 'item' && !press.onFloat && (press.moved ?? 0) <= PRESS_SLOP) {
      // Lifted by a press and let go without moving: a slow tap, so it does what a tap does, from where it's
      // held. Held until its name showed, it was only looked at, and goes back.
      if (press.named && !this.confirms) return this.dropBack(t, p);
      b.drag = null;
      if (this.confirms) b.lift.float();
      else b.lift.clear();
      return this.tapItem(t.id, held ?? p);
    }
    const c = press?.carry;
    // A flick that only passed over a basket or the tray doesn't count: only a slow or resting finger does.
    const meant = !c || c.speed < DROP_SPEED || outside.clock() - c.lastT > DROP_REST || this.now - c.overSince >= DROP_REST;
    if (target === null || !meant) {
      if (target === null && press && t.type === 'tray' && Math.hypot(p.x - press.at.x, p.y - press.at.y) < TAP_SLOP) {
        // Barely moved: a tap that slid, so it does what a tap does.
        b.drag = null;
        return this.tapTray(t.id);
      }
      return this.dropBack(t, p);
    }
    if (held) {
      // Off to the tray or a basket from where it's drawn, above the finger.
      b.lift.clear();
      p = held;
    }
    if (target === 'tray') {
      if (t.type === 'item') this.send(t.id, () => this.session.place(t.id, 'tray'), p);
      else this.dropBack(t, p);
      return;
    }
    const basket = target;
    const events = this.send(t.id, () => this.session.place(t.id, { basket }), p);
    if (events.length === 0) {
      // Sorting: a wrong guess costs a tray slot, as a tap would, rather than coming back free to try again.
      if (b.sorting && t.type === 'item') this.send(t.id, () => this.session.place(t.id, 'tray'), p);
      else {
        this.dropBack(t, p);
        if (!b.sorting) this.say("That basket doesn't want it.");
      }
    }
  }

  /** Floats a dragged item back to where it was picked up. */
  private dropBack(t: Movable, from: Point): void {
    const b = this.board;
    b.clearChoice();
    const item = t.type === 'item' ? this.level.pile.get(t.id) : undefined;
    if (t.type === 'item' && !item) return;
    if (t.type === 'item' && b.lift.id === t.id) {
      // Back down on its spot, from where it was held.
      b.lift.drop(this.now);
      b.drag = null;
      return;
    }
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

  /** Runs one move on the item and animates what happened. `from` is where a drag let go; with `hop` it lifts off its spot first. */
  private send(id: number, move: () => TapEvent[], from?: Point, hop = false): TapEvent[] {
    // Once a stop is done, lost or at a break, no more moves until its card is dealt with.
    if (this.doneAt !== null) return [];
    const b = this.board;
    const item = this.level.pile.get(id);
    const inTray = this.level.tray.contents().find((e) => e.itemId === id);
    if (!item && !inTray) return [];
    if (b.lift.id === id) b.lift.clear();
    const kind = item ? item.kind : inTray!.kind;
    const start = from ?? (item ? b.itemPoint(item) : b.trayPoint(id));
    const size = item ? b.itemSize(item) * b.zoom.z : b.layout.trayItemSize;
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
    this.animate(events, kind, start, size, preTray, combo, hop && item && !b.still && !Motion.reduced ? HOP : 0);
    if (events.length > 0 && events[0]!.type !== 'blocked') {
      this.mode.moved?.();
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
    hop = 0,
  ): void {
    const b = this.board;
    const L = b.layout;
    const sfx = this.app.sfx;
    const fx = this.fx;
    const streak = this.scorer.currentStreak;
    let delay = hop;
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
          b.sign.tap(ev.itemId, ev.blockers, this.now);
          sfx.blocked();
          break;
        case 'toBasket':
          b.fly(kind, from, size, () => b.slotPoint(ev.basketId, ev.slot), b.slotSize(ev.basketId, ev.slot), 0, `b${ev.basketId}:${ev.slot}`, land(), hop);
          b.faces?.follow(from, b.slotPoint(ev.basketId, ev.slot), hop + FLIGHT_LAND);
          this.later(hop + FLIGHT_LAND, () => b.faces?.landed(ev.basketId));
          break;
        case 'toTray': {
          b.fly(kind, from, size, () => b.trayPoint(ev.itemId), L.trayItemSize, 0, `t${ev.itemId}`, () => sfx.park(), hop);
          b.faces?.follow(from, b.trayPoint(ev.itemId), hop + FLIGHT_LAND);
          // A lookalike: the basket it passed for glances at it and shakes its sign.
          const twin = this.lookedFor(ev.itemId);
          if (twin !== null) {
            this.later(hop + FLIGHT_LAND, () => {
              b.faces?.shy(twin, b.trayPoint(ev.itemId));
              b.shakeSign(twin);
            });
          }
          const tip = this.mode.tips?.[1];
          if (tip && this.tipsShown === 1) {
            this.tipsShown = 2;
            this.toast = { text: tip, until: this.now + 4.5 };
          }
          break;
        }
        case 'reshaped': {
          if (ev.shown) this.later(delay + 0.3, () => ev.basketIds.forEach((id) => b.hopCount(id)));
          break;
        }
        case 'basketClosed': {
          const at = { x: b.basketX(ev.basketId), y: L.basketBaseY - 40 };
          b.closeBasket(ev.basketId, delay + 0.3);
          const d = delay + 0.3;
          this.later(d, () => {
            b.faces?.filled(ev.basketId);
            sfx.lid();
            fx.puff({ x: at.x, y: L.basketBaseY });
            fx.ring({ x: at.x, y: L.basketBaseY - 30 });
            Motion.buzz(18, sfx.enabled);
          });
          if (combo !== null && ev === events.filter((e) => e.type === 'basketClosed').at(-1)) {
            this.later(d + 0.1, () => {
              // A combo is coins, in a run that has them; otherwise the tag by the shelf counts the row.
              if (!this.mode.flows) fx.say(combo === COMBO ? 'Combo!' : `Combo ×${combo}!`, { x: at.x, y: ROOM_WINDOW.top + 56 }, '#ffe08a', 20);
              sfx.combo(combo - 3);
            });
          }
          delay += CLOSE_DELAY;
          break;
        }
        case 'trayToBasket': {
          const src = preTray.get(ev.itemId)!;
          b.fly(src.kind, src.at, L.trayItemSize, () => b.slotPoint(ev.basketId, ev.slot), b.slotSize(ev.basketId, ev.slot), delay, `b${ev.basketId}:${ev.slot}`, land());
          this.later(delay + FLIGHT_LAND, () => b.faces?.landed(ev.basketId));
          delay += 0.08;
          break;
        }
        case 'overflow': {
          const src = preTray.get(ev.itemId)!;
          const it = this.level.pile.get(ev.itemId)!;
          b.fly(src.kind, src.at, L.trayItemSize, () => b.itemPoint(it), b.itemSize(it) * b.zoom.z, 0.15, `p${ev.itemId}`);
          sfx.spill();
          fx.puff({ x: VIEW_W / 2, y: L.trayY }, 10);
          b.faces?.spilled({ x: VIEW_W / 2, y: L.trayY });
          // The stud this spill knocked out.
          fx.sparkle({ x: studX(this.level.spillsLeft, MAX_OVERFLOWS), y: TRAY_TOP }, 5);
          this.shakeUntil = this.now + 0.3;
          Motion.buzz(40, sfx.enabled);
          const left = this.level.spillsLeft;
          if (this.mode.flows) {
            if (left > 0) this.say(left === 1 ? 'Tray spilled! One more ends the run.' : `Tray spilled! ${left} more end the run.`);
            break;
          }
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
          b.faces?.finished();
          this.finish(ev.stars);
          break;
        case 'partDone':
          if (this.mode.flows) this.passPart(ev.part, delay);
          else this.takeBreak(ev.part);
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
    const text = fresh.length === 1 ? `New: ${this.app.catalog.nameOf(fresh[0]!)}` : `${fresh.length} new things`;
    // One after another, so quick moves don't stack them on top of each other.
    const at = Math.max(this.now + 0.35, this.nextFindAt);
    this.nextFindAt = at + FOUND_TIME;
    this.later(at - this.now, () => {
      this.found = { text, kind: fresh[0]!, born: this.now };
      this.app.sfx.find();
    });
  }

  /** The latest thing new to the recipe box, on a tag that drops from under the shelf for a moment. */
  private found: { text: string; kind: string; born: number } | null = null;

  private drawFound(ctx: CanvasRenderingContext2D): void {
    const f = this.found;
    if (!f || this.end || this.stall || this.controls.paused) return;
    const t = this.now - f.born;
    if (t > FOUND_TIME) return void (this.found = null);
    const k = Motion.reduced ? 1 : Math.min(1, t / 0.18, (FOUND_TIME - t) / 0.18);
    const w = Text.width(ctx, f.text, 14) + 54;
    const x = VIEW_W - 12 - w;
    const y = ROOM_WINDOW.top + 8 - (1 - k) * 44;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, ROOM_WINDOW.top + 1, VIEW_W, 60);
    ctx.clip();
    paper(ctx, x, y, w, 34, 17);
    this.app.assets.get(f.kind).drawIcon(ctx, x + 21, y + 17, 24);
    Text.draw(ctx, f.text, x + 38, y + 18, { size: 14, align: 'left', color: INK });
    ctx.restore();
  }

  arrive(): void {
    this.board.settle();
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
    // The score takes the move back with it; in a run with coins, what a move earned stays.
    if (this.mode.flows) this.scorer.undo();
    this.board.reset(this.session.level);
    this.lastAction = this.now;
    this.end = null;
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
    this.say(life ? `${this.mode.spare?.name ?? 'Second wind'}! The tray went back in the room.` : 'Second chance! The tray went back on the pile.');
    this.end = null;
    this.ending = null;
    this.doneAt = null;
    this.lost = false;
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

  /** A part of a long stop is done, and the tidying goes on: its keepsake lights up on the shelf, the first time. */
  private passPart(part: number, delay: number): void {
    if (this.autoplay || part <= (this.mode.breaksTaken ?? 0)) return;
    this.mode.passPart?.(part, this.scorer.result());
    const at = this.board.lightKeepsake(part - 1, delay);
    this.later(delay, () => {
      this.fx.sparkle(at, 10);
      this.app.sfx.find();
      Motion.buzz(12, this.app.sfx.enabled);
    });
  }

  /** A part of a long stop is done, in a run with shops: the stall rolls up a moment later. */
  private takeBreak(part: number): void {
    if (this.autoplay || !this.mode.partDone) return;
    this.persist();
    this.doneAt = this.now + 0.5;
    this.app.sfx.combo(4);
    this.earned = this.mode.partDone(this.scorer.result(), this.level.partLog[part - 1]);
  }

  /** Coins the part just done paid, until the stall is up. */
  private earned: number | null = null;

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
    if (this.revealAt === null || this.end || Motion.reduced) return;
    const k = (this.now - this.revealAt) / this.revealFor;
    if (k < 0 || k > 1) return;
    const x = -80 + k * (VIEW_W + 160);
    const g = ctx.createLinearGradient(x - 60, 0, x + 60, 0);
    g.addColorStop(0, 'rgba(255, 253, 247, 0)');
    g.addColorStop(0.5, 'rgba(255, 253, 247, 0.35)');
    g.addColorStop(1, 'rgba(255, 253, 247, 0)');
    ctx.fillStyle = g;
    const b = this.bleed ?? { top: 0, right: 0, bottom: 0, left: 0 };
    ctx.fillRect(x - 60, -b.top, 120, FRAME_TOTAL + b.top + b.bottom);
  }

  /** Shows how it ended, and what comes next. */
  private openEnd(): void {
    const saves: Extra[] = [];
    if (this.lost && !this.autoplay) {
      if (this.mode.canCarryOn) saves.push({ label: this.mode.spare?.name ?? 'Second wind', icon: this.mode.spare?.icon ?? 'trinket_second_wind', run: () => this.rescue(true) });
      else if (this.mode.canRescue()) saves.push({ label: 'Second chance', icon: 'tool_second_chance', run: () => this.rescue() });
      if (this.session.canUndo) saves.push({ label: 'Undo', icon: 'tool_undo', count: this.session.undos, run: () => this.undo() });
      this.ending ??= this.mode.lose(saves.length > 0);
    }
    this.ending ??= { go: 'Home', run: () => this.app.home(), over: false };
    this.end = new EndView({ app: this.app, ending: this.ending, lost: this.lost, stars: this.level.stars, left: this.level.queue.open().length, saves });
    // Nothing floats over it: words still in the air go, and none show while it's up.
    this.fx.clearWords();
    this.toast = null;
    if (!this.lost && !this.autoplay && !Motion.reduced) this.fx.confetti(VIEW_W);
  }

  /** The open basket a lookalike in the tray passes for (its twin's category), if one is up. */
  private lookedFor(itemId: number): number | null {
    const it = this.level.tray.contents().find((t) => t.itemId === itemId);
    const twin = it && CATALOG.has(it.kind) ? CATALOG.get(it.kind).imitates : undefined;
    if (!twin) return null;
    const cat = `cat:${kitchenCategoryOf(twin)}`;
    return this.level.queue.visible().find((bk) => bk.wants[0] === cat && !bk.isFull)?.id ?? null;
  }

  /** Until this time the board shakes a little (the tray spilled). */
  private shakeUntil = 0;
  private toastBorn = 0;
  private toastText = '';

  // ---- drawing ----

  draw(ctx: CanvasRenderingContext2D): void {
    this.runTimers();
    if (this.bleed) this.board.bleed = this.bleed;
    this.board.quiet = this.controls.paused || this.end !== null || this.shopping;
    ctx.save();
    this.board.zoom.apply(ctx);
    ZoomTiles.on = this.board.zoom.on;
    if (ZoomTiles.on) ZoomTiles.zoomed();
    else ZoomTiles.atTodaysView();
    this.drawRoom(ctx);
    ZoomTiles.on = false;
    ctx.restore();
    const shake = this.now < this.shakeUntil && !Motion.reduced ? Math.sin(this.now * 70) * 3 * ((this.shakeUntil - this.now) / 0.3) : 0;
    ctx.save();
    ctx.translate(shake, 0);
    this.board.draw(ctx);
    ctx.restore();
    // Words that come due after a card opened (a find, a combo) never float behind it.
    if (this.end || this.controls.paused) this.fx.clearWords();
    this.fx.draw(ctx, (t, x, y, size, color) => {
      // Floating words stay on screen, shrunk a little if a long name needs it.
      const maxW = VIEW_W - 24;
      const half = Math.min(maxW, Text.width(ctx, t, size)) / 2;
      Text.draw(ctx, t, Math.min(VIEW_W - 12 - half, Math.max(12 + half, x)), y, { size, color, outline: INK, maxW });
    });
    this.drawStreak(ctx);
    this.drawFound(ctx);
    if (this.stall) this.stall.bare = this.controls.paused;
    // While the stall is on its way up or down it passes in front of the controls.
    if (this.end || this.revealAt !== null) {
      // The room has ended: nothing to pause or use.
    } else if (this.stall && !this.stall.settled) {
      this.controls.draw(ctx, this.doneAt !== null || this.shopping);
      this.stall.draw(ctx, this.bleed);
    } else {
      this.stall?.draw(ctx, this.bleed);
      this.controls.draw(ctx, this.doneAt !== null || this.shopping);
    }
    if (this.label && this.now < this.label.until) {
      if (this.label.basket !== undefined) this.drawBasketPanel(ctx, this.label.basket);
      else if (this.label.kind && this.label.signs) this.drawThingBubble(ctx, this.label.kind, this.label.text, this.label.signs, this.label.at);
      else this.drawLabel(ctx, this.label.text, this.label.at);
    }
    if (this.toast && this.now < this.toast.until) this.drawToast(ctx, this.toast.text);
    this.drawReveal(ctx);
    this.end?.draw(ctx, this.bleed);
    this.controls.drawPaused(ctx, this.bleed);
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
      let below = top + art.h * k;
      // Out to the screen's edges as the room is drawn: zoomed out, they reach farther into the room.
      const z = this.board.zoom;
      const last = z.toRoom({ x: 0, y: FRAME_TOTAL + b.bottom }).y;
      const first = z.toRoom({ x: 0, y: -b.top }).y;
      // A floor that lines up with itself runs on in whole strips, its boards carrying on as drawn.
      const run = own.floor && own.floor < art.h ? own.floor : 0;
      for (; run && below < last; below += run * k - 1) art.drawSlice(ctx, 0, art.h - run, art.w, run, x, below - 1, art.w * k, run * k);
      if (below < last) art.drawSlice(ctx, 0, art.h - 2, art.w, 2, x, below - 1, art.w * k, last - below + 2);
      if (top > first) art.drawSlice(ctx, 0, 0, art.w, 2, x, first - 2, art.w * k, top - first + 4);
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

  /** Baskets closed in a row without parking, from the second on: a small tag hanging off the shelf. */
  private drawStreak(ctx: CanvasRenderingContext2D): void {
    const streak = this.scorer.currentStreak;
    if (streak < 2 || this.doneAt) return;
    const text = `${streak} in a row`;
    const w = Text.width(ctx, text, 13, 900) + 22;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.roundRect(12, ROOM_WINDOW.top + 1, w, 24, [0, 0, 12, 12]);
    ctx.fill();
    Text.draw(ctx, text, 12 + w / 2, ROOM_WINDOW.top + 13, { size: 13, weight: 900, color: GOLD });
  }

  /**
   * A held sorting basket: a white panel under the shelf with the category's full name and everything
   * that fits, things found before in colour and the rest as grey shapes.
   */
  private drawBasketPanel(ctx: CanvasRenderingContext2D, basketId: number): void {
    const b = this.level.queue.baskets[basketId];
    const cat = b?.category;
    if (!b || cat === undefined) return;
    const name = kitchenCategoryName(cat) ?? categoryName(cat);
    // The kinds this stop sorts into it (a run keeps the categories it began with), then the rest of the Kitchen's for it.
    const here = Object.keys(b.categories).filter((k) => b.categories[k] === cat);
    const more = (KITCHEN_CATEGORIES.find((c) => c.id === cat)?.kinds ?? []).filter((k) => !(k in b.categories));
    const kinds = [...here, ...more].filter((k) => this.app.assets.has(k));
    const cols = Math.min(5, Math.max(1, kinds.length));
    const rows = Math.ceil(kinds.length / cols);
    const cell = 52;
    const w = Math.min(VIEW_W - 24, cols * cell + 28);
    const h = 44 + rows * cell + 10;
    const x = VIEW_W / 2 - w / 2;
    const y = ROOM_WINDOW.top + 12;
    const bx = this.board.basketX(basketId);
    ctx.fillStyle = shade(0.18);
    ctx.beginPath();
    ctx.roundRect(x, y + 3, w, h, 18);
    ctx.fill();
    ctx.fillStyle = '#fffdf7';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 18);
    ctx.moveTo(bx - 9, y);
    ctx.lineTo(bx, y - 9);
    ctx.lineTo(bx + 9, y);
    ctx.fill();
    Text.draw(ctx, name, VIEW_W / 2, y + 24, { size: 17, weight: 900, color: INK, maxW: w - 24 });
    kinds.forEach((k, i) => {
      const row = Math.floor(i / cols);
      const inRow = Math.min(cols, kinds.length - row * cols);
      const cx = VIEW_W / 2 + ((i % cols) - (inRow - 1) / 2) * cell;
      const cy = y + 44 + row * cell + cell / 2;
      const s = this.app.assets.get(k);
      if (this.app.meta.isFound(k)) s.drawIcon(ctx, cx, cy, 40);
      else s.drawSilhouette(ctx, cx, cy, s.fit(40) * 0.85);
    });
  }

  /** A held thing when sorting: drawn big in a bubble, with its name and its basket's word on a tag. */
  private drawThingBubble(ctx: CanvasRenderingContext2D, kind: string, name: string, signs: readonly string[], at: Point): void {
    ctx.font = `900 17px ${FONT}`;
    const nameW = ctx.measureText(name).width;
    ctx.font = `800 13px ${FONT}`;
    // One tag, or two side by side for a thing that fits two baskets.
    const tags = signs.map((sign) => ctx.measureText(sign).width + 16);
    const w = Math.min(VIEW_W - 12, 62 + 42 + Math.max(nameW, 60, tags.reduce((sum, tag) => sum + tag + TAG_GAP, -TAG_GAP)));
    const h = 86;
    const x = Math.min(VIEW_W - w - 6, Math.max(6, at.x - w / 2));
    const above = at.y - 60 - h > ROOM_WINDOW.top;
    const y = above ? at.y - 60 - h : at.y + 40;
    ctx.fillStyle = shade(0.18);
    ctx.beginPath();
    ctx.roundRect(x, y + 3, w, h, 20);
    ctx.fill();
    ctx.fillStyle = '#fffdf7';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 20);
    const tipX = Math.min(x + w - 24, Math.max(x + 24, at.x));
    if (above) {
      ctx.moveTo(tipX - 9, y + h);
      ctx.lineTo(tipX, y + h + 9);
      ctx.lineTo(tipX + 9, y + h);
    } else {
      ctx.moveTo(tipX - 9, y);
      ctx.lineTo(tipX, y - 9);
      ctx.lineTo(tipX + 9, y);
    }
    ctx.fill();
    this.app.assets.get(kind).drawIcon(ctx, x + 14 + 31, y + h / 2, 62);
    const tx = x + 14 + 62 + 14;
    ctx.font = `900 17px ${FONT}`;
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, tx, y + h / 2 - 13, w - (tx - x) - 10);
    ctx.font = `800 13px ${FONT}`;
    let left = tx;
    signs.forEach((sign, i) => {
      const tw = tags[i]!;
      ctx.fillStyle = '#efe5d4';
      ctx.beginPath();
      ctx.roundRect(left, y + h / 2 + 2, tw, 24, 7);
      ctx.fill();
      ctx.fillStyle = INK;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sign, left + tw / 2, y + h / 2 + 14.5);
      left += tw + TAG_GAP;
    });
  }

  private drawLabel(ctx: CanvasRenderingContext2D, text: string, at: Point): void {
    const w = Text.width(ctx, text, 14) + 20;
    const x = Math.min(VIEW_W - w / 2 - 6, Math.max(w / 2 + 6, at.x));
    const y = Math.max(24, at.y - 38);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - 14, w, 28, 8);
    ctx.fill();
    Text.draw(ctx, text, x, y, { size: 14, color: '#fffdf7' });
  }

  private drawToast(ctx: CanvasRenderingContext2D, text: string): void {
    if (text !== this.toastText) {
      this.toastText = text;
      this.toastBorn = this.now;
    }
    // Slides up and fades in quickly.
    const k = Motion.reduced ? 1 : Math.min(1, (this.now - this.toastBorn) / 0.15);
    // Above the way back to the last room, while that's offered.
    const y = TRAY_TOP - (this.mode.canGoBack ? 82 : 32) + (1 - k) * 10;
    ctx.globalAlpha = k;
    ctx.fillStyle = shade(0.9);
    ctx.beginPath();
    ctx.roundRect(16, y - 16, VIEW_W - 32, 32, 16);
    ctx.fill();
    Text.draw(ctx, text, VIEW_W / 2, y, { size: 13, color: '#fffdf7', weight: 700, maxW: VIEW_W - 52 });
    ctx.globalAlpha = 1;
  }
}
