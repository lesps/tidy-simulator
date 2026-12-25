import { Level } from '../core/Level';
import type { Item } from '../core/Item';

/** Half a fingertip, in view pixels: about 22 points on an iPhone, so every item can be tapped as if 44 points across. */
const FINGER = 20;
import { TIPPED_HALF } from '../gen/Settle';
import { Basket, CATEGORY } from '../core/Basket';
import { AssetLoader } from './AssetLoader';
import { Animator, Flight, Glide } from './Animator';
import { BoardLayout, FRAME_H, Point, VIEW_W } from './Layout';
import { easeBack, Motion } from './Motion';
import { furnitureOver } from '../core/Occlusion';
import { drawFurniture, drawFurnitureFront, drawLayer } from './Furniture';

const CLOSE_HOLD = 0.45;
const CLOSE_LEAVE = 0.3;
/** Drawers and the chest are drawn a little larger than their art. */
const CONTAINER_SCALE = 1.15;
/** The level's opening: how long one item takes to drop in, and how long the whole pile takes. */
const INTRO_DROP = 0.32;
const INTRO_SPREAD = 0.55;
const PUFF_LIFE = 0.35;
/** A choice card beside a lifted item: wide enough for a basket's three slots, tall enough for a thumb. */
const PICKER_W = 96;
const PICKER_H = 48;
const PICKER_GAP = 8;
/** The arrows at the screen's sides that say how much is left out of sight in a wide room. */
const EDGE_W = 28;
const EDGE_H = 46;
const EDGE_Y = 352;
/** The band of the screen the player can reach things in: under the baskets, above the tray. */
export const BAND_TOP = 150;
export const BAND_BOTTOM = 580;
/** A fling slows by this much a second. */
const FLING_DRAG = 5;

/** How high above its resting place an item is while it drops in: a fall, then one small bounce. */
function dropOffset(t: number): number {
  if (t >= 1) return 0;
  const fall = 0.7;
  if (t < fall) {
    const k = 1 - t / fall;
    return k * k * 60;
  }
  const b = (t - fall) / (1 - fall);
  return Math.sin(b * Math.PI) * 5;
}

/** What a press landed on. */
export type BoardTarget =
  | { type: 'item'; id: number; kind: string }
  | { type: 'tray'; id: number; kind: string; at: Point }
  | { type: 'slot'; kind: string; at: Point }
  | { type: 'container'; id: string; at: Point };

/** An item following the player's finger. */
/** One basket's choice card beside a lifted item, centred at x, y, in view pixels. */
export interface PickerSpot {
  basket: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Drag {
  kind: string;
  at: Point;
  size: number;
}

/**
 * Draws a level and owns its purely visual state: what is in flight, what is hidden
 * until a flight lands, baskets on their way out, wiggles and the hint glow.
 */
export class BoardView {
  readonly layout = new BoardLayout();
  readonly animator = new Animator();
  private readonly glide = new Glide();
  private readonly hidden = new Set<string>();
  /** Basket id -> time it started closing. */
  private readonly departing = new Map<number, number>();
  private readonly wiggles = new Map<number, number>();
  hintId: number | null = null;
  /** Item picked up by a tap, waiting for the player to choose a basket. */
  lifted: number | null = null;
  /** When the item was lifted, for the choice cards' pop. */
  liftedAt = 0;
  /** Baskets that would take the lifted or dragged item. */
  choices = new Set<number>();
  drag: Drag | null = null;
  /** Until this time the top layer is see-through (the Peek tool). */
  peekUntil = 0;
  /** Until this time the tray shows a no-entry mark (a fragile item bounced). */
  trayBlockedUntil = 0;
  /** Pair kinds and whether their second half is drawn mirrored (Bedroom). */
  pairs = new Map<string, boolean>();
  /** The free item under the player's finger, drawn lifted a little. */
  pressedId: number | null = null;
  /** When the level first drew: items settle into the pile over the first moments. */
  private introAt: number | null = null;
  /** Basket slots that just got an item, by `b<basket>:<slot>`, and when. */
  private readonly pops = new Map<string, number>();
  /** Basket id -> when it last took an item, for a small dip. */
  private readonly bobs = new Map<number, number>();
  /** Drawers and the chest that just opened, and when. */
  private readonly opened = new Map<string, number>();
  /** Short-lived sprites such as a dust puff. */
  private puffs: { id: string; at: Point; born: number }[] = [];
  private readonly calm = Motion.reduced;
  private now = 0;
  private dt = 0;
  /** Where the view is in a room wider than the screen, in view pixels from its left edge. */
  private cam = 0;
  /** Where the view is gliding to (an arrow, a hint), and how fast a fling still carries it. */
  private camGoal: number | null = null;
  private camSpeed = 0;
  /** How far the view has moved up into the strip under the tray, and where it's gliding to. */
  private camV = 0;
  private camGoalY: number | null = null;
  private camSpeedY = 0;

  constructor(
    private readonly assets: AssetLoader,
    public level: Level,
  ) {
    this.layout.fit(level.queue.window);
  }

  reset(level: Level): void {
    this.level = level;
    this.pops.clear();
    this.bobs.clear();
    this.puffs = [];
    this.pressedId = null;
    this.layout.fit(level.queue.window);
    this.animator.clear();
    this.hidden.clear();
    this.departing.clear();
    this.wiggles.clear();
    this.glide.clear();
    this.hintId = null;
    this.clearChoice();
  }

  // ---- the view in a wide room ----

  /** How far the view can move up: as far as the room runs on below the tray. */
  get maxCamY(): number {
    return this.level.below;
  }

  get camY(): number {
    return this.camV;
  }

  /** Puts the view straight at y, and stops any glide. */
  set camY(y: number) {
    this.camV = Math.min(this.maxCamY, Math.max(0, y));
    this.camGoalY = null;
    this.camSpeedY = 0;
  }

  /** Glides the view up or down to y; with reduced motion it jumps. */
  glideToY(y: number): void {
    const goal = Math.min(this.maxCamY, Math.max(0, y));
    if (this.calm) this.camY = goal;
    else this.camGoalY = goal;
  }

  /** How far the view can move: 0 in a room one screen wide. */
  get maxCam(): number {
    return Math.max(0, this.level.width - VIEW_W);
  }

  get camX(): number {
    return this.cam;
  }

  /** Puts the view straight at x, and stops any glide or fling. */
  set camX(x: number) {
    this.cam = Math.min(this.maxCam, Math.max(0, x));
    this.camGoal = null;
    this.camSpeed = 0;
  }

  /** Glides the view to x; with reduced motion it jumps. */
  glideTo(x: number): void {
    const goal = Math.min(this.maxCam, Math.max(0, x));
    if (this.calm) this.camX = goal;
    else {
      this.camGoal = goal;
      this.camSpeed = 0;
    }
  }

  /** Lets go of a pan still moving at v (and vy) view pixels a second: the room drifts on and slows. */
  fling(v: number, vy = 0): void {
    this.camGoal = null;
    this.camSpeed = this.calm || Math.abs(v) < 150 ? 0 : Math.max(-2400, Math.min(2400, v));
    this.camGoalY = null;
    this.camSpeedY = this.calm || Math.abs(vy) < 150 || this.maxCamY <= 0 ? 0 : Math.max(-2400, Math.min(2400, vy));
  }

  /** Brings a point of the room (in view pixels across the whole width) into the middle of the screen. */
  showRoomX(x: number): void {
    this.glideTo(x - VIEW_W / 2);
  }

  /** Brings a pile item into view, unless it's comfortably on screen already. */
  bringIntoView(item: { x: number; y: number }): void {
    const s = this.itemPoint(item);
    if (s.x < 50 || s.x > VIEW_W - 50) this.showRoomX(s.x + this.cam);
    // Up or down, so it sits clear of the baskets and the tray.
    if (this.maxCamY > 0 && (s.y > BAND_BOTTOM - 30 || s.y < BAND_TOP + 30)) this.glideToY(this.camV + s.y - (BAND_TOP + BAND_BOTTOM) / 2);
  }

  /** How many things in the pile are out of sight to each side: all of them, or only what a basket on show wants. */
  offscreen(wanted = false): { left: number; right: number; up: number; down: number } {
    const out = { left: 0, right: 0, up: 0, down: 0 };
    if (this.maxCam <= 0 && this.maxCamY <= 0) return out;
    for (const it of this.level.pile.items()) {
      if (it.hidden) continue;
      if (wanted && !this.level.queue.wants(it.kind, it.count ?? 1)) continue;
      const c = this.itemPoint(it);
      const r = this.layout.radiusPx(it.r) * 0.6;
      if (c.x + r < 0) out.left++;
      else if (c.x - r > VIEW_W) out.right++;
      // Under the tray or up behind the baskets: out of reach until the room is dragged.
      else if (this.maxCamY > 0 && c.y > BAND_BOTTOM) out.down++;
      else if (this.maxCamY > 0 && c.y < BAND_TOP) out.up++;
    }
    return out;
  }

  /** The side arrow under a point, when there's something out of sight on that side. */
  edgeAt(p: Point): 'left' | 'right' | 'up' | 'down' | null {
    const off = this.offscreen();
    if (Math.abs(p.x - VIEW_W / 2) <= EDGE_H / 2 + 6) {
      if (off.down > 0 && Math.abs(p.y - (BAND_BOTTOM - EDGE_W / 2)) <= EDGE_W / 2 + 6) return 'down';
      if (off.up > 0 && Math.abs(p.y - (BAND_TOP + EDGE_W / 2)) <= EDGE_W / 2 + 6) return 'up';
    }
    if (Math.abs(p.y - EDGE_Y) > EDGE_H / 2 + 6) return null;
    if (p.x <= EDGE_W + 6 && off.left > 0) return 'left';
    if (p.x >= VIEW_W - EDGE_W - 6 && off.right > 0) return 'right';
    return null;
  }

  /** A tap on a side arrow: about two thirds of a screen that way. */
  stepView(side: 'left' | 'right' | 'up' | 'down'): void {
    if (side === 'up' || side === 'down') return this.glideToY(side === 'down' ? this.maxCamY : 0);
    this.glideTo((this.camGoal ?? this.cam) + (side === 'left' ? -1 : 1) * VIEW_W * 0.66);
  }

  private moveCam(dt: number): void {
    if (this.camGoalY !== null) {
      const d = this.camGoalY - this.camV;
      if (Math.abs(d) < 0.5) {
        this.camV = this.camGoalY;
        this.camGoalY = null;
      } else this.camV += d * Math.min(1, dt * 10);
    } else if (this.camSpeedY !== 0) {
      this.camV = Math.min(this.maxCamY, Math.max(0, this.camV + this.camSpeedY * dt));
      this.camSpeedY *= Math.max(0, 1 - FLING_DRAG * dt);
      if (Math.abs(this.camSpeedY) < 20 || this.camV <= 0 || this.camV >= this.maxCamY) this.camSpeedY = 0;
    }
    if (this.camGoal !== null) {
      const d = this.camGoal - this.cam;
      if (Math.abs(d) < 0.5) {
        this.cam = this.camGoal;
        this.camGoal = null;
      } else this.cam += d * Math.min(1, dt * 10);
    } else if (this.camSpeed !== 0) {
      this.cam = Math.min(this.maxCam, Math.max(0, this.cam + this.camSpeed * dt));
      this.camSpeed *= Math.max(0, 1 - FLING_DRAG * dt);
      if (Math.abs(this.camSpeed) < 20 || this.cam <= 0 || this.cam >= this.maxCam) this.camSpeed = 0;
    }
  }

  clearChoice(): void {
    this.lifted = null;
    this.choices.clear();
    this.drag = null;
  }

  get busy(): boolean {
    return this.animator.busy || this.departing.size > 0;
  }

  update(now: number): void {
    this.dt = this.now ? Math.min(0.1, now - this.now) : 0;
    this.now = now;
    this.introAt ??= now;
    this.animator.update(now);
    this.moveCam(this.dt);
    this.puffs = this.puffs.filter((p) => now - p.born < PUFF_LIFE);
    for (const [id, t] of this.departing) if (now - t > CLOSE_HOLD + CLOSE_LEAVE) this.departing.delete(id);
  }

  // ---- positions ----

  itemSize(item: { kind: string; r: number }): number {
    return this.layout.radiusPx(item.r) * 2;
  }

  itemScale(item: { kind: string; r: number }): number {
    const sprite = this.assets.get(item.kind);
    return this.layout.radiusPx(item.r) / sprite.footprint;
  }

  /** Baskets that hold a place in the row: open ones, plus any still showing their closed lid. */
  private rowBaskets(): Basket[] {
    const q = this.level.queue;
    const out: Basket[] = [];
    for (const b of q.baskets) {
      if (out.length >= q.window) break;
      const closedAt = this.departing.get(b.id);
      if (!b.isFull || (closedAt !== undefined && this.now < closedAt + CLOSE_HOLD)) out.push(b);
    }
    return out;
  }

  /** Row baskets plus closed ones fading out at their last place. */
  private shownBaskets(): Basket[] {
    const row = this.rowBaskets();
    const leaving = this.level.queue.baskets.filter((b) => this.departing.has(b.id) && !row.includes(b));
    return [...leaving, ...row];
  }

  private basketTargetX(id: number): number {
    const row = this.rowBaskets();
    const i = row.findIndex((b) => b.id === id);
    if (i < 0) return this.glide.peek(`b${id}`, this.layout.basketX(this.level.queue.window, this.level.queue.window));
    return this.layout.basketX(i, this.level.queue.window);
  }

  basketX(id: number): number {
    return this.glide.peek(`b${id}`, this.basketTargetX(id));
  }

  slotPoint(basketId: number, slot: number): Point {
    const o = this.layout.slotOffset(slot);
    return { x: this.basketX(basketId) + o.x, y: this.layout.basketBaseY + o.y };
  }

  private trayTargetX(itemId: number): number {
    const i = this.level.tray.contents().findIndex((e) => e.itemId === itemId);
    return this.layout.trayX(i < 0 ? 0 : i, this.level.tray.capacity);
  }

  trayPoint(itemId: number): Point {
    return { x: this.glide.peek(`t${itemId}`, this.trayTargetX(itemId)), y: this.layout.trayY };
  }

  /** Where a pile item is on screen: its place in the room, less how far the view has moved. */
  itemPoint(item: { x: number; y: number }): Point {
    const p = this.layout.pileToScreen(item.x, item.y);
    return { x: p.x - this.cam, y: p.y - this.camV };
  }

  // ---- effects ----

  hide(key: string): void {
    this.hidden.add(key);
  }

  show(key: string): void {
    this.hidden.delete(key);
  }

  fly(kind: string, from: Point, fromSize: number, to: () => Point, toSize: number, delay: number, reveal: string, onLand?: (at: Point) => void): void {
    this.hide(reveal);
    this.animator.fly(new Flight(kind, from, to, fromSize, toSize, this.now + delay, 0.3, () => {
      this.hidden.delete(reveal);
      // Landing in a basket: the slot pops and the basket dips.
      const slot = /^b(\d+):\d+$/.exec(reveal);
      if (slot) {
        this.pops.set(reveal, this.now);
        this.bobs.set(Number(slot[1]), this.now);
      }
      onLand?.(to());
    }));
  }

  /** A dust puff where a dusty item was wiped. */
  puff(at: Point): void {
    this.puffs.push({ id: 'ui_dust_puff', at, born: this.now });
  }

  /** A drawer or chest bounces as it opens. */
  bounceOpen(id: string): void {
    this.opened.set(id, this.now);
  }

  /** How far the intro has got for an item, 0 to 1, by its place in the pile. */
  private introFor(rank: number, count: number): number {
    if (this.calm || this.introAt === null) return 1;
    const t = this.now - this.introAt - (rank / Math.max(1, count)) * INTRO_SPREAD;
    return Math.max(0, Math.min(1, t / INTRO_DROP));
  }

  closeBasket(id: number, delay: number): void {
    this.departing.set(id, this.now + delay);
  }

  wiggle(ids: number[]): void {
    for (const id of ids) this.wiggles.set(id, this.now);
  }

  // ---- hit testing ----

  targetAt(p: Point): BoardTarget | null {
    const items = this.level.pile.items().filter((it) => !it.hidden && !this.hidden.has(`p${it.id}`));
    const pile = this.level.pile;
    const item = (it: Item): BoardTarget => ({ type: 'item', id: it.id, kind: it.kind });
    // A finger's reach from an item's middle: at least about 44 points across, however small the item.
    const reach = (it: Item) => Math.max(this.layout.radiusPx(it.r) * 0.6, FINGER);
    // Nearest uncovered item whose reach the tap is in: what a finger landing in a crowd most likely meant.
    const nearestFree = (): Item | null => {
      let best: Item | null = null;
      let bestD = Infinity;
      for (const it of items) {
        if (!pile.isFree(it.id)) continue;
        const c = this.itemPoint(it);
        if (furnitureOver(this.level.furniture, c.x + this.cam, c.y + this.camV, it.z)) continue;
        const d = Math.hypot(p.x - c.x, p.y - c.y) / reach(it);
        if (d < 1 && d < bestD) {
          best = it;
          bestD = d;
        }
      }
      return best;
    };
    // First the art itself: the topmost picture under the finger.
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i]!;
      // An angled piece's front or shelf board drawn over this thing takes the tap: nothing under it is reached.
      if (furnitureOver(this.level.furniture, p.x + this.cam, p.y + this.camV, it.z)) break;
      const c = this.itemPoint(it);
      const scale = this.itemScale(it);
      // Undo the item's lean (and its mirror) to test the tap against the art.
      const t = -(it.tilt ?? 0);
      const dx = p.x - c.x;
      const dy = (p.y - c.y) / (it.squash ?? 1);
      const lx = (dx * Math.cos(t) - dy * Math.sin(t)) * (it.flip ? -1 : 1);
      const ly = dx * Math.sin(t) + dy * Math.cos(t);
      if (!this.assets.get(it.look ?? it.kind).hitsLocal(lx / scale, ly / scale)) continue;
      // A covered thing's edge peeking out next to something that can be picked up: the finger meant that one.
      if (!pile.isFree(it.id)) return item(nearestFree() ?? it);
      return item(it);
    }
    // Then, off the pixels, the nearest uncovered item in reach, or the topmost of whatever is under the finger.
    const near = nearestFree();
    if (near) return item(near);
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i]!;
      const c = this.itemPoint(it);
      if (Math.hypot(p.x - c.x, p.y - c.y) < this.layout.radiusPx(it.r) * 0.6) return item(it);
    }
    for (const c of this.level.containers.values()) {
      if (c.open) continue;
      const at = this.itemPoint(c);
      if (Math.abs(p.x - at.x) < 34 * CONTAINER_SCALE && Math.abs(p.y - at.y) < 26 * CONTAINER_SCALE) return { type: 'container', id: c.id, at };
    }
    for (const b of this.rowBaskets()) {
      if (b.isFull) continue;
      for (let s = 0; s < b.wants.length; s++) {
        const at = this.slotPoint(b.id, s);
        if (Math.hypot(p.x - at.x, p.y - at.y) < this.layout.slotIconSize * 0.6) return { type: 'slot', kind: b.wants[s]!, at };
      }
    }
    for (const e of this.level.tray.contents()) {
      const at = this.trayPoint(e.itemId);
      if (Math.abs(p.x - at.x) < 28 && Math.abs(p.y - at.y) < 28) return { type: 'tray', id: e.itemId, kind: e.kind, at };
    }
    return null;
  }

  /** The open basket under a point, counting the icons above it and a margin around it. */
  basketAt(p: Point): number | null {
    const L = this.layout;
    if (p.y < L.basketBaseY - 95 || p.y > L.basketBaseY + 45) return null;
    let best: number | null = null;
    let bestDx = L.basketGap / 2;
    for (const b of this.rowBaskets()) {
      if (b.isFull) continue;
      const dx = Math.abs(p.x - this.basketX(b.id));
      if (dx < bestDx) {
        bestDx = dx;
        best = b.id;
      }
    }
    return best;
  }

  /**
   * Seen beside the lifted item: one card per basket that wants it, in the baskets' order, so the
   * choice is a short tap away from where the finger already is instead of a reach to the top.
   */
  pickerSpots(): PickerSpot[] {
    if (this.lifted === null || this.choices.size < 2) return [];
    const L = this.layout;
    const item = this.level.pile.get(this.lifted);
    const at = item ? this.itemPoint(item) : this.trayPoint(this.lifted);
    const r = item ? this.itemSize(item) / 2 : L.trayItemSize / 2;
    const ids = [...this.choices].sort((a, b) => this.basketTargetX(a) - this.basketTargetX(b));
    const total = ids.length * PICKER_W + (ids.length - 1) * PICKER_GAP;
    const cx = Math.min(VIEW_W - 6 - total / 2, Math.max(6 + total / 2, at.x));
    // Above the item, unless that would run into the basket row; then below it.
    const above = at.y - r - 14 - PICKER_H / 2;
    const y = above - PICKER_H / 2 >= L.basketBaseY + 50 ? above : at.y + r + 14 + PICKER_H / 2;
    return ids.map((basket, i) => ({ basket, x: cx - total / 2 + PICKER_W / 2 + i * (PICKER_W + PICKER_GAP), y, w: PICKER_W, h: PICKER_H }));
  }

  /** The basket whose card beside the lifted item is under a point, with a little margin. */
  pickerAt(p: Point): number | null {
    for (const s of this.pickerSpots()) if (Math.abs(p.x - s.x) <= s.w / 2 + PICKER_GAP / 2 && Math.abs(p.y - s.y) <= s.h / 2 + 8) return s.basket;
    return null;
  }

  overTray(p: Point): boolean {
    return Math.abs(p.y - this.layout.trayY) < 45;
  }

  // ---- drawing ----

  draw(ctx: CanvasRenderingContext2D): void {
    // A room that's dragged up slides its top under the basket row, so the baskets go over it.
    const over = this.maxCamY > 0;
    if (!over) this.drawBaskets(ctx);
    this.drawPile(ctx);
    if (over) this.drawBaskets(ctx);
    this.drawTray(ctx);
    for (const f of this.animator.all()) {
      const { p, size } = f.position(this.now);
      const s = this.assets.get(f.kind);
      // A little tumble in the air, leaning the way it travels.
      const tilt = this.calm ? 0 : Math.sin(f.progress(this.now) * Math.PI) * 0.35 * Math.sign(f.to().x - f.from.x || 1);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(tilt);
      s.draw(ctx, 0, 0, s.fit(size));
      ctx.restore();
    }
    for (const pf of this.puffs) {
      const t = (this.now - pf.born) / PUFF_LIFE;
      ctx.globalAlpha = 1 - t;
      this.assets.get(pf.id).draw(ctx, pf.at.x, pf.at.y - t * 10, 1.2 + t);
      ctx.globalAlpha = 1;
    }
    this.drawEdges(ctx);
    this.drawPicker(ctx);
    if (this.drag) {
      const d = this.drag;
      const s = this.assets.get(d.kind);
      this.drawShadow(ctx, d.at.x + 4, d.at.y + 10, d.size / 2);
      s.draw(ctx, d.at.x, d.at.y, s.fit(d.size * 1.1));
    }
  }

  private drawPile(ctx: CanvasRenderingContext2D): void {
    const pile = this.level.pile;
    const peeking = this.now < this.peekUntil;
    // Furniture first, under everything: the room the clutter was left in.
    ctx.save();
    ctx.translate(-this.cam, -this.camV);
    for (const f of this.level.furniture) {
      if (f.x >= this.cam + VIEW_W || f.x + f.w <= this.cam) continue;
      if (!f.layers) drawFurniture(ctx, this.assets, f);
      else for (const l of f.layers) if (l.under) drawLayer(ctx, this.assets, f, l);
    }
    ctx.restore();
    // Drawers and the chest sit under the pile, where the things in them lie.
    for (const c of this.level.containers.values()) {
      const at = this.itemPoint(c);
      const id = c.kind === 'drawer' ? (c.open ? 'ui_drawer_open' : 'ui_drawer_closed') : c.open ? 'ui_chest_open' : 'ui_chest_closed';
      this.drawShadow(ctx, at.x, at.y + 4, 30);
      const since = this.now - (this.opened.get(c.id) ?? -9);
      const bounce = since < 0.3 && !this.calm ? 1 + 0.15 * Math.sin((since / 0.3) * Math.PI) : 1;
      this.assets.get(id).draw(ctx, at.x, at.y, CONTAINER_SCALE * bounce);
      if (c.kind === 'chest' && !c.open) this.assets.get('ui_lock_badge').draw(ctx, at.x + 26, at.y - 22, 1.2);
    }
    const all = pile.items();
    // Furniture drawn in among the things: a bag's or crate's front over what's inside it, and an angled
    // piece's layers by draw order, each before anything in front of it.
    const fronts: { z: number; draw: () => void }[] = [];
    for (const f of this.level.furniture) {
      if (f.front !== undefined && (f.frontZ ?? -1) >= 0) fronts.push({ z: f.frontZ!, draw: () => drawFurnitureFront(ctx, this.assets, f) });
      for (const l of f.layers ?? []) if (!l.under) fronts.push({ z: l.z, draw: () => drawLayer(ctx, this.assets, f, l) });
    }
    fronts.sort((a, b) => a.z - b.z);
    const frontsUpTo = (z: number) => {
      while (fronts.length && fronts[0]!.z < z) {
        ctx.save();
        ctx.translate(-this.cam, -this.camV);
        fronts.shift()!.draw();
        ctx.restore();
      }
    };
    all.forEach((it, rank) => {
      frontsUpTo(it.z);
      if (it.hidden || this.hidden.has(`p${it.id}`)) return;
      const base = this.itemPoint(it);
      const reach = this.layout.radiusPx(it.r) * 1.6;
      // Only what's on screen is drawn: a big room has hundreds of things off it.
      if (base.x + reach < 0 || base.x - reach > VIEW_W || base.y + reach < 0 || base.y - reach * 1.5 > FRAME_H) return;
      const x = base.x + this.wiggleOffset(it.id);
      const sprite = this.assets.get(it.look ?? it.kind);
      const intro = this.introFor(rank, all.length);
      const pressed = this.pressedId === it.id;
      const scale = this.itemScale(it) * (pressed ? 1.08 : 1);
      const r = this.layout.radiusPx(it.r);
      // Items drop into the pile one after another, bottom first, and bounce a little as they land.
      const c = { x: base.x, y: base.y - dropOffset(intro) - (pressed ? 3 : 0) };
      if (intro <= 0) return;
      ctx.globalAlpha = intro < 1 ? Math.min(1, intro * 3) : 1;
      this.drawContact(ctx, it, x, base.y, r);
      const free = pile.isFree(it.id);
      ctx.save();
      ctx.translate(x, c.y);
      if (it.squash) ctx.scale(1, it.squash);
      if (it.tilt) ctx.rotate(it.tilt * (intro < 1 ? intro : 1));
      if (it.flip) ctx.scale(-1, 1);
      if (peeking) {
        // See-through top layer: what covers something fades, and what's under it shows plainly.
        ctx.globalAlpha = free && pile.covering(it.id) ? 0.28 : 1;
        sprite.draw(ctx, 0, 0, scale);
        ctx.globalAlpha = 1;
      } else if (free) sprite.draw(ctx, 0, 0, scale);
      else sprite.drawShaded(ctx, 0, 0, scale);
      ctx.restore();
      if (it.dusty) {
        const dust = this.assets.get(sprite.w >= 48 ? 'ui_dust_l' : sprite.w >= 32 ? 'ui_dust_m' : 'ui_dust_s');
        dust.draw(ctx, x, c.y, (r * 2.1) / dust.w);
      }
      if (it.fragile) this.assets.get('ui_fragile_badge').draw(ctx, x + r * 0.7, c.y - r * 0.7, 1);
      // A bundle's badge stays on screen while the stack is; with the stack off the side, it's not drawn.
      if (it.count && x > 0 && x < VIEW_W) this.drawCount(ctx, it.count, Math.min(VIEW_W - 14, Math.max(14, x + r * 0.75)), c.y - r * 0.55);
      if (this.hintId === it.id || this.lifted === it.id) this.drawGlow(ctx, x, c.y, r);
      ctx.globalAlpha = 1;
    });
    frontsUpTo(Infinity);
  }

  /**
   * The shadow where an item meets what it rests on: dark and close on its surface, soft and small
   * on top of another item. This and drawing back to front are what make the room read in depth.
   */
  private drawContact(ctx: CanvasRenderingContext2D, it: Item, x: number, y: number, r: number): void {
    if (it.ground === undefined) return this.drawShadow(ctx, x, y, r);
    const info = this.assets.info(it.kind);
    const tipped = Math.abs(it.tilt ?? 0) > 0.8;
    const half = tipped ? r * TIPPED_HALF : info?.bbox && info.footprintRadius ? (r * (info.bbox[3] - info.bbox[1])) / 2 / info.footprintRadius : r * 0.75;
    const bottom = y + half;
    const ground = this.itemPoint({ x: it.x, y: it.ground }).y;
    const standing = Math.abs(bottom - ground) < 5;
    const at = standing ? ground : bottom;
    ctx.fillStyle = standing ? 'rgba(42, 29, 44, 0.22)' : 'rgba(42, 29, 44, 0.12)';
    ctx.beginPath();
    ctx.ellipse(x + 1.5, at - 1, r * (standing ? 0.82 : 0.6), r * (standing ? 0.2 : 0.14), 0, 0, Math.PI * 2);
    ctx.fill();
  }

  /** A bundle's badge: how many it holds, so a stack reads as several at once. */
  private drawCount(ctx: CanvasRenderingContext2D, n: number, x: number, y: number): void {
    ctx.fillStyle = 'rgba(42, 29, 44, 0.78)';
    ctx.beginPath();
    ctx.roundRect(x - 11, y - 7, 22, 14, 7);
    ctx.fill();
    ctx.fillStyle = '#fffdf7';
    ctx.font = '800 10px ui-rounded, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`×${n}`, x, y + 0.5);
  }

  private drawShadow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    ctx.fillStyle = 'rgba(42, 29, 44, 0.12)';
    ctx.beginPath();
    ctx.ellipse(x + 2, y + r * 0.55, r * 0.75, r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawGlow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    const pulse = 0.5 + 0.5 * Math.sin(this.now * 6);
    ctx.strokeStyle = `rgba(255, 236, 140, ${0.55 + 0.45 * pulse})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, r * (0.9 + 0.1 * pulse), 0, Math.PI * 2);
    ctx.stroke();
  }

  private wiggleOffset(id: number): number {
    const t0 = this.wiggles.get(id);
    if (t0 === undefined) return 0;
    const t = this.now - t0;
    if (t > 0.4) {
      this.wiggles.delete(id);
      return 0;
    }
    return Math.sin(t * 40) * 3 * (1 - t / 0.4);
  }

  private drawBaskets(ctx: CanvasRenderingContext2D): void {
    const L = this.layout;
    for (const b of this.shownBaskets()) {
      const x = this.glide.get(`b${b.id}`, this.basketTargetX(b.id), this.dt);
      const closingAt = this.departing.get(b.id);
      const closing = closingAt !== undefined && this.now >= closingAt;
      const leave = closing ? Math.max(0, this.now - closingAt! - CLOSE_HOLD) / CLOSE_LEAVE : 0;
      ctx.globalAlpha = 1 - leave;
      const bobAge = this.now - (this.bobs.get(b.id) ?? -9);
      const bob = bobAge < 0.22 && !this.calm ? Math.sin((bobAge / 0.22) * Math.PI) * 3 : 0;
      const slide = this.calm || this.introAt === null ? 1 : Math.min(1, (this.now - this.introAt) / 0.3);
      const y = L.basketBaseY - leave * 30 + bob - (1 - easeBack(slide)) * 40;
      if (!closing && this.choices.has(b.id)) this.drawChoice(ctx, x, y);
      if (b.box) {
        // A box sits on the same line as a basket: its art's bottom is 25 px below its anchor.
        const box = this.assets.get(closing ? 'ui_box_sealed' : 'ui_box_open');
        box.draw(ctx, x, y - (box.h - box.anchor[1]) * L.basketScale, L.basketScale);
      } else this.assets.get(closing ? 'ui_basket_closed' : 'ui_basket').draw(ctx, x, y, L.basketScale);
      if (!closing) {
        b.wants.forEach((kind, s) => {
          const o = L.slotOffset(s);
          const filled = b.filled[s] && !this.hidden.has(`b${b.id}:${s}`);
          const sprite = this.assets.get(this.slotKind(b, s));
          if (!filled) {
            ctx.globalAlpha = 0.75;
            ctx.fillStyle = '#fffaec';
            ctx.beginPath();
            ctx.arc(x + o.x, y + o.y, L.slotIconSize / 2 + 1, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = filled ? 1 : 0.6;
          // The second half of a mirrored pair faces the other way.
          const mirror = s > 0 && b.wants[s - 1] === kind && this.pairs.get(kind) === true;
          if (mirror) {
            ctx.save();
            ctx.translate(2 * (x + o.x), 0);
            ctx.scale(-1, 1);
          }
          const popAge = this.now - (this.pops.get(`b${b.id}:${s}`) ?? -9);
          const pop = popAge < 0.25 && !this.calm ? 1 + 0.45 * Math.sin((popAge / 0.25) * Math.PI) : 1;
          sprite.draw(ctx, x + o.x, y + o.y, sprite.fit(L.slotIconSize) * pop);
          if (mirror) ctx.restore();
          if (filled) this.drawCheck(ctx, x + o.x + 9, y + o.y + 9);
          else if (kind.startsWith(CATEGORY)) this.drawAny(ctx, x + o.x, y + o.y - L.slotIconSize / 2 - 2);
        });
        ctx.globalAlpha = 1;
        // A pair: one badge between its two slots, half-filled once one half is in.
        for (let s = 0; s + 1 < b.wants.length; s++) {
          const kind = b.wants[s]!;
          if (b.wants[s + 1] !== kind || !this.pairs.has(kind)) continue;
          const a = L.slotOffset(s);
          const c = L.slotOffset(s + 1);
          const half = b.filled[s] !== b.filled[s + 1];
          this.assets.get(half ? 'ui_pair_half' : 'ui_pair_badge').draw(ctx, x + (a.x + c.x) / 2, y + Math.min(a.y, c.y) - L.slotIconSize / 2, 1);
          s++;
        }
        if (b.box) this.assets.get('ui_box_badge').draw(ctx, x + 30, y - 6, 1);
      }
      ctx.globalAlpha = 1;
    }
  }

  /**
   * The kind a slot shows. A category slot shows what went in once filled; until then it
   * cycles through the kinds that fit, so "something to read" reads as books and magazines.
   */
  private slotKind(b: Basket, s: number): string {
    const want = b.wants[s]!;
    if (!want.startsWith(CATEGORY)) return want;
    if (b.filled[s] && b.got[s]) return b.got[s]!;
    const cat = want.slice(CATEGORY.length);
    const kinds = Object.keys(b.categories).filter((k) => b.categories[k] === cat).sort();
    return kinds[Math.floor(this.now / 0.9 + s) % kinds.length] ?? want;
  }

  /** A small "any" tag over a category slot. */
  private drawAny(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.fillStyle = '#8b4fb8';
    ctx.beginPath();
    ctx.roundRect(x - 13, y - 6, 26, 12, 6);
    ctx.fill();
    ctx.fillStyle = '#fffdf7';
    ctx.font = '700 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('any', x, y + 0.5);
  }

  /** The cards beside a lifted item: each basket's slots, the one this item would fill ringed. */
  /** In a wide room, a soft tab at each side with more mess out of sight there: an arrow and how many. */
  private drawEdges(ctx: CanvasRenderingContext2D): void {
    // While peeking in a room for searching, the tabs count only what the baskets on show want: help for a hard find.
    const finding = this.level.search && this.now < this.peekUntil;
    const off = this.offscreen(finding);
    const tab = finding ? 'rgba(196, 122, 24, 0.92)' : 'rgba(42, 29, 44, 0.62)';
    // A tab at the bottom of the band, or the top, with how much is out of reach that way.
    for (const side of ['down', 'up'] as const) {
      const n = side === 'down' ? off.down : off.up;
      if (n <= 0) continue;
      const cy = side === 'down' ? BAND_BOTTOM - EDGE_W / 2 : BAND_TOP + EDGE_W / 2;
      ctx.fillStyle = tab;
      ctx.beginPath();
      ctx.roundRect(VIEW_W / 2 - EDGE_H / 2, cy - EDGE_W / 2, EDGE_H, EDGE_W, 10);
      ctx.fill();
      ctx.strokeStyle = '#fffdf7';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const dy = side === 'down' ? 3 : -3;
      ctx.moveTo(VIEW_W / 2 - 15, cy - dy);
      ctx.lineTo(VIEW_W / 2 - 9, cy + dy);
      ctx.lineTo(VIEW_W / 2 - 3, cy - dy);
      ctx.stroke();
      ctx.fillStyle = '#fffdf7';
      ctx.font = '800 12px ui-rounded, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(n), VIEW_W / 2 + 9, cy + 0.5);
    }
    if (this.maxCam <= 0) return;
    for (const side of ['left', 'right'] as const) {
      const n = side === 'left' ? off.left : off.right;
      if (n <= 0) continue;
      const x = side === 'left' ? 0 : VIEW_W - EDGE_W;
      ctx.fillStyle = tab;
      ctx.beginPath();
      if (side === 'left') ctx.roundRect(x - 8, EDGE_Y - EDGE_H / 2, EDGE_W + 8, EDGE_H, 10);
      else ctx.roundRect(x, EDGE_Y - EDGE_H / 2, EDGE_W + 8, EDGE_H, 10);
      ctx.fill();
      const cx = x + EDGE_W / 2 + (side === 'left' ? -2 : 2);
      ctx.strokeStyle = '#fffdf7';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const dx = side === 'left' ? 4 : -4;
      ctx.moveTo(cx + dx, EDGE_Y - 15);
      ctx.lineTo(cx - dx, EDGE_Y - 9);
      ctx.lineTo(cx + dx, EDGE_Y - 3);
      ctx.stroke();
      ctx.fillStyle = '#fffdf7';
      // A big room's counts run to three figures: smaller, and kept on screen.
      ctx.font = `800 ${n >= 100 ? 10 : 12}px ui-rounded, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const half = ctx.measureText(String(n)).width / 2;
      ctx.fillText(String(n), Math.min(VIEW_W - 4 - half, Math.max(4 + half, cx)), EDGE_Y + 10);
    }
  }

  private drawPicker(ctx: CanvasRenderingContext2D): void {
    const spots = this.pickerSpots();
    if (spots.length === 0) return;
    const item = this.level.pile.get(this.lifted!);
    const kind = item?.kind ?? this.level.tray.contents().find((e) => e.itemId === this.lifted)?.kind ?? '';
    const at = item ? this.itemPoint(item) : this.trayPoint(this.lifted!);
    const pop = this.calm ? 1 : easeBack(Math.min(1, (this.now - this.liftedAt) / 0.18));
    const below = spots[0]!.y > at.y;
    for (const sp of spots) {
      const b = this.rowBaskets().find((x) => x.id === sp.basket);
      if (!b) continue;
      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.scale(pop, pop);
      ctx.fillStyle = 'rgba(60, 40, 20, 0.22)';
      ctx.beginPath();
      ctx.roundRect(-sp.w / 2 + 2, -sp.h / 2 + 4, sp.w, sp.h, 14);
      ctx.fill();
      ctx.fillStyle = '#fffaec';
      ctx.strokeStyle = '#e0a526';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-sp.w / 2, -sp.h / 2, sp.w, sp.h, 14);
      ctx.fill();
      ctx.stroke();
      const take = b.slotFor(kind);
      const n = b.wants.length;
      b.wants.forEach((_, s) => {
        const x = (s - (n - 1) / 2) * 28;
        if (s === take) {
          ctx.fillStyle = 'rgba(255, 220, 110, 0.9)';
          ctx.beginPath();
          ctx.arc(x, 0, 14, 0, Math.PI * 2);
          ctx.fill();
        }
        const filled = b.filled[s];
        ctx.globalAlpha = filled || s === take ? 1 : 0.55;
        const sprite = this.assets.get(this.slotKind(b, s));
        sprite.draw(ctx, x, 0, sprite.fit(24));
        ctx.globalAlpha = 1;
        if (filled) this.drawCheck(ctx, x + 8, 8);
      });
      ctx.restore();
    }
    // A small point toward the item from the card nearest it.
    const near = spots.reduce((a, s) => (Math.abs(s.x - at.x) < Math.abs(a.x - at.x) ? s : a));
    const px = Math.min(near.x + near.w / 2 - 16, Math.max(near.x - near.w / 2 + 16, at.x));
    const edge = below ? near.y - near.h / 2 : near.y + near.h / 2;
    const dir = below ? -1 : 1;
    ctx.fillStyle = '#e0a526';
    ctx.beginPath();
    ctx.moveTo(px - 7, edge);
    ctx.lineTo(px + 7, edge);
    ctx.lineTo(px, edge + dir * 8);
    ctx.fill();
  }

  private drawChoice(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const pulse = 0.55 + 0.25 * Math.sin(this.now * 6);
    ctx.fillStyle = `rgba(255, 236, 140, ${pulse})`;
    ctx.strokeStyle = '#e0a526';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - 48, y - 88, 96, 122, 14);
    ctx.fill();
    ctx.stroke();
  }

  private drawCheck(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.fillStyle = '#3c8545';
    ctx.strokeStyle = '#fffdf7';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - 2.5, y);
    ctx.lineTo(x - 0.5, y + 2);
    ctx.lineTo(x + 2.5, y - 2);
    ctx.stroke();
  }

  private drawTray(ctx: CanvasRenderingContext2D): void {
    const L = this.layout;
    const slot = this.assets.get('ui_tray_slot');
    const cap = this.level.tray.capacity;
    for (let i = 0; i < cap; i++) slot.draw(ctx, L.trayX(i, cap), L.trayY, L.traySlotScale);
    const full = this.level.tray.isFull;
    for (const e of this.level.tray.contents()) {
      const x = this.glide.get(`t${e.itemId}`, this.trayTargetX(e.itemId), this.dt);
      if (this.hidden.has(`t${e.itemId}`)) continue;
      const s = this.assets.get(e.kind);
      s.draw(ctx, x, L.trayY, s.fit(L.trayItemSize));
      if (this.lifted === e.itemId) this.drawGlow(ctx, x, L.trayY, L.trayItemSize / 2);
    }
    if (this.now < this.trayBlockedUntil) {
      const blocked = this.assets.get('ui_tray_blocked');
      const i = Math.min(this.level.tray.size, cap - 1);
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(this.now * 12);
      blocked.draw(ctx, L.trayX(i, cap), L.trayY, L.traySlotScale);
      ctx.globalAlpha = 1;
    }
    if (full) {
      ctx.strokeStyle = `rgba(178, 51, 60, ${0.5 + 0.3 * Math.sin(this.now * 5)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(L.trayX(0, cap) - 32, L.trayY - 32, L.trayGap * (cap - 1) + 64, 64, 10);
      ctx.stroke();
    }
  }
}
