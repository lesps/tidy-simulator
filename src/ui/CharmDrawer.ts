import { trinketById } from '../data/trinkets';
import { iconFor } from '../render/Icons';
import { FRAME_H, Insets, Point } from '../render/Layout';
import { Motion } from '../render/Motion';
import { INK, line, pill, plank, shade, SOFT, softShadow, WHITE } from '../render/Paint';
import { workloadOf } from '../run/Modifier';
import { modsOf } from '../run/Run';
import type { App } from './App';
import { dimAll } from './RoomControls';
import { Text } from './Text';

type Ctx = CanvasRenderingContext2D;

const W = 306;
const CX = W / 2;
const RAIL = 14;
const HOOK = RAIL + 52;
/** Pegs, three across, in the middle of the board. */
const BOARD = { top: 128, bottom: 462 };
const PEGS = { gx: 92, gy: 102 };
const SAY = 498;
const LOAD = 560;
const GO = { x: 22, y: 624, w: W - 44, h: 60 };
const OPEN_TIME = 0.26;
const CLOSE_TIME = 0.2;
const HOP = 0.3;
const SWING = 0.8;
const HOOK_WOOD = '#b98268';

export interface DrawerHost {
  readonly go: string;
  onGo(from: Point): void;
  closed(): void;
}

/** A thing on the pegboard or the rail that can be touched. */
type Spot = { type: 'charm'; id: string } | { type: 'go' | 'away' | 'board' };
const same = (a: Spot | null, b: Spot | null) => !!a && !!b && a.type === b.type && (a as { id?: string }).id === (b as { id?: string }).id;

/**
 * The charms owned, on hooks, in a drawer from the left edge. A tap hangs a charm on the rail and another
 * takes it off; a full rail swaps with the last one hung, so nothing is ever refused. The line in the
 * middle says what the last one touched does, and under it is what they add up to: workload, and the
 * keepsakes a finished Kitchen pays for it. More charms and hooks grow on the upgrade tree.
 */
export class CharmDrawer {
  private now = 0;
  private openedAt: number | null = null;
  private closedAt: number | null = null;
  private pressed: Spot | null = null;
  private from: Point | null = null;
  /** What the line in the middle speaks of. */
  private about: string | null = null;
  /** When each charm was last hung, for its hop and swing. */
  private readonly hung = new Map<string, number>();

  constructor(
    private readonly app: App,
    private readonly host: DrawerHost,
  ) {
    this.about = app.meta.data.equipped[0] ?? null;
  }

  get gone(): boolean {
    return this.closedAt !== null && this.now - this.closedAt >= CLOSE_TIME;
  }

  close(): void {
    if (this.closedAt !== null) return;
    this.closedAt = Motion.reduced ? this.now - CLOSE_TIME : this.now;
    this.host.closed();
  }

  update(now: number): void {
    this.now = now;
    this.openedAt ??= now;
  }

  /** How far in it is, 0 to 1. */
  private get out(): number {
    if (this.closedAt !== null) return 1 - Math.min(1, (this.now - this.closedAt) / CLOSE_TIME);
    if (Motion.reduced || this.openedAt === null) return 1;
    return 1 - (1 - Math.min(1, (this.now - this.openedAt) / OPEN_TIME)) ** 3;
  }

  // ---- where things are ----

  private get hooks(): number {
    return this.app.meta.slots;
  }

  private get charms(): string[] {
    return this.app.meta.trinkets;
  }

  private hookX(i: number): number {
    const n = this.hooks;
    return CX + (i - (n - 1) / 2) * Math.min(92, 288 / n);
  }

  private peg(i: number): Point {
    const { charms } = this;
    // A row that isn't full hangs in the middle.
    const row = Math.floor(i / 3);
    const across = Math.min(3, charms.length - row * 3);
    const rows = Math.ceil(charms.length / 3);
    return { x: CX + ((i % 3) - (across - 1) / 2) * PEGS.gx, y: (BOARD.top + BOARD.bottom) / 2 - 6 + (row - (rows - 1) / 2) * PEGS.gy };
  }

  // ---- input ----

  private hit(p: Point): Spot {
    if (p.x > W + 4) return { type: 'away' };
    if (p.y >= GO.y - 4 && p.x >= GO.x && p.x <= GO.x + GO.w) return { type: 'go' };
    const m = this.app.meta;
    if (p.y < 112) {
      for (let i = 0; i < this.hooks; i++)
        if (Math.abs(p.x - this.hookX(i)) < Math.min(38, 144 / this.hooks)) {
          const id = m.data.equipped[i];
          if (id) return { type: 'charm', id };
        }
      return { type: 'board' };
    }
    const { charms } = this;
    const i = charms.findIndex((_, k) => {
      const c = this.peg(k);
      return Math.abs(p.x - c.x) < 44 && p.y > c.y - 40 && p.y < c.y + 52;
    });
    if (i >= 0) return { type: 'charm', id: charms[i]! };
    return { type: 'board' };
  }

  down(p: Point): void {
    if (this.closedAt !== null) return;
    this.from = p;
    this.pressed = this.hit(p);
  }

  move(p: Point): void {
    if (!this.from) return;
    // A swipe to the left puts it away.
    if (p.x > -1000 && this.from.x - p.x > 50 && Math.abs(p.y - this.from.y) < 60) {
      this.from = null;
      this.pressed = null;
      this.close();
      return;
    }
    if (this.pressed && !same(this.pressed, this.hit(p))) this.pressed = null;
  }

  up(p: Point): void {
    const s = this.pressed;
    this.pressed = null;
    this.from = null;
    if (!s || !same(s, this.hit(p))) return;
    this.tap(s);
  }

  private tap(s: Spot): void {
    const m = this.app.meta;
    if (s.type === 'away') return this.close();
    if (s.type === 'go') return this.host.onGo({ x: GO.x + GO.w / 2, y: GO.y + GO.h / 2 });
    if (s.type !== 'charm') return;
    m.wear(s.id);
    if (m.data.equipped.includes(s.id)) this.hung.set(s.id, this.now);
    this.about = s.id;
    this.app.sfx.pop(2);
  }

  // ---- drawing ----

  draw(ctx: Ctx, bleed?: Insets): void {
    const t = this.out;
    const b = bleed ?? { top: 0, right: 0, bottom: 0, left: 0 };
    dimAll(ctx, 0.38 * t, bleed);
    ctx.save();
    ctx.translate(-(1 - t) * (W + 30 + b.left), 0);
    const x = -b.left - 30;
    const y = -b.top - 2;
    const w = W - x;
    const h = FRAME_H + b.top + b.bottom + 4;
    softShadow(ctx, x, y, w, h, 30, 16, 0, 0.4);
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, [0, 30, 30, 0]);
    ctx.fill();
    ctx.fillStyle = shade(0.09);
    for (let dy = BOARD.top; dy < BOARD.bottom; dy += 17)
      for (let dx = 12; dx < W - 6; dx += 17) {
        ctx.beginPath();
        ctx.arc(dx, dy, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    this.drawRail(ctx, x);
    this.charms.forEach((id, i) => this.drawPeg(ctx, id, i));
    if (this.about) Text.draw(ctx, trinketById(this.about)?.short ?? '', CX, SAY, { size: 15, weight: 800, color: INK, maxW: W - 30 });
    this.drawLoad(ctx);
    const dy = this.pressed?.type === 'go' ? 2 : 0;
    pill(ctx, GO.x, GO.y + dy, GO.w, GO.h);
    Text.draw(ctx, this.host.go, CX, GO.y + dy + GO.h / 2 + 1, { size: 25, weight: 900, color: '#fff' });
    ctx.restore();
  }

  private drawRail(ctx: Ctx, x: number): void {
    const m = this.app.meta;
    plank(ctx, x, RAIL, W - x, 15);
    // Five hooks hang closer together.
    const size = Math.min(60, 262 / this.hooks);
    for (let i = 0; i < this.hooks; i++) {
      const hx = this.hookX(i);
      const id = m.data.equipped[i];
      const to = { x: hx, y: HOOK };
      line(ctx, [[hx, RAIL + 7], [hx, RAIL + 20]], 4, HOOK_WOOD);
      ctx.fillStyle = HOOK_WOOD;
      ctx.beginPath();
      ctx.arc(hx, RAIL + 7, 4.4, 0, Math.PI * 2);
      ctx.fill();
      if (!id) {
        ctx.save();
        ctx.setLineDash([4, 5]);
        ctx.lineWidth = 2;
        ctx.strokeStyle = shade(0.25);
        ctx.beginPath();
        ctx.arc(hx, HOOK, 23, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        continue;
      }
      const since = this.now - (this.hung.get(id) ?? -9);
      const k = Motion.reduced ? 1 : Math.min(1, since / HOP);
      const a = this.peg(this.charms.indexOf(id));
      const e = 1 - (1 - k) ** 3;
      const px = a.x + (to.x - a.x) * e;
      const py = a.y + (to.y - a.y) * e - Math.sin(k * Math.PI) * 18;
      const s = since - HOP;
      const swing = Motion.reduced || s > SWING || s < 0 ? 0.04 * (i % 2 ? -1 : 1) : Math.sin(s * 14) * 0.3 * (1 - s / SWING) ** 2;
      ctx.save();
      ctx.translate(px, py - 34);
      ctx.rotate(swing);
      this.app.assets.get(iconFor('trinket', id)).drawIcon(ctx, 0, 34, size);
      ctx.restore();
    }
  }

  private drawPeg(ctx: Ctx, id: string, i: number): void {
    const m = this.app.meta;
    const c = this.peg(i);
    const s: Spot = { type: 'charm', id };
    const worn = m.data.equipped.includes(id);
    if (worn) {
      ctx.fillStyle = shade(0.08);
      ctx.beginPath();
      ctx.arc(c.x, c.y + 2, 23, 0, Math.PI * 2);
      ctx.fill();
    } else this.app.assets.get(iconFor('trinket', id)).drawIcon(ctx, c.x, c.y + (same(this.pressed, s) ? 1.5 : 0), 52);
    Text.draw(ctx, trinketById(id)!.name, c.x, c.y + 40, { size: 12, weight: 800, color: worn ? SOFT : INK, maxW: 88 });
  }

  /** What they add up to: workload, and the keepsakes a finished Kitchen pays for it. */
  private drawLoad(ctx: Ctx): void {
    const a = this.app.assets;
    const { equipped } = this.app.meta.data;
    const each = workloadOf(modsOf(equipped, null));
    const load = String(each);
    // Long lease's second Kitchen pays it again.
    const pays = each * (equipped.includes('long_lease') ? 2 : 1);
    const w = Text.width(ctx, load, 24, 900);
    const x = CX - w - 58;
    ctx.save();
    if (each === 0) ctx.globalAlpha *= 0.35;
    a.get('ui_workload').drawIcon(ctx, x + 14, LOAD, 29);
    Text.draw(ctx, load, x + 34, LOAD + 1, { size: 24, weight: 900, align: 'left', color: INK });
    line(ctx, [[CX - 10, LOAD], [CX + 8, LOAD]], 3, SOFT);
    line(ctx, [[CX + 2, LOAD - 6], [CX + 8, LOAD], [CX + 2, LOAD + 6]], 3, SOFT);
    a.get('ui_keepsake').drawIcon(ctx, CX + 36, LOAD, 28);
    Text.draw(ctx, `+${pays}`, CX + 55, LOAD + 1, { size: 24, weight: 900, align: 'left', color: INK });
    ctx.restore();
  }
}
