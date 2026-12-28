import { iconFor } from '../render/Icons';
import { Insets, Point, VIEW_W } from '../render/Layout';
import { Motion } from '../render/Motion';
import { disc, INK, paper, pill, softShadow, WHITE } from '../render/Paint';
import type { App } from './App';
import { CharmDrawer } from './CharmDrawer';
import { bloom } from './GardenView';
import { Text } from './Text';

type Ctx = CanvasRenderingContext2D;

const GO = { x: 86, y: 624, w: VIEW_W - 172, h: 60 };
const DOOR = { y: GO.y + GO.h / 2, r: 28, x: 43 };
const EXTRA_H = 44;
/** How long one keepsake takes to fly to the house, and the wait between two. */
const FLY = 0.5;
const FLY_GAP = 0.13;

/** A quieter way on, in white, above the coral one. */
export interface Extra {
  label: string;
  icon?: string;
  count?: number;
  run(from: Point): void;
}

export interface DoorsHost {
  readonly go: string;
  onGo(from: Point): void;
  readonly extras?: readonly Extra[];
  /** Keepsakes just earned: they fly from here to the house. */
  readonly earned?: { n: number; from: Point };
}

type Hit = 'go' | 'charms' | 'house' | number;

/**
 * The row at the foot of the title and of a run's end: the charms on the left, the house on the right,
 * and the one coral button between them. The same three wherever they show, so a rule can change or
 * keepsakes be spent on the way into the next run.
 */
export class Doors {
  drawer: CharmDrawer | null = null;
  private pressed: Hit | null = null;
  private now = 0;
  private born: number | null = null;

  constructor(
    private readonly app: App,
    private readonly host: DoorsHost,
  ) {}

  /** Slides the charm drawer in from the left. */
  openDrawer(): void {
    this.app.resume.save({ screen: 'setup' });
    this.drawer = new CharmDrawer(this.app, {
      go: this.app.run && !this.app.run.fresh ? 'New run' : 'Play',
      onGo: (from) => this.app.newRun(from),
      closed: () => this.app.resume.save({ screen: this.app.run ? 'run' : 'home' }),
    });
  }

  update(now: number): void {
    this.now = now;
    this.born ??= now;
    this.drawer?.update(now);
    if (this.drawer?.gone) this.drawer = null;
  }

  private extraBox(i: number): { x: number; y: number; w: number; h: number } {
    const e = this.host.extras![i]!;
    const w = Math.max(116, e.label.length * 10 + (e.icon ? 40 : 0) + (e.count ? 30 : 0) + 40);
    return { x: VIEW_W / 2 - w / 2, y: GO.y - 12 - (i + 1) * (EXTRA_H + 8) + 8, w, h: EXTRA_H };
  }

  private hit(p: Point): Hit | null {
    if (p.x >= GO.x && p.x <= GO.x + GO.w && p.y >= GO.y - 4 && p.y <= GO.y + GO.h + 6) return 'go';
    if (Math.hypot(p.x - DOOR.x, p.y - DOOR.y) <= DOOR.r + 8) return 'charms';
    if (Math.hypot(p.x - (VIEW_W - DOOR.x), p.y - DOOR.y) <= DOOR.r + 8) return 'house';
    const i = (this.host.extras ?? []).findIndex((_, k) => {
      const b = this.extraBox(k);
      return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
    });
    return i >= 0 ? i : null;
  }

  /** True when the press was on one of them. */
  down(p: Point): boolean {
    if (this.drawer) return this.drawer.down(p), true;
    this.pressed = this.hit(p);
    return this.pressed !== null;
  }

  move(p: Point): void {
    if (this.drawer) return this.drawer.move(p);
    if (this.pressed !== null && this.hit(p) !== this.pressed) this.pressed = null;
  }

  up(p: Point): boolean {
    if (this.drawer) return this.drawer.up(p), true;
    const h = this.pressed;
    this.pressed = null;
    if (h === null || this.hit(p) !== h) return false;
    if (h === 'go') this.host.onGo({ x: GO.x + GO.w / 2, y: GO.y + GO.h / 2 });
    else if (h === 'charms') this.openDrawer();
    else if (h === 'house') this.app.openPlan();
    else this.host.extras![h]!.run(p);
    return true;
  }

  draw(ctx: Ctx): void {
    const a = this.app.assets;
    (this.host.extras ?? []).forEach((e, i) => {
      const b = this.extraBox(i);
      const dy = this.pressed === i ? 1.5 : 0;
      paper(ctx, b.x, b.y + dy, b.w, b.h, b.h / 2);
      const count = e.count ? String(e.count) : '';
      const tw = Text.width(ctx, e.label, 18, 900);
      const total = tw + (e.icon ? 32 : 0) + (count ? 30 : 0);
      let x = VIEW_W / 2 - total / 2;
      const y = b.y + dy + b.h / 2;
      if (e.icon) {
        a.get(e.icon).drawIcon(ctx, x + 12, y, 25);
        x += 32;
      }
      Text.draw(ctx, e.label, x, y + 1, { size: 18, weight: 900, align: 'left', color: INK });
      if (count) {
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(x + tw + 20, y, 10, 0, Math.PI * 2);
        ctx.fill();
        Text.draw(ctx, count, x + tw + 20, y + 1, { size: 12, weight: 900, color: '#fff' });
      }
    });
    const dy = this.pressed === 'go' ? 2 : 0;
    pill(ctx, GO.x, GO.y + dy, GO.w, GO.h);
    Text.draw(ctx, this.host.go, VIEW_W / 2, GO.y + dy + GO.h / 2 + 1, { size: 25, weight: 900, color: '#fff', maxW: GO.w - 26 });
    this.drawCharms(ctx, DOOR.x, DOOR.y + (this.pressed === 'charms' ? 1.5 : 0));
    this.drawHouse(ctx, VIEW_W - DOOR.x, DOOR.y + (this.pressed === 'house' ? 1.5 : 0));
  }

  /** The drawer over everything else on the screen. */
  drawOver(ctx: Ctx, bleed?: Insets): void {
    this.drawer?.draw(ctx, bleed);
  }

  /** The charms you wear, two at most; an empty hook when there are none. */
  private drawCharms(ctx: Ctx, x: number, y: number): void {
    const a = this.app.assets;
    disc(ctx, x, y, DOOR.r);
    const worn = this.app.meta.data.equipped.map((id) => iconFor('trinket', id));
    if (worn.length > 1) {
      for (const [icon, dx, turn] of [[worn[0]!, -7, 0.14], [worn[1]!, 7, -0.12]] as const) {
        ctx.save();
        ctx.translate(x + dx, y + (dx < 0 ? -1 : 2));
        ctx.rotate(turn);
        a.get(icon).drawIcon(ctx, 0, 0, 31);
        ctx.restore();
      }
    } else a.get(worn[0] ?? 'ui_trinket_slot').drawIcon(ctx, x, y, worn.length ? 36 : 30);
  }

  private drawHouse(ctx: Ctx, x: number, y: number): void {
    const a = this.app.assets;
    disc(ctx, x, y, DOOR.r);
    // With the tree done, keepsakes go to the garden.
    if (this.app.angled && this.app.meta.treeDone) bloom(ctx, x, y + 0.5, 15.5);
    else a.get('ui_house').drawIcon(ctx, x, y - 1, 34);
    const e = this.host.earned;
    const since = this.now - (this.born ?? this.now) - 0.7;
    const landed = !e || Motion.reduced ? (e?.n ?? 0) : Math.max(0, Math.min(e.n, Math.floor((since - FLY) / FLY_GAP) + 1));
    const have = this.app.meta.points - (e?.n ?? 0) + landed;
    if (have > 0) keepsakeTag(ctx, this.app, x + 17, y - 23, have);
    if (!e || Motion.reduced) return;
    for (let i = 0; i < e.n; i++) {
      const k = (since - i * FLY_GAP) / FLY;
      if (k <= 0 || k >= 1) continue;
      const s = k * k * (3 - 2 * k);
      a.get('ui_keepsake').drawIcon(ctx, e.from.x + (x + 10 - e.from.x) * s, e.from.y + (y - 23 - e.from.y) * s - Math.sin(k * Math.PI) * 60, 28 - 10 * k);
    }
  }
}

/** A small white tag with a number of keepsakes: what's there to spend, or what a thing costs. */
export function keepsakeTag(ctx: Ctx, app: App, x: number, y: number, n: number, strong = true): void {
  const w = Text.width(ctx, String(n), 12, 900) + 27;
  softShadow(ctx, x - w / 2, y - 10, w, 20, 10, 4, 1.5, 0.25);
  ctx.fillStyle = WHITE;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 10, w, 20, 10);
  ctx.fill();
  app.assets.get('ui_keepsake').drawIcon(ctx, x - w / 2 + 12, y, 14, strong ? 1 : 0.5);
  Text.draw(ctx, String(n), x - w / 2 + 20, y + 0.8, { size: 12, weight: 900, align: 'left', color: strong ? INK : '#8d7883' });
}
