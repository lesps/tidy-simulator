import { type FurnitureData, type FurnitureLayer, Level } from '../core/Level';
import type { Item } from '../core/Item';

/** Half a fingertip, in view pixels: about 22 points on an iPhone, so every item can be tapped as if 44 points across. */
const FINGER = 20;
import { Basket, CATEGORY } from '../core/Basket';
import { AssetLoader, type Sprite } from './AssetLoader';
import { Animator, Flight, Glide } from './Animator';
import { BoardLayout, FRAME_H, Insets, Point, ROOM_WINDOW, SHELF_H, SHELF_Y, TRAY_H, TRAY_TOP, TRAY_X, VIEW_W, WantSpot } from './Layout';
import { easeBack, Motion } from './Motion';
import { disc, FONT, INK, LEAF, line, paper, shade, WHITE, shelfAt, shelfPlank, shelfWall, trayBoard, wallOf } from './Paint';
import { furnitureOver } from '../core/Occlusion';
import { kitchenCategorySign } from '../data/categories';
import { BASKET_FACE, faceCastOf, Faces } from './Faces';
import { CATALOG } from '../data/catalog';
import { shownShare } from '../core/Occlusion';
import { categoryName } from '../data/catalog';
import { Cat, isCatPost } from './Cat';
import { drawFurniture, drawFurnitureFront, drawLayer } from './Furniture';
import { Zoom } from './Zoom';
import { CoverSign } from './CoverSign';
import { LIFT, Lift } from './Lift';
import { FAR_GLOW, FAR_VIEW, FLAT_SHADOW, HELD, LEFT_BEHIND, HINT_EDGE, ON_IT, widen } from './Glow';
import { ZoomTiles } from './ZoomTiles';

const CLOSE_HOLD = 0.45;
const CLOSE_LEAVE = 0.3;
/** A sorting basket's sign: its middle's height, its height, and its narrowest and widest. */
const SIGN_Y = 23;
const SIGN_H = 27;
const SIGN_MIN = 58;
const SIGN_MAX = 84;
/** How long a filled sorting basket's sign takes to drop in, and its number's hop as a thing lands. */
const SIGN_DROP = 0.22;
export const SIGN_SHAKE = 0.55;
/** A sign's sideways wobble `a` seconds into a shake, in px: three swings that die away. */
export const signShakeAt = (a: number): number => (a <= 0 || a >= SIGN_SHAKE ? 0 : Math.sin((a / SIGN_SHAKE) * Math.PI * 6) * 4 * (1 - a / SIGN_SHAKE));
/** The least of itself a thing shows past what's drawn over it for its face to be drawn. */
const FACE_SHOWN = 0.4;
const COUNT_HOP = 0.22;
/** Drawers and the chest are drawn a little larger than their art. */
const CONTAINER_SCALE = 1.15;
/** The level's opening: how long one item takes to drop in, and how long the whole pile takes. */
const INTRO_DROP = 0.32;
const INTRO_SPREAD = 0.55;
const PUFF_LIFE = 0.35;
/** Where a thing stands, from the point it's drawn at, for the picture it had. */
interface Foot {
  sprite: Sprite;
  dx: number;
  dy: number;
  half: number;
  /** It lies rather than stands, so its shadow is its own shape. */
  flat: boolean;
}
/** How much of a picture's height, from the bottom, is its foot, and how low for its width a thing lies flat. */
const FOOT = 0.14;
const FLAT = 0.62;
/** How long a thing's glow and colour take to come in once nothing lies on it. */
const COME_FREE = 0.18;
/** How high the things on a covered one hop when it's tapped, and how far they lean. */
const HOP = 6;
const HOP_LEAN = 0.07;
/** How many things' pictures are made ahead in one frame. */
const BAKES_A_FRAME = 2;
/** How far the hinted thing swells. */
const HINT_SWELL = 0.1;
/** How much larger a thing is under the finger. */
const PRESSED = 1.08;
/** A choice card beside a lifted item: wide enough for a basket's three slots, tall enough for a thumb. */
const PICKER_W = 96;
const PICKER_H = 48;
const PICKER_GAP = 8;
/** The round arrows at the room's edges that point to wanted things out of sight: how big, and how far in from the edge. */
const EDGE_R = 15;
const EDGE_IN = 24;
const NO_BLEED: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
/** Spills that end a stop. */
const SPILLS = 3;
/** The band of the screen the player can reach things in: under the baskets, above the tray. */
const BAND_TOP = ROOM_WINDOW.top;
/** A thing drawn smaller than this (points across, zoomed out) shows no face: too small to read. */
export const FACE_LEAST = 24;
const BAND_BOTTOM = ROOM_WINDOW.bottom;
const EDGE_Y = (BAND_TOP + BAND_BOTTOM) / 2;
/** A fling slows by this much a second. */
const FLING_DRAG = 5;
/** A keepsake on the shelf's edge: how large, and how long it pops for when it's lit. */
const KEEPSAKE = 15;
const KEEPSAKE_POP = 0.45;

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
  | { type: 'container'; id: string; at: Point }
  /** A sorting basket (one category), held to see what fits. */
  | { type: 'basket'; basket: number; at: Point };

/** A way out of the view. */
export type Side = 'left' | 'right' | 'up' | 'down';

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
  /** Where the finger is. */
  at: Point;
  size: number;
  /** How far above the finger the thing rides, so the finger never hides it. */
  lift?: number;
  /** A pile thing, drawn by `lift` (over its left-behind shadow), not here. */
  lifted?: boolean;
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
  /** The baskets that stood on the shelf at the last frame. */
  private stood = new Set<number>();
  private readonly wiggles = new Map<number, number>();
  /** What a touch on a covered thing shows. */
  readonly sign = new CoverSign();
  /** The thing that's picked up. */
  readonly lift = new Lift();
  /** A floating thing carries an arrow (a tick would say "right" to a look-alike), and a lifted one a white edge. */
  private readonly badge: 'arrow' | 'tick' = 'arrow';
  private readonly rim = true;
  /** Movement set to None: the sign shows its edges and nothing moves. */
  still = false;
  /** Which things were covered at the last frame, and when each of those came free. */
  private readonly wasCovered = new Set<number>();
  private readonly freed = new Map<number, number>();
  private readonly feet = new Map<number, Foot>();
  hintId: number | null = null;
  /** Item picked up by a tap, waiting for the player to choose a basket. */
  lifted: number | null = null;
  /** When the item was lifted, for the choice cards' pop. */
  liftedAt = 0;
  /** Baskets that would take the lifted or dragged item. */
  choices = new Set<number>();
  /** Living faces, while they're switched on: drawn only, never seen by the rules. */
  faces: Faces | null = null;
  /** The cat, in a room with a Cat corner. */
  private cat: Cat | null = null;
  /** Whether a thing shows enough past what's drawn over it to draw its face, until the pile changes. */
  private faceShown = new Map<number, boolean>();
  private faceShownFor = -1;
  drag: Drag | null = null;
  /** What a carried thing would go to if let go now, lit while it's over it. */
  dropTarget: number | 'tray' | null = null;
  /** The room's pinch zoom: the room, its furniture and its things draw through it; the shelf and tray don't. */
  readonly zoom = new Zoom({ left: 0, top: BAND_TOP, right: VIEW_W, bottom: BAND_BOTTOM }, () => this.roomPicture());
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
  /** How far the screen runs on past the frame, for the wall behind the baskets. */
  bleed: Insets = NO_BLEED;
  /** The room's light wall colour. */
  wall = wallOf('kitchen');
  /** Point the way to wanted things out of sight, when none is on screen (after a while with no move). */
  guide = false;
  /** Leaves the small counts off stacks, while something else has the player's attention. */
  quiet = false;
  private readonly calm = Motion.reduced;
  private now = 0;
  private readonly shakes = new Map<number, number>();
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
    this.zoom.reset();
    this.animator.clear();
    this.hidden.clear();
    this.departing.clear();
    this.stood.clear();
    this.wiggles.clear();
    this.sign.clear();
    this.wasCovered.clear();
    this.freed.clear();
    this.feet.clear();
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

  private get peeking(): boolean {
    return this.now < this.peekUntil;
  }

  /**
   * The arrows showing now, with how many wanted things lie each way. Finding things is the game, so
   * they're only there while peeking, or as a guide when no wanted thing is on screen.
   */
  edges(): { side: Side; x: number; y: number; n: number }[] {
    if (!this.peeking && !this.guide) return [];
    if (!this.peeking && this.wantedOnScreen()) return [];
    const off = this.offscreen(true);
    const at: Record<Side, Point> = {
      left: { x: EDGE_IN, y: EDGE_Y },
      right: { x: VIEW_W - EDGE_IN, y: EDGE_Y },
      up: { x: VIEW_W / 2, y: BAND_TOP + EDGE_IN },
      down: { x: VIEW_W / 2, y: BAND_BOTTOM - EDGE_IN - 4 },
    };
    const all = (['left', 'right', 'up', 'down'] as const).filter((side) => off[side] > 0).map((side) => ({ side, ...at[side], n: off[side] }));
    // As a guide, one arrow: the way with the most.
    return this.peeking ? all : all.sort((a, b) => b.n - a.n).slice(0, 1);
  }

  private wantedOnScreen(): boolean {
    return this.level.usefulNow().some((it) => {
      const c = this.itemPoint(it);
      return c.x > 0 && c.x < VIEW_W && c.y > BAND_TOP && c.y < BAND_BOTTOM;
    });
  }

  /** The arrow under a point, if one is showing there. */
  edgeAt(p: Point): Side | null {
    return this.edges().find((e) => Math.hypot(p.x - e.x, p.y - e.y) <= EDGE_R + 9)?.side ?? null;
  }

  /** A tap on a side arrow: about two thirds of a screen that way. */
  stepView(side: Side): void {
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

  /** Lets go of a choice: a floating thing goes back down to its spot, unless `keepLift`. */
  clearChoice(keepLift = false): void {
    this.lifted = null;
    this.choices.clear();
    this.drag = null;
    if (!keepLift && this.lift.id !== null && !this.lift.held) this.lift.drop(this.now);
  }

  /** How far the shelf and the tray have slid out of sight, 0 to 1, leaving the room to itself. */
  away = 0;

  /** Skips the settling in: the room is there whole from its first frame. */
  settle(): void {
    this.introAt = -1e9;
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
    this.stood = new Set(this.rowBaskets().map((b) => b.id));
    this.zoom.least = this.wholeRoomZoom();
    this.zoom.clamp();
    if (this.faces) {
      this.faces.watch(this.drag ? this.drag.at : null);
      this.faces.tick(now);
      this.cat?.tick(now);
    }
  }

  /** Where a thing's face goes: the art's anchor for the picture drawn (or the kind's), otherwise the UX side's table. */
  private castOf(kind: string, look = kind): readonly number[] | undefined {
    return faceCastOf(kind, (id) => this.assets.info(id), look, CATALOG.has(kind) ? CATALOG.get(kind).imitates : undefined);
  }

  /** A face is drawn only on a thing that shows at least 40% of itself; worked out again as the pile changes. */
  private showsFace(it: Item): boolean {
    const pile = this.level.pile;
    if (this.faceShownFor !== pile.size) {
      this.faceShown.clear();
      this.faceShownFor = pile.size;
    }
    let on = this.faceShown.get(it.id);
    if (on === undefined) {
      on = shownShare(it, pile.items(), this.level.furniture) >= FACE_SHOWN;
      this.faceShown.set(it.id, on);
    }
    return on;
  }

  // ---- positions ----

  itemSize(item: { kind: string; r: number }): number {
    return this.layout.radiusPx(item.r) * 2;
  }

  /** A thing's radius is measured on the picture it's drawn as (its `look`, where it has one), so it's sized by that picture's footprint. */
  itemScale(item: { kind: string; r: number; look?: string }): number {
    const sprite = this.assets.get(item.look ?? item.kind);
    return this.layout.radiusPx(item.r) / sprite.footprint;
  }

  /**
   * Baskets that hold a place in the row: the ones the rules have open (a sorting basket waits off the shelf
   * while its category is on it), plus any still showing their closed lid. While a closed one keeps its
   * place, the basket that comes next waits for it, not one already standing there.
   */
  private rowBaskets(): Basket[] {
    const q = this.level.queue;
    const open = q.visible();
    const closing = q.baskets.filter((b) => {
      const at = this.departing.get(b.id);
      return at !== undefined && this.now < at + CLOSE_HOLD && !open.includes(b);
    });
    let over = open.length + closing.length - q.window;
    const kept = [...open];
    for (let i = kept.length - 1; i >= 0 && over > 0; i--) if (!this.stood.has(kept[i]!.id)) (kept.splice(i, 1), over--);
    return [...closing, ...kept].sort((a, b) => a.id - b.id).slice(0, q.window);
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

  /** Whether a slot's thing is in the basket and has landed there. */
  private landed(b: Basket, slot: number): boolean {
    return !!b.filled[slot] && !this.hidden.has(`b${b.id}:${slot}`);
  }

  /**
   * Where a slot's icon belongs over its basket: things still wanted float above it, spread evenly and
   * bigger the fewer there are; things that have landed peek out of the basket.
   */
  private wantTarget(b: Basket, slot: number): WantSpot {
    if (this.signed(b) !== undefined) return this.sortingSpot(b, slot);
    const inside = b.wants.map((_, i) => i).filter((i) => this.landed(b, i));
    const wanted = b.wants.map((_, i) => i).filter((i) => !this.landed(b, i));
    const at = inside.indexOf(slot);
    return at >= 0 ? this.layout.insideSpot(at, inside.length) : this.layout.wantSpot(Math.max(0, wanted.indexOf(slot)), wanted.length, inside.length);
  }

  /**
   * Where a thing put in a sorting basket peeks over its rim: three across, then a second row behind,
   * the last six only. A thing still to come is aimed at where it will land.
   */
  private sortingSpot(b: Basket, slot: number): WantSpot {
    const inside = b.wants.map((_, i) => i).filter((i) => this.landed(b, i));
    let at = inside.indexOf(slot);
    let n = inside.length;
    if (at < 0) [at, n] = [n, n + 1];
    const k = this.layout.basketK;
    const first = Math.max(0, n - 6);
    if (at < first) return { x: 0, y: -26 * k, size: 0 };
    const j = at - first;
    const back = j >= 3;
    return { x: ((j % 3) - 1) * 19 * k + (back ? 9 * k : 0), y: (back ? -40 : -33) * k, size: 25 * k };
  }

  /** The category on a basket's sign. A basket of one of the older rooms' own groups has none: it shows pictures. */
  private signed(b: Basket): string | undefined {
    return b.category !== undefined && kitchenCategorySign(b.category) !== undefined ? b.category : undefined;
  }

  /** The word on a sorting basket's sign. */
  signOf(cat: string): string {
    return kitchenCategorySign(cat) ?? categoryName(cat);
  }

  /** A slot's icon as drawn now, on its way to where it belongs. */
  wantSpot(b: Basket, slot: number): WantSpot {
    const t = this.wantTarget(b, slot);
    const k = `w${b.id}:${slot}`;
    return { x: this.glide.peek(`${k}x`, t.x), y: this.glide.peek(`${k}y`, t.y), size: this.glide.peek(`${k}s`, t.size) };
  }

  slotPoint(basketId: number, slot: number): Point {
    const b = this.level.queue.baskets[basketId];
    const o = b ? this.wantSpot(b, slot) : { x: 0, y: 0 };
    return { x: this.basketX(basketId) + o.x, y: this.layout.basketBaseY + o.y };
  }

  /** How big a slot's icon is drawn. */
  slotSize(basketId: number, slot: number): number {
    const b = this.level.queue.baskets[basketId];
    return b ? this.wantSpot(b, slot).size : 27;
  }

  /** Every open basket on the shelf with its wanted icons, as drawn: for checking they stay clear of the room. */
  shelfIcons(): { basket: number; slot: number; x: number; y: number; size: number }[] {
    return this.rowBaskets().flatMap((b) => b.wants.map((_, slot) => ({ basket: b.id, slot, ...this.slotPoint(b.id, slot), size: this.slotSize(b.id, slot) })));
  }

  /** How tidy the room is, 0 to 1, by baskets filled. */
  get progress(): number {
    const all = this.level.queue.baskets.length;
    return all ? this.level.queue.baskets.filter((b) => b.isFull).length / all : 0;
  }

  private trayTargetX(itemId: number): number {
    const i = this.level.tray.contents().findIndex((e) => e.itemId === itemId);
    return this.layout.trayX(i < 0 ? 0 : i, this.level.tray.capacity);
  }

  trayPoint(itemId: number): Point {
    return { x: this.glide.peek(`t${itemId}`, this.trayTargetX(itemId)), y: this.layout.trayY };
  }

  /** The room's picture in today's view: as far as a zoomed view can go before anything past the room shows. */
  roomPicture(): { left: number; top: number; right: number; bottom: number } {
    const a = this.playArea();
    const own = this.level.backdrop;
    if (!own) return a;
    // The picture, and never less than where things can be (its floor carries on below as drawn).
    const art = this.assets.get(own.sprite);
    const k = own.scale ?? 1;
    const left = own.x - this.cam;
    const top = own.y - this.camV;
    return { left: Math.min(a.left, left), top: Math.min(a.top, top), right: Math.max(a.right, left + art.w * k), bottom: Math.max(a.bottom, top + art.h * k) };
  }

  /** Where things can be, in today's view: the room's width, and from the shelf down past the tray as far as it runs. */
  playArea(): { left: number; top: number; right: number; bottom: number } {
    return { left: -this.cam, top: BAND_TOP - this.camV, right: Math.max(VIEW_W, this.level.width) - this.cam, bottom: BAND_BOTTOM + this.level.below - this.camV };
  }

  /** The scale at which all of the room where things can be fits between the shelf and the tray. */
  wholeRoomZoom(): number {
    const a = this.playArea();
    return Math.min(1, VIEW_W / (a.right - a.left), (BAND_BOTTOM - BAND_TOP) / (a.bottom - a.top));
  }

  /** The whole room at once, between the shelf and the tray. */
  showWholeRoom(): void {
    this.zoom.least = this.wholeRoomZoom();
    this.zoom.centre(this.zoom.least, this.playArea());
  }

  /** Back to today's view, keeping what's under `at` (the middle unless given) where it is. */
  resetZoom(at?: Point): void {
    const d = this.zoom.reset(at);
    this.camX = this.cam + d.x;
    this.camY = this.camV + d.y;
  }

  /** Where a pile item is in today's view of the room: its place in the room, less how far the view has moved. */
  roomPoint(item: { x: number; y: number }): Point {
    const p = this.layout.pileToScreen(item.x, item.y);
    return { x: p.x - this.cam, y: p.y - this.camV };
  }

  /** Where a pile item is on screen, zoomed in or not. */
  itemPoint(item: { x: number; y: number }): Point {
    return this.zoom.toScreen(this.roomPoint(item));
  }

  /** A basket's number changed by itself (a place moved to keep the room finishable): it hops. */
  hopCount(basketId: number): void {
    this.pops.set(`b${basketId}:count`, this.now);
  }

  /** Whether the room is still drifting on from a fling, faster than a finger would mean to stop. */
  gliding(): boolean {
    return Math.hypot(this.camSpeed, this.camSpeedY) > 40;
  }

  /** Where the floating thing is drawn, on screen, or null when nothing floats. */
  floatPoint(): Point | null {
    const item = this.lift.id === null || this.lift.held ? undefined : this.level.pile.get(this.lift.id);
    if (!item) return null;
    const p = this.itemPoint(item);
    return { x: p.x, y: p.y - this.lift.pose(item.id, this.now).up };
  }

  /** Whether a tap is on the floating thing: within 22 of where it's drawn or of its spot, or on its picture. */
  onFloat(p: Point): boolean {
    const at = this.floatPoint();
    const item = at ? this.level.pile.get(this.lift.id!) : undefined;
    if (!at || !item) return false;
    const home = this.itemPoint(item);
    const r = Math.max(22, (this.itemSize(item) * this.zoom.z * LIFT.size) / 2);
    return Math.hypot(p.x - at.x, p.y - at.y) <= r || Math.hypot(p.x - home.x, p.y - home.y) <= 22;
  }

  /** Whether the floating thing's spot is off screen (it lands then). */
  floatGone(): boolean {
    const item = this.lift.id === null || this.lift.held ? undefined : this.level.pile.get(this.lift.id);
    if (!item) return false;
    const p = this.itemPoint(item);
    return p.x < 0 || p.x > VIEW_W || p.y < ROOM_WINDOW.top || p.y > TRAY_TOP;
  }

  // ---- effects ----

  hide(key: string): void {
    this.hidden.add(key);
  }

  show(key: string): void {
    this.hidden.delete(key);
  }

  fly(kind: string, from: Point, fromSize: number, to: () => Point, toSize: number, delay: number, reveal: string, onLand?: (at: Point) => void, hop = 0): void {
    this.hide(reveal);
    this.animator.fly(new Flight(kind, from, to, fromSize, toSize, this.now + delay, 0.3 + hop, () => {
      this.hidden.delete(reveal);
      // Landing in a basket: the slot pops and the basket dips.
      const slot = /^b(\d+):\d+$/.exec(reveal);
      if (slot) {
        this.pops.set(reveal, this.now);
        this.bobs.set(Number(slot[1]), this.now);
      }
      onLand?.(to());
    }, hop));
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

  /** A lookalike went to the tray: the basket it passed for shakes its sign, "not mine". */
  shakeSign(id: number, delay = 0): void {
    this.shakes.set(id, this.now + delay);
  }

  /** The sign's sideways wobble now, in px: three quick swings that die away over `SIGN_SHAKE`. */
  signShake(id: number): number {
    return signShakeAt(this.now - (this.shakes.get(id) ?? -9));
  }

  closeBasket(id: number, delay: number): void {
    this.departing.set(id, this.now + delay);
  }

  wiggle(ids: number[]): void {
    for (const id of ids) this.wiggles.set(id, this.now);
  }

  // ---- hit testing ----

  targetOf(it: Item): BoardTarget {
    return { type: 'item', id: it.id, kind: it.kind };
  }

  targetAt(screen: Point): BoardTarget | null {
    // The room is tested in today's view of it, the baskets and tray on screen as they are.
    const p = this.zoom.toRoom(screen);
    const z = this.zoom.z;
    // Zoomed in, the room shows only between the shelf and the tray: anywhere else is the shelf's or tray's.
    if (this.zoom.on && (screen.y < BAND_TOP || screen.y > BAND_BOTTOM)) return this.shelfOrTrayAt(screen);
    const items = this.level.pile.items().filter((it) => !it.hidden && !this.hidden.has(`p${it.id}`));
    const pile = this.level.pile;
    const item = (it: Item): BoardTarget => ({ type: 'item', id: it.id, kind: it.kind });
    // A finger's reach from an item's middle: at least about 44 points across, however small the item.
    const reach = (it: Item) => Math.max(this.layout.radiusPx(it.r) * 0.6, FINGER / z);
    // Nearest uncovered item whose reach the tap is in: what a finger landing in a crowd most likely meant.
    const nearestFree = (): Item | null => {
      let best: Item | null = null;
      let bestD = Infinity;
      for (const it of items) {
        if (!pile.isFree(it.id)) continue;
        const c = this.roomPoint(it);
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
      const c = this.roomPoint(it);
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
      const c = this.roomPoint(it);
      if (Math.hypot(p.x - c.x, p.y - c.y) < this.layout.radiusPx(it.r) * 0.6) return item(it);
    }
    for (const c of this.level.containers.values()) {
      if (c.open) continue;
      const at = this.roomPoint(c);
      if (Math.abs(p.x - at.x) < 34 * CONTAINER_SCALE && Math.abs(p.y - at.y) < 26 * CONTAINER_SCALE) return { type: 'container', id: c.id, at: this.zoom.toScreen(at) };
    }
    return this.shelfOrTrayAt(screen);
  }

  /** A basket, a wanted thing's slot or a thing in the tray under a point on screen. */
  private shelfOrTrayAt(p: Point): BoardTarget | null {
    for (const b of this.rowBaskets()) {
      if (b.isFull) continue;
      if (this.signed(b) !== undefined) {
        const x = this.basketX(b.id);
        if (Math.abs(p.x - x) < this.layout.basketGap / 2 && p.y < this.layout.basketBaseY + 12) return { type: 'basket', basket: b.id, at: { x, y: this.layout.basketBaseY } };
        continue;
      }
      for (let s = 0; s < b.wants.length; s++) {
        const at = this.slotPoint(b.id, s);
        if (Math.hypot(p.x - at.x, p.y - at.y) < this.slotSize(b.id, s) * 0.65) return { type: 'slot', kind: b.wants[s]!, at };
      }
    }
    for (const e of this.level.tray.contents()) {
      const at = this.trayPoint(e.itemId);
      if (Math.abs(p.x - at.x) < this.layout.trayPitch(this.level.tray.capacity) / 2 && Math.abs(p.y - at.y) < 30) return { type: 'tray', id: e.itemId, kind: e.kind, at };
    }
    return null;
  }

  /** The open basket under a point, counting the icons above it and a margin around it. */
  basketAt(p: Point): number | null {
    const L = this.layout;
    if (p.y > L.basketBaseY + 28) return null;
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

  /** The open basket nearest across to x: anywhere over the shelf counts for one. */
  nearestBasket(x: number): number | null {
    let best: number | null = null;
    let bestDx = Infinity;
    for (const b of this.rowBaskets()) {
      if (b.isFull) continue;
      const dx = Math.abs(x - this.basketX(b.id));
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
    const y = above - PICKER_H / 2 >= BAND_TOP + 8 ? above : at.y + r + 14 + PICKER_H / 2;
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
    ctx.save();
    this.zoom.apply(ctx);
    ZoomTiles.on = this.zoom.on;
    this.drawPile(ctx);
    ZoomTiles.on = false;
    ctx.restore();
    if (this.away < 1) {
      ctx.save();
      ctx.translate(0, -this.away * (ROOM_WINDOW.top + this.bleed.top + 24));
      this.drawBaskets(ctx);
      if (typeof this.dropTarget === 'number') this.drawGlow(ctx, this.basketX(this.dropTarget), this.layout.basketBaseY - 18, this.layout.basketGap * 0.42);
      ctx.restore();
      ctx.save();
      ctx.translate(0, this.away * 190);
      this.drawTray(ctx);
      if (this.dropTarget === 'tray') this.drawTrayGlow(ctx);
      ctx.restore();
    }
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
    ctx.save();
    this.zoom.apply(ctx);
    this.lift.still = this.still || this.calm;
    for (const id of this.lift.up(this.now)) this.drawLifted(ctx, this.level.pile.get(id));
    ctx.restore();
    if (this.drag && !this.drag.lifted) {
      const d = this.drag;
      const s = this.assets.get(d.kind);
      const y = d.at.y - (d.lift ?? 0);
      this.drawShadow(ctx, d.at.x + 4, y + 10, d.size / 2);
      s.draw(ctx, d.at.x, y, s.fit(d.size * 1.1));
    }
  }

  /** What the screen shows, in today's view: more of the room when zoomed out, less when zoomed in. */
  shown(): { tl: Point; br: Point } {
    const b = this.bleed;
    return { tl: this.zoom.toRoom({ x: -b.left, y: -b.top }), br: this.zoom.toRoom({ x: VIEW_W + b.right, y: FRAME_H + b.bottom }) };
  }

  private drawPile(ctx: CanvasRenderingContext2D): void {
    const pile = this.level.pile;
    const peeking = this.now < this.peekUntil;
    const { tl, br } = this.shown();
    // Furniture first, under everything: the room the clutter was left in.
    ctx.save();
    ctx.translate(-this.cam, -this.camV);
    for (const f of this.level.furniture) {
      if (f.x >= this.cam + br.x || f.x + f.w <= this.cam + tl.x) continue;
      if (!f.layers) drawFurniture(ctx, this.assets, f);
      else for (const l of f.layers) if (l.under) drawLayer(ctx, this.assets, f, l);
    }
    ctx.restore();
    // Drawers and the chest sit under the pile, where the things in them lie.
    for (const c of this.level.containers.values()) {
      const at = this.roomPoint(c);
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
      for (const l of f.layers ?? []) if (!l.under) fronts.push({ z: l.z, draw: () => this.drawPiece(ctx, f, l) });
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
    // A bundle's count is drawn last, over furniture and things alike, so no table edge cuts it.
    const counts: (() => void)[] = [];
    all.forEach((it, rank) => {
      frontsUpTo(it.z);
      if (it.hidden || this.hidden.has(`p${it.id}`)) return;
      const base = this.roomPoint(it);
      const reach = this.layout.radiusPx(it.r) * 1.6;
      // Only what's on screen is drawn: a big room has hundreds of things off it.
      if (base.x + reach < tl.x || base.x - reach > br.x || base.y + reach < tl.y || base.y - reach * 1.5 > br.y) return;
      const moves = !this.calm && !this.still;
      const hop = moves ? this.sign.hop(it.id, this.now) : 0;
      const x = base.x + this.wiggleOffset(it.id) + (moves ? this.sign.shiver(it.id, this.now) : 0);
      const sprite = this.assets.get(it.look ?? it.kind);
      const intro = this.introFor(rank, all.length);
      const pressed = this.pressedId === it.id;
      const scale = this.itemScale(it) * (pressed ? PRESSED : 1);
      const r = this.layout.radiusPx(it.r);
      // Items drop into the pile one after another, bottom first, and bounce a little as they land.
      const c = { x: base.x, y: base.y - dropOffset(intro) - (pressed ? 3 : 0) };
      if (intro <= 0) return;
      if (this.lift.isUp(it.id, this.now)) return this.drawLeftBehind(ctx, it, this.lift.pose(it.id, this.now).k);
      const free = pile.isFree(it.id);
      if (free) c.y -= hop * HOP;
      ctx.globalAlpha = intro < 1 ? Math.min(1, intro * 3) : 1;
      this.drawContact(ctx, it, x, base.y);
      ctx.save();
      ctx.translate(x, c.y);
      if (it.squash) ctx.scale(1, it.squash);
      if (it.tilt) ctx.rotate(it.tilt * (intro < 1 ? intro : 1));
      if (free && hop) ctx.rotate(hop * HOP_LEAN);
      if (it.flip) ctx.scale(-1, 1);
      if (peeking) {
        // See-through top layer: what covers something fades, and what's under it shows plainly.
        ctx.globalAlpha = free && pile.covering(it.id) ? 0.28 : 1;
        sprite.draw(ctx, 0, 0, scale);
        ctx.globalAlpha = 1;
      } else this.drawThing(ctx, it.id, sprite, this.itemScale(it), this.lift.pose(it.id, this.now).size, free);
      const cast = this.faces ? this.castOf(it.kind, it.look ?? it.kind) : undefined;
      if (cast && this.itemSize(it) * this.zoom.z >= FACE_LEAST && this.faces!.has(it.id, it.kind, cast) && this.showsFace(it)) {
        const f = this.faces!.get(it.id, it.kind);
        this.faces!.sleep(f, !free);
        f.at = { x, y: c.y };
        this.faces!.on(ctx, f, sprite, scale, cast);
      }
      ctx.restore();
      if (it.dusty) {
        const dust = this.assets.get(sprite.w >= 48 ? 'ui_dust_l' : sprite.w >= 32 ? 'ui_dust_m' : 'ui_dust_s');
        dust.draw(ctx, x, c.y, (r * 2.1) / dust.w);
      }
      if (it.fragile) this.assets.get('ui_fragile_badge').draw(ctx, x + r * 0.7, c.y - r * 0.7, 1);
      // A bundle's badge stays on screen while the stack is; with the stack off the side, it's not drawn.
      if (it.count && !this.quiet && x > 0 && x < VIEW_W) {
        const [n, bx, by, alpha] = [it.count, Math.min(VIEW_W - 14, Math.max(14, x + r * 0.75)), c.y - r * 0.55, ctx.globalAlpha];
        counts.push(() => {
          ctx.globalAlpha = alpha;
          this.drawCount(ctx, n, bx, by);
          ctx.globalAlpha = 1;
        });
      }
      if (this.lifted === it.id) this.drawGlow(ctx, x, c.y, r);
      ctx.globalAlpha = 1;
    });
    frontsUpTo(Infinity);
    for (const draw of counts) draw();
    this.bakeAhead(all);
  }

  private drawPiece(ctx: CanvasRenderingContext2D, f: FurnitureData, l: FurnitureLayer): void {
    drawLayer(ctx, this.assets, f, l);
    if (this.faces && isCatPost(l)) (this.cat ??= new Cat(this.faces)).draw(ctx, f, { x: this.cam, y: this.camV });
  }

  /** A tap on the cat is a stroke. Says whether there was a cat there. */
  strokeCat(p: Point): boolean {
    if (!this.cat?.isAt(this.zoom.toRoom(p))) return false;
    this.cat.stroke(this.now);
    return true;
  }

  /** What a lifted thing leaves on its spot: its own shape as a shadow, which is where it goes back to. */
  private drawLeftBehind(ctx: CanvasRenderingContext2D, it: Item, k: number): void {
    const p = this.roomPoint(it);
    const pose = this.lift.pose(it.id, this.now);
    const s = 1 - 0.12 * Math.max(0, (pose.up - LIFT.up) / LIFT.bob) - 0.04 * k;
    ctx.save();
    ctx.translate(p.x + 1.5, p.y + 2.2);
    if (it.squash) ctx.scale(1, it.squash);
    if (it.tilt) ctx.rotate(it.tilt);
    if (it.flip) ctx.scale(-1, 1);
    this.assets.get(it.look ?? it.kind).drawEdge(ctx, this.itemScale(it), 'left', LEFT_BEHIND, s);
    ctx.restore();
  }

  /** The lifted thing, over the whole room: higher, a little larger, plain, with a thin white edge. */
  private drawLifted(ctx: CanvasRenderingContext2D, it: Item | undefined): void {
    if (!it) return;
    const z = this.zoom.z;
    const pose = this.lift.pose(it.id, this.now);
    const home = this.roomPoint(it);
    const held = this.lift.id === it.id ? this.lift.heldAt(this.now) : null;
    const at = held ? this.zoom.toRoom(held) : { x: home.x, y: home.y - pose.up / z };
    const sprite = this.assets.get(it.look ?? it.kind);
    const scale = this.itemScale(it);
    const wide = this.itemSize(it) * pose.size * z;
    const grown = pose.size * (wide < LIFT.least ? 1 + (LIFT.least / wide - 1) * pose.k : 1);
    if (pose.ring !== null) {
      const t = pose.ring;
      const e = 1 - (1 - t) ** 2;
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.95 * (1 - t)})`;
      ctx.lineWidth = (3.4 * (1 - t) + 0.6) / z;
      const f = this.footOf(it);
      ctx.beginPath();
      ctx.ellipse(home.x + f.dx, home.y + f.dy - 3, (14 + 30 * e) / z + f.half * 0.5, ((14 + 30 * e) / z + f.half * 0.5) * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.scale(1, (it.squash || 1) * pose.squash);
    ctx.rotate((it.tilt ?? 0) + pose.lean);
    if (it.flip) ctx.scale(-1, 1);
    if (this.rim) {
      ctx.globalAlpha = pose.k;
      sprite.drawEdge(ctx, scale, 'held', HELD, grown);
      ctx.globalAlpha = 1;
    }
    if (pose.k > 0) sprite.draw(ctx, 0, 0, scale * grown);
    else sprite.drawState(ctx, scale, 'free', grown);
    const cast = this.faces ? this.castOf(it.kind, it.look ?? it.kind) : undefined;
    if (cast && this.faces!.has(it.id, it.kind, cast)) {
      const f = this.faces!.get(it.id, it.kind);
      this.faces!.sleep(f, false);
      f.at = at;
      this.faces!.on(ctx, f, sprite, scale * grown, cast);
    }
    ctx.restore();
    if (this.badge && this.lift.id === it.id && !held) {
      const out = Math.min(this.itemSize(it) * 0.25 * grown, 26 / z) + 9 / z;
      this.drawBadge(ctx, at.x + out, at.y - out, z);
    }
  }

  private drawBadge(ctx: CanvasRenderingContext2D, x: number, y: number, z: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1 / z, 1 / z);
    ctx.fillStyle = 'rgba(74,36,64,.2)';
    ctx.beginPath();
    ctx.arc(0, 1.6, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffdf7';
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#459a68';
    ctx.lineWidth = 3;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath();
    if (this.badge === 'tick') {
      ctx.moveTo(-4.6, 0.4);
      ctx.lineTo(-1.2, 3.8);
      ctx.lineTo(4.8, -3.4);
    } else {
      ctx.moveTo(0, 5);
      ctx.lineTo(0, -4.6);
      ctx.moveTo(-4.2, -0.8);
      ctx.lineTo(0, -5);
      ctx.lineTo(4.2, -0.8);
    }
    ctx.stroke();
    ctx.restore();
  }

  /** A few pictures of things out of view are made each frame, so moving the room never waits for a crowd of them. */
  private bakeAhead(all: readonly Item[]): void {
    let left = BAKES_A_FRAME;
    for (const state of ['covered', 'free', 'far'] as const) {
      for (const it of all) {
        if (this.assets.get(it.look ?? it.kind).prepare(this.itemScale(it), state) && --left === 0) return;
      }
    }
    for (const it of all) {
      const f = this.footOf(it);
      if (f.flat && f.sprite.prepareEdge(this.itemScale(it), 'flat', FLAT_SHADOW) && --left === 0) return;
    }
  }

  /**
   * A thing in the pile, glowing if it can be picked up and faded if not, over the edge the hint or the
   * covered sign gives it. One that has just come free brightens over a moment.
   */
  private drawThing(ctx: CanvasRenderingContext2D, id: number, sprite: Sprite, scale: number, grown: number, free: boolean): void {
    if (!free) {
      this.wasCovered.add(id);
      this.freed.delete(id);
    } else if (this.wasCovered.delete(id) && !this.calm && !this.still) this.freed.set(id, this.now);
    const alpha = ctx.globalAlpha;
    const edge = this.sign.edge(id, this.now);
    const hint = this.hintId === id;
    // The hinted thing swells and settles, so it's found at the edge of the eye too.
    if (hint && !this.calm && !this.still) grown *= 1 + HINT_SWELL * (0.5 + 0.5 * Math.sin(this.now * 5));
    if (edge > 0 || hint) {
      ctx.globalAlpha = alpha * (edge > 0 ? edge : 1);
      if (edge > 0) sprite.drawEdge(ctx, scale, 'on', ON_IT, grown);
      else if (this.zoom.z < FAR_VIEW) sprite.drawEdge(ctx, scale, 'hintFar', widen(HINT_EDGE, FAR_GLOW), grown);
      else sprite.drawEdge(ctx, scale, 'hint', HINT_EDGE, grown);
      ctx.globalAlpha = alpha;
    }
    // Under an edge the picture goes plain: a glow over it would blur it.
    const lit = (): void => (edge > 0.5 || hint ? sprite.draw(ctx, 0, 0, scale * grown) : sprite.drawState(ctx, scale, this.zoom.z < FAR_VIEW && sprite.isReady(scale, 'far') ? 'far' : 'free', grown));
    const since = this.now - (this.freed.get(id) ?? -9);
    if (!free) sprite.drawState(ctx, scale, 'covered', grown);
    else if (since < COME_FREE) {
      sprite.drawState(ctx, scale, 'covered', grown);
      ctx.globalAlpha = alpha * Math.max(0, since / COME_FREE);
      lit();
      ctx.globalAlpha = alpha;
    } else {
      this.freed.delete(id);
      lit();
    }
  }

  /**
   * Where a thing's picture stands: the middle of its foot from the point it's drawn at, and half as wide as
   * the lowest part of it. From the picture itself, leaning as it's drawn; kept, as things don't move.
   */
  footOf(it: Item): Foot {
    const sprite = this.assets.get(it.look ?? it.kind);
    const kept = this.feet.get(it.id);
    if (kept?.sprite === sprite) return kept;
    const [k, c, n] = [this.itemScale(it), Math.cos(it.tilt ?? 0), Math.sin(it.tilt ?? 0)];
    const rim = sprite.outline();
    const at: [number, number][] = [];
    for (let i = 0; i < rim.length; i += 2) {
      const [u, v] = [rim[i]! * (it.flip ? -k : k), rim[i + 1]! * k];
      at.push([u * c - v * n, (u * n + v * c) * (it.squash || 1)]);
    }
    if (!at.length) at.push([0, 0]);
    const ys = at.map((p) => p[1]);
    const [top, low] = [Math.min(...ys), Math.max(...ys)];
    const xs = at.filter((p) => p[1] >= low - (low - top) * FOOT).map((p) => p[0]);
    const [a, b] = [Math.min(...xs), Math.max(...xs)];
    const flat = low - top < FLAT * (Math.max(...at.map((p) => p[0])) - Math.min(...at.map((p) => p[0])));
    const foot = { sprite, flat, dx: (a + b) / 2, dy: low, half: Math.max(3, (b - a) / 2) };
    this.feet.set(it.id, foot);
    return foot;
  }

  /** The shadow where a thing meets what it rests on: a soft pool right under its foot, or its own shape if it lies flat. */
  private drawContact(ctx: CanvasRenderingContext2D, it: Item, x: number, y: number): void {
    const f = this.footOf(it);
    if (f.flat) {
      ctx.save();
      ctx.translate(x + 1.5, y + 2.2);
      if (it.squash) ctx.scale(1, it.squash);
      if (it.tilt) ctx.rotate(it.tilt);
      if (it.flip) ctx.scale(-1, 1);
      f.sprite.drawEdge(ctx, this.itemScale(it), 'flat', FLAT_SHADOW);
      ctx.restore();
      return;
    }
    const tall = Math.min(5, Math.max(2, f.half * 0.24));
    ctx.fillStyle = 'rgba(74, 36, 64, 0.18)';
    ctx.beginPath();
    ctx.ellipse(x + f.dx + 1.5, y + f.dy - tall * 0.35, f.half + 2, tall, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  /** A bundle's badge: how many it holds, so a stack reads as several at once. */
  private drawCount(ctx: CanvasRenderingContext2D, n: number, x: number, y: number): void {
    ctx.fillStyle = 'rgba(42, 29, 44, 0.78)';
    ctx.beginPath();
    ctx.roundRect(x - 11, y - 7, 22, 14, 7);
    ctx.fill();
    ctx.fillStyle = '#fffdf7';
    ctx.font = `800 10px ${FONT}`;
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

  /** The tray lit while a carried thing is over it. */
  private drawTrayGlow(ctx: CanvasRenderingContext2D): void {
    const pulse = 0.5 + 0.5 * Math.sin(this.now * 6);
    ctx.strokeStyle = `rgba(255, 236, 140, ${0.6 + 0.4 * pulse})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(TRAY_X - 2, TRAY_TOP - 2, VIEW_W - TRAY_X * 2 + 4, TRAY_H + 4, 16);
    ctx.stroke();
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
    shelfWall(ctx, this.wall, SHELF_Y, this.bleed);
    for (const b of this.shownBaskets()) {
      const x = this.glide.get(`b${b.id}`, this.basketTargetX(b.id), this.dt);
      const closingAt = this.departing.get(b.id);
      const closing = closingAt !== undefined && this.now >= closingAt;
      const leave = closing ? Math.max(0, this.now - closingAt! - CLOSE_HOLD) / CLOSE_LEAVE : 0;
      ctx.globalAlpha = 1 - leave;
      const bobAge = this.now - (this.bobs.get(b.id) ?? -9);
      const bob = bobAge < 0.22 && !this.calm ? Math.sin((bobAge / 0.22) * Math.PI) * 2 : 0;
      const slide = this.calm || this.introAt === null ? 1 : Math.min(1, (this.now - this.introAt) / 0.3);
      const y = L.basketBaseY - leave * 26 + bob - (1 - easeBack(slide)) * 40;
      if (!closing && this.choices.has(b.id)) this.drawChoice(ctx, x);
      ctx.fillStyle = shade(0.16);
      ctx.beginPath();
      ctx.ellipse(x, L.basketBaseY - 0.5, 34 * L.basketK, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      const cat = this.signed(b);
      if (cat !== undefined) {
        this.drawSorting(ctx, b, cat, x, y, closing ? this.now - closingAt! : null);
        ctx.globalAlpha = 1;
        continue;
      }
      // Icons glide between floating over the basket and peeking out of it.
      const spots = b.wants.map((_, slot) => {
        const t = this.wantTarget(b, slot);
        const k = `w${b.id}:${slot}`;
        return { slot, in: this.landed(b, slot), x: x + this.glide.get(`${k}x`, t.x, this.dt), y: y + this.glide.get(`${k}y`, t.y, this.dt), size: this.glide.get(`${k}s`, t.size, this.dt) };
      });
      if (!closing) for (const p of spots) if (p.in) this.drawWant(ctx, b, p);
      if (b.box) {
        // A box sits on the same line as a basket: its art's bottom is 25 px below its anchor.
        const box = this.assets.get(closing ? 'ui_box_sealed' : 'ui_box_open');
        box.draw(ctx, x, y - (box.h - box.anchor[1]) * L.basketScale, L.basketScale);
      } else this.assets.get(closing ? 'ui_basket_closed' : 'ui_basket').draw(ctx, x, y, L.basketScale);
      if (!closing) {
        for (const p of spots) if (!p.in) this.drawWant(ctx, b, p);
        // A pair: one badge between its two halves, or a half badge by the one still wanted.
        for (let s = 0; s + 1 < b.wants.length; s++) {
          const kind = b.wants[s]!;
          if (b.wants[s + 1] !== kind || !this.pairs.has(kind)) continue;
          const [p, q] = [spots[s]!, spots[s + 1]!];
          if (!p.in && !q.in) this.assets.get('ui_pair_badge').draw(ctx, (p.x + q.x) / 2, Math.min(p.y, q.y) - 14, 1);
          else if (p.in !== q.in) {
            const left = p.in ? q : p;
            this.assets.get('ui_pair_half').draw(ctx, left.x + left.size / 2, left.y - left.size / 2, 1);
          }
          s++;
        }
        if (b.box) this.assets.get('ui_box_badge').draw(ctx, x + 26, y - 6, 1);
      }
      ctx.globalAlpha = 1;
    }
    const all = this.level.queue.baskets.length || 1;
    const pegs = this.level.parts.map((n) => n / all);
    shelfPlank(ctx, SHELF_Y, SHELF_H, this.bleed, this.progress, this.keepsakes ? [] : pegs);
    if (this.keepsakes) [...pegs, 1].forEach((t, i) => this.drawKeepsake(ctx, i, t));
  }

  /** Each part of the room is a keepsake on the shelf's edge, there to be lit as the shelf fills. */
  keepsakes = false;
  private readonly lit = new Map<number, number>();

  /** One more part is done: its keepsake lights up and pops after `delay`. Returns where it is. */
  lightKeepsake(i: number, delay: number): Point {
    this.lit.set(i, this.now + delay);
    const all = this.level.queue.baskets.length || 1;
    return shelfAt((this.level.parts[i] ?? all) / all, SHELF_Y);
  }

  private drawKeepsake(ctx: CanvasRenderingContext2D, i: number, t: number): void {
    const { x, y } = shelfAt(t, SHELF_Y);
    const since = this.now - (this.lit.get(i) ?? -9);
    const k = this.calm ? 1 : Math.max(0, Math.min(1, since / KEEPSAKE_POP));
    const on = this.progress >= t - 1e-6 && since >= 0;
    disc(ctx, x, y, KEEPSAKE / 2 + 1.5);
    this.assets.get('ui_keepsake').drawIcon(ctx, x, y, KEEPSAKE * (1 + 0.7 * Math.sin(k * Math.PI) * (1 - k * 0.5)), on ? 1 : 0.3);
  }

  /**
   * A sorting basket: a word on a small sign on a stick, the things put in peeking over the rim, and how
   * many are still needed on a disc at its corner. When it fills, the number turns into a tick and the sign
   * drops in before the lid closes.
   */
  private drawSorting(ctx: CanvasRenderingContext2D, b: Basket, cat: string, x: number, y: number, closedFor: number | null): void {
    const L = this.layout;
    const k = L.basketK;
    const drop = closedFor === null ? 0 : Math.min(1, closedFor / SIGN_DROP);
    const signY = SIGN_Y + (y - L.basketBaseY) + drop * (y - 20 * k - SIGN_Y);
    const rim = y - 22 * k;
    const spots = b.wants.map((_, slot) => {
      const t = this.wantTarget(b, slot);
      const key = `w${b.id}:${slot}`;
      return { slot, in: this.landed(b, slot), x: x + this.glide.get(`${key}x`, t.x, this.dt), y: y + this.glide.get(`${key}y`, t.y, this.dt), size: this.glide.get(`${key}s`, t.size, this.dt) };
    });
    const was = ctx.globalAlpha;
    // The stick, behind what's in the basket.
    if (drop < 1) {
      ctx.globalAlpha = was * (1 - drop);
      ctx.fillStyle = '#eab27c';
      ctx.fillRect(x - 2.5, signY + SIGN_H / 2 - 2, 5, Math.max(0, rim + 6 - (signY + SIGN_H / 2 - 2)));
      ctx.globalAlpha = was;
    }
    if (closedFor === null) {
      const inside = spots.filter((p) => p.in && p.size > 0).sort((p, q) => p.y - q.y);
      for (const p of inside) this.drawWant(ctx, b, p);
    }
    this.assets.get(closedFor !== null && drop >= 1 ? 'ui_basket_closed' : 'ui_basket').draw(ctx, x, y, L.basketScale);
    if (this.faces) {
      const f = this.faces.get(b.id, 'basket');
      f.at = { x: x - 4 * k, y: y - 12 * k };
      ctx.save();
      ctx.translate(f.at.x, f.at.y - this.faces.hopOf(f));
      this.faces.draw(ctx, f, BASKET_FACE * k);
      ctx.restore();
    }
    if (drop < 1) this.drawSign(ctx, this.signOf(cat), x + this.signShake(b.id), signY, b.id, 1 - drop);
    // How many are still needed, with a hop as one lands; a tick once it's full.
    const left = spots.filter((p) => !p.in).length;
    const hop = Math.max(0, ...[...b.wants.map((_, s) => this.pops.get(`b${b.id}:${s}`)), this.pops.get(`b${b.id}:count`)].map((t) => this.now - (t ?? -9)).filter((a) => a < COUNT_HOP).map((a) => Math.sin((a / COUNT_HOP) * Math.PI)));
    const r = 13.5 * (this.calm ? 1 : 1 + 0.3 * hop);
    const cx = x + 27 * k;
    const cy = y - 13;
    ctx.fillStyle = shade(0.18);
    ctx.beginPath();
    ctx.arc(cx, cy + 1.5, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    if (left === 0 || closedFor !== null) {
      ctx.strokeStyle = LEAF;
      ctx.lineWidth = 3.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 5.5, cy + 0.5);
      ctx.lineTo(cx - 1.5, cy + 4.5);
      ctx.lineTo(cx + 6, cy - 4.5);
      ctx.stroke();
    } else {
      ctx.fillStyle = INK;
      ctx.font = `900 ${Math.round(18 * (r / 13.5))}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(left), cx, cy + 1);
    }
  }

  /** A word on a small white sign, tilted a little, a different way for each basket. */
  drawSign(ctx: CanvasRenderingContext2D, word: string, x: number, y: number, seed: number, alpha = 1): void {
    const size = word.length >= 8 ? 15.5 : 16.5;
    ctx.font = `900 ${size}px ${FONT}`;
    const w = Math.min(SIGN_MAX, Math.min(this.layout.basketGap - 3, Math.max(SIGN_MIN, ctx.measureText(word).width + 20)));
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(x, y);
    ctx.rotate((((seed * 7) % 5) - 2) * 0.5 * (Math.PI / 180));
    ctx.fillStyle = shade(0.16);
    ctx.beginPath();
    ctx.roundRect(-w / 2, -SIGN_H / 2 + 2, w, SIGN_H, 8);
    ctx.fill();
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -SIGN_H / 2, w, SIGN_H, 8);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(word, 0, 1, w - 12);
    ctx.restore();
  }

  /** One slot's icon: the wanted kind, or what went in. */
  private drawWant(ctx: CanvasRenderingContext2D, b: Basket, p: { slot: number; in: boolean; x: number; y: number; size: number }): void {
    const kind = b.wants[p.slot]!;
    const sprite = this.assets.get(this.slotKind(b, p.slot));
    const popAge = this.now - (this.pops.get(`b${b.id}:${p.slot}`) ?? -9);
    const pop = popAge < 0.25 && !this.calm ? 1 + 0.3 * Math.sin((popAge / 0.25) * Math.PI) : 1;
    ctx.save();
    ctx.translate(p.x, p.y);
    // The second half of a mirrored pair faces the other way.
    if (p.slot > 0 && b.wants[p.slot - 1] === kind && this.pairs.get(kind) === true) ctx.scale(-1, 1);
    sprite.drawIcon(ctx, 0, 0, p.size * pop);
    ctx.restore();
    if (!p.in && kind.startsWith(CATEGORY)) this.drawAny(ctx, p.x, p.y - p.size / 2 - 3);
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
    ctx.font = `800 9px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('any', x, y + 0.5);
  }

  /** The arrows showing the way to wanted things out of sight; while peeking they say how many. */
  private drawEdges(ctx: CanvasRenderingContext2D): void {
    for (const e of this.edges()) {
      disc(ctx, e.x, e.y, EDGE_R);
      const [dx, dy] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[e.side] as [number, number];
      const tip = [e.x + dx * 3.5, e.y + dy * 3.5] as const;
      const back = (side: number) => [e.x - dx * 2.5 + dy * 6 * side, e.y - dy * 2.5 + dx * 6 * side] as const;
      line(ctx, [back(1), tip, back(-1)], 3, INK);
      if (this.peeking) countBadge(ctx, e.n, e.x + 12, e.y - 12);
    }
  }

  /** The cards beside a lifted item: each basket's slots, the one this item would fill ringed. */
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
      paper(ctx, -sp.w / 2, -sp.h / 2, sp.w, sp.h, sp.h / 2);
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
        sprite.drawIcon(ctx, x, 0, 24);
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
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    ctx.moveTo(px - 7, edge);
    ctx.lineTo(px + 7, edge);
    ctx.lineTo(px, edge + dir * 8);
    ctx.fill();
  }

  /** A warm glow behind a basket that would take what's lifted. */
  private drawChoice(ctx: CanvasRenderingContext2D, x: number): void {
    const w = this.layout.basketGap - 4;
    ctx.fillStyle = `rgba(255, 214, 92, ${0.62 + 0.2 * Math.sin(this.now * 6)})`;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, 4, w, SHELF_Y - 4, [16, 16, 0, 0]);
    ctx.fill();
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

  /** The level's baskets each ask for one category. */
  get sorting(): boolean {
    return this.level.queue.baskets.length > 0 && this.level.queue.baskets.every((b) => this.signed(b) !== undefined);
  }

  drawTag(ctx: CanvasRenderingContext2D, word: string, x: number, y: number): void {
    const w = tagWidth(ctx, word);
    ctx.fillStyle = 'rgba(255, 253, 247, 0.92)';
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - 8, w, 16, 6);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(word, x, y + 0.5);
  }

  private drawTray(ctx: CanvasRenderingContext2D): void {
    const L = this.layout;
    const cap = this.level.tray.capacity;
    const slots = Array.from({ length: cap }, (_, i) => L.trayX(i, cap));
    trayBoard(ctx, TRAY_X, TRAY_TOP, VIEW_W - TRAY_X * 2, TRAY_H, slots, L.trayPitch(cap), this.level.spillsLeft, SPILLS);
    for (const e of this.level.tray.contents()) {
      const x = this.glide.get(`t${e.itemId}`, this.trayTargetX(e.itemId), this.dt);
      if (this.hidden.has(`t${e.itemId}`)) continue;
      const s = this.assets.get(e.kind);
      s.draw(ctx, x, L.trayY, s.fit(L.trayItemSize));
      if (this.lifted === e.itemId) this.drawGlow(ctx, x, L.trayY, L.trayItemSize / 2);
      // Sorting: which basket will collect it, on the edge of its slot.
      const cat = this.sorting ? this.level.queue.baskets[0]!.categories[e.kind] : undefined;
      if (cat) this.drawTag(ctx, this.signOf(cat), x, TRAY_TOP + TRAY_H - 9);
    }
    if (this.now < this.trayBlockedUntil) {
      const i = Math.min(this.level.tray.size, cap - 1);
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(this.now * 12);
      this.assets.get('ui_tray_blocked').draw(ctx, L.trayX(i, cap), L.trayY, 1.15);
      ctx.globalAlpha = 1;
    }
    if (this.level.tray.isFull) {
      ctx.strokeStyle = `rgba(214, 60, 60, ${0.6 + 0.3 * Math.sin(this.now * 5)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(TRAY_X, TRAY_TOP, VIEW_W - TRAY_X * 2, TRAY_H + 4, 15);
      ctx.stroke();
    }
  }
}

/** The sign word on a small white tag. */
function tagWidth(ctx: CanvasRenderingContext2D, word: string): number {
  ctx.font = `800 12.5px ${FONT}`;
  return ctx.measureText(word).width + 10;
}

/** A small ink badge with a number in it. */
export function countBadge(ctx: CanvasRenderingContext2D, n: number, x: number, y: number): void {
  ctx.font = `900 11px ${FONT}`;
  const w = Math.max(18, ctx.measureText(String(n)).width + 10);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 9, w, 18, 9);
  ctx.fill();
  ctx.fillStyle = WHITE;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(n), x, y + 0.7);
}
