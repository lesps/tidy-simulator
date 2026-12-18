import { Level } from '../core/Level';
import { Basket } from '../core/Basket';
import { AssetLoader } from './AssetLoader';
import { Animator, Flight, Glide } from './Animator';
import { BoardLayout, Point } from './Layout';

const CLOSE_HOLD = 0.45;
const CLOSE_LEAVE = 0.3;

/** What a press landed on. */
export type BoardTarget =
  | { type: 'item'; id: number; kind: string }
  | { type: 'tray'; id: number; kind: string; at: Point }
  | { type: 'slot'; kind: string; at: Point };

/** An item following the player's finger. */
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
  /** Baskets that would take the lifted or dragged item. */
  choices = new Set<number>();
  drag: Drag | null = null;
  /** Until this time the top layer is see-through (the Peek tool). */
  peekUntil = 0;
  private now = 0;
  private dt = 0;

  constructor(
    private readonly assets: AssetLoader,
    public level: Level,
  ) {
    this.layout.fit(level.queue.window);
  }

  reset(level: Level): void {
    this.level = level;
    this.layout.fit(level.queue.window);
    this.animator.clear();
    this.hidden.clear();
    this.departing.clear();
    this.wiggles.clear();
    this.glide.clear();
    this.hintId = null;
    this.clearChoice();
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
    this.animator.update(now);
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

  itemPoint(item: { x: number; y: number }): Point {
    return this.layout.pileToScreen(item.x, item.y);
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
      onLand?.(to());
    }));
  }

  closeBasket(id: number, delay: number): void {
    this.departing.set(id, this.now + delay);
  }

  wiggle(ids: number[]): void {
    for (const id of ids) this.wiggles.set(id, this.now);
  }

  // ---- hit testing ----

  targetAt(p: Point): BoardTarget | null {
    const items = this.level.pile.items();
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i]!;
      if (this.hidden.has(`p${it.id}`)) continue;
      const c = this.itemPoint(it);
      const scale = this.itemScale(it);
      if (this.assets.get(it.kind).hitsLocal((p.x - c.x) / scale, (p.y - c.y) / scale)) return { type: 'item', id: it.id, kind: it.kind };
    }
    // Forgiving second pass for fingers that land just off an item's pixels.
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i]!;
      if (this.hidden.has(`p${it.id}`)) continue;
      const c = this.itemPoint(it);
      if (Math.hypot(p.x - c.x, p.y - c.y) < this.layout.radiusPx(it.r) * 0.6) return { type: 'item', id: it.id, kind: it.kind };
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

  overTray(p: Point): boolean {
    return Math.abs(p.y - this.layout.trayY) < 45;
  }

  // ---- drawing ----

  draw(ctx: CanvasRenderingContext2D): void {
    this.drawBaskets(ctx);
    this.drawPile(ctx);
    this.drawTray(ctx);
    for (const f of this.animator.all()) {
      const { p, size } = f.position(this.now);
      const s = this.assets.get(f.kind);
      s.draw(ctx, p.x, p.y, s.fit(size));
    }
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
    for (const it of pile.items()) {
      if (this.hidden.has(`p${it.id}`)) continue;
      const c = this.itemPoint(it);
      const x = c.x + this.wiggleOffset(it.id);
      const sprite = this.assets.get(it.kind);
      const scale = this.itemScale(it);
      this.drawShadow(ctx, x, c.y, this.layout.radiusPx(it.r));
      const free = pile.isFree(it.id);
      if (peeking) {
        // See-through top layer: what covers something fades, and what's under it shows plainly.
        ctx.globalAlpha = free && pile.covering(it.id) ? 0.28 : 1;
        sprite.draw(ctx, x, c.y, scale);
        ctx.globalAlpha = 1;
      } else if (free) sprite.draw(ctx, x, c.y, scale);
      else sprite.drawShaded(ctx, x, c.y, scale);
      if (this.hintId === it.id || this.lifted === it.id) this.drawGlow(ctx, x, c.y, this.layout.radiusPx(it.r));
    }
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
      const y = L.basketBaseY - leave * 30;
      if (!closing && this.choices.has(b.id)) this.drawChoice(ctx, x, y);
      this.assets.get(closing ? 'ui_basket_closed' : 'ui_basket').draw(ctx, x, y, L.basketScale);
      if (!closing) {
        b.wants.forEach((kind, s) => {
          const o = L.slotOffset(s);
          const sprite = this.assets.get(kind);
          const filled = b.filled[s] && !this.hidden.has(`b${b.id}:${s}`);
          if (!filled) {
            ctx.globalAlpha = 0.75;
            ctx.fillStyle = '#fffaec';
            ctx.beginPath();
            ctx.arc(x + o.x, y + o.y, L.slotIconSize / 2 + 1, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = filled ? 1 : 0.6;
          sprite.draw(ctx, x + o.x, y + o.y, sprite.fit(L.slotIconSize));
          if (filled) this.drawCheck(ctx, x + o.x + 9, y + o.y + 9);
        });
      }
      ctx.globalAlpha = 1;
    }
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
    if (full) {
      ctx.strokeStyle = `rgba(178, 51, 60, ${0.5 + 0.3 * Math.sin(this.now * 5)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(L.trayX(0, cap) - 32, L.trayY - 32, L.trayGap * (cap - 1) + 64, 64, 10);
      ctx.stroke();
    }
  }
}
