import { RUN_ROOMS } from '../data/rooms';
import { TREE, TreeNode } from '../data/tree';
import { trinketById } from '../data/trinkets';
import { Meta } from '../meta/Meta';
import { Room } from '../meta/Room';
import { Box, openingOf, roomUnder, TREE_VIEW } from '../render/Cottage';
import { Point, VIEW_W } from '../render/Layout';
import { Motion } from '../render/Motion';
import { disc, EDGE, INK, LEAF, line, paper, pill, SOFT, WHITE } from '../render/Paint';
import type { Branch, TreeScene } from '../render/Tree';
import type { App } from './App';
import { drawRoom, roomParts } from './HouseView';
import { Text } from './Text';

type Ctx = CanvasRenderingContext2D;

const GO = { x: 86, y: 646, w: VIEW_W - 172, h: 42 };
const BACK = { x: 43, y: GO.y + GO.h / 2, r: 21 };
/** How near a branch's middle a tap counts: a finger across, and never into the next one's half. */
const REACH = 27;
/** A branch's bubble, and one with a picture of the tray in it. */
const BUBBLE = { w: 236, h: 106 };
const PICTURE = { w: 236, h: 132 };
/** A room's bubble: its picture, its name and its three keepsakes. */
const CARD = { w: 196, h: 196, pic: 104 };
/** The bubble of something that isn't here yet. */
const SHUT = { w: 150, h: 66 };
/** The bubble's tail, how far over a branch it points, and the row of signs at the top it stays under. */
const TAIL = 10;
const OVER = 34;
const SIGNS = 40;
/** The most tray slots there can be. */
const SLOTS = 7;

export interface TreeHost {
  readonly app: App;
  readonly go: string;
  onGo(): void;
  back(): void;
  /** A branch was just bought. */
  grew(id: string): void;
}

type Pick = { node: TreeNode } | { room: Room };
type Hit = 'go' | 'back' | 'act' | { pick: Pick };

const keyOf = (p: Pick) => ('node' in p ? `tree ${p.node.id}` : `room ${p.room.id}`);
const sameHit = (a: Hit | null, b: Hit | null) => a === b || (!!a && !!b && typeof a === 'object' && typeof b === 'object' && keyOf(a.pick) === keyOf(b.pick));

/** The tree as this player has it: what is owned, what can be had next, and what that costs. */
export function treeScene(meta: Meta): TreeScene {
  const branches = TREE.filter((n) => meta.shown(n)).map((n): Branch => {
    const next = meta.nextLevel(n);
    return {
      id: n.id,
      look: n.bough === 'helpers' ? 'flower' : n.bough === 'kitchen' ? 'house' : n.hooks ? 'hooks' : 'charm',
      bough: n.bough,
      x: n.x,
      y: n.y,
      icon: n.icon,
      level: meta.level(n.id),
      levels: n.levels.length,
      ...(n.from ? { from: n.from } : {}),
      ...(next && meta.canGrow(n) ? { price: next.cost } : {}),
      ...(n.later ? { shut: true } : {}),
    };
  });
  const bought = (n: TreeNode) => meta.level(n.id) - (n.free ?? 0);
  const all = TREE.reduce((s, n) => s + n.levels.length - (n.free ?? 0), 0);
  return { branches, grown: TREE.reduce((s, n) => s + bought(n), 0) / all };
}

/**
 * The upgrade tree, where keepsakes are spent. A tap on a branch opens a bubble with what it gives and its
 * price, and a tap on the price buys it, since keepsakes don't come back. An owned charm goes on its hook
 * and comes off it from here too. A tap on a window of the house below says how much of that room is spotless.
 */
export class TreeView {
  private now = 0;
  private picked: Pick | null = null;
  private pickedAt = 0;
  private pressed: Hit | null = null;

  constructor(private readonly host: TreeHost) {}

  update(now: number): void {
    this.now = now;
  }

  private get meta(): Meta {
    return this.host.app.meta;
  }

  private sizeOf(p: Pick): { w: number; h: number } {
    if ('room' in p) return this.meta.rooms.includes(p.room.id) ? CARD : SHUT;
    return p.node.later ? SHUT : p.node.id === 'tray' ? PICTURE : BUBBLE;
  }

  /** The bubble for a pick and the point its tail is at: over it, or under it where there's no room above. */
  private bubble(p: Pick): Box & { tip: Point } {
    const { w, h } = this.sizeOf(p);
    const at = 'node' in p ? { x: p.node.x, y: p.node.y - OVER + TAIL, w: 0, h: OVER * 2 - TAIL } : openingOf(p.room.id, TREE_VIEW)!;
    const tip = { x: Math.max(30, Math.min(VIEW_W - 30, at.x + at.w / 2)), y: at.y - 3 };
    const x = Math.max(10, Math.min(VIEW_W - 10 - w, tip.x - w / 2));
    if (tip.y - h - TAIL >= SIGNS) return { x, y: tip.y - h - TAIL, w, h, tip };
    tip.y = at.y + at.h + 3;
    return { x, y: tip.y + TAIL, w, h, tip };
  }

  /** Furniture styles a room can be shown in: only for rooms drawn from above, with more than one owned. */
  private styles(room: Room): string[] {
    if (room.id === 'kitchen' || !this.meta.rooms.includes(room.id)) return [];
    return this.meta.stylesFor(room.id);
  }

  private hit(p: Point): Hit | null {
    if (onGo(p)) return 'go';
    if (onBack(p)) return 'back';
    if (this.picked) {
      const b = this.bubble(this.picked);
      if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) return 'act';
    }
    let best: TreeNode | null = null;
    let near = REACH;
    for (const n of TREE) {
      const d = Math.hypot(p.x - n.x, p.y - n.y);
      if (d < near && this.meta.shown(n)) [best, near] = [n, d];
    }
    if (best) return { pick: { node: best } };
    const id = roomUnder(p, TREE_VIEW);
    const room = id === null ? undefined : RUN_ROOMS.find((r) => r.id === id);
    return room ? { pick: { room } } : null;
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
    if (h === 'act') return this.act();
    this.picked = this.picked && keyOf(this.picked) === keyOf(h.pick) ? null : h.pick;
    this.pickedAt = this.now;
    this.host.app.sfx.pop(2);
  }

  /** What a tap on the bubble does: buys the next level, hangs an owned charm, shows a room's next style, or puts it away. */
  private act(): void {
    const { app } = this.host;
    const p = this.picked!;
    if ('room' in p) {
      const all = this.styles(p.room);
      if (all.length < 2) return void (this.picked = null);
      app.meta.chooseStyle(p.room.id, all[(all.indexOf(app.meta.styleFor(p.room.id)) + 1) % all.length]!);
      return app.sfx.pop(4);
    }
    const n = p.node;
    if (this.meta.nextLevel(n)) {
      if (!this.meta.grow(n.id)) return app.sfx.blocked();
      this.host.grew(n.id);
      // A new price shows what comes next; with nothing more to buy or do the bubble has done its work.
      if (!this.meta.nextLevel(n) && !n.charm) this.picked = null;
      return app.sfx.coin();
    }
    if (!n.charm) return void (this.picked = null);
    app.meta.wear(n.charm);
    app.sfx.pop(app.meta.data.equipped.includes(n.charm) ? 4 : 1);
  }

  // ---- drawing ----

  /** `k` is how far the camera has come, 0 to 1. */
  draw(ctx: Ctx, k: number): void {
    const { app } = this.host;
    drawFoot(ctx, this.host.go, k, this.pressed === 'go', this.pressed === 'back');
    ctx.save();
    ctx.globalAlpha = k;
    app.assets.get('ui_keepsake').drawIcon(ctx, 28, 20, 27);
    Text.draw(ctx, String(app.meta.points), 46, 21.5, { size: 26, weight: 900, align: 'left', color: INK });
    ctx.restore();
    if (this.picked && k === 1) this.drawBubble(ctx, this.picked);
  }

  private drawBubble(ctx: Ctx, p: Pick): void {
    const b = this.bubble(p);
    const t = Motion.reduced ? 1 : Math.min(1, (this.now - this.pickedAt) / 0.14);
    const s = 0.8 + 0.2 * (1 - (1 - t) ** 2);
    ctx.save();
    ctx.translate(b.tip.x, b.tip.y);
    ctx.scale(s, s);
    ctx.translate(-b.tip.x, -b.tip.y + (this.pressed === 'act' ? 1.5 : 0));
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
    if ('room' in p) this.drawRoom(ctx, p.room, b, cx);
    else if (p.node.later) this.drawShut(ctx, p.node.name, b, cx);
    else this.drawNode(ctx, p.node, b, cx);
    ctx.restore();
  }

  private drawShut(ctx: Ctx, name: string, b: Box, cx: number): void {
    Text.draw(ctx, name, cx, b.y + 23, { size: 18, weight: 900, color: INK, maxW: b.w - 24 });
    Text.draw(ctx, 'Opens later', cx, b.y + 47, { size: 14, weight: 800, color: SOFT });
  }

  private drawNode(ctx: Ctx, n: TreeNode, b: Box, cx: number): void {
    const { app } = this.host;
    const m = this.meta;
    const next = m.nextLevel(n);
    const says = (next ?? n.levels[n.levels.length - 1]!).says;
    const load = n.charm ? trinketById(n.charm)!.heat : 0;
    Text.draw(ctx, n.name, load ? cx - 12 : cx, b.y + 24, { size: 18, weight: 900, color: INK, maxW: b.w - (load ? 96 : 24) });
    if (load) {
      // What it pays on top for a finished Kitchen.
      app.assets.get('ui_workload').drawIcon(ctx, b.x + b.w - 38, b.y + 23, 19);
      Text.draw(ctx, String(load), b.x + b.w - 26, b.y + 24, { size: 15, weight: 900, align: 'left', color: INK });
    }
    if (n.id === 'tray') drawTray(ctx, cx, b.y + 42, Math.min(SLOTS, 5 + m.level(n.id) + (next ? 1 : 0)), !!next);
    else Text.draw(ctx, says, cx, b.y + 47, { size: 13.5, weight: 700, color: SOFT, maxW: b.w - 22 });
    const y = b.y + b.h - 26;
    if (next) return this.drawPrice(ctx, next.cost, m.canGrow(n), cx, y);
    if (!n.charm) {
      const w = Text.width(ctx, 'Yours', 15, 900);
      line(ctx, [[cx - w / 2 - 14, y], [cx - w / 2 - 9.5, y + 4.5], [cx - w / 2 - 1.5, y - 5]], 3.2, LEAF);
      return Text.draw(ctx, 'Yours', cx + 9, y + 1, { size: 15, weight: 900, color: LEAF });
    }
    const label = m.data.equipped.includes(n.charm) ? 'Take it off' : 'Hang it';
    const w = Text.width(ctx, label, 16, 900) + 40;
    ctx.fillStyle = '#ffe9ee';
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, y - 17, w, 34, 17);
    ctx.fill();
    Text.draw(ctx, label, cx, y + 1, { size: 16, weight: 900, color: INK });
  }

  private drawPrice(ctx: Ctx, cost: number, ok: boolean, cx: number, y: number): void {
    const label = ok ? 'Get it' : `You have ${this.meta.points}`;
    const n = String(cost);
    const w = Text.width(ctx, label, 16, 900) + Text.width(ctx, n, 16, 900) + 62;
    ctx.fillStyle = ok ? '#e4f1e0' : '#f1ebe6';
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, y - 17, w, 34, 17);
    ctx.fill();
    this.host.app.assets.get('ui_keepsake').drawIcon(ctx, cx - w / 2 + 20, y, 19, ok ? 1 : 0.5);
    Text.draw(ctx, n, cx - w / 2 + 32, y + 1, { size: 16, weight: 900, align: 'left', color: INK });
    Text.draw(ctx, label, cx + w / 2 - 15, y + 1, { size: 16, weight: 900, align: 'right', color: ok ? INK : SOFT });
  }

  private drawRoom(ctx: Ctx, room: Room, b: Box, cx: number): void {
    const { app } = this.host;
    if (!app.meta.rooms.includes(room.id)) return this.drawShut(ctx, room.name, b, cx);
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

/** The two buttons at the foot of the tree and of the garden: into a run, and back to the title. */
export const onGo = (p: Point) => p.x >= GO.x && p.x <= GO.x + GO.w && p.y >= GO.y - 3 && p.y <= GO.y + GO.h + 6;
export const onBack = (p: Point) => Math.hypot(p.x - BACK.x, p.y - BACK.y) < BACK.r + 7;

export function drawFoot(ctx: Ctx, label: string, k: number, go: boolean, back: boolean): void {
  ctx.save();
  ctx.translate(0, (1 - k) * 90);
  ctx.globalAlpha = k;
  const dy = go ? 2 : 0;
  pill(ctx, GO.x, GO.y + dy, GO.w, GO.h);
  Text.draw(ctx, label, VIEW_W / 2, GO.y + dy + GO.h / 2 + 1, { size: 21, weight: 900, color: '#fff' });
  disc(ctx, BACK.x, BACK.y + (back ? 1.5 : 0), BACK.r);
  line(ctx, [[BACK.x + 3.5, BACK.y - 8], [BACK.x - 4, BACK.y], [BACK.x + 3.5, BACK.y + 8]], 3.6, INK);
  ctx.restore();
}

/** The tray itself with `n` slots, the last of them the one it would gain. */
function drawTray(ctx: Ctx, cx: number, y: number, n: number, gain: boolean): void {
  const pitch = 26;
  const w = n * pitch + 10;
  const h = 32;
  const x = cx - w / 2;
  const box = (dy: number) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h + dy, 11);
  };
  ctx.fillStyle = '#f0c391';
  box(3);
  ctx.fill();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#fff0da');
  g.addColorStop(1, '#ffe2bd');
  ctx.fillStyle = g;
  box(0);
  ctx.fill();
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 1.1;
  box(3);
  ctx.stroke();
  for (let i = 0; i < n; i++) {
    const isNew = gain && i === n - 1;
    const sx = x + 7 + i * pitch;
    ctx.beginPath();
    ctx.roundRect(sx, y + 5, pitch - 4, h - 10, 7);
    ctx.fillStyle = isNew ? '#ffc4d2' : WHITE;
    ctx.fill();
    ctx.strokeStyle = isNew ? '#e98aa2' : '#dca978';
    ctx.lineWidth = isNew ? 1.3 : 1;
    ctx.stroke();
    if (!isNew) continue;
    const mx = sx + (pitch - 4) / 2;
    const my = y + h / 2;
    line(ctx, [[mx - 4, my], [mx + 4, my]], 2.4, '#fff');
    line(ctx, [[mx, my - 4], [mx, my + 4]], 2.4, '#fff');
  }
}
