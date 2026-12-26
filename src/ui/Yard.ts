import { PLAN, planById, PlanNode } from '../data/plan';
import { toolById } from '../data/tools';
import { Room } from '../meta/Room';
import { Point, VIEW_W } from '../render/Layout';
import { Motion } from '../render/Motion';
import { awning, disc, EDGE, INK, LEAF, line, paper, pill, plank, SOFT, WHITE } from '../render/Paint';
import type { App } from './App';
import { featText } from './CharmDrawer';
import { keepsakeTag } from './Doors';
import { Box, openingOf, roomUnder, YARD_VIEW } from '../render/Cottage';
import { RUN_ROOMS } from '../data/rooms';
import { drawRoom, roomParts } from './HouseView';
import { Text } from './Text';

type Ctx = CanvasRenderingContext2D;

const STALL = { awning: 554, shelf: 609, h: 13 };
const GO = { x: 86, y: 646, w: VIEW_W - 172, h: 42 };
const BACK = { x: 43, y: GO.y + GO.h / 2, r: 21 };
const BUBBLE = { w: 232, h: 104 };
/** A room's bubble: its picture, its name and its three keepsakes. */
const CARD = { w: 196, h: 196, pic: 104 };
/** The bubble of a room that isn't open yet. */
const SHUT = { w: 150, h: 66 };
/** The bubble's tail, and the row of signs at the top that a bubble stays under. */
const TAIL = 10;
const SIGNS = 44;

/** The tools the house can stock the run's stall with. */
const STOCK = PLAN.filter((n) => n.unlock.type === 'tool');

export interface YardHost {
  readonly app: App;
  readonly go: string;
  onGo(): void;
  back(): void;
}

type Pick = { type: 'tool'; node: PlanNode } | { type: 'room'; room: Room };
type Hit = 'go' | 'back' | 'buy' | 'bubble' | { pick: Pick };

const samePick = (a: Pick, b: Pick) => (a.type === 'tool' ? b.type === 'tool' && a.node === b.node : b.type === 'room' && a.room === b.room);
const sameHit = (a: Hit | null, b: Hit | null) => a === b || (!!a && !!b && typeof a === 'object' && typeof b === 'object' && samePick(a.pick, b.pick));

/**
 * The house up close, and the stall on its lawn. Keepsakes stock that stall: a tap on a tool opens a
 * bubble with what it does and its price, and a tap on the bubble buys it, since keepsakes don't come
 * back. A tap on a room says how much of it is spotless.
 */
export class Yard {
  private now = 0;
  private picked: Pick | null = null;
  private pickedAt = 0;
  private pressed: Hit | null = null;

  constructor(private readonly host: YardHost) {}

  update(now: number): void {
    this.now = now;
  }

  private stockX(i: number): number {
    return VIEW_W / 2 + (i - (STOCK.length - 1) / 2) * Math.min(66, (VIEW_W - 44) / STOCK.length);
  }

  /** The bubble for a pick and the point its tail is at: over it, or under it where there's no room above. */
  private bubble(p: Pick): Box & { tip: Point } {
    const { w, h } = p.type === 'tool' ? BUBBLE : this.host.app.meta.rooms.includes(p.room.id) ? CARD : SHUT;
    const at = p.type === 'tool' ? { x: this.stockX(STOCK.indexOf(p.node)), y: STALL.shelf - 48, w: 0, h: 0 } : openingOf(p.room.id, YARD_VIEW)!;
    const tip = { x: at.x + at.w / 2, y: at.y - 3 };
    const x = Math.max(12, Math.min(VIEW_W - 12 - w, tip.x - w / 2));
    if (tip.y - h - TAIL >= SIGNS) return { x, y: tip.y - h - TAIL, w, h, tip };
    // Clear of the window box, so its flowers show.
    tip.y = at.y + at.h + 14;
    return { x, y: tip.y + TAIL, w, h, tip };
  }

  /** Furniture styles a room can be shown in: only for rooms drawn from above, with more than one owned. */
  private styles(room: Room): string[] {
    const m = this.host.app.meta;
    if (room.id === 'kitchen' || !m.rooms.includes(room.id)) return [];
    return m.stylesFor(room.id);
  }

  private hit(p: Point): Hit | null {
    if (p.x >= GO.x && p.x <= GO.x + GO.w && p.y >= GO.y - 3 && p.y <= GO.y + GO.h + 6) return 'go';
    if (Math.hypot(p.x - BACK.x, p.y - BACK.y) < BACK.r + 7) return 'back';
    if (this.picked) {
      const b = this.bubble(this.picked);
      if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) return this.picked.type === 'tool' || this.styles(this.picked.room).length > 1 ? 'buy' : 'bubble';
    }
    if (p.y > STALL.awning - 16 && p.y < STALL.shelf + 34) {
      const i = STOCK.findIndex((_, k) => Math.abs(p.x - this.stockX(k)) < 27);
      return i >= 0 ? { pick: { type: 'tool', node: STOCK[i]! } } : null;
    }
    const id = roomUnder(p, YARD_VIEW);
    const room = id === null ? undefined : RUN_ROOMS.find((r) => r.id === id);
    return room ? { pick: { type: 'room', room } } : null;
  }

  down(p: Point): void {
    this.pressed = this.hit(p);
  }

  move(p: Point): void {
    if (this.pressed && !sameHit(this.pressed, this.hit(p))) this.pressed = null;
  }

  up(p: Point): void {
    const h = this.pressed;
    this.pressed = null;
    if (!h) return void (this.picked = null);
    if (!sameHit(h, this.hit(p))) return;
    if (h === 'go') return this.host.onGo();
    if (h === 'back') return this.host.back();
    if (h === 'bubble') return void (this.picked = null);
    if (h === 'buy') return this.act();
    this.picked = this.picked && samePick(this.picked, h.pick) ? null : h.pick;
    this.pickedAt = this.now;
    this.host.app.sfx.pop(2);
  }

  /** What a tap on the bubble does: buys the tool, or shows the room in its next style. */
  private act(): void {
    const { app } = this.host;
    const p = this.picked!;
    if (p.type === 'room') {
      const all = this.styles(p.room);
      app.meta.chooseStyle(p.room.id, all[(all.indexOf(app.meta.styleFor(p.room.id)) + 1) % all.length]!);
      return app.sfx.pop(4);
    }
    if (!app.meta.buy(p.node.id)) return app.sfx.blocked();
    app.sfx.coin();
  }

  // ---- drawing ----

  /** `k` is how far the camera has come in, 0 to 1. */
  draw(ctx: Ctx, k: number): void {
    const { app } = this.host;
    ctx.save();
    ctx.translate(0, (1 - k) * 190);
    this.drawStall(ctx);
    const dy = this.pressed === 'go' ? 2 : 0;
    pill(ctx, GO.x, GO.y + dy, GO.w, GO.h);
    Text.draw(ctx, this.host.go, VIEW_W / 2, GO.y + dy + GO.h / 2 + 1, { size: 21, weight: 900, color: '#fff' });
    disc(ctx, BACK.x, BACK.y + (this.pressed === 'back' ? 1.5 : 0), BACK.r);
    line(ctx, [[BACK.x + 3.5, BACK.y - 8], [BACK.x - 4, BACK.y], [BACK.x + 3.5, BACK.y + 8]], 3.6, INK);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = k;
    app.assets.get('ui_keepsake').drawIcon(ctx, 28, 20, 27);
    Text.draw(ctx, String(app.meta.points), 46, 21.5, { size: 26, weight: 900, align: 'left', color: INK });
    ctx.restore();
    if (this.picked && k === 1) this.drawBubble(ctx, this.picked);
  }

  private drawStall(ctx: Ctx): void {
    const { app } = this.host;
    const y = STALL.shelf;
    const post = '#eab27c';
    ctx.fillStyle = 'rgba(40, 70, 30, 0.2)';
    ctx.beginPath();
    ctx.ellipse(VIEW_W / 2, y + 34, 168, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = post;
    ctx.fillRect(22, STALL.awning, 6, y + 32 - STALL.awning);
    ctx.fillRect(VIEW_W - 28, STALL.awning, 6, y + 32 - STALL.awning);
    ctx.fillStyle = '#fff4ea';
    ctx.fillRect(28, STALL.awning, VIEW_W - 56, y - STALL.awning);
    STOCK.forEach((n, i) => {
      const c = app.meta.check(n);
      const id = (n.unlock as { id: string }).id;
      const up = this.pressed && typeof this.pressed === 'object' && this.pressed.pick.type === 'tool' && this.pressed.pick.node === n ? 1.5 : 0;
      app.assets.get(toolById(id)!.icon).drawIcon(ctx, this.stockX(i), y - 19 + up, 34, c === 'locked' || c === 'feat' ? 0.4 : 1);
    });
    ctx.fillStyle = '#ffe2bd';
    ctx.fillRect(22, y + STALL.h, VIEW_W - 44, 20);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = EDGE;
    ctx.strokeRect(22, y + STALL.h, VIEW_W - 44, 20);
    plank(ctx, 14, y, VIEW_W - 28, STALL.h);
    STOCK.forEach((n, i) => {
      const c = app.meta.check(n);
      if (c !== 'bought') return keepsakeTag(ctx, app, this.stockX(i), y + 14, n.cost, c === 'ok');
      // Yours: it's in the run's stall from now on.
      const x = this.stockX(i);
      line(ctx, [[x - 6, y + 15], [x - 1.5, y + 19.5], [x + 7, y + 10]], 3.4, LEAF);
    });
    awning(ctx, 14, STALL.awning - 12, VIEW_W - 28, 34, 11);
  }

  private drawBubble(ctx: Ctx, p: Pick): void {
    const { app } = this.host;
    const b = this.bubble(p);
    const t = Motion.reduced ? 1 : Math.min(1, (this.now - this.pickedAt) / 0.14);
    const s = 0.8 + 0.2 * (1 - (1 - t) ** 2);
    ctx.save();
    ctx.translate(b.tip.x, b.tip.y);
    ctx.scale(s, s);
    ctx.translate(-b.tip.x, -b.tip.y);
    const dy = this.pressed === 'buy' ? 1.5 : 0;
    ctx.translate(0, dy);
    paper(ctx, b.x, b.y, b.w, b.h, 20);
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    const over = b.tip.y > b.y;
    const edge = over ? b.y + b.h - 1 : b.y + 1;
    ctx.moveTo(b.tip.x - 9, edge);
    ctx.lineTo(b.tip.x, edge + (over ? TAIL : -TAIL));
    ctx.lineTo(b.tip.x + 9, edge);
    ctx.closePath();
    ctx.fill();
    const cx = b.x + b.w / 2;
    if (p.type === 'tool') this.drawTool(ctx, p.node, b, cx);
    else this.drawRoom(ctx, app, p.room, b, cx);
    ctx.restore();
  }

  private drawTool(ctx: Ctx, n: PlanNode, b: Box, cx: number): void {
    const { app } = this.host;
    const t = toolById((n.unlock as { id: string }).id)!;
    Text.draw(ctx, t.name, cx, b.y + 24, { size: 18, weight: 900, color: INK, maxW: b.w - 24 });
    Text.draw(ctx, t.short, cx, b.y + 47, { size: 13.5, weight: 700, color: SOFT, maxW: b.w - 22 });
    const c = app.meta.check(n);
    const y = b.y + 79;
    if (c === 'bought') return Text.draw(ctx, 'In the shop', cx, y, { size: 15, weight: 900, color: LEAF });
    if (c === 'locked') return Text.draw(ctx, `${n.requires.map((r) => planById(r)?.name ?? '').join(', ')} first`, cx, y, { size: 14, weight: 800, color: SOFT, maxW: b.w - 24 });
    if (c === 'feat') return Text.draw(ctx, featText(n.feat!, app.meta.data.records[n.feat!.stat]), cx, y, { size: 14, weight: 800, color: SOFT, maxW: b.w - 24 });
    const ok = c === 'ok';
    const label = ok ? 'Get it' : `You have ${app.meta.points}`;
    const w = Text.width(ctx, label, 16, 900) + 74;
    ctx.fillStyle = ok ? '#e4f1e0' : '#f1ebe6';
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, y - 17, w, 34, 17);
    ctx.fill();
    app.assets.get('ui_keepsake').drawIcon(ctx, cx - w / 2 + 20, y, 19, ok ? 1 : 0.5);
    Text.draw(ctx, String(n.cost), cx - w / 2 + 32, y + 1, { size: 16, weight: 900, align: 'left', color: INK });
    Text.draw(ctx, label, cx + w / 2 - 15, y + 1, { size: 16, weight: 900, align: 'right', color: ok ? INK : SOFT });
  }

  private drawRoom(ctx: Ctx, app: App, room: Room, b: Box, cx: number): void {
    const open = app.meta.rooms.includes(room.id);
    if (!open) {
      Text.draw(ctx, room.name, cx, b.y + 23, { size: 18, weight: 900, color: INK, maxW: b.w - 24 });
      return Text.draw(ctx, 'Opens later', cx, b.y + 47, { size: 14, weight: 800, color: SOFT });
    }
    const pic = { x: b.x + 8, y: b.y + 8, w: b.w - 16, h: CARD.pic };
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(pic.x, pic.y, pic.w, pic.h, 14);
    ctx.clip();
    drawRoom(ctx, app, room, pic);
    ctx.restore();
    Text.draw(ctx, room.name, cx, b.y + 129, { size: 18, weight: 900, color: INK, maxW: b.w - 24 });
    roomParts(app, room).forEach((part, i) => app.assets.get(part.icon).drawIcon(ctx, cx + (i - 1) * 44, b.y + 165, 34, part.done ? 1 : 0.2));
    if (this.styles(room).length < 2) return;
    // More than one look: a tap on the bubble shows the next.
    for (const d of [-1, 1]) {
      const x = cx + d * (b.w / 2 - 22);
      const y = pic.y + pic.h / 2;
      disc(ctx, x, y, 12);
      line(ctx, [[x - d * 2, y - 4.5], [x + d * 2.5, y], [x - d * 2, y + 4.5]], 2.4, INK);
    }
  }
}
