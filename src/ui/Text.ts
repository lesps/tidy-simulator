export interface TextStyle {
  size?: number;
  color?: string;
  outline?: string;
  align?: CanvasTextAlign;
  weight?: number;
}

const FONT = 'ui-rounded, "SF Pro Rounded", "Nunito", system-ui, sans-serif';

export const Text = {
  draw(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, style: TextStyle = {}): void {
    ctx.font = `${style.weight ?? 800} ${style.size ?? 16}px ${FONT}`;
    ctx.textAlign = style.align ?? 'center';
    ctx.textBaseline = 'middle';
    if (style.outline) {
      ctx.strokeStyle = style.outline;
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.strokeText(text, x, y);
    }
    ctx.fillStyle = style.color ?? '#2a1d2c';
    ctx.fillText(text, x, y);
  },

  width(ctx: CanvasRenderingContext2D, text: string, size: number, weight = 800): number {
    ctx.font = `${weight} ${size}px ${FONT}`;
    return ctx.measureText(text).width;
  },
};
