/**
 * The upgrade tree on the cottage's roof, drawn as shapes. A sapling at first, it grows a limb for every
 * branch that can be had, wood and leaves round what is owned, and a crown once most of it is. Helpers are
 * flowers with a petal lit for each level, challenges hang as charms, Kitchen pieces are birdhouses. It is
 * laid out in the title's frame with the camera on it (TREE_VIEW) and kept as a picture, made again only
 * when something on it changes.
 */
import type { AssetLoader } from './AssetLoader';
import { CottageView, STEP, TREE_VIEW } from './Cottage';
import { Insets, Point, VIEW_W } from './Layout';
import { FONT, INK, shade, softShadow } from './Paint';

type Ctx = CanvasRenderingContext2D;

export type BranchLook = 'flower' | 'charm' | 'hooks' | 'house';

/** One place on the tree as it is now. */
export interface Branch {
  readonly id: string;
  readonly look: BranchLook;
  readonly bough: 'helpers' | 'challenges' | 'kitchen';
  readonly x: number;
  readonly y: number;
  readonly from?: string;
  readonly icon: string;
  readonly level: number;
  readonly levels: number;
  /** Its price, when it can be paid now. */
  readonly price?: number;
  /** Comes in a later version. */
  readonly shut?: boolean;
}

export interface TreeScene {
  readonly branches: readonly Branch[];
  /** How much of all there is has been bought, 0 to 1. */
  readonly grown: number;
}

/** Where the trunk stands on the roof, and the space the full tree takes. */
const ROOT: Point = { x: 180, y: 477 };
const BOUNDS = { left: -24, right: 384, top: 36, bottom: 496 };
const FORK: Record<Branch['bough'], Point> = { helpers: { x: 168, y: 440 }, challenges: { x: 192, y: 440 }, kitchen: { x: 180, y: 436 } };
const LINE = '#9a6a6e';
const LEAF_LINE = '#5f9a70';
const WOOD = '#cf986b';
const TWIG = '#b9d49a';
const PETAL = '#ffa6bd';
const PETAL_LINE = '#b9727f';
const FACE = '#fffaf2';
/** The full crown: puffs of leaves, each a middle and a radius. */
const CROWN: readonly (readonly [number, number, number])[] = [
  [180, 128, 54], [128, 132, 46], [232, 132, 46], [92, 172, 42], [268, 172, 42], [180, 88, 42], [140, 98, 38], [220, 98, 38],
  [58, 214, 38], [302, 212, 40], [30, 262, 32], [330, 252, 34], [180, 210, 54], [120, 214, 46], [240, 214, 46], [24, 326, 28],
  [338, 312, 32], [336, 370, 32], [48, 410, 34], [22, 386, 26], [318, 420, 30], [68, 338, 42], [292, 338, 44], [118, 300, 48],
  [242, 300, 48], [180, 300, 52], [120, 390, 44], [240, 390, 44], [180, 370, 50], [66, 276, 34], [296, 372, 34], [284, 270, 36], [74, 250, 30],
];
/** The kept pictures are never larger than this many pixels each. */
const MOST_PIXELS = 5e6;
/** How long a branch just bought pops for. */
const POP = 0.55;

/** The same small numbers every time, so leaves stay where they grew. */
const hash = (i: number, j = 0) => {
  const x = Math.sin(i * 127.1 + j * 311.7 + 3.3) * 43758.5453;
  return x - Math.floor(x);
};

/** Puts the tree's frame under a camera: at TREE_VIEW nothing moves. */
export function treeCamera(v: CottageView): { s: number; x: number; y: number } {
  const s = v.s / TREE_VIEW.s;
  return { s, x: STEP.x + v.x - (STEP.x + TREE_VIEW.x) * s, y: STEP.y + v.y - (STEP.y + TREE_VIEW.y) * s };
}

/** On the title only the lower tree shows: its flowers are plain blossoms there, with no pictures or prices. */
type Mode = 'title' | 'tree';
interface Layer {
  key: string;
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  w: number;
  h: number;
}

export class Tree {
  private readonly layers: Partial<Record<Mode, Layer>> = {};
  private pops: { id: string; at: number }[] = [];

  constructor(private readonly assets: AssetLoader) {}

  /** A branch was just bought: it opens with a small burst of petals. */
  pop(id: string, now: number): void {
    this.pops.push({ id, at: now });
  }

  /** `near` is how far the camera has come from the title (0) to the tree (1). */
  draw(ctx: Ctx, o: TreeScene, view: CottageView, near: number, now: number, bleed: Insets = { top: 0, right: 0, bottom: 0, left: 0 }): void {
    // Node, where the tests run, has no paths to draw with.
    if (typeof Path2D === 'undefined') return;
    const c = treeCamera(view);
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(c.s, c.s);
    const px = (ctx.getTransform?.().a ?? 1) / c.s;
    if (near > 0) this.put(ctx, this.layer('tree', o, px, BOUNDS));
    if (near < 0.34) {
      // What the title shows of it, at the title's own size.
      const t = treeCamera({ s: 1, x: 0, y: 0 });
      const seen = {
        left: Math.max(BOUNDS.left, (-bleed.left - 2 - t.x) / t.s),
        right: Math.min(BOUNDS.right, (VIEW_W + bleed.right + 2 - t.x) / t.s),
        top: Math.max(BOUNDS.top, (-bleed.top - 2 - t.y) / t.s),
        bottom: BOUNDS.bottom,
      };
      ctx.globalAlpha *= 1 - near * 3;
      this.put(ctx, this.layer('title', o, px * t.s, seen));
      ctx.globalAlpha = 1;
    }
    this.pops = this.pops.filter((p) => now < p.at + POP);
    for (const p of this.pops) {
      const b = o.branches.find((n) => n.id === p.id);
      if (b) this.drawPop(ctx, b, Math.max(0, (now - p.at) / POP));
    }
    ctx.restore();
  }

  private put(ctx: Ctx, l: Layer): void {
    ctx.drawImage(l.canvas, l.x, l.y, l.w, l.h);
  }

  private layer(mode: Mode, o: TreeScene, px: number, r: { left: number; right: number; top: number; bottom: number }): Layer {
    const w = r.right - r.left;
    const h = r.bottom - r.top;
    const scale = Math.min(px, Math.sqrt(MOST_PIXELS / (w * h)));
    const key = [scale.toFixed(3), Object.values(r).map((v) => v.toFixed(1)).join(), JSON.stringify(o)].join('|');
    const was = this.layers[mode];
    if (was?.key === key) return was;
    const canvas = was?.canvas ?? document.createElement('canvas');
    canvas.width = Math.ceil(w * scale);
    canvas.height = Math.ceil(h * scale);
    const g = canvas.getContext('2d')!;
    g.setTransform(scale, 0, 0, scale, -r.left * scale, -r.top * scale);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    this.grow(g, o, mode);
    for (const b of o.branches) this.drawBranch(g, b, mode);
    if (mode === 'tree') for (const b of o.branches) if (b.price !== undefined) this.drawPrice(g, b);
    return (this.layers[mode] = { key, canvas, x: r.left, y: r.top, w: canvas.width / scale, h: canvas.height / scale });
  }

  // ---- wood and leaves ----

  private grow(c: Ctx, o: TreeScene, mode: Mode): void {
    const k = o.grown;
    const byId = new Map(o.branches.map((b) => [b.id, b]));
    // The title leaves out what could still be had: a twig with nothing on it says nothing there.
    const limbs = o.branches.filter((b) => mode === 'tree' || b.level > 0).map((b) => ({ b, own: b.level > 0, l: limbOf(b, byId) }));
    puffs(c, leavesOf(limbs, o.branches, k));
    const wood = 0.55 + 0.45 * k;
    const width = (x: (typeof limbs)[number]) => x.l.w * (x.own ? wood : 0.5);
    limbs.sort((p, q) => p.l.w - q.l.w);
    for (const x of limbs) strokeLimb(c, x.l, width(x) + 2.6, LINE);
    for (const x of limbs) strokeLimb(c, x.l, width(x), x.own ? WOOD : TWIG);
    trunk(c, k);
    // The boughs run into the trunk without a seam.
    for (const x of limbs) if (!x.b.from) strokeLimb(c, x.l, width(x), x.own || k > 0.15 ? WOOD : TWIG);
    if (k > 0.15) {
      c.fillStyle = WOOD;
      c.beginPath();
      c.ellipse(ROOT.x, 436 - 6 * k, (7 + 17 * k) * 0.5 - 0.4, 5, 0, 0, Math.PI * 2);
      c.fill();
    }
    for (const x of limbs) sprigs(c, x.l);
  }

  // ---- what grows on it ----

  private drawBranch(c: Ctx, b: Branch, mode: Mode): void {
    if (mode === 'title') {
      if (b.level === 0) return;
      if (b.look === 'flower') return blossom(c, b);
      if (b.look === 'hooks') return;
    }
    if (b.look === 'flower') this.drawFlower(c, b);
    else if (b.look === 'charm') this.drawCharm(c, b);
    else if (b.look === 'hooks') this.drawHooks(c, b);
    else this.drawHouse(c, b);
  }

  private icon(c: Ctx, id: string, x: number, y: number, size: number, alpha: number): void {
    this.assets.get(id).drawIcon(c, x, y, size, alpha);
  }

  /** Six petals, as many of them pink as there are levels owned. */
  private drawFlower(c: Ctx, b: Branch): void {
    const own = b.level > 0;
    const lit = Math.round((6 * b.level) / b.levels);
    softShadow(c, b.x - 22, b.y - 22, 44, 44, 22, 4, 2, 0.2);
    for (const line of [true, false])
      for (let i = 0; i < 6; i++) {
        const t = -Math.PI / 2 + (i * Math.PI) / 3;
        const x = b.x + Math.cos(t) * 17.5;
        const y = b.y + Math.sin(t) * 17.5;
        const on = i < lit;
        dot(c, x, y, line ? 10.9 : 9.6, line ? (own ? PETAL_LINE : '#d3a9a8') : on ? PETAL : '#fff3f1');
        if (!line && on) dot(c, x + Math.cos(t) * 2, y + Math.sin(t) * 2 - 1, 4.3, 'rgba(255, 255, 255, 0.35)');
      }
    dot(c, b.x, b.y, 18, FACE, own ? '#d9929f' : '#e2c3bf', 1.2);
    this.icon(c, b.icon, b.x, b.y, 27, own ? 1 : b.price !== undefined ? 0.92 : 0.45);
  }

  private drawCharm(c: Ctx, b: Branch): void {
    const y = b.y + 4;
    c.fillStyle = shade(0.12);
    c.beginPath();
    c.ellipse(b.x + 1, y + 5, 19, 18, 0, 0, Math.PI * 2);
    c.fill();
    if (b.level === 0) dot(c, b.x, y + 3.2, 18.6, FACE);
    this.icon(c, b.icon, b.x, y, 50, b.level > 0 ? 1 : b.price !== undefined ? 0.72 : 0.38);
  }

  /** One hook on a round plate, and a dot for each more owned. */
  private drawHooks(c: Ctx, b: Branch): void {
    const y = b.y + 6;
    softShadow(c, b.x - 18, y - 18, 36, 36, 18, 3, 1.5, 0.2);
    dot(c, b.x, y, 18, FACE, '#cf9f8d', 1.3);
    this.icon(c, b.icon, b.x, y, 24, 1);
    for (let i = 0; i < b.levels; i++) dot(c, b.x + (i - (b.levels - 1) / 2) * 9, b.y + 30, 3.4, i < b.level ? PETAL : '#fff6ee', PETAL_LINE, 1.1);
  }

  /** A birdhouse: its curtain is drawn while it's shut. */
  private drawHouse(c: Ctx, b: Branch): void {
    const own = b.level > 0;
    const { x, y } = b;
    const w = 21;
    softShadow(c, x - w, y - 16, w * 2, 40, 10, 4, 2, 0.2);
    const body = new Path2D(`M${x - w + 3} ${y - 8}L${x} ${y - 26}L${x + w - 3} ${y - 8}V${y + 17}Q${x + w - 3} ${y + 22} ${x + w - 8} ${y + 22}H${x - w + 8}Q${x - w + 3} ${y + 22} ${x - w + 3} ${y + 17}Z`);
    fill(c, body, own ? '#fff1dc' : '#fffaf4', own ? LINE : '#cda9a4', 1.5);
    if (own) dot(c, x, y + 4, 15, 'rgba(255, 214, 120, 0.55)');
    dot(c, x, y + 4, 14.2, '#fffdf8', own ? '#d3a07e' : '#dcc1ba', 1.1);
    if (b.shut) {
      dot(c, x, y + 4, 13.4, '#ffe3ea');
      for (const d of [-1, 1]) {
        const p = new Path2D(`M${x} ${y - 9}Q${x + d * 3} ${y + 5} ${x + d * 11} ${y + 11}`);
        fill(c, p, null, '#f0b3c2', 1.4);
      }
    } else this.icon(c, b.icon, x, y + 4, 24, own ? 1 : b.price !== undefined ? 0.9 : 0.42);
    const roof = new Path2D(
      `M${x - w - 3} ${y - 5}Q${x - w - 6} ${y - 10} ${x - w} ${y - 13}L${x - 4} ${y - 31}Q${x} ${y - 34} ${x + 4} ${y - 31}L${x + w} ${y - 13}Q${x + w + 6} ${y - 10} ${x + w + 3} ${y - 5}Q${x + w} ${y - 3} ${x + w - 4} ${y - 6}L${x} ${y - 23}L${x - w + 4} ${y - 6}Q${x - w} ${y - 3} ${x - w - 3} ${y - 5}Z`,
    );
    fill(c, roof, own ? '#ff9fb4' : '#f6dcd8', own ? LINE : '#cda9a4', 1.5);
  }

  /** What it costs, on a small tag: only for what can be had now. */
  private drawPrice(c: Ctx, b: Branch): void {
    const text = String(b.price);
    c.font = `900 12px ${FONT}`;
    const w = c.measureText(text).width + 27;
    // Clear of the icon, up to one side.
    const x = b.x + (b.x > 300 ? -16 : 16);
    const y = b.y - 26;
    softShadow(c, x - w / 2, y - 10, w, 20, 10, 4, 1.5, 0.25);
    c.fillStyle = '#fffdf8';
    c.beginPath();
    c.roundRect(x - w / 2, y - 10, w, 20, 10);
    c.fill();
    this.icon(c, 'ui_keepsake', x - w / 2 + 12, y, 14, 1);
    c.fillStyle = INK;
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillText(text, x - w / 2 + 20, y + 0.8);
  }

  private drawPop(c: Ctx, b: Branch, k: number): void {
    const size = 1 + 0.32 * Math.sin(Math.min(1, k * 1.6) * Math.PI) * (1 - k * 0.4);
    c.save();
    c.translate(b.x, b.y);
    c.scale(size, size);
    c.translate(-b.x, -b.y);
    this.drawBranch(c, { ...b, price: undefined }, 'tree');
    c.restore();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + hash(i) * 0.5;
      const d = 24 + (1 - (1 - k) ** 2) * (26 + 14 * hash(i, 3));
      c.save();
      c.globalAlpha *= Math.min(1, (1 - k) * 2);
      c.translate(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d + 16 * k * k);
      c.rotate(a + k * 2);
      c.fillStyle = i % 3 === 0 ? '#ffd56b' : i % 3 === 1 ? PETAL : '#a9e09f';
      c.beginPath();
      c.ellipse(0, 0, 4.4, 2.7, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  }
}

// ---- shapes ----

function dot(c: Ctx, x: number, y: number, r: number, color: string, stroke?: string, width = 1): void {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
  if (!stroke) return;
  c.lineWidth = width;
  c.strokeStyle = stroke;
  c.stroke();
}

function fill(c: Ctx, p: Path2D, color: string | null, stroke: string, width: number): void {
  if (color) {
    c.fillStyle = color;
    c.fill(p);
  }
  c.lineWidth = width;
  c.strokeStyle = stroke;
  c.stroke(p);
}

interface Limb {
  a: Point;
  c: Point;
  b: Point;
  w: number;
}

/** From what it grows from (or the fork of its bough) out and up to where it ends; thinner further out. */
function limbOf(n: Branch, all: ReadonlyMap<string, Branch>): Limb {
  const p = n.from ? all.get(n.from) : undefined;
  const a = p ?? FORK[n.bough];
  const dx = n.x - a.x;
  const bend = { x: a.x + dx * (p ? 0.55 : 0.6), y: a.y + (n.y - a.y) * 0.18 + (Math.abs(dx) > 12 ? 7 : 0) };
  return { a, c: bend, b: n, w: !p ? 8.5 : p.from ? 3.6 : 5.2 };
}

function strokeLimb(c: Ctx, l: Limb, w: number, color: string): void {
  c.strokeStyle = color;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(l.a.x, l.a.y);
  c.quadraticCurveTo(l.c.x, l.c.y, l.b.x, l.b.y);
  c.stroke();
}

/** Puffs of leaves: a few on the sapling, more round what is owned, and the crown filling in from the middle out. */
function leavesOf(limbs: readonly { b: Branch; own: boolean; l: Limb }[], all: readonly Point[], k: number): [number, number, number][] {
  const out: [number, number, number][] = [];
  const young = 0.95 + 0.4 * Math.min(1, k * 2);
  for (const [x, y, r] of [[180, 408, 32], [150, 417, 24], [210, 417, 24], [164, 386, 25], [196, 386, 25], [180, 368, 22]] as const) out.push([180 + (x - 180) * young, 436 + (y - 436) * young, r * young]);
  for (const { b, own, l } of limbs) {
    if (!own) continue;
    const r = 20 + 19 * Math.min(1, k * 1.5);
    out.push([b.x + (hash(b.x) - 0.5) * 8, b.y + 2 + (hash(b.y) - 0.5) * 8, r + hash(b.x, 2) * 5]);
    if (k > 0.22) out.push([(l.a.x + l.b.x) / 2, (l.a.y + l.b.y) / 2 - 6, r * 0.9]);
  }
  const reach = Math.max(0, (k - 0.18) / 0.7);
  // The crown is a dome just over the highest branch there is.
  const dome = 400 - Math.min(...all.map((b) => b.y));
  if (reach > 0)
    for (const [x, y, r] of CROWN) {
      if (y < 330 && Math.hypot((x - 180) / 190, (330 - y) / dome) > 1) continue;
      const f = Math.max(0, Math.min(1, (reach * 1.5 - Math.hypot(x - 180, y - 360) / 290) / 0.4));
      if (f > 0.12) out.push([180 + (x - 180) * (0.55 + 0.45 * f), 360 + (y - 360) * (0.55 + 0.45 * f), r * (0.45 + 0.55 * f)]);
    }
  return out;
}

function puffs(c: Ctx, list: readonly [number, number, number][]): void {
  const g = c.createLinearGradient(0, 60, 0, 480);
  g.addColorStop(0, '#c4ecb4');
  g.addColorStop(0.6, '#aadf9f');
  g.addColorStop(1, '#93d293');
  for (const [x, y, r] of list) dot(c, x, y, r + 1.4, LEAF_LINE);
  c.fillStyle = g;
  for (const [x, y, r] of list) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  // A light on each puff's upper left, and a few leaves drawn in.
  c.fillStyle = 'rgba(255, 255, 255, 0.17)';
  for (const [x, y, r] of list) {
    c.beginPath();
    c.ellipse(x - r * 0.3, y - r * 0.36, r * 0.44, r * 0.3, -0.5, 0, Math.PI * 2);
    c.fill();
  }
  c.strokeStyle = 'rgba(95, 154, 112, 0.32)';
  c.lineWidth = 1.5;
  list.forEach(([x, y, r], i) => {
    for (let q = 0; q < 2; q++) {
      const a = hash(i, q) * Math.PI * 2;
      const d = r * 0.55 * hash(i, q + 9);
      c.beginPath();
      c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 4.4, 0.3, Math.PI - 0.3);
      c.stroke();
    }
  });
}

/** The trunk on the roof: a stem at first, broad with roots once it's grown. */
function trunk(c: Ctx, k: number): void {
  const w = 7 + 17 * k;
  const top = 434 - 6 * k;
  const { x, y } = ROOT;
  const p = new Path2D(
    `M${x - w * 0.5} ${top}C${x - w * 0.42} ${top + 18} ${x - w * 0.5} ${y - 14} ${x - w * 1.25} ${y + 2 + k * 7}Q${x - w * 0.7} ${y + 5 + k * 3} ${x - w * 0.32} ${y + 1}Q${x} ${y + 7 + k * 8} ${x + w * 0.34} ${y + 1}Q${x + w * 0.75} ${y + 5 + k * 4} ${x + w * 1.25} ${y + 2 + k * 7}C${x + w * 0.5} ${y - 14} ${x + w * 0.42} ${top + 18} ${x + w * 0.5} ${top}Q${x + w * 0.3} ${top - 7} ${x} ${top - 7}T${x - w * 0.5} ${top}Z`,
  );
  const g = c.createLinearGradient(x - w, 0, x + w, 0);
  g.addColorStop(0, '#dcaa7c');
  g.addColorStop(0.45, WOOD);
  g.addColorStop(1, '#bb8259');
  c.strokeStyle = LINE;
  c.lineWidth = 2.6;
  c.stroke(p);
  c.fillStyle = g;
  c.fill(p);
  if (k <= 0.3) return;
  c.strokeStyle = 'rgba(130, 80, 60, 0.35)';
  c.lineWidth = 1.3;
  for (const [dx, dy, h] of [[-0.18, 14, 14], [0.16, 24, 12]] as const) {
    c.beginPath();
    c.moveTo(x + w * dx, top + dy);
    c.quadraticCurveTo(x + w * dx - 1.5, top + dy + h / 2, x + w * dx, top + dy + h);
    c.stroke();
  }
}

/** Small leaves along a limb. */
function sprigs(c: Ctx, l: Limb): void {
  for (let i = 1; i < 4; i++) {
    const t = 0.2 + i * 0.2;
    const u = 1 - t;
    const x = u * u * l.a.x + 2 * u * t * l.c.x + t * t * l.b.x;
    const y = u * u * l.a.y + 2 * u * t * l.c.y + t * t * l.b.y;
    const side = i % 2 ? 1 : -1;
    c.save();
    c.translate(x, y);
    c.rotate(side * 0.9 + hash(x) * 0.5);
    c.beginPath();
    c.ellipse(0, -6 * side, 2.9, 5.4, 0, 0, Math.PI * 2);
    c.fillStyle = i % 2 ? '#8fd38a' : '#a9e09f';
    c.fill();
    c.strokeStyle = LEAF_LINE;
    c.lineWidth = 0.9;
    c.stroke();
    c.restore();
  }
}

/** A helper as the title shows it. */
function blossom(c: Ctx, b: Point): void {
  for (const line of [true, false])
    for (let i = 0; i < 5; i++) {
      const t = -Math.PI / 2 + i * Math.PI * 0.4;
      dot(c, b.x + Math.cos(t) * 7, b.y + Math.sin(t) * 7, line ? 6.6 : 5.6, line ? PETAL_LINE : PETAL);
    }
  dot(c, b.x, b.y, 4.2, '#ffd56b');
}
