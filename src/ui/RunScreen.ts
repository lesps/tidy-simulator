import { STOP_TAGS, stopTag } from '../data/route';
import { trinketById } from '../data/trinkets';
import { toolById } from '../data/tools';
import { iconFor, Icons, workloadIcon, workloadText } from '../render/Icons';
import { Point, VIEW_W } from '../render/Layout';
import { Run } from '../run/Run';
import { across } from '../run/Route';
import type { App } from './App';
import { Button, ButtonGroup, QUIET } from './Button';
import { card, MenuScreen } from './MenuScreen';
import { Screen } from './Screen';
import { Text } from './Text';

const X = 16;
const W = VIEW_W - 32;
const OFFER_H = 92;
/** The route overview: a column per stop, its rows stacked, from ROUTE_Y down. */
const ROUTE_Y = 70;
const ROUTE_H = 112;
const CHOICE_H = 70;

/** A tappable card the screen draws itself: a stop to choose. */
class CardButton extends Button {
  constructor(x: number, y: number, w: number, h: number, onClick: () => void, private readonly paint: (ctx: CanvasRenderingContext2D, pressed: boolean) => void) {
    super(x, y, w, h, '', onClick);
  }

  override draw(ctx: CanvasRenderingContext2D): void {
    this.paint(ctx, this.pressed);
  }
}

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
    let y = ROUTE_Y + ROUTE_H + 14;
    if (s.status === 'shop') {
      y += 24;
      this.offerY = y;
      s.offers.forEach((o, i) => {
        const t = toolById(o.toolId)!;
        const b = new Button(W - 74, y + 22, 82, 34, o.sold ? 'Bought' : o.price === 0 ? 'Take free' : `Buy · ${o.price}`, () => {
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
      // The stops the path can reach next, one card each; the chosen one is green.
      y += 22;
      for (const i of r.choicesAt()) {
        const top = y;
        buttons.push(
          new CardButton(X, top, W, CHOICE_H, () => {
            if (r.choose(i)) {
              this.save();
              this.refresh();
            }
          }, (ctx, pressed) => this.drawChoice(ctx, i, top + (pressed ? 2 : 0))),
        );
        y += CHOICE_H + 8;
      }
      y += 4;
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
    const room = this.app.roomOf(r.area);
    const next = s.status === 'shop' ? (s.midway ? `Back to the ${room ? room.name : 'room'}` : `On to stop ${s.stop + 2}`) : `Start stop ${s.stop + 1}`;
    this.footer.buttons = [
      new Button(40, this.bottom + 22, VIEW_W - 80, 48, next, () => {
        if (s.status === 'shop') {
          const back = s.midway === true;
          r.leaveShop();
          this.save();
          // Partway through a stop, the shop leads back into it, where it was left.
          if (back) return this.app.openRun();
          // With more than one way on, the route screen asks which.
          if (r.choicesAt().length > 1) return this.app.openRun();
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
    this.drawRoute(ctx);
    if (s.status === 'shop') {
      const sale = s.freebie ? (r.onlyBig ? 'No spills: one tool is yours free. ' : 'Heirloom: one tool is yours free. ') : s.midway ? 'Partway through the room. ' : r.tagAt().id === 'yard_sale' ? 'Yard sale: more offers, a coin cheaper. ' : '';
      Text.draw(ctx, `${sale}Tools last the whole run.`, VIEW_W / 2, ROUTE_Y + ROUTE_H + 24, { size: 12, weight: 700, color: '#76462e', maxW: W });
      s.offers.forEach((o, i) => {
        const t = toolById(o.toolId)!;
        const y = this.offerY + i * (OFFER_H + 8);
        card(ctx, X, y, W, OFFER_H, o.sold ? '#e5f3dc' : '#fffaec');
        Icons.draw(ctx, a, t.icon, X + 30, y + OFFER_H / 2, 36);
        Text.draw(ctx, t.name, X + 56, y + 20, { size: 15, align: 'left' });
        const tag = t.kind === 'charge' ? 'one use' : 'all run';
        Text.draw(ctx, tag, X + 62 + Text.width(ctx, t.name, 15), y + 21, { size: 10, weight: 700, color: t.rarity === 'rare' ? '#8b4fb8' : '#76462e', align: 'left' });
        let ty = y + 40;
        for (const line of Text.wrap(ctx, (r.onlyBig && t.bigBlurb) || t.blurb, W - 150, 12).slice(0, 2)) {
          Text.draw(ctx, line, X + 56, ty, { size: 12, weight: 600, align: 'left', color: '#4a3a46' });
          ty += 16;
        }
        // Builds: say what it goes with that this run already has.
        const pairs = r.pairsHeld(t.id).map(pairName);
        if (pairs.length) Text.draw(ctx, `Goes with ${pairs.join(', ')}`, X + 56, y + OFFER_H - 12, { size: 11, align: 'left', color: '#3c8545', maxW: W - 150 });
      });
    } else {
      const many = r.choicesAt().length > 1;
      Text.draw(ctx, r.isFinal ? 'The final stop' : many ? `Pick stop ${s.stop + 1} of ${r.stopCount}` : `Stop ${s.stop + 1} of ${r.stopCount}`, X + 4, ROUTE_Y + ROUTE_H + 26, { size: 13, color: '#76462e', align: 'left' });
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

  /** A stop to choose: the room, its badge and what the badge does. */
  private drawChoice(ctx: CanvasRenderingContext2D, i: number, y: number): void {
    const r = this.run;
    const a = this.app.assets;
    const node = r.state.route?.[r.state.stop]?.[i];
    const areaId = node?.area ?? r.area;
    const chosen = (r.state.path?.[r.state.stop] ?? 0) === i || !node;
    const tag = stopTag(node?.tag);
    const area = this.app.area(areaId);
    const room = this.app.roomOf(areaId);
    card(ctx, X, y, W, CHOICE_H, chosen ? '#e5f3dc' : '#fffaec');
    if (chosen && r.choicesAt().length > 1) {
      ctx.strokeStyle = '#3c8545';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(X + 1.5, y + 1.5, W - 3, CHOICE_H - 3, 12);
      ctx.stroke();
    }
    if (room) Icons.draw(ctx, a, iconFor('emblem', room.id), X + 30, y + CHOICE_H / 2, 36);
    Text.draw(ctx, `${room?.name ?? ''} · ${area?.name ?? ''}`, X + 56, y + 22, { size: 16, align: 'left', maxW: W - 70 });
    let note: string;
    if (r.isFinal) note = r.config.finalPayout > 1 ? `A step harder, and it pays ×${r.config.finalPayout}.` : 'A step harder than the rest.';
    else if (tag.id === 'plain') note = 'Each stop is a little harder than the last.';
    else note = tag.blurb;
    let tx = X + 56;
    if (tag.id !== 'plain') {
      Icons.draw(ctx, a, tag.icon, tx + 9, y + 48, 20);
      Text.draw(ctx, tag.name, tx + 22, y + 48, { size: 12, align: 'left', color: tag.hardness > 0 ? '#b8462b' : '#3c8545' });
      tx += 28 + Text.width(ctx, tag.name, 12);
    }
    // A long badge line wraps onto a second line under the badge, rather than running off the card.
    const room2 = X + W - 12 - tx;
    if (Text.width(ctx, note, 12, 600) <= room2) Text.draw(ctx, note, tx, y + 48, { size: 12, weight: 600, align: 'left', color: '#4a3a46' });
    else {
      const [first, ...rest] = Text.wrap(ctx, note, room2, 11);
      Text.draw(ctx, first ?? '', tx, y + 46, { size: 11, weight: 600, align: 'left', color: '#4a3a46' });
      Text.draw(ctx, rest.join(' '), X + 56, y + 60, { size: 11, weight: 600, align: 'left', color: '#4a3a46', maxW: W - 68 });
    }
  }

  /** The whole route: a column per stop, done ones green with their stars, the path so far drawn bold. */
  private drawRoute(ctx: CanvasRenderingContext2D): void {
    const r = this.run;
    const s = r.state;
    const a = this.app.assets;
    const rows = s.route ?? s.areas.map((area) => [{ area, tag: 'plain', next: [0] }]);
    const n = rows.length;
    const x0 = X + 22;
    const gap = (W - 44) / Math.max(1, n - 1);
    const mid = ROUTE_Y + ROUTE_H / 2 - 6;
    const at = (col: number, row: number) => ({ x: x0 + col * gap, y: mid + (across(row, rows[col]!.length) - 0.5) * Math.min(68, (rows[col]!.length - 1) * 34) });
    const chosen = (col: number) => s.path?.[col] ?? (s.route ? -1 : 0);
    card(ctx, X, ROUTE_Y - 4, W, ROUTE_H, '#fffaec');
    // Paths: faint everywhere, bold along the way taken.
    for (let c = 0; c + 1 < n; c++)
      rows[c]!.forEach((node, j) => {
        for (const k of node.next) {
          const p = at(c, j);
          const q = at(c + 1, k);
          const taken = c < s.stop && chosen(c) === j && chosen(c + 1) === k;
          ctx.strokeStyle = taken ? '#3c8545' : 'rgba(42, 29, 44, 0.18)';
          ctx.lineWidth = taken ? 3 : 2;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.stroke();
        }
      });
    const reach = new Set(s.status === 'map' ? r.choicesAt() : []);
    rows.forEach((row, c) =>
      row.forEach((node, j) => {
        const p = at(c, j);
        const res = c < s.results.length && chosen(c) === j ? s.results[c] : undefined;
        const here = c === s.stop && (chosen(c) === j || !s.route);
        const final = c === n - 1;
        const passed = c < s.stop && !res;
        ctx.globalAlpha = passed || (c === s.stop && s.status === 'map' && !reach.has(j)) ? 0.35 : 1;
        const tag = stopTag(node.tag);
        // A badged stop is drawn as its badge, big enough to read, with a gold ring when you're on it.
        const badge = !res && tag.id !== 'plain';
        const rad = final ? 12 : badge ? (here ? 14 : 13) : here ? 11 : 9;
        ctx.fillStyle = res ? (res.lost ? '#c9a9a0' : '#3c8545') : here ? '#f2b631' : '#fffdf7';
        ctx.strokeStyle = badge && here ? '#f2b631' : '#2a1d2c';
        ctx.lineWidth = badge && here ? 3 : 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
        ctx.fill();
        if (badge) Icons.draw(ctx, a, tag.icon, p.x, p.y, rad * 2 - 2);
        ctx.stroke();
        if (res && !res.lost) Text.draw(ctx, String(res.stars), p.x, p.y + 1, { size: 10, color: '#fffdf7' });
        ctx.globalAlpha = 1;
        if (final) Text.draw(ctx, 'final', p.x, p.y + 22, { size: 10, weight: 700, color: '#76462e' });
      }),
    );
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

/** What a tool's pair is called: a tool, a house rule or a route badge. */
function pairName(id: string): string {
  return toolById(id)?.name ?? trinketById(id)?.name ?? STOP_TAGS.find((t) => t.id === id)?.name ?? id;
}
