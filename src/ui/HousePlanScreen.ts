import { planById, PlanNode } from '../data/plan';
import { BuyCheck } from '../meta/Meta';
import { iconFor, Icons } from '../render/Icons';
import { VIEW_W } from '../render/Layout';
import type { App } from './App';
import { Button, QUIET } from './Button';
import { card, MenuScreen } from './MenuScreen';
import { Text } from './Text';

const X = 16;
const W = VIEW_W - 32;
const ROW = 64;
const BRANCHES: PlanNode['branch'][] = ['Rooms', 'Trinkets', 'Tools', 'Perks'];

/** Spends keepsakes on new rooms, trinkets, slots, shop tools and perks. */
export class HousePlanScreen extends MenuScreen {
  private items: ({ y: number; node: PlanNode; check: BuyCheck } | { y: number; label: string })[] = [];

  constructor(app: App) {
    super(app, 'House plan');
    this.refresh();
  }

  private note(n: PlanNode, c: BuyCheck): string {
    switch (c) {
      case 'bought':
        return 'Yours';
      case 'soon':
        return 'Coming soon';
      case 'locked':
        return `Needs ${n.requires.map((r) => planById(r)?.name ?? r).join(', ')}`;
      case 'feat':
        return n.feat!.label;
      default:
        return '';
    }
  }

  protected layout(): void {
    const m = this.app.meta;
    const buttons: Button[] = [];
    const items: typeof this.items = [];
    const buttons0 = [new Button(X + 14, 92, W - 28, 36, 'See your house', () => this.app.openHouse(), QUIET)];
    let y = 144;
    for (const branch of BRANCHES) {
      items.push({ y, label: branch });
      y += 24;
      for (const node of m.plan.filter((n) => n.branch === branch)) {
        const check = m.check(node);
        items.push({ y, node, check });
        if (check === 'ok' || check === 'points') {
          const b = new Button(W - 58, y + 16, 66, 32, 'Get', () => {
            if (m.buy(node.id)) {
              this.app.sfx.find();
              this.refresh();
            }
          }, { fill: '#3c8545', text: '#fffdf7', size: 15 });
          b.enabled = check === 'ok';
          buttons.push(b);
        }
        y += ROW + 8;
      }
      y += 8;
    }
    this.items = items;
    this.rows.buttons = [...buttons0, ...buttons];
    this.contentH = y;
  }

  protected drawContent(ctx: CanvasRenderingContext2D): void {
    const a = this.app.assets;
    const m = this.app.meta;
    card(ctx, X, 8, W, 128, '#fff3d6');
    Icons.draw(ctx, a, 'ui_keepsake', X + 26, 32, 28);
    Text.draw(ctx, `${m.points} keepsake${m.points === 1 ? '' : 's'} to spend`, X + 48, 32, { size: 17, align: 'left' });
    Text.draw(ctx, 'Earn them with 3 stars at a run stop. Each stop', X + 14, 56, { size: 11, weight: 700, color: '#76462e', align: 'left' });
    Text.draw(ctx, 'gives more at higher heat, and finishing a run gives one.', X + 14, 71, { size: 11, weight: 700, color: '#76462e', align: 'left' });
    for (const it of this.items) {
      if ('label' in it) {
        Text.draw(ctx, it.label, X + 4, it.y + 10, { size: 14, color: '#76462e', align: 'left' });
        continue;
      }
      const { node, check, y } = it;
      const done = check === 'bought';
      const dim = check === 'soon' || check === 'locked' || check === 'feat';
      ctx.globalAlpha = dim ? 0.6 : 1;
      card(ctx, X, y, W, ROW, done ? '#e5f3dc' : '#fffaec');
      const u = node.unlock;
      const icon = u.type === 'room' ? iconFor('emblem', u.id) : u.type === 'trinket' ? iconFor('trinket', u.id) : u.type === 'tool' ? iconFor('tool', u.id) : u.type === 'slot' ? 'ui_trinket_slot' : null;
      const tx = icon ? X + 50 : X + 14;
      if (icon) Icons.draw(ctx, a, icon, X + 27, y + ROW / 2, 30);
      Text.draw(ctx, node.name, tx, y + 20, { size: 15, align: 'left' });
      if (!done) {
        const tw = Text.width(ctx, node.name, 15);
        Icons.draw(ctx, a, 'ui_keepsake', tx + 14 + tw, y + 20, 14);
        Text.draw(ctx, String(node.cost), tx + 24 + tw, y + 20, { size: 13, align: 'left', color: '#8b4fb8' });
      }
      Text.draw(ctx, node.blurb, tx, y + 42, { size: 12, weight: 600, align: 'left', color: '#4a3a46' });
      const note = this.note(node, check);
      if (note) {
        if (dim) Icons.draw(ctx, a, 'ui_lock', X + W - 22 - Text.width(ctx, note, 11, 700), y + 20, 14);
        Text.draw(ctx, note, X + W - 12, y + 20, { size: 11, weight: 700, color: done ? '#3c8545' : '#76462e', align: 'right' });
      }
      ctx.globalAlpha = 1;
    }
  }
}
