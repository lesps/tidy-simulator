import { roomPieces, spriteId, StyleId } from '../data/furniture';
import { planById, PlanNode } from '../data/plan';
import { RUN_ROOMS } from '../data/rooms';
import { BuyCheck } from '../meta/Meta';
import { iconFor, Icons, workloadIcon } from '../render/Icons';
import { VIEW_W } from '../render/Layout';
import type { App } from './App';
import { Button, QUIET } from './Button';
import { card, MenuScreen } from './MenuScreen';
import { Text } from './Text';

const X = 16;
const W = VIEW_W - 32;
const ROW = 64;
const LINE = 15;
const GET_W = 66;
const INTRO = 'Earn them with 3 stars at a run stop. A heavier workload earns more, and finishing a run gives one.';
/** While runs are the big Kitchen alone, rooms and furniture styles wait until their rooms are redrawn at the angle. */
const INTRO_KITCHEN = 'Earn them with 3 stars in the Kitchen, in each of its three layouts. A heavier workload earns more, and finishing a run gives one. More rooms and furniture come as each room is redrawn.';
const WAITING: PlanNode['branch'][] = ['Rooms', 'Furniture'];
const BRANCHES: PlanNode['branch'][] = ['Rooms', 'Furniture', 'House rules', 'Tools', 'Perks', 'Spring cleaning'];

/** Spends keepsakes on new rooms, trinkets, slots, shop tools and perks. */
export class HousePlanScreen extends MenuScreen {
  private items: ({ y: number; h: number; node: PlanNode; check: BuyCheck; lines: string[]; noteBelow: boolean } | { y: number; label: string })[] = [];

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

  /** Where a row's text starts: after its icon, if it has one. */
  private textX(n: PlanNode): number {
    return this.iconOf(n) ? X + 50 : X + 14;
  }

  /** A furniture style goes by the name its art gives it ("Retro diner kitchen"). */
  private styleLabel(n: PlanNode): string | null {
    const u = n.unlock;
    if (u.type !== 'style') return null;
    const piece = roomPieces(u.room)[0];
    return (piece && this.app.assets.info(spriteId(piece, u.style as StyleId))?.styleName) ?? null;
  }

  private name(n: PlanNode): string {
    const label = this.styleLabel(n);
    const room = n.unlock.type === 'style' ? RUN_ROOMS.find((r) => r.id === (n.unlock as { room: string }).room) : undefined;
    return label && room ? `${label} ${room.name.toLowerCase()}` : n.name;
  }

  private blurb(n: PlanNode): string {
    const label = this.styleLabel(n);
    return label ? `${label} furniture for this room. Looks only.` : n.blurb;
  }

  private iconOf(n: PlanNode): string | null {
    const u = n.unlock;
    return u.type === 'room' ? iconFor('emblem', u.id) : u.type === 'style' ? iconFor('emblem', u.room) : u.type === 'trinket' ? iconFor('trinket', u.id) : u.type === 'tool' ? iconFor('tool', u.id) : u.type === 'slot' ? 'ui_trinket_slot' : u.type === 'spring' ? workloadIcon(1) : null;
  }

  protected layout(): void {
    const m = this.app.meta;
    const mc = Text.measurer();
    const buttons: Button[] = [];
    const items: typeof this.items = [];
    this.intro = Text.wrap(mc, this.app.angled ? INTRO_KITCHEN : INTRO, W - 28, 11, 700);
    const introBottom = 52 + this.intro.length * 15;
    const buttons0 = [new Button(X + 14, introBottom + 6, W - 28, 36, 'See your house', () => this.app.openHouse(), QUIET)];
    let y = introBottom + 66;
    this.introH = y - 16;
    // Nodes that do nothing yet aren't offered; any already bought stay bought.
    for (const branch of BRANCHES.filter((b) => !(this.app.angled && WAITING.includes(b)))) {
      items.push({ y, label: branch });
      y += 24;
      for (const node of m.plan.filter((n) => n.branch === branch)) {
        const check = m.check(node);
        const buy = check === 'ok' || check === 'points';
        const tx = this.textX(node);
        const right = buy ? X + W - GET_W - 18 : X + W - 12;
        const lines = Text.wrap(mc, this.blurb(node), right - tx, 12, 600);
        // A note sits beside the name when there's room, or on a line of its own below.
        const note = this.note(node, check);
        const nameEnd = tx + Text.width(mc, this.name(node), 15) + (check === 'bought' ? 0 : 40);
        const noteW = note ? Text.width(mc, note, 11, 700) + (this.dim(check) ? 18 : 0) : 0;
        const noteBelow = !!note && nameEnd + 10 + noteW > X + W - 12;
        const h = Math.max(ROW, 40 + (lines.length + (noteBelow ? 1 : 0)) * LINE + 8);
        items.push({ y, h, node, check, lines, noteBelow });
        if (buy) {
          const b = new Button(X + W - GET_W - 8, y + h / 2 - 16, GET_W, 32, 'Get', () => {
            if (m.buy(node.id)) {
              this.app.sfx.find();
              this.refresh();
            }
          }, { fill: '#3c8545', text: '#fffdf7', size: 15 });
          b.enabled = check === 'ok';
          buttons.push(b);
        }
        y += h + 8;
      }
      y += 8;
    }
    this.items = items;
    this.rows.buttons = [...buttons0, ...buttons];
    this.contentH = y;
  }

  private intro: string[] = [];
  private introH = 128;

  private dim(c: BuyCheck): boolean {
    return c === 'soon' || c === 'locked' || c === 'feat';
  }

  protected drawContent(ctx: CanvasRenderingContext2D): void {
    const a = this.app.assets;
    const m = this.app.meta;
    card(ctx, X, 8, W, this.introH, '#fff3d6');
    Icons.draw(ctx, a, 'ui_keepsake', X + 26, 32, 28);
    Text.draw(ctx, `${m.points} keepsake${m.points === 1 ? '' : 's'} to spend`, X + 48, 32, { size: 17, align: 'left', maxW: W - 60 });
    this.intro.forEach((line, i) => Text.draw(ctx, line, X + 14, 56 + i * 15, { size: 11, weight: 700, color: '#76462e', align: 'left' }));
    for (const it of this.items) {
      if ('label' in it) {
        Text.draw(ctx, it.label, X + 4, it.y + 10, { size: 14, color: '#76462e', align: 'left' });
        continue;
      }
      const { node, check, y, h, lines, noteBelow } = it;
      const done = check === 'bought';
      const dim = this.dim(check);
      ctx.globalAlpha = dim ? 0.6 : 1;
      card(ctx, X, y, W, h, done ? '#e5f3dc' : '#fffaec');
      const icon = this.iconOf(node);
      const tx = this.textX(node);
      if (icon) Icons.draw(ctx, a, icon, X + 27, y + h / 2, 30);
      Text.draw(ctx, this.name(node), tx, y + 20, { size: 15, align: 'left' });
      if (!done) {
        const tw = Text.width(ctx, this.name(node), 15);
        Icons.draw(ctx, a, 'ui_keepsake', tx + 14 + tw, y + 20, 14);
        Text.draw(ctx, String(node.cost), tx + 24 + tw, y + 20, { size: 13, align: 'left', color: '#8b4fb8' });
      }
      lines.forEach((line, i) => Text.draw(ctx, line, tx, y + 40 + i * LINE, { size: 12, weight: 600, align: 'left', color: '#4a3a46' }));
      const note = this.note(node, check);
      if (note) {
        const color = done ? '#3c8545' : '#76462e';
        if (noteBelow) {
          const ny = y + 40 + lines.length * LINE;
          if (dim) Icons.draw(ctx, a, 'ui_lock', tx + 7, ny, 14);
          Text.draw(ctx, note, tx + (dim ? 18 : 0), ny, { size: 11, weight: 700, color, align: 'left', maxW: X + W - 12 - tx - 18 });
        } else {
          if (dim) Icons.draw(ctx, a, 'ui_lock', X + W - 22 - Text.width(ctx, note, 11, 700), y + 20, 14);
          Text.draw(ctx, note, X + W - 12, y + 20, { size: 11, weight: 700, color, align: 'right' });
        }
      }
      ctx.globalAlpha = 1;
    }
  }
}
