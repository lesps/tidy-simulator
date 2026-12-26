import { FONT } from '../render/Paint';

export interface TextStyle {
  size?: number;
  color?: string;
  outline?: string;
  /** How thick the outline is, both sides together; 4 unless said. */
  outlineW?: number;
  align?: CanvasTextAlign;
  weight?: number;
  /** Widest the text may be; a longer line is drawn a little smaller so it fits. */
  maxW?: number;
}

/** The smallest a line is shrunk to, as a share of its size, before it is left to overflow. */
const MIN_SHRINK = 0.7;

let measurer: CanvasRenderingContext2D | null = null;


export const Text = {
  draw(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, style: TextStyle = {}): void {
    const weight = style.weight ?? 800;
    const size = style.maxW ? Text.fitSize(ctx, text, style.size ?? 16, style.maxW, weight) : style.size ?? 16;
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = style.align ?? 'center';
    ctx.textBaseline = 'middle';
    if (style.outline) {
      ctx.strokeStyle = style.outline;
      ctx.lineWidth = style.outlineW ?? 4;
      ctx.lineJoin = 'round';
      ctx.strokeText(text, x, y);
    }
    ctx.fillStyle = style.color ?? '#2a1d2c';
    ctx.fillText(text, x, y);
  },

  /** The largest size, at most `size`, at which the text is no wider than maxW (never below MIN_SHRINK of size). */
  fitSize(ctx: CanvasRenderingContext2D, text: string, size: number, maxW: number, weight = 800): number {
    const w = Text.width(ctx, text, size, weight);
    if (w <= maxW) return size;
    return Math.max(size * MIN_SHRINK, Math.floor(((size * maxW) / w) * 10) / 10);
  },

  /** Breaks text into lines no wider than maxW. */
  wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number, size: number, weight = 600): string[] {
    const lines: string[] = [];
    let line = '';
    for (const word of text.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (line && Text.width(ctx, next, size, weight) > maxW) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  },

  /** Draws wrapped text from (x, y) down; returns the y below the last line. */
  para(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, style: TextStyle = {}): number {
    const size = style.size ?? 13;
    const lh = Math.round(size * 1.3);
    for (const line of Text.wrap(ctx, text, maxW, size, style.weight ?? 600)) {
      Text.draw(ctx, line, x, y, { weight: 600, ...style, size });
      y += lh;
    }
    return y;
  },

  /** A context for measuring text before anything is drawn, as when a list lays out its rows. */
  measurer(): CanvasRenderingContext2D {
    measurer ??= document.createElement('canvas').getContext('2d')!;
    return measurer;
  },

  width(ctx: CanvasRenderingContext2D, text: string, size: number, weight = 800): number {
    ctx.font = `${weight} ${size}px ${FONT}`;
    return ctx.measureText(text).width;
  },
};
