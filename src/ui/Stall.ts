import { STOP_TAGS } from '../data/route';
import { toolById } from '../data/tools';
import { trinketById } from '../data/trinkets';
import type { AssetLoader } from '../render/AssetLoader';
import { countBadge } from '../render/BoardView';
import { iconFor } from '../render/Icons';
import { FRAME_H, Insets, Point, ROOM_WINDOW, VIEW_W } from '../render/Layout';
import { Motion } from '../render/Motion';
import { disc, GOLD, INK, LEAF, line, pill, plank, shade, SOFT, softShadow, WHITE } from '../render/Paint';
import type { Sfx } from '../render/Sfx';
import type { Run } from '../run/Run';
import type { Offer } from '../run/Shop';
import { dimAll } from './RoomControls';
import { Text } from './Text';

type Ctx = CanvasRenderingContext2D;

/** Where the stall stands once it's up, and what's on it, measured down from its top. */
export const STALL_TOP = 278;
const TOP = STALL_TOP;
const SHELF = 158;
const COINS = 322;
/** The way on, and the line the pause button shares with it. */
const GO = { x: 64, y: 634, w: VIEW_W - 64 - 14, h: 52 };
export const STALL_BAR = GO.y + GO.h / 2;
const RESTOCK = { x: VIEW_W - 62, r: 21 };

const OPEN_TIME = 0.34;
const CLOSE_TIME = 0.24;
const COUNT_TIME = 0.4;
const HOP_TIME = 0.3;

export interface StallHost {
  readonly run: Run;
  readonly assets: AssetLoader;
  readonly sfx: Pick<Sfx, 'coin' | 'pop' | 'blocked'>;
  /** Saves the run after every purchase. */
  save(): void;
  /** The way on: what it says and what it does. */
  readonly go: string;
  leave(): void;
  /** Coins just earned, shown over the room as the stall comes up; absent when it reopens from a save. */
  readonly earned?: number;
}

type Hit = number | 'restock' | 'go';

/**
 * The shop: a market stall that rolls up over the room at a break. A tap buys, and a tap on the empty
 * place gives the thing back for what it cost, so nothing needs a second tap to confirm. Whatever holds
 * it passes presses on and draws it over the dimmed room.
 */
export class Stall {
  private now = 0;
  private openedAt: number | null = null;
  private closedAt: number | null = null;
  private pressed: Hit | null = null;
  /** The purse counts from one amount to another after each change. */
  private purse: { from: number; to: number; at: number };
  /** When each place last changed hands, for a small hop. */
  private readonly hops = new Map<number, number>();
  /** A press on something too dear shakes the purse. */
  private shortAt = -9;
  private shelf: Offer[] = [];

  /** Only the stall itself, with nothing floating over the room (while paused). */
  bare = false;

  constructor(private readonly host: StallHost) {
    const coins = host.run.state.coins;
    this.purse = { from: coins - (host.earned ?? 0), to: coins, at: 0 };
  }

  get closed(): boolean {
    return this.closedAt !== null && this.now - this.closedAt >= CLOSE_TIME;
  }

  get closing(): boolean {
    return this.closedAt !== null;
  }

  /** All the way up and still. */
  get settled(): boolean {
    return !this.closing && this.height >= 1;
  }

  /** Rolls it down with what was on it; the room underneath can be played at once. */
  close(): void {
    this.closedAt = this.now;
    if (Motion.reduced) this.closedAt -= CLOSE_TIME;
  }

  update(now: number): void {
    this.now = now;
    if (this.openedAt === null) {
      this.openedAt = now;
      this.purse.at = now + (this.host.earned ? OPEN_TIME : 0);
    }
  }

  /** How far up it is, 0 to 1. */
  private get height(): number {
    if (this.closedAt !== null) return 1 - Math.min(1, (this.now - this.closedAt) / CLOSE_TIME) ** 2;
    if (Motion.reduced || this.openedAt === null) return 1;
    return 1 - (1 - Math.min(1, (this.now - this.openedAt) / OPEN_TIME)) ** 3;
  }

  /** What's on the shelf. Leaving the shop empties it, but not the stall still rolling down. */
  private get offers(): readonly Offer[] {
    if (!this.closing) this.shelf = this.host.run.state.offers.map((o) => ({ ...o }));
    return this.shelf;
  }

  private get pitch(): number {
    return VIEW_W / Math.max(1, this.offers.length);
  }

  private hit(p: Point): Hit | null {
    if (p.x >= GO.x && p.x <= GO.x + GO.w && p.y >= GO.y - 4 && p.y <= GO.y + GO.h + 6) return 'go';
    if (Math.hypot(p.x - RESTOCK.x, p.y - TOP - COINS) <= RESTOCK.r + 6 || (Math.abs(p.y - TOP - COINS) < 24 && p.x > RESTOCK.x)) return 'restock';
    if (p.y > TOP + 50 && p.y < TOP + COINS - 26) {
      const i = Math.floor(p.x / this.pitch);
      return i >= 0 && i < this.offers.length ? i : null;
    }
    return null;
  }

  down(p: Point): void {
    this.pressed = this.closing ? null : this.hit(p);
  }

  move(p: Point): void {
    if (this.pressed !== null && this.hit(p) !== this.pressed) this.pressed = null;
  }

  up(p: Point): void {
    const h = this.pressed;
    this.pressed = null;
    if (h === null || this.hit(p) !== h) return;
    if (h === 'go') this.host.leave();
    else if (h === 'restock') this.restock();
    else this.take(h);
  }

  private count(): void {
    const shown = this.shownCoins;
    this.purse = { from: shown, to: this.host.run.state.coins, at: this.now };
  }

  private take(i: number): void {
    const { run, sfx } = this.host;
    const sold = run.state.offers[i]!.sold;
    const done = sold ? run.giveBack(i) : run.buy(i);
    if (!done) {
      this.shortAt = this.now;
      sfx.blocked();
      return;
    }
    if (sold) sfx.pop(2);
    else sfx.coin();
    this.hops.set(i, this.now);
    this.count();
    this.host.save();
  }

  private restock(): void {
    const { run, sfx } = this.host;
    if (!run.reroll()) {
      this.shortAt = this.now;
      sfx.blocked();
      return;
    }
    sfx.pop(5);
    run.state.offers.forEach((_, i) => this.hops.set(i, this.now + i * 0.05));
    this.count();
    this.host.save();
  }

  private get shownCoins(): number {
    if (Motion.reduced) return this.purse.to;
    const k = Math.min(1, Math.max(0, (this.now - this.purse.at) / COUNT_TIME));
    return Math.round(this.purse.from + (this.purse.to - this.purse.from) * k);
  }

  draw(ctx: Ctx, bleed?: Insets): void {
    if (this.closed) return;
    const { assets, earned } = this.host;
    const t = this.height;
    dimAll(ctx, 0.42 * t, bleed);
    ctx.save();
    ctx.globalAlpha = t;
    if (earned && !this.closing && !this.bare) this.drawEarned(ctx, earned);
    if (!this.bare) this.drawHeld(ctx);
    ctx.restore();
    ctx.save();
    ctx.translate(0, TOP + (1 - t) * (FRAME_H - TOP + 40 + (bleed?.bottom ?? 0)));
    const x = -(bleed?.left ?? 0) - 2;
    const w = VIEW_W + (bleed?.left ?? 0) + (bleed?.right ?? 0) + 4;
    const lift = ctx.createLinearGradient(0, -14, 0, 4);
    lift.addColorStop(0, shade(0));
    lift.addColorStop(1, shade(0.3));
    ctx.fillStyle = lift;
    ctx.fillRect(x, -14, w, 18);
    ctx.fillStyle = WHITE;
    ctx.fillRect(x, 4, w, FRAME_H + (bleed?.bottom ?? 0));
    // The back of the stall, lighter toward the shelf.
    const back = ctx.createLinearGradient(0, 30, 0, SHELF);
    back.addColorStop(0, '#e3d3bf');
    back.addColorStop(0.35, '#fbf4e8');
    back.addColorStop(1, WHITE);
    ctx.fillStyle = back;
    ctx.fillRect(x, 4, w, SHELF - 4);
    const awning = assets.get('ui_shop_awning');
    const k = w / Math.max(1, awning.w - 4);
    awning.draw(ctx, VIEW_W / 2, 14 * k - 6, k);
    plank(ctx, x, SHELF, w, 15);
    const under = ctx.createLinearGradient(0, SHELF + 16, 0, SHELF + 28);
    under.addColorStop(0, shade(0.16));
    under.addColorStop(1, shade(0));
    ctx.fillStyle = under;
    ctx.fillRect(x, SHELF + 16, w, 12);
    this.offers.forEach((o, i) => this.drawOffer(ctx, o, i));
    this.drawPurse(ctx);
    const y = GO.y - TOP + (this.pressed === 'go' ? 2 : 0);
    pill(ctx, GO.x, y, GO.w, GO.h);
    Text.draw(ctx, this.host.go, GO.x + GO.w / 2, y + GO.h / 2 + 1, { size: 23, weight: 900, color: '#fff', maxW: GO.w - 30 });
    ctx.restore();
  }

  /** What the part paid, over the room; a part with no spill says so, since it's why everything reads Free. */
  private drawEarned(ctx: Ctx, earned: number): void {
    const text = `+${earned}`;
    const w = Text.width(ctx, text, 46, 900);
    const y = ROOM_WINDOW.top + 54;
    Text.draw(ctx, text, VIEW_W / 2 - 22, y, { size: 46, weight: 900, color: '#fff' });
    this.host.assets.get('ui_coin').drawIcon(ctx, VIEW_W / 2 - 22 + w / 2 + 28, y - 1, 38);
    if (this.host.run.state.freebie) Text.draw(ctx, 'No spills!', VIEW_W / 2, y + 40, { size: 20, weight: 900, color: GOLD });
  }

  /** The tools the run has, small, just over the awning. */
  private drawHeld(ctx: Ctx): void {
    const held = Object.entries(this.host.run.state.tools);
    if (!held.length) return;
    const gap = Math.min(38, (VIEW_W - 40) / held.length);
    const w = gap * held.length + 14;
    ctx.fillStyle = shade(0.5);
    ctx.beginPath();
    ctx.roundRect(VIEW_W / 2 - w / 2, TOP - 43, w, 36, 18);
    ctx.fill();
    held.forEach(([id, n], i) => {
      const x = VIEW_W / 2 + (i - (held.length - 1) / 2) * gap;
      this.host.assets.get(toolById(id)!.icon).drawIcon(ctx, x, TOP - 25, 26);
      if (n > 1) countBadge(ctx, n, x + 13, TOP - 37);
    });
  }

  private drawOffer(ctx: Ctx, o: Offer, i: number): void {
    const { run, assets } = this.host;
    const t = toolById(o.toolId)!;
    const p = this.pitch;
    const x = p * (i + 0.5);
    const big = Math.min(74, p * 0.8);
    const can = this.closing || run.canBuy(i);
    const since = this.now - (this.hops.get(i) ?? -9);
    const k = Motion.reduced ? 1 : Math.min(1, Math.max(0, since / HOP_TIME));
    if (o.sold) {
      ctx.fillStyle = shade(0.08);
      ctx.beginPath();
      ctx.ellipse(x, SHELF - 6, big * 0.42, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      // It hops off the shelf, up to the tools; the way back is left in its place.
      assets.get('tool_undo').drawIcon(ctx, x, SHELF - 38, 24, 0.55 * k);
      if (k < 1) assets.get(t.icon).drawIcon(ctx, x + (VIEW_W / 2 - x) * k * k, SHELF - 42 - k * 150, big * (1 - 0.6 * k), 1 - k * k);
    } else {
      const press = this.pressed === i ? 3 : 0;
      ctx.fillStyle = shade(0.15);
      ctx.beginPath();
      ctx.ellipse(x, SHELF - 3, big * 0.44, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      const drop = k < 1 ? Math.sin(k * Math.PI) * 12 : 0;
      assets.get(t.icon).drawIcon(ctx, x, SHELF - 5 - big / 2 + press - drop, big, can ? 1 : 0.45);
      this.drawPairs(ctx, o.toolId, x + big / 2 - 4, SHELF - big - 1);
      this.drawTag(ctx, x, SHELF + 8, o.price, can);
    }
    const soft = !can && !o.sold;
    let y = SHELF + 45;
    const names = Text.wrap(ctx, t.name, p - 8, p < 100 ? 15 : 16, 900);
    for (const l of names) {
      Text.draw(ctx, l, x, y, { size: p < 100 ? 15 : 16, weight: 900, color: soft ? SOFT : INK, maxW: p - 8 });
      y += 17;
    }
    y += 2;
    for (const l of Text.wrap(ctx, t.short, p - 14, 12.5, 700)) {
      Text.draw(ctx, l, x, y, { size: 12.5, weight: 700, color: SOFT, maxW: p - 10 });
      y += 15;
    }
  }

  /** What it goes well with that the run already has, as a small picture on its shoulder. */
  private drawPairs(ctx: Ctx, id: string, x: number, y: number): void {
    const pair = this.host.run.pairsHeld(id)[0];
    if (!pair) return;
    const icon = toolById(pair)?.icon ?? (trinketById(pair) ? iconFor('trinket', pair) : STOP_TAGS.find((t) => t.id === pair)?.icon);
    if (!icon) return;
    disc(ctx, x, y, 14);
    this.host.assets.get(icon).drawIcon(ctx, x, y, 19);
    ctx.fillStyle = LEAF;
    ctx.beginPath();
    ctx.arc(x - 11, y + 9, 6.5, 0, Math.PI * 2);
    ctx.fill();
    line(ctx, [[x - 14, y + 9], [x - 8, y + 9]], 2, '#fff');
    line(ctx, [[x - 11, y + 6], [x - 11, y + 12]], 2, '#fff');
  }

  private drawTag(ctx: Ctx, x: number, y: number, price: number, can: boolean): void {
    const free = price === 0;
    const label = free ? 'Free' : String(price);
    const w = Text.width(ctx, label, 16, 900) + (free ? 22 : 38);
    softShadow(ctx, x - w / 2, y - 13, w, 26, 9, 5, 2, 0.3);
    ctx.fillStyle = free ? LEAF : can ? '#fff' : '#f1ebe6';
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - 13, w, 26, 9);
    ctx.fill();
    if (free) return Text.draw(ctx, label, x, y + 1, { size: 16, weight: 900, color: '#fff' });
    this.host.assets.get('ui_coin').drawIcon(ctx, x - w / 2 + 15, y, 17, can ? 1 : 0.5);
    Text.draw(ctx, label, x - w / 2 + 27, y + 1, { size: 16, weight: 900, align: 'left', color: can ? INK : '#8d7883' });
  }

  private drawPurse(ctx: Ctx): void {
    const { run, assets } = this.host;
    const short = this.now - this.shortAt;
    const shake = short < 0.3 && !Motion.reduced ? Math.sin(short * 60) * 4 * (1 - short / 0.3) : 0;
    assets.get('ui_coin').drawIcon(ctx, 34 + shake, COINS, 30);
    Text.draw(ctx, String(this.shownCoins), 55 + shake, COINS + 1.5, { size: 28, weight: 900, align: 'left', color: INK });
    const cost = run.rerollPrice;
    const can = run.state.coins >= cost;
    const y = COINS + (this.pressed === 'restock' ? 1.5 : 0);
    disc(ctx, RESTOCK.x, y, RESTOCK.r);
    ctx.save();
    if (!can) ctx.globalAlpha *= 0.4;
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(RESTOCK.x, y, 8.5, -0.3, Math.PI * 1.45);
    ctx.stroke();
    ctx.translate(RESTOCK.x + 8.4, y - 3);
    ctx.rotate(0.15);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(5.5, 0);
    ctx.lineTo(0, -7.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    if (cost === 0) return;
    assets.get('ui_coin').drawIcon(ctx, RESTOCK.x + 33, y, 15, can ? 1 : 0.5);
    Text.draw(ctx, String(cost), RESTOCK.x + 43, y + 1, { size: 15, weight: 900, align: 'left', color: can ? INK : '#8d7883' });
  }
}
