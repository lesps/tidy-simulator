import { PERKS, perkById } from '../data/perks';
import { Feat, PLAN, planById, PlanNode } from '../data/plan';
import { TRINKETS, trinketById } from '../data/trinkets';
import { iconFor, perkIcon, workloadIcon, workloadText } from '../render/Icons';
import { FRAME_H, Insets, Point } from '../render/Layout';
import { Motion } from '../render/Motion';
import { disc, INK, line, paper, pill, PINK, plank, shade, SOFT, softShadow, WHITE } from '../render/Paint';
import { coinMultiplier, heatOf } from '../run/Modifier';
import { modsOf } from '../run/Run';
import type { App } from './App';
import { keepsakeTag } from './Doors';
import { dimAll } from './RoomControls';
import { Text } from './Text';

type Ctx = CanvasRenderingContext2D;

const W = 306;
const CX = W / 2;
const RAIL = 14;
const HOOK = RAIL + 52;
/** Pegs, three across: a fourth row only fits closer together. */
const ROWS = Math.ceil(TRINKETS.length / 3);
const PEGS = { y: ROWS > 3 ? 134 : 146, gx: 92, gy: ROWS > 3 ? 79 : 98 };
const SAY = 428;
const BUY = { y: 443, h: 32 };
const LOAD = 506;
const PERK_Y = 562;
const GO = { x: 22, y: 624, w: W - 44, h: 60 };
const OPEN_TIME = 0.26;
const CLOSE_TIME = 0.2;
const HOP = 0.3;
const SWING = 0.8;
/** Hooks the rail can ever have. */
const MOST = 4;
const HOOK_WOOD = '#b98268';

export interface DrawerHost {
  readonly go: string;
  onGo(from: Point): void;
  closed(): void;
}

/** A thing on the pegboard or the rail that can be touched. */
type Spot = { type: 'charm' | 'perk'; id: string } | { type: 'slot' | 'less' | 'more' | 'buy' | 'go' | 'away' | 'board' };
const same = (a: Spot | null, b: Spot | null) => !!a && !!b && a.type === b.type && (a as { id?: string }).id === (b as { id?: string }).id;

/**
 * House rules as charms on hooks, in a drawer from the left edge. A tap hangs a charm on the rail and
 * another takes it off; a full rail swaps with the last one hung, so nothing is ever refused. Charms,
 * hooks, head starts and spring cleaning still to be had are bought here, where they're used: a tap says
 * what one does and shows its price, and a second tap on the price buys it, since keepsakes don't come back.
 */
export class CharmDrawer {
  private now = 0;
  private openedAt: number | null = null;
  private closedAt: number | null = null;
  private pressed: Spot | null = null;
  private from: Point | null = null;
  /** What the line in the middle speaks of. */
  private about: Spot | null = null;
  /** When each charm was last hung, for its hop and swing. */
  private readonly hung = new Map<string, number>();

  constructor(
    private readonly app: App,
    private readonly host: DrawerHost,
  ) {
    const first = app.meta.data.equipped[0];
    if (first) this.about = { type: 'charm', id: first };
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

  /** Hooks on the rail: those owned, and the next one to be had. */
  private get hooks(): number {
    return Math.min(MOST, this.app.meta.slots + 1);
  }

  private hookX(i: number): number {
    const n = this.hooks;
    return CX + (i - (n - 1) / 2) * Math.min(92, 288 / n);
  }

  private peg(i: number): Point {
    // A row that isn't full hangs in the middle.
    const across = Math.min(3, TRINKETS.length - Math.floor(i / 3) * 3);
    return { x: CX + ((i % 3) - (across - 1) / 2) * PEGS.gx, y: PEGS.y + Math.floor(i / 3) * PEGS.gy };
  }

  private perkAt(i: number): Point {
    return { x: CX + (i - (PERKS.length - 1) / 2) * PEGS.gx, y: PERK_Y };
  }

  // ---- what's for sale ----

  private nodeOf(s: Spot | null): PlanNode | null {
    const m = this.app.meta;
    if (!s) return null;
    if (s.type === 'charm') return m.trinkets.includes(s.id) ? null : (PLAN.find((n) => n.unlock.type === 'trinket' && n.unlock.id === s.id) ?? null);
    if (s.type === 'perk') return m.perks.includes(s.id) ? null : (PLAN.find((n) => n.unlock.type === 'perk' && n.unlock.id === s.id) ?? null);
    if (s.type === 'slot') return PLAN.find((n) => n.unlock.type === 'slot' && !m.isBought(n.id)) ?? null;
    if (s.type === 'more') return m.springNode;
    return null;
  }

  /** Why a thing can't be bought yet, in a few words; null when only keepsakes are short, or nothing is. */
  private blocker(n: PlanNode): string | null {
    const m = this.app.meta;
    const c = m.check(n);
    if (c === 'locked') return `${n.requires.map((r) => planById(r)).find((r) => r && !m.isBought(r.id))?.name ?? ''} first`;
    if (c === 'feat') return featText(n.feat!, m.data.records[n.feat!.stat]);
    return null;
  }

  private words(s: Spot): string {
    if (s.type === 'charm') return trinketById(s.id)?.short ?? '';
    if (s.type === 'perk') return perkById(s.id)?.short ?? '';
    if (s.type === 'slot') return 'Another hook for a charm';
    return 'Spring cleaning: one more workload';
  }

  // ---- input ----

  private hit(p: Point): Spot {
    if (p.x > W + 4) return { type: 'away' };
    if (p.y >= GO.y - 4 && p.x >= GO.x && p.x <= GO.x + GO.w) return { type: 'go' };
    const m = this.app.meta;
    if (p.y < 112) {
      for (let i = 0; i < this.hooks; i++)
        if (Math.abs(p.x - this.hookX(i)) < 38) {
          const id = m.data.equipped[i];
          if (id) return { type: 'charm', id };
          if (i >= m.slots) return { type: 'slot' };
        }
      return { type: 'board' };
    }
    const i = TRINKETS.findIndex((_, k) => {
      const c = this.peg(k);
      return Math.abs(p.x - c.x) < 44 && p.y > c.y - 40 && p.y < c.y + 52;
    });
    if (i >= 0) return { type: 'charm', id: TRINKETS[i]!.id };
    if (this.nodeOf(this.about) && p.y > BUY.y - 6 && p.y < BUY.y + BUY.h + 6 && Math.abs(p.x - CX) < 80) return { type: 'buy' };
    if (Math.abs(p.y - LOAD) < 25) {
      if (m.data.spring > 0 && Math.abs(p.x - this.lessX) < 25) return { type: 'less' };
      if (Math.abs(p.x - this.moreX) < 25) return { type: 'more' };
    }
    const k = PERKS.findIndex((_, j) => Math.abs(p.x - this.perkAt(j).x) < 44 && Math.abs(p.y - PERK_Y - 8) < 40);
    if (k >= 0) return { type: 'perk', id: PERKS[k]!.id };
    return { type: 'board' };
  }

  private readonly lessX = 36;
  private readonly moreX = 128;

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
    const sfx = this.app.sfx;
    switch (s.type) {
      case 'away':
        return this.close();
      case 'go':
        return this.host.onGo({ x: GO.x + GO.w / 2, y: GO.y + GO.h / 2 });
      case 'board':
        return;
      case 'buy': {
        const n = this.nodeOf(this.about);
        if (!n || !m.buy(n.id)) return sfx.blocked();
        return sfx.coin();
      }
      case 'less':
        m.setSpring(m.data.springOn - 1);
        return sfx.pop(0);
      case 'more':
        if (m.data.springOn < m.data.spring) {
          m.setSpring(m.data.springOn + 1);
          return sfx.pop(3);
        }
        break;
      case 'charm':
        if (!this.nodeOf(s)) {
          m.wear(s.id);
          if (m.data.equipped.includes(s.id)) this.hung.set(s.id, this.now);
        }
        break;
      case 'perk':
        if (!this.nodeOf(s)) m.setPerk(m.data.perk === s.id ? null : s.id);
        break;
    }
    this.about = s;
    sfx.pop(2);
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
    for (let dy = PEGS.y - 32; dy < SAY - 14; dy += 17)
      for (let dx = 12; dx < W - 6; dx += 17) {
        ctx.beginPath();
        ctx.arc(dx, dy, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    this.drawRail(ctx, x);
    TRINKETS.forEach((tr, i) => this.drawPeg(ctx, tr.id, i));
    this.drawAbout(ctx);
    this.drawLoad(ctx);
    PERKS.forEach((p, i) => this.drawPerk(ctx, p.id, i));
    const dy = this.pressed?.type === 'go' ? 2 : 0;
    pill(ctx, GO.x, GO.y + dy, GO.w, GO.h);
    Text.draw(ctx, this.host.go, CX, GO.y + dy + GO.h / 2 + 1, { size: 25, weight: 900, color: '#fff' });
    ctx.restore();
  }

  private drawRail(ctx: Ctx, x: number): void {
    const m = this.app.meta;
    plank(ctx, x, RAIL, W - x, 15);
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
        const n = i >= m.slots ? this.nodeOf({ type: 'slot' }) : null;
        if (n) keepsakeTag(ctx, this.app, hx, HOOK, n.cost, m.check(n) === 'ok');
        continue;
      }
      const since = this.now - (this.hung.get(id) ?? -9);
      const k = Motion.reduced ? 1 : Math.min(1, since / HOP);
      const a = this.peg(TRINKETS.findIndex((t) => t.id === id));
      const e = 1 - (1 - k) ** 3;
      const px = a.x + (to.x - a.x) * e;
      const py = a.y + (to.y - a.y) * e - Math.sin(k * Math.PI) * 18;
      const s = since - HOP;
      const swing = Motion.reduced || s > SWING || s < 0 ? 0.04 * (i % 2 ? -1 : 1) : Math.sin(s * 14) * 0.3 * (1 - s / SWING) ** 2;
      ctx.save();
      ctx.translate(px, py - 34);
      ctx.rotate(swing);
      this.app.assets.get(iconFor('trinket', id)).drawIcon(ctx, 0, 34, 60);
      ctx.restore();
    }
  }

  private drawPeg(ctx: Ctx, id: string, i: number): void {
    const m = this.app.meta;
    const c = this.peg(i);
    const s: Spot = { type: 'charm', id };
    const n = this.nodeOf(s);
    const worn = m.data.equipped.includes(id);
    if (worn) {
      ctx.fillStyle = shade(0.08);
      ctx.beginPath();
      ctx.arc(c.x, c.y + 2, 23, 0, Math.PI * 2);
      ctx.fill();
    } else this.app.assets.get(iconFor('trinket', id)).drawIcon(ctx, c.x, c.y + (same(this.pressed, s) ? 1.5 : 0), 52, n ? 0.4 : 1);
    Text.draw(ctx, trinketById(id)!.name, c.x, c.y + 40, { size: 12, weight: 800, color: worn || n ? SOFT : INK, maxW: 88 });
    if (n) keepsakeTag(ctx, this.app, c.x + 20, c.y - 20, n.cost, m.check(n) === 'ok');
  }

  /** What the last thing touched does and, when it's still to be had, its price to tap. */
  private drawAbout(ctx: Ctx): void {
    const s = this.about;
    if (!s) return;
    const n = this.nodeOf(s);
    Text.draw(ctx, this.words(s), CX, n ? SAY : SAY + 14, { size: 15, weight: 800, color: INK, maxW: W - 30 });
    if (!n) return;
    const m = this.app.meta;
    const why = this.blocker(n);
    if (why) return Text.draw(ctx, why, CX, BUY.y + BUY.h / 2, { size: 13.5, weight: 800, color: SOFT, maxW: W - 30 });
    const ok = m.check(n) === 'ok';
    const label = ok ? 'Get it' : `You have ${m.points}`;
    const w = Text.width(ctx, label, 15, 900) + 74;
    const y = BUY.y + (this.pressed?.type === 'buy' ? 1.5 : 0);
    paper(ctx, CX - w / 2, y, w, BUY.h, BUY.h / 2);
    this.app.assets.get('ui_keepsake').drawIcon(ctx, CX - w / 2 + 20, y + BUY.h / 2, 19, ok ? 1 : 0.5);
    Text.draw(ctx, String(n.cost), CX - w / 2 + 32, y + BUY.h / 2 + 1, { size: 16, weight: 900, align: 'left', color: ok ? INK : '#8d7883' });
    Text.draw(ctx, label, CX + w / 2 - 16, y + BUY.h / 2 + 1, { size: 15, weight: 900, align: 'right', color: ok ? INK : SOFT });
  }

  /** What it all adds up to: workload, and what coins are worth for it. */
  private drawLoad(ctx: Ctx): void {
    const m = this.app.meta;
    const a = this.app.assets;
    const heat = heatOf(modsOf(m.data.equipped, m.data.perk, m.data.springOn));
    const step = (x: number, plus: boolean, on: boolean) => {
      ctx.save();
      if (!on) ctx.globalAlpha *= 0.4;
      disc(ctx, x, LOAD, 14);
      line(ctx, [[x - 5, LOAD], [x + 5, LOAD]], 2.8, INK);
      if (plus) line(ctx, [[x, LOAD - 5], [x, LOAD + 5]], 2.8, INK);
      ctx.restore();
    };
    if (m.data.spring > 0) step(this.lessX, false, m.data.springOn > 0);
    a.get(workloadIcon(heat)).drawIcon(ctx, 68, LOAD, 27);
    Text.draw(ctx, workloadText(heat), 96, LOAD + 1, { size: 22, weight: 900, color: INK, maxW: 30 });
    step(this.moreX, true, true);
    if (m.data.springOn >= m.data.spring) keepsakeTag(ctx, this.app, this.moreX + 19, LOAD - 20, m.springNode.cost, m.check(m.springNode) === 'ok');
    line(ctx, [[166, LOAD], [182, LOAD]], 3, SOFT);
    line(ctx, [[176, LOAD - 6], [182, LOAD], [176, LOAD + 6]], 3, SOFT);
    a.get('ui_coin').drawIcon(ctx, 212, LOAD, 24);
    Text.draw(ctx, `×${coinMultiplier(heat).toFixed(2).replace(/0$/, '')}`, 229, LOAD + 1, { size: 22, weight: 900, align: 'left', color: INK });
  }

  private drawPerk(ctx: Ctx, id: string, i: number): void {
    const m = this.app.meta;
    const c = this.perkAt(i);
    const s: Spot = { type: 'perk', id };
    const n = this.nodeOf(s);
    const on = m.data.perk === id;
    if (on) {
      ctx.fillStyle = '#ffe9ee';
      ctx.beginPath();
      ctx.arc(c.x, c.y, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = PINK;
      ctx.stroke();
    }
    this.app.assets.get(perkIcon(id)).drawIcon(ctx, c.x, c.y + (same(this.pressed, s) ? 1.5 : 0), 32, n ? 0.4 : 1);
    Text.draw(ctx, perkById(id)!.name, c.x, c.y + 35, { size: 12, weight: 800, color: on ? INK : SOFT, maxW: 88 });
    if (n) keepsakeTag(ctx, this.app, c.x + 20, c.y - 20, n.cost, m.check(n) === 'ok');
  }
}

/** A record still to be set, and how far along it is. */
export function featText(f: Feat, have: number): string {
  return `${f.label} (${Math.max(0, have)} of ${f.min})`;
}

