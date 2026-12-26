import { Point } from '../render/Layout';
import { Text } from './Text';

export interface ButtonStyle {
  fill: string;
  text: string;
  size: number;
}

const PRIMARY: ButtonStyle = { fill: '#3c8545', text: '#fffdf7', size: 18 };
export const QUIET: ButtonStyle = { fill: '#fffaec', text: '#2a1d2c', size: 16 };

export class Button {
  enabled = true;
  protected pressed = false;

  constructor(
    public x: number,
    public y: number,
    public w: number,
    public h: number,
    public label: string,
    readonly onClick: () => void,
    readonly style: ButtonStyle = PRIMARY,
  ) {}

  contains(p: Point): boolean {
    return p.x >= this.x && p.x <= this.x + this.w && p.y >= this.y && p.y <= this.y + this.h;
  }

  down(p: Point): boolean {
    this.pressed = this.enabled && this.contains(p);
    return this.pressed;
  }

  up(p: Point): boolean {
    const fire = this.pressed && this.contains(p);
    this.pressed = false;
    if (fire) this.onClick();
    return fire;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const dy = this.pressed ? 2 : 0;
    // A button that can't be pressed is drawn solid but muted, so nothing behind it shows through its label.
    const off = !this.enabled;
    ctx.fillStyle = off ? '#8f8275' : '#2a1d2c';
    ctx.beginPath();
    ctx.roundRect(this.x, this.y + 3, this.w, this.h, 10);
    ctx.fill();
    ctx.fillStyle = off ? '#e6ddd1' : this.style.fill;
    ctx.beginPath();
    ctx.roundRect(this.x, this.y + dy, this.w, this.h, 10);
    ctx.fill();
    ctx.strokeStyle = off ? '#8f8275' : '#2a1d2c';
    ctx.lineWidth = 2;
    ctx.stroke();
    Text.draw(ctx, this.label, this.x + this.w / 2, this.y + dy + this.h / 2, { size: this.style.size, color: off ? '#8f8275' : this.style.text, maxW: this.w - 12 });
  }
}

/** A set of buttons that routes pointer events to whichever was pressed. */
export class ButtonGroup {
  constructor(public buttons: Button[] = []) {}

  down(p: Point): boolean {
    return this.buttons.some((b) => b.down(p));
  }

  up(p: Point): boolean {
    let fired = false;
    for (const b of this.buttons) fired = b.up(p) || fired;
    return fired;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const b of this.buttons) b.draw(ctx);
  }
}

/** A button drawn as three bars (a menu), whatever its label: the bars need no font that has the glyph. */
export class MenuButton extends Button {
  override draw(ctx: CanvasRenderingContext2D): void {
    const label = this.label;
    this.label = '';
    super.draw(ctx);
    this.label = label;
    const dy = this.pressed ? 2 : 0;
    ctx.fillStyle = this.enabled ? this.style.text : '#8f8275';
    const cx = this.x + this.w / 2;
    const cy = this.y + dy + this.h / 2;
    for (const off of [-6, 0, 6]) {
      ctx.beginPath();
      ctx.roundRect(cx - 9, cy + off - 1.25, 18, 2.5, 1.25);
      ctx.fill();
    }
  }
}
