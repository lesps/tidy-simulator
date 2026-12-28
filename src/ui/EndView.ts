import { Insets, Point, ROOM_WINDOW, VIEW_W } from '../render/Layout';
import { Motion } from '../render/Motion';
import { CORAL, EDGE, INK, pill, softShadow, WHITE } from '../render/Paint';
import { Faces, movementFor } from '../render/Faces';
import type { App } from './App';
import { Doors, Extra } from './Doors';
import { bloom, timesOf } from './GardenView';
import type { Ending, ScoreCard } from './PlayMode';
import { veil } from './RoomControls';
import { Text } from './Text';
import { UpdateNotice } from './UpdateNotice';

type Ctx = CanvasRenderingContext2D;

const PILL = { x: 86, y: 624, w: VIEW_W - 172, h: 60 };
const STAR_Y = 58;
/** The middle of a score, under the word a room ended with. */
const SCORE = { tidy: 187, lost: 348 };
/** The middle star's face, across, at the star's full size. */
const STAR_FACE = 46;

export interface EndHost {
  readonly app: App;
  readonly ending: Ending;
  readonly lost: boolean;
  readonly stars: number;
  /** Baskets still open when it was lost. */
  readonly left: number;
  /** What could still save a lost room, best first. */
  readonly saves: readonly Extra[];
}

/**
 * How a room ended, over the room itself: stars and one word when it's tidy, or what was left when it
 * isn't, and the run's score. When the run is over with it, the title's three doors stand at its foot, so the next run, a
 * change of rules and the house are each one tap away.
 */
export class EndView {
  readonly doors: Doors | null;
  private now = 0;
  private born: number | null = null;
  private starsShown = 0;
  private pressed = false;
  /** The middle star's face. */
  private readonly faces: Faces;

  constructor(private readonly host: EndHost) {
    this.faces = new Faces(movementFor(host.app.meta.data.movement, Motion.reduced));
    const e = host.ending;
    this.doors = e.over
      ? new Doors(host.app, { go: e.go, onGo: (from) => e.run(from), extras: host.saves, ...(e.keepsakes ? { earned: { n: e.keepsakes, from: { x: VIEW_W / 2, y: STAR_Y + 20 } } } : {}) })
      : null;
  }

  update(now: number): void {
    this.now = now;
    this.born ??= now;
    this.doors?.update(now);
    this.faces.tick(now);
  }

  /** The first moments of it: a press only shows the rest at once, so a tap meant for the room does nothing. */
  private get early(): boolean {
    return this.now - (this.born ?? this.now) < 0.25;
  }

  down(p: Point): void {
    if (this.early) return;
    if (this.doors) this.doors.down(p);
    else this.pressed = onPill(p);
  }

  move(p: Point): void {
    this.doors?.move(p);
    if (this.pressed && !onPill(p)) this.pressed = false;
  }

  up(p: Point): void {
    if (this.doors) return void this.doors.up(p);
    if (this.pressed && onPill(p)) this.host.ending.run(p);
    this.pressed = false;
  }

  draw(ctx: Ctx, bleed?: Insets): void {
    const t = this.now - (this.born ?? this.now);
    const k = Motion.reduced ? 1 : Math.min(1, t / 0.25);
    if (this.host.lost) this.drawLost(ctx, k, bleed);
    else this.drawTidy(ctx, t, k, bleed);
    // A new version loads by itself on the way into the next run or home, so here it only says it's coming.
    const { score } = this.host.ending;
    if (score) this.drawScore(ctx, score, t);
    if (t > 0.6) this.host.app.notice.draw(ctx, (VIEW_W - UpdateNotice.width(false)) / 2, (this.host.lost ? 334 : 176) + (score ? 128 : 0));
    if (this.doors) this.doors.draw(ctx);
    else {
      const dy = this.pressed ? 2 : 0;
      pill(ctx, PILL.x, PILL.y + dy, PILL.w, PILL.h);
      Text.draw(ctx, this.host.ending.go, VIEW_W / 2, PILL.y + dy + PILL.h / 2 + 1, { size: 24, weight: 900, color: '#fff', maxW: PILL.w - 26 });
    }
    this.doors?.drawOver(ctx, bleed);
  }

  /** The middle star is pleased with the room. */
  private drawSmile(ctx: Ctx): void {
    const f = this.faces.get(0, 'star');
    if (!f.act && this.faces.moving(f)) f.react('beam', this.now, 3600, { delay: 0 });
    ctx.save();
    ctx.translate(0, 5);
    this.faces.draw(ctx, f, STAR_FACE);
    ctx.restore();
  }

  /** The score, the best so far or that this is one, and where it came from. */
  private drawScore(ctx: Ctx, s: ScoreCard, t: number): void {
    const { app, lost } = this.host;
    const y = lost ? SCORE.lost : SCORE.tidy;
    // It counts up once the stars are in.
    const since = t - (lost ? 0.2 : 0.75);
    if (since <= 0 && !Motion.reduced) return;
    const k = Motion.reduced ? 1 : Math.min(1, since / 0.6);
    const n = Math.round(s.total * (1 - (1 - k) ** 3));
    Text.draw(ctx, n.toLocaleString('en-US'), VIEW_W / 2, y, { size: 56, weight: 900, color: s.record && k === 1 ? CORAL : INK, outline: '#fff', outlineW: 10 });
    if (k < 1) return;
    if (s.record) Text.draw(ctx, 'New best!', VIEW_W / 2, y + 42, { size: 21, weight: 900, color: INK, outline: '#fff', outlineW: 6 });
    else {
      const best = s.best.toLocaleString('en-US');
      const x = VIEW_W / 2 - (Text.width(ctx, best, 19, 900) + 24) / 2;
      app.assets.get('ui_star').drawIcon(ctx, x + 9, y + 41, 19);
      Text.draw(ctx, best, x + 24, y + 42, { size: 19, weight: 900, color: INK, outline: '#fff', outlineW: 6, align: 'left' });
    }
    this.drawParts(ctx, s, y + 82);
  }

  private drawParts(ctx: Ctx, s: ScoreCard, y: number): void {
    const a = this.host.app.assets;
    const parts: { text: string; sign: (x: number) => void }[] = [{ text: s.baskets.toLocaleString('en-US'), sign: (x) => a.get('ui_basket').drawIcon(ctx, x, y, 24) }];
    if (s.parts > 0) parts.push({ text: String(s.parts), sign: (x) => cleanTray(ctx, x, y) });
    if (s.workload > 1) parts.push({ text: `×${s.workload.toFixed(1)}`, sign: (x) => a.get('ui_workload').drawIcon(ctx, x, y, 23) });
    if (s.garden > 1) parts.push({ text: timesOf(s.garden), sign: (x) => bloom(ctx, x, y, 8) });
    const wide = parts.map((p) => Text.width(ctx, p.text, 16, 900) + 26);
    const gap = 14;
    const w = wide.reduce((sum, n) => sum + n, 0) + gap * (parts.length - 1) + 24;
    let x = (VIEW_W - w) / 2;
    softShadow(ctx, x, y - 19, w, 38, 19, 6, 3, 0.2);
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    ctx.roundRect(x, y - 19, w, 38, 19);
    ctx.fill();
    x += 12;
    parts.forEach((p, i) => {
      p.sign(x + 11);
      Text.draw(ctx, p.text, x + 26, y + 1, { size: 16, weight: 900, color: INK, align: 'left' });
      x += wide[i]! + gap;
    });
  }

  private drawLost(ctx: Ctx, k: number, bleed?: Insets): void {
    veil(ctx, k, bleed);
    const { left } = this.host;
    Text.draw(ctx, 'Out of room', VIEW_W / 2, 247, { size: 45, weight: 900, color: INK, outline: '#fff', outlineW: 9, maxW: VIEW_W - 40 });
    Text.draw(ctx, left === 1 ? 'Just 1 basket to go' : `${left} baskets to go`, VIEW_W / 2, 291, { size: 19, weight: 900, color: INK, outline: '#fff', outlineW: 5 });
  }

  private drawTidy(ctx: Ctx, t: number, k: number, bleed?: Insets): void {
    const { stars, app } = this.host;
    const top = -(bleed?.top ?? 0) - 2;
    const g = ctx.createLinearGradient(0, top, 0, ROOM_WINDOW.top + 150);
    g.addColorStop(0, `rgba(255, 255, 255, ${0.6 * k})`);
    g.addColorStop(0.6, `rgba(255, 255, 255, ${0.4 * k})`);
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(-(bleed?.left ?? 0) - 2, top, VIEW_W + (bleed?.left ?? 0) + (bleed?.right ?? 0) + 4, ROOM_WINDOW.top + 150 - top);
    const star = app.assets.get('ui_star');
    for (let i = 0; i < 3; i++) {
      const x = VIEW_W / 2 + (i - 1) * 78;
      const y = STAR_Y - (i === 1 ? 12 : 0);
      const size = i === 1 ? 74 : 62;
      const p = Motion.reduced ? 1 : Math.min(1, Math.max(0, (t - 0.1 - i * 0.2) / 0.25));
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((i - 1) * 0.16);
      if (i >= stars || p < 1) star.drawIcon(ctx, 0, 0, size, 0.16);
      if (i < stars && p > 0) star.drawIcon(ctx, 0, 0, size * back(p));
      if (i === 1 && i < stars && p >= 1) this.drawSmile(ctx);
      ctx.restore();
      if (i < stars && p > 0 && i >= this.starsShown) {
        this.starsShown = i + 1;
        app.sfx.pop(4 + i * 3);
      }
    }
    Text.draw(ctx, stars === 3 ? 'Spotless!' : 'All tidy!', VIEW_W / 2, STAR_Y + 72, { size: 46, weight: 900, color: INK, outline: '#fff', outlineW: 9 });
  }
}

const onPill = (p: Point) => p.x >= PILL.x && p.x <= PILL.x + PILL.w && p.y >= PILL.y - 4 && p.y <= PILL.y + PILL.h + 6;

/** A tray that never spilled. */
function cleanTray(ctx: Ctx, x: number, y: number): void {
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = EDGE;
  ctx.fillStyle = '#f3c998';
  ctx.beginPath();
  ctx.roundRect(x - 10.5, y - 7, 21, 14, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fffaf0';
  for (let i = -1; i < 2; i++) {
    ctx.beginPath();
    ctx.roundRect(x + i * 5.8 - 2.3, y - 3.5, 4.6, 7, 1.5);
    ctx.fill();
  }
}

/** Past full size and back: a star landing. */
function back(t: number): number {
  const c = 1.9;
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
}
