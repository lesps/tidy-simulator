import { perkById } from '../data/perks';
import { TRINKETS, trinketById } from '../data/trinkets';
import { VIEW_W } from '../render/Layout';
import { iconFor, Icons, signed, workloadIcon, workloadText } from '../render/Icons';
import { coinMultiplier, foldConfig, heatOf } from '../run/Modifier';
import { modsOf } from '../run/Run';
import type { App } from './App';
import { Button, QUIET } from './Button';
import { card, MenuScreen } from './MenuScreen';
import { Text } from './Text';

const ROW = 68;
const X = 16;
const W = VIEW_W - 32;

type Row = { y: number; title: string; blurb: string; heat: number | null; on: boolean; icon: string | null; locked?: boolean; wide?: boolean } | { y: number; label: string };

/** Picks trinkets and a perk before a run, showing what they add up to. */
export class RunSetupScreen extends MenuScreen {
  private items: Row[] = [];

  constructor(app: App) {
    super(app, 'Plan your run', 96);
    this.footer.buttons = [new Button(40, 570, VIEW_W - 80, 48, 'Start the run', () => app.startRun())];
    this.refresh();
  }

  protected layout(): void {
    const m = this.app.meta;
    const buttons: Button[] = [];
    const items: Row[] = [];
    let y = 92;
    items.push({ y, label: `House rules · ${m.data.equipped.length} of ${m.slots} chosen` });
    y += 22;
    for (const id of m.trinkets) {
      const t = trinketById(id)!;
      const on = m.data.equipped.includes(id);
      items.push({ y, title: t.name, blurb: (this.app.angled && t.bigBlurb) || t.blurb, heat: t.heat, on, icon: iconFor('trinket', id) });
      const b = new Button(W - 62, y + 15, 70, 32, on ? 'Remove' : 'Add', () => {
        m.toggleTrinket(id);
        this.refresh();
      }, on ? QUIET : { fill: '#3c8545', text: '#fffdf7', size: 14 });
      b.enabled = on || m.data.equipped.length < m.slots;
      buttons.push(b);
      y += ROW + 8;
    }
    if (m.slots < 4) {
      items.push({ y, label: 'Room for more house rules is on the house plan.' });
      y += 26;
    }
    const locked = TRINKETS.filter((t) => !m.trinkets.includes(t.id));
    if (locked.length) {
      y += 6;
      items.push({ y, label: 'More house rules on the house plan' });
      y += 22;
      for (const t of locked) {
        items.push({ y, title: t.name, blurb: (this.app.angled && t.bigBlurb) || t.blurb, heat: t.heat, on: false, icon: iconFor('trinket', t.id), locked: true });
        const b = new Button(W - 62, y + 15, 70, 32, 'Plan', () => this.app.openPlan(), QUIET);
        buttons.push(b);
        y += ROW + 8;
      }
    }
    if (m.data.spring > 0) {
      y += 10;
      items.push({ y, label: 'Spring cleaning · extra workload for this run' });
      y += 22;
      items.push({ y, title: m.data.springOn > 0 ? `Spring cleaning ${m.data.springOn}` : 'No spring cleaning', blurb: `+${m.data.springOn} workload, up to ${m.data.spring}. More pays more and earns rarer keepsakes.`, heat: null, on: m.data.springOn > 0, icon: null, wide: true });
      const less = new Button(W - 98, y + 15, 44, 32, '−', () => {
        m.setSpring(m.data.springOn - 1);
        this.refresh();
      }, QUIET);
      less.enabled = m.data.springOn > 0;
      const more = new Button(W - 46, y + 15, 44, 32, '+', () => {
        m.setSpring(m.data.springOn + 1);
        this.refresh();
      }, QUIET);
      more.enabled = m.data.springOn < m.data.spring;
      buttons.push(less, more);
      y += ROW + 8;
    }
    if (m.perks.length) {
      y += 10;
      items.push({ y, label: 'Perk · pick one' });
      y += 22;
      for (const id of [null, ...m.perks]) {
        const p = id ? perkById(id)! : null;
        const on = m.data.perk === id;
        items.push({ y, title: p?.name ?? 'No perk', blurb: p?.blurb ?? 'Start with nothing extra.', heat: null, on, icon: null });
        const b = new Button(W - 62, y + 15, 70, 32, on ? 'Picked' : 'Pick', () => {
          m.setPerk(id);
          this.refresh();
        }, QUIET);
        b.enabled = !on;
        buttons.push(b);
        y += ROW + 8;
      }
    }
    this.items = items;
    this.rows.buttons = buttons;
    this.contentH = y;
  }

  protected drawContent(ctx: CanvasRenderingContext2D): void {
    const m = this.app.meta;
    const mods = modsOf(m.data.equipped, m.data.perk, m.data.springOn);
    const heat = heatOf(mods);
    const cfg = foldConfig(mods);
    card(ctx, X, 8, W, 66, '#fff3d6');
    Icons.draw(ctx, this.app.assets, workloadIcon(heat), X + 28, 32, 26);
    Text.draw(ctx, `Workload ${workloadText(heat)}`, X + 50, 32, { size: 20, align: 'left' });
    Icons.draw(ctx, this.app.assets, 'ui_coin', X + 176, 32, 22);
    Text.draw(ctx, `coins ×${coinMultiplier(heat).toFixed(2).replace(/0$/, '')}`, X + 194, 32, { size: 16, align: 'left' });
    const extra = [`${cfg.stops + 1} stops`];
    if (cfg.lives) extra.push(cfg.lives === 1 ? '1 spare life' : `${cfg.lives} spare lives`);
    if (cfg.finalPayout > 1) extra.push(`final stop pays ×${cfg.finalPayout}`);
    Text.draw(ctx, extra.join(' · '), X + 16, 58, { size: 12, weight: 700, color: '#76462e', align: 'left' });
    for (const r of this.items) {
      if ('label' in r) {
        Text.draw(ctx, r.label, X + 4, r.y + 8, { size: 13, color: '#76462e', align: 'left' });
        continue;
      }
      ctx.globalAlpha = r.locked ? 0.6 : 1;
      card(ctx, X, r.y, W, ROW, r.on ? '#e5f3dc' : '#fffaec');
      const tx = r.icon ? X + 50 : X + 14;
      if (r.icon) Icons.draw(ctx, this.app.assets, r.icon, X + 27, r.y + ROW / 2, 30);
      Text.draw(ctx, r.title, tx, r.y + 18, { size: 15, align: 'left' });
      if (r.heat !== null && r.heat !== 0) {
        const tw = Text.width(ctx, r.title, 15);
        Icons.draw(ctx, this.app.assets, workloadIcon(r.heat), tx + 12 + tw, r.y + 18, 14);
        Text.draw(ctx, signed(r.heat), tx + 22 + tw, r.y + 18, { size: 13, align: 'left', color: r.heat > 0 ? '#c4471f' : '#2a8586' });
      }
      for (const [i, line] of Text.wrap(ctx, r.blurb, W - (tx - X) - (r.wide ? 112 : 84), 12).slice(0, 2).entries())
        Text.draw(ctx, line, tx, r.y + 38 + i * 15, { size: 12, weight: 600, align: 'left', color: '#4a3a46' });
      if (r.locked) Icons.draw(ctx, this.app.assets, 'ui_lock', X + 40, r.y + ROW / 2 + 10, 14);
      ctx.globalAlpha = 1;
    }
  }

  protected drawFooter(ctx: CanvasRenderingContext2D): void {
    Text.draw(ctx, 'More workload pays more coins and earns rarer keepsakes.', VIEW_W / 2, this.bottom + 15, { size: 11, weight: 700, color: '#76462e' });
  }
}
