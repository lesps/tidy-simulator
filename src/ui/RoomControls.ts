import type { AssetLoader } from '../render/AssetLoader';
import { countBadge } from '../render/BoardView';
import { BAR_Y, FRAME_H, Insets, Point, ROOM_WINDOW, TRAY_TOP, VIEW_W } from '../render/Layout';
import { Motion } from '../render/Motion';
import { CORAL, disc, INK, line, paper, pill } from '../render/Paint';
import type { Gear, ToolId } from './PlayMode';
import { Text } from './Text';
import { TAG_BOX, UpdateNotice } from './UpdateNotice';

/** Held this long, the pause button starts a new run: a ring fills while it's held. */
export const HOLD = 0.75;
/** The ring only shows once a press has lasted this long, so a tap never flashes it. */
const RING_FROM = 0.15;

const PAUSE = { x: 32, r: 20 };
const TOOL_GAP = 50;
const NEW_RUN = { x: 12, y: BAR_Y - 100, w: 176, h: 60 };
const HOME = { x: 220, y: BAR_Y - 70, r: 25 };
const SOUND = { x: 280, y: BAR_Y - 70, r: 25 };
/** The Shopping list's note, by the pause button. */
const NOTE = { x: 60, h: 36, most: 140 };
const BACK = { x: VIEW_W / 2 - 124, y: TRAY_TOP - 54, w: 248, h: 42 };

const TOOL_ICON: Record<ToolId, string> = { undo: 'tool_undo', magnifier: 'tool_magnifier', peek: 'tool_peek' };

/** What the controls need from the room they sit on. */
export interface RoomActions {
  /** The tools held now, left to right, and whether each can be used this moment. */
  tools(): { id: ToolId; left: number | null; ready: boolean }[];
  useTool(id: ToolId): void;
  /** Absent when there's no run to leave for a new one. */
  newRun?: (from: Point) => void;
  canGoBack(): boolean;
  goBack(from: Point): void;
  home(): void;
  sound(): boolean;
  toggleSound(): void;
  gear(): Gear[];
  /** What the baskets that come next ask for (Shopping list); nothing without one. */
  coming?(): string[];
  /** What tells of a new version of the game, and takes it. */
  notice(): UpdateNotice;
  update(): void;
}

type Hit = 'pause' | 'update' | 'new' | 'home' | 'sound' | 'back' | 'away' | ToolId;

const near = (p: Point, c: { x: number; y: number; r: number }, slack = 6) => Math.hypot(p.x - c.x, p.y - c.y) <= c.r + slack;
const inside = (p: Point, b: { x: number; y: number; w: number; h: number }) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;

/**
 * The buttons over a room: pause under the left thumb, the tools held under the right, and the way back
 * to the last room while it's offered. Pausing dims the room, lists what shapes the run and puts New run
 * just above the thumb; holding pause goes straight to a new run.
 */
export class RoomControls {
  paused = false;
  /** The height of the pause button's middle; the stall brings it level with its own button. */
  barY = BAR_Y;
  private pressed: Hit | null = null;
  private heldFrom: number | null = null;
  private now = 0;
  /** Only the pause button is up: the shop is open, or the room is being finished. */
  private quiet = false;

  constructor(
    private readonly assets: AssetLoader,
    private readonly room: RoomActions,
  ) {}

  private get pause(): Point & { r: number } {
    return { ...PAUSE, y: this.barY };
  }

  /** How far a hold on pause has filled its ring, 0 to 1. */
  get ring(): number {
    if (this.heldFrom === null || !this.room.newRun) return 0;
    return Math.min(1, Math.max(0, (this.now - this.heldFrom - RING_FROM) / (HOLD - RING_FROM)));
  }

  update(now: number): void {
    this.now = now;
    if (this.heldFrom !== null && this.room.newRun && now - this.heldFrom >= HOLD) {
      this.heldFrom = null;
      this.pressed = null;
      Motion.buzz(25, this.room.sound());
      this.room.newRun(this.pause);
    }
  }

  private toolX(i: number, n: number): number {
    return VIEW_W - PAUSE.x - (n - 1 - i) * TOOL_GAP;
  }

  private hit(p: Point): Hit | null {
    if (near(p, this.pause)) return 'pause';
    const news = this.room.notice();
    if ((this.paused || (news.open && !this.quiet)) && news.offers(p, TAG_BOX.x, this.barY)) return 'update';
    if (this.paused) {
      if (this.room.newRun && inside(p, NEW_RUN)) return 'new';
      if (near(p, HOME, 4)) return 'home';
      if (near(p, SOUND, 4)) return 'sound';
      return 'away';
    }
    if (this.room.canGoBack() && inside(p, BACK)) return 'back';
    const tools = this.room.tools();
    return tools.find((_, i) => near(p, { x: this.toolX(i, tools.length), y: BAR_Y, r: 20 }, 5))?.id ?? null;
  }

  /** True when the press was on a control (while paused, everything is). */
  down(p: Point): boolean {
    this.pressed = this.hit(p);
    this.heldFrom = this.pressed === 'pause' && !this.paused ? this.now : null;
    return this.pressed !== null;
  }

  /** The finger slid off, or the system took it away: nothing happens on letting go. */
  move(p: Point): void {
    if (this.pressed && this.pressed !== 'away' && this.hit(p) !== this.pressed) {
      this.pressed = null;
      this.heldFrom = null;
    }
  }

  up(p: Point): boolean {
    const h = this.pressed;
    this.pressed = null;
    this.heldFrom = null;
    if (!h) return false;
    if (this.hit(p) !== h) return true;
    switch (h) {
      case 'pause':
        this.paused = !this.paused;
        break;
      case 'away':
        this.paused = false;
        break;
      case 'new':
        this.paused = false;
        this.room.newRun?.(this.pause);
        break;
      case 'home':
        this.paused = false;
        this.room.home();
        break;
      case 'update':
        this.room.update();
        break;
      case 'sound':
        this.room.toggleSound();
        break;
      case 'back':
        this.room.goBack(p);
        break;
      default:
        if (this.room.tools().find((t) => t.id === h)?.ready) this.room.useTool(h);
    }
    return true;
  }

  /** The row under the tray, and the way back to the last room above it. */
  draw(ctx: CanvasRenderingContext2D, quiet = false): void {
    this.quiet = quiet;
    if (!quiet && !this.paused) {
      const tools = this.room.tools();
      tools.forEach((t, i) => {
        const x = this.toolX(i, tools.length);
        const y = BAR_Y + (this.pressed === t.id ? 1.5 : 0);
        disc(ctx, x, y, 20);
        this.assets.get(TOOL_ICON[t.id]).drawIcon(ctx, x, y, 25, t.ready ? 1 : 0.4);
        if (t.left !== null && t.left > 1) countBadge(ctx, t.left, x + 15, y - 14);
      });
      if (this.room.canGoBack()) {
        paper(ctx, BACK.x, BACK.y, BACK.w, BACK.h, BACK.h / 2);
        const left = VIEW_W / 2 - (Text.width(ctx, 'Back to the last room', 16) + 30) / 2;
        this.assets.get('tool_undo').drawIcon(ctx, left + 11, BACK.y + BACK.h / 2, 22);
        Text.draw(ctx, 'Back to the last room', left + 30, BACK.y + BACK.h / 2 + 1, { size: 16, align: 'left', color: INK, maxW: BACK.w - 60 });
      }
    }
    if (!this.paused) this.drawPause(ctx);
    if (!quiet && !this.paused && this.ring === 0 && !this.room.notice().open) this.drawNote(ctx);
    if (!this.paused && this.ring === 0) this.room.notice().drawByPause(ctx, this.pause, false, quiet);
  }

  /** The Shopping list: what the next basket wants, or both it could be. */
  private drawNote(ctx: CanvasRenderingContext2D): void {
    const words = this.room.coming?.() ?? [];
    if (words.length === 0) return;
    const size = words.length > 1 ? 13 : 16;
    const w = Math.min(NOTE.most, Math.max(...words.map((t) => Text.width(ctx, t, size, 900))) + 50);
    paper(ctx, NOTE.x, BAR_Y - NOTE.h / 2, w, NOTE.h, 12);
    this.assets.get('tree_list').drawIcon(ctx, NOTE.x + 19, BAR_Y, 24);
    words.forEach((t, i) => Text.draw(ctx, t, NOTE.x + 36, BAR_Y + 1 + (i - (words.length - 1) / 2) * 15, { size, weight: 900, align: 'left', color: INK, maxW: w - 46 }));
  }

  private drawPause(ctx: CanvasRenderingContext2D): void {
    const { x, y, r } = this.pause;
    disc(ctx, x, y, r);
    if (this.paused) {
      line(ctx, [[x - 6, y - 6], [x + 6, y + 6]], 3.4, INK);
      line(ctx, [[x + 6, y - 6], [x - 6, y + 6]], 3.4, INK);
    } else {
      ctx.fillStyle = INK;
      for (const dx of [-6.5, 1.9]) {
        ctx.beginPath();
        ctx.roundRect(x + dx, y - 7, 4.6, 14, 2.2);
        ctx.fill();
      }
    }
    if (this.ring > 0) {
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.arc(x, y, r + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = CORAL;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(x, y, r + 4, -Math.PI / 2, -Math.PI / 2 + this.ring * Math.PI * 2);
      ctx.stroke();
    }
  }

  /** The dimmed room, with what shapes the run and the ways on. Drawn over everything. */
  drawPaused(ctx: CanvasRenderingContext2D, bleed?: Insets): void {
    if (!this.paused) return;
    veil(ctx, 1, bleed);
    const gear = this.room.gear();
    const step = Math.min(50, 410 / Math.max(1, gear.length));
    gear.forEach((g, i) => {
      const y = ROOM_WINDOW.top + 34 + i * step;
      const small = step < 42;
      this.assets.get(g.icon).drawIcon(ctx, 38, y, small ? 28 : 36);
      Text.draw(ctx, g.name, 68, y - (small ? 7 : 9), { size: small ? 14 : 16, weight: 900, align: 'left', color: INK, outline: '#fff', outlineW: 4, maxW: 270 });
      Text.draw(ctx, g.effect, 68, y + (small ? 8 : 10), { size: 13, weight: 700, align: 'left', color: INK, maxW: 276 });
    });
    if (this.room.newRun) {
      const dy = this.pressed === 'new' ? 2 : 0;
      pill(ctx, NEW_RUN.x, NEW_RUN.y + dy, NEW_RUN.w, NEW_RUN.h);
      Text.draw(ctx, 'New run', NEW_RUN.x + NEW_RUN.w / 2, NEW_RUN.y + dy + NEW_RUN.h / 2 + 1, { size: 24, weight: 900, color: '#fff' });
    }
    disc(ctx, HOME.x, HOME.y, HOME.r);
    this.assets.get('ui_house').drawIcon(ctx, HOME.x, HOME.y - 1, 31);
    disc(ctx, SOUND.x, SOUND.y, SOUND.r);
    speaker(ctx, SOUND.x, SOUND.y, this.room.sound());
    this.drawPause(ctx);
    this.room.notice().drawByPause(ctx, this.pause, true, false);
  }
}

/** Dims the whole screen, out to its edges. */
export function dimAll(ctx: CanvasRenderingContext2D, a: number, bleed: Insets = { top: 0, right: 0, bottom: 0, left: 0 }): void {
  coverAll(ctx, `rgba(84, 50, 96, ${a})`, bleed);
}

/** A pale pink mist over the room, for what's said right on it in ink: pausing, and a run that's over. `k` is how far in it is, 0 to 1. */
export function veil(ctx: CanvasRenderingContext2D, k: number, bleed?: Insets): void {
  coverAll(ctx, `rgba(255, 232, 238, ${0.8 * k})`, bleed);
}

/** Lays one colour over the whole screen, out to its edges. */
function coverAll(ctx: CanvasRenderingContext2D, color: string, bleed: Insets = { top: 0, right: 0, bottom: 0, left: 0 }): void {
  ctx.fillStyle = color;
  ctx.fillRect(-bleed.left - 2, -bleed.top - 2, VIEW_W + bleed.left + bleed.right + 4, FRAME_H + bleed.top + bleed.bottom + 4);
}

/** A speaker, with waves when sound is on and a cross when it's off. */
export function speaker(ctx: CanvasRenderingContext2D, x: number, y: number, on: boolean): void {
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.moveTo(x - 10, y - 4);
  ctx.lineTo(x - 5, y - 4);
  ctx.lineTo(x + 1, y - 9.5);
  ctx.lineTo(x + 1, y + 9.5);
  ctx.lineTo(x - 5, y + 4);
  ctx.lineTo(x - 10, y + 4);
  ctx.closePath();
  ctx.fill();
  if (!on) {
    line(ctx, [[x + 5, y - 4], [x + 12, y + 4]], 2.6, INK);
    line(ctx, [[x + 12, y - 4], [x + 5, y + 4]], 2.6, INK);
    return;
  }
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = INK;
  ctx.lineCap = 'round';
  for (const r of [6, 11]) {
    ctx.beginPath();
    ctx.arc(x + 1, y, r, -0.9, 0.9);
    ctx.stroke();
  }
}
