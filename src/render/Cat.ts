import type { FurnitureData, FurnitureLayer } from '../core/Level';
import type { Point } from './Layout';
import type { Face, Faces } from './Faces';

type Ctx = CanvasRenderingContext2D;

/** The Cat corner's post, as its art lies (scripts/cat-corner.cjs): the picture's width, and the middle of the bed on top. */
export const CAT_POST = 'trn4_kitchen_set_cattree_body';
const ART = { w: 130, bed: { x: 54.8, y: 76.8 } };
const FACE = { x: -10, y: -17, size: 25 };
const LINE = '#9a6a6e';
/** The cat's face among the faces: no thing or basket has this id. */
const ID = 1e6;
/** With nothing going on this long, it drops off again. */
const NAPS_AFTER = 7;
/** How long a stroke is enjoyed. */
const PURR = 1.6;

/**
 * The cat on its scratching post. It isn't a thing to tidy and no rule knows of it: it sleeps, wakes when
 * something moves, watches it go, and likes to be stroked.
 */
export class Cat {
  private stirred = -99;
  private stroked = -99;
  private now = 0;
  private at: { x: number; y: number; k: number } | null = null;

  constructor(private readonly faces: Faces) {}

  private get face(): Face {
    return this.faces.get(ID, 'cat');
  }

  tick(now: number): void {
    this.now = now;
    if (this.faces.watching) this.stirred = now;
  }

  /** Whether a point of today's view is on the cat, in the last picture drawn. */
  isAt(p: Point): boolean {
    const a = this.at;
    if (!a) return false;
    const [x, y] = [(p.x - a.x) / a.k, (p.y - a.y) / a.k];
    return x > -30 && x < 32 && y > -40 && y < 9;
  }

  /** A stroke: it wakes and beams. */
  stroke(now: number): void {
    this.stirred = this.stroked = now;
    this.faces.sleep(this.face, false);
    this.face.react('beam', now, PURR, { delay: 0 });
  }

  /** Drawn right after its post, on top of it; `f` is the post as the room has it, with the room moved by `cam`. */
  draw(ctx: Ctx, f: FurnitureData, cam: Point): void {
    const k = f.w / ART.w;
    const [x, y] = [f.x + ART.bed.x * k, f.y + ART.bed.y * k];
    // Faces, fingers and flights are all in the view's own px, so that's where it looks from.
    this.at = { x: x - cam.x, y: y - cam.y, k };
    const lively = this.faces.moving(this.face);
    const awake = !lively || this.now - this.stirred < NAPS_AFTER;
    const t = lively ? this.now : 0;
    this.faces.sleep(this.face, !awake);
    this.face.at = { x: this.at.x + FACE.x * k, y: this.at.y + FACE.y * k };
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    this.drawBody(ctx, awake, t);
    ctx.restore();
  }

  private drawBody(c: Ctx, awake: boolean, t: number): void {
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const shape = (d: string, fill: string | CanvasGradient | null, line: string | null = LINE, w = 1.2) => {
      const p = new Path2D(d);
      if (fill) (c.fillStyle = fill), c.fill(p);
      if (line) (c.strokeStyle = line), (c.lineWidth = w), c.stroke(p);
    };
    const oval = (x: number, y: number, rx: number, ry: number, fill: string) => {
      c.beginPath();
      c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      c.fillStyle = fill;
      c.fill();
    };
    const down = (y0: number, y1: number, a: string, b: string) => {
      const g = c.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, a);
      g.addColorStop(1, b);
      return g;
    };
    const purring = this.now - this.stroked < PURR;
    const breath = Math.sin(t * (awake ? 2 : 1.3)) * 0.5;
    // The tail hangs over the edge of the bed, and swings slowly while it's awake.
    const sway = Math.sin(t * (purring ? 4 : 1.7)) * (awake ? 3.4 : 0.7);
    const tail = `M20 1C29 1 30 9 ${28 + sway * 0.4} 15C${26 + sway} 21 ${27 + sway} 25 ${31 + sway * 1.2} 25`;
    shape(tail, null, LINE, 8.2);
    shape(tail, null, '#f6b778', 5.8);
    shape(`M${28 + sway} 23.6Q${29 + sway} 25 ${31 + sway * 1.2} 25`, null, '#fff3e2', 5.6);
    // The body, curled up.
    const top = -20 - breath;
    shape(`M-19 6C-24 -5 -13 ${top + 1} 4 ${top}C20 ${top - 1} 28 -8 25 2C23 9 -14 10 -19 6Z`, down(-20, 8, '#ffcf9a', '#f3ae6e'));
    for (const [x, y] of [[8, 0.4], [14.5, 1.6], [20.2, 5]] as const) shape(`M${x} ${top + y}q2.500 3 1.200 7`, null, 'rgba(196,118,64,.6)', 2);
    // Paws under its chin.
    for (const x of [-15, -6]) {
      c.beginPath();
      c.ellipse(x, 5.2, 5, 3.3, 0, 0, Math.PI * 2);
      c.fillStyle = '#fff3e2';
      c.fill();
      c.strokeStyle = LINE;
      c.lineWidth = 1.1;
      c.stroke();
    }
    // The head: down on the paws asleep, up when awake.
    c.save();
    c.translate(FACE.x, FACE.y + (awake ? -1.5 : 4) + breath * 0.4);
    if (!awake) c.rotate(-0.07);
    const twitch = awake && Math.sin(t * 0.9) > 0.96 ? -1.4 : 0;
    shape('M-14 -5L-12.500 -16.500Q-11.800 -18.500 -10 -17.200L-3 -11Z', '#fbc07f');
    shape(`M14 -5L${12.5 + twitch} -16.500Q${11.8 + twitch} -18.500 ${10 + twitch} -17.200L3 -11Z`, '#fbc07f');
    shape('M-11.300 -9L-10.700 -14.200L-6.600 -10.800ZM11.300 -9L10.700 -14.200L6.600 -10.800Z', '#ffb3c2', null);
    shape('M0 -12.500C10 -12.500 16.500 -7 16.500 0.500C16.500 8.500 9 12 0 12C-9 12 -16.500 8.500 -16.500 0.500C-16.500 -7 -10 -12.500 0 -12.500Z', down(-13, 12, '#ffd6a6', '#f9ba7d'));
    oval(0, 6.6, 7.6, 4.8, '#fff3e2');
    for (const x of [-4, 0, 4]) shape(`M${x} -11.500V${x ? -7.6 : -6.4}`, null, 'rgba(196,118,64,.65)', 1.9);
    this.faces.draw(c, this.face, FACE.size);
    shape('M-1.700 2.700H1.700L0 4.300Z', '#ff8fa8', '#d9738c', 0.5);
    for (const s of [-1, 1]) shape(`M${s * 11} 4.600L${s * 19.5} 3.200M${s * 11} 6.800L${s * 19} 7.800`, null, 'rgba(154,106,110,.7)', 0.8);
    c.restore();
    if (purring) this.drawHeart(c, (this.now - this.stroked) / PURR);
  }

  private drawHeart(c: Ctx, u: number): void {
    c.save();
    c.translate(8 + Math.sin(u * 6) * 2, -36 - u * 16);
    const s = 1.5 * Math.min(1, u * 6);
    c.scale(s, s);
    c.globalAlpha = Math.min(1, (1 - u) * 2.5);
    const p = new Path2D('M0 3.600C-6 0 -5 -4.400 -2.400 -4.400C-1 -4.400 0 -3.200 0 -2.400C0 -3.200 1 -4.400 2.400 -4.400C5 -4.400 6 0 0 3.600Z');
    c.fillStyle = '#ff8fab';
    c.fill(p);
    c.strokeStyle = '#fff';
    c.lineWidth = 1;
    c.stroke(p);
    c.restore();
  }
}

/** Whether a layer is the cat's post. */
export const isCatPost = (l: FurnitureLayer): boolean => l.sprite === CAT_POST;
