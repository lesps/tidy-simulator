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
    ctx.globalAlpha = this.enabled ? 1 : 0.45;
    ctx.fillStyle = '#2a1d2c';
    ctx.beginPath();
    ctx.roundRect(this.x, this.y + 3, this.w, this.h, 10);
    ctx.fill();
    ctx.fillStyle = this.style.fill;
    ctx.beginPath();
    ctx.roundRect(this.x, this.y + dy, this.w, this.h, 10);
    ctx.fill();
    ctx.strokeStyle = '#2a1d2c';
    ctx.lineWidth = 2;
    ctx.stroke();
    Text.draw(ctx, this.label, this.x + this.w / 2, this.y + dy + this.h / 2, { size: this.style.size, color: this.style.text, maxW: this.w - 12 });
    ctx.globalAlpha = 1;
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
