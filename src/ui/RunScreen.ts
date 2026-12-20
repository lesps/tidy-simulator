import { toolById } from '../data/tools';
import { iconFor, Icons, workloadIcon, workloadText } from '../render/Icons';
import { Point, VIEW_W } from '../render/Layout';
import { Run } from '../run/Run';
import type { App } from './App';
import { Button, ButtonGroup, QUIET } from './Button';
import { card, MenuScreen } from './MenuScreen';
import { Screen } from './Screen';
import { Text } from './Text';

const X = 16;
const W = VIEW_W - 32;
const OFFER_H = 76;

/** Between levels on a run: the route so far, then either the next stop or the shop. */
export class RunScreen extends MenuScreen {
  private offerY = 0;
  private toolsY = 0;
  /** Giving up takes a second tap, so a stray one never ends a run. */
  private armed = false;

  constructor(
    app: App,
    private readonly run: Run,
  ) {
    super(app, run.state.status === 'shop' ? 'Shop' : 'Your run', 86);
    this.refresh();
  }

  private save(): void {
    this.app.saveRun();
  }

  protected layout(): void {
    const r = this.run;
    const s = r.state;
    const buttons: Button[] = [];
    let y = 150;
    if (s.status === 'shop') {
      this.offerY = y;
      s.offers.forEach((o, i) => {
        const t = toolById(o.toolId)!;
        const b = new Button(W - 74, y + 22, 82, 34, o.sold ? 'Bought' : `Buy · ${o.price}`, () => {
          if (r.buy(i)) {
            this.app.sfx.coin();
            this.save();
            this.refresh();
          }
        }, { fill: '#3c8545', text: '#fffdf7', size: 14 });
        b.enabled = r.canBuy(i);
        if (!o.sold && r.held(t.id) >= t.max) b.label = 'Full';
        buttons.push(b);
        y += OFFER_H + 8;
      });
      const reroll = new Button(X, y + 4, W, 36, r.rerollPrice === 0 ? 'New offers · free' : `New offers · ${r.rerollPrice} coins`, () => {
        if (r.reroll()) {
          this.save();
          this.refresh();
        }
      }, QUIET);
      reroll.enabled = s.coins >= r.rerollPrice;
      buttons.push(reroll);
      y += 56;
    } else {
      y += 96;
    }
    this.toolsY = y;
    const held = Object.keys(s.tools).length;
    y += 30 + Math.max(1, held) * 30;
    buttons.push(
      new Button(X + 40, y + 12, W - 80, 36, this.armed ? 'Tap again to give up' : 'Give up this run', () => {
        if (!this.armed) {
          this.armed = true;
          this.refresh();
          return;
        }
        this.app.giveUpRun();
      }, this.armed ? { fill: '#b8462b', text: '#fffdf7', size: 15 } : QUIET),
    );
    y += 60;
    this.rows.buttons = buttons;
    this.contentH = y;
    const next = s.status === 'shop' ? `On to stop ${s.stop + 2}` : `Start stop ${s.stop + 1}`;
    this.footer.buttons = [
      new Button(40, this.bottom + 22, VIEW_W - 80, 48, next, () => {
        if (s.status === 'shop') {
          r.leaveShop();
          this.save();
        }
        this.app.playStop();
      }),
    ];
  }

  protected drawContent(ctx: CanvasRenderingContext2D): void {
    const r = this.run;
    const s = r.state;
    const a = this.app.assets;
    // Coins, lives and heat.
    card(ctx, X, 8, W, 50, '#fff3d6');
    Icons.draw(ctx, a, 'ui_coin', X + 24, 33, 24);
    Text.draw(ctx, String(s.coins), X + 42, 33, { size: 20, align: 'left' });
    // Workload says its name, so a glove beside a number isn't a puzzle.
    Icons.draw(ctx, a, workloadIcon(r.heat), X + 100, 33, 20);
    Text.draw(ctx, `Workload ${workloadText(r.heat)}`, X + 114, 33, { size: 14, align: 'left' });
    if (s.lives > 0) {
      Icons.draw(ctx, a, 'ui_life', X + 222, 33, 20);
      Text.draw(ctx, `${s.lives}`, X + 236, 33, { size: 16, align: 'left' });
    }
    Text.draw(ctx, `×${r.multiplier.toFixed(2).replace(/0$/, '')} coins`, W + X - 12, 33, { size: 12, weight: 700, color: '#76462e', align: 'right' });
    // The route: one dot per stop.
    const n = r.stopCount;
    const gap = Math.min(40, (W - 40) / Math.max(1, n - 1));
    const x0 = VIEW_W / 2 - (gap * (n - 1)) / 2;
    ctx.strokeStyle = 'rgba(42, 29, 44, 0.3)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x0, 96);
    ctx.lineTo(x0 + gap * (n - 1), 96);
    ctx.stroke();
    for (let i = 0; i < n; i++) {
      const x = x0 + gap * i;
      const res = s.results[i];
      const here = i === s.stop && !res;
      const final = i === n - 1;
      ctx.fillStyle = res ? (res.lost ? '#c9a9a0' : '#3c8545') : here ? '#f2b631' : '#fffaec';
      ctx.strokeStyle = '#2a1d2c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, 96, final ? 12 : here ? 11 : 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (res && !res.lost) Text.draw(ctx, String(res.stars), x, 97, { size: 10, color: '#fffdf7' });
      if (final) Text.draw(ctx, 'final', x, 120, { size: 10, weight: 700, color: '#76462e' });
    }
    if (s.status === 'shop') {
      Text.draw(ctx, 'Tools last the whole run. Spend now or save up.', VIEW_W / 2, 136, { size: 12, weight: 700, color: '#76462e' });
      s.offers.forEach((o, i) => {
        const t = toolById(o.toolId)!;
        const y = this.offerY + i * (OFFER_H + 8);
        card(ctx, X, y, W, OFFER_H, o.sold ? '#e5f3dc' : '#fffaec');
        Icons.draw(ctx, a, t.icon, X + 30, y + OFFER_H / 2, 36);
        Text.draw(ctx, t.name, X + 56, y + 20, { size: 15, align: 'left' });
        const tag = t.kind === 'charge' ? 'one use' : 'all run';
        Text.draw(ctx, tag, X + 62 + Text.width(ctx, t.name, 15), y + 21, { size: 10, weight: 700, color: t.rarity === 'rare' ? '#8b4fb8' : '#76462e', align: 'left' });
        let ty = y + 40;
        for (const line of Text.wrap(ctx, t.blurb, W - 150, 12).slice(0, 2)) {
          Text.draw(ctx, line, X + 56, ty, { size: 12, weight: 600, align: 'left', color: '#4a3a46' });
          ty += 16;
        }
      });
    } else {
      const area = this.app.area(r.area);
      const room = this.app.roomOf(r.area);
      card(ctx, X, 146, W, 82, '#fffaec');
      if (room) Icons.draw(ctx, a, iconFor('emblem', room.id), X + W - 34, 187, 40);
      Text.draw(ctx, r.isFinal ? 'Final stop' : `Stop ${s.stop + 1} of ${n}`, X + 16, 168, { size: 13, color: '#76462e', align: 'left' });
      Text.draw(ctx, `${room?.name ?? ''} · ${area?.name ?? ''}`, X + 16, 194, { size: 19, align: 'left', maxW: W - 76 });
      const note = r.isFinal ? (r.config.finalPayout > 1 ? `A step harder, and it pays ×${r.config.finalPayout}.` : 'A step harder than the rest.') : 'Each stop is a little harder than the last.';
      Text.draw(ctx, note, X + 16, 216, { size: 12, weight: 600, align: 'left', color: '#4a3a46' });
    }
    // Tools held.
    let y = this.toolsY;
    Text.draw(ctx, 'Your tools', X + 4, y + 10, { size: 13, color: '#76462e', align: 'left' });
    y += 34;
    const held = Object.entries(s.tools);
    if (held.length === 0) Text.draw(ctx, 'None yet. The shop opens after each stop.', X + 4, y, { size: 12, weight: 600, align: 'left', color: '#4a3a46' });
    for (const [id, count] of held) {
      const t = toolById(id)!;
      Icons.draw(ctx, a, t.icon, X + 16, y, 24);
      Text.draw(ctx, t.kind === 'charge' ? `${t.name} ×${count}` : count > 1 ? `${t.name} ×${count}` : t.name, X + 36, y, { size: 14, align: 'left' });
      y += 30;
    }
  }

  protected drawFooter(ctx: CanvasRenderingContext2D): void {
    Text.draw(ctx, 'You can stop any time. The run waits for you.', VIEW_W / 2, this.bottom + 12, { size: 11, weight: 700, color: '#76462e' });
  }
}

/** The end of a run: how it went. The run is already settled and cleared when this shows. */
export class RunEndScreen implements Screen {
  private readonly buttons: ButtonGroup;

  constructor(
    private readonly app: App,
    private readonly run: Run,
    private readonly bonus: number,
  ) {
    this.buttons = new ButtonGroup([
      new Button(50, 470, VIEW_W - 100, 48, 'Plan another run', () => app.openSetup()),
      new Button(50, 530, VIEW_W - 100, 40, 'Home', () => app.home(), QUIET),
    ]);
    app.sfx[run.state.status === 'won' ? 'win' : 'lose']();
  }

  update(): void {}

  draw(ctx: CanvasRenderingContext2D): void {
    const r = this.run;
    const s = r.state;
    const won = s.status === 'won';
    this.app.assets.get(this.app.area(s.areas[0]!)?.background ?? 'bg_kitchen').draw(ctx, 0, 0, 1);
    ctx.fillStyle = 'rgba(255, 250, 236, 0.92)';
    ctx.beginPath();
    ctx.roundRect(24, 90, VIEW_W - 48, 500, 18);
    ctx.fill();
    Text.draw(ctx, won ? 'The house is tidy!' : 'Run over', VIEW_W / 2, 140, { size: 26 });
    const cleared = s.results.filter((x) => !x.lost).length;
    const t = r.totals;
    const lines = [`${cleared} of ${r.stopCount} stops tidied`, `${t.stars} stars`, `${t.coins} coins earned`, `Workload ${workloadText(r.heat)}`];
    lines.forEach((l, i) => Text.draw(ctx, l, VIEW_W / 2, 200 + i * 30, { size: 16, weight: 700 }));
    if (this.bonus > 0) {
      Icons.draw(ctx, this.app.assets, 'ui_keepsake', VIEW_W / 2 - 104, 340, 24);
      Text.draw(ctx, '+1 keepsake for finishing', VIEW_W / 2 + 10, 340, { size: 15, color: '#3c8545' });
    }
    const m = this.app.meta;
    const pts = m.points;
    Text.draw(ctx, pts > 0 ? `${pts} keepsake${pts === 1 ? '' : 's'} to spend on the house plan` : 'Get 3 stars at a stop to earn keepsakes.', VIEW_W / 2, 390, { size: 13, weight: 700, color: '#76462e' });
    Text.draw(ctx, won ? 'Try a heavier workload for rarer keepsakes.' : 'Your finds and keepsakes are kept.', VIEW_W / 2, 416, { size: 13, weight: 600, color: '#76462e' });
    this.buttons.draw(ctx);
  }

  pointerDown(p: Point): void {
    this.buttons.down(p);
  }

  pointerMove(): void {}

  pointerUp(p: Point): void {
    this.buttons.up(p);
  }
}
