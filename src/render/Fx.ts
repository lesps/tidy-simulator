import { Point } from './Layout';

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  born: number;
  life: number;
  size: number;
  color: string;
  shape: 'spark' | 'puff' | 'coin' | 'confetti';
  spin?: number;
}

interface Float {
  text: string;
  x: number;
  y: number;
  born: number;
  color: string;
  size: number;
}

const SPARK = ['#fff3a8', '#ffd45c', '#ffffff', '#ffb3c7'];
const CONFETTI = ['#e2564c', '#ee973c', '#f3d457', '#73b957', '#54bfae', '#5d8ee0', '#a979cf', '#ed90b6'];

/** Sparkles, puffs and floating words: the little rewards on top of the board. */
export class Fx {
  private bits: Bit[] = [];
  private floats: Float[] = [];
  private now = 0;

  update(now: number): void {
    const dt = Math.min(0.05, now - this.now || 0);
    this.now = now;
    for (const b of this.bits) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += (b.shape === 'puff' ? -20 : b.shape === 'confetti' ? 120 : 260) * dt;
      if (b.shape === 'confetti') b.vx *= 1 - dt * 1.5;
    }
    this.bits = this.bits.filter((b) => now - b.born < b.life);
    this.floats = this.floats.filter((f) => now - f.born < 1.3);
  }

  /** A pop of sparkles where something landed. */
  sparkle(at: Point, n = 8): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
      const v = 60 + Math.random() * 80;
      this.bits.push({ x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, born: this.now, life: 0.5 + Math.random() * 0.3, size: 2 + Math.random() * 2, color: SPARK[i % SPARK.length]!, shape: 'spark' });
    }
  }

  /** A soft dust puff, for a spill or a lid closing. */
  puff(at: Point, n = 6): void {
    for (let i = 0; i < n; i++) {
      this.bits.push({ x: at.x + (Math.random() - 0.5) * 30, y: at.y, vx: (Math.random() - 0.5) * 50, vy: -10 - Math.random() * 25, born: this.now, life: 0.6, size: 5 + Math.random() * 5, color: 'rgba(255, 250, 236, 0.8)', shape: 'puff' });
    }
  }

  coins(at: Point, n = 5): void {
    for (let i = 0; i < n; i++) {
      this.bits.push({ x: at.x, y: at.y, vx: (Math.random() - 0.5) * 120, vy: -150 - Math.random() * 80, born: this.now, life: 0.9, size: 4, color: '#f2b631', shape: 'coin' });
    }
  }

  /** A quick shower of paper from the top, for a finished level. */
  confetti(width: number, n = 46): void {
    for (let i = 0; i < n; i++) {
      this.bits.push({ x: Math.random() * width, y: -10 - Math.random() * 60, vx: (Math.random() - 0.5) * 120, vy: 60 + Math.random() * 120, born: this.now, life: 1.6 + Math.random() * 0.6, size: 3 + Math.random() * 3, color: CONFETTI[i % CONFETTI.length]!, shape: 'confetti', spin: Math.random() * 10 });
    }
  }

  /** A ring of sparkles, for a basket that just closed. */
  ring(at: Point, radius = 26, n = 10): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      this.bits.push({ x: at.x + Math.cos(a) * radius * 0.4, y: at.y + Math.sin(a) * radius * 0.3, vx: Math.cos(a) * 90, vy: Math.sin(a) * 50 - 40, born: this.now, life: 0.45, size: 2.5, color: SPARK[i % SPARK.length]!, shape: 'spark' });
    }
  }

  /** Floating words; a new line takes the place of one still floating at about the same spot, so they never pile up. */
  say(text: string, at: Point, color = '#fffdf7', size = 18): void {
    this.floats = this.floats.filter((f) => Math.abs(f.y - at.y) > 24 || Math.abs(f.x - at.x) > 140);
    this.floats.push({ text, x: at.x, y: at.y, born: this.now, color, size });
  }

  /** Takes every floating word away, before a card opens over the board. */
  clearWords(): void {
    this.floats = [];
  }

  get idle(): boolean {
    return this.bits.length === 0 && this.floats.length === 0;
  }

  draw(ctx: CanvasRenderingContext2D, text: (t: string, x: number, y: number, size: number, color: string) => void): void {
    for (const b of this.bits) {
      const k = 1 - (this.now - b.born) / b.life;
      ctx.globalAlpha = Math.max(0, k);
      ctx.fillStyle = b.color;
      if (b.shape === 'spark') {
        const s = b.size * (0.6 + k);
        ctx.fillRect(b.x - s / 2, b.y - s / 2, s, s);
        ctx.fillRect(b.x - s, b.y - 0.5, s * 2, 1);
        ctx.fillRect(b.x - 0.5, b.y - s, 1, s * 2);
      } else if (b.shape === 'confetti') {
        const w = b.size * Math.abs(Math.cos(this.now * 6 + (b.spin ?? 0)));
        ctx.fillRect(b.x - w / 2, b.y - b.size / 2, Math.max(0.8, w), b.size * 0.7);
      } else if (b.shape === 'coin') {
        ctx.beginPath();
        ctx.ellipse(b.x, b.y, b.size, b.size * (0.4 + 0.6 * Math.abs(Math.sin(this.now * 12 + b.born))), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#a8701c';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.size * (1.6 - k * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    for (const f of this.floats) {
      const t = this.now - f.born;
      ctx.globalAlpha = Math.max(0, Math.min(1, (1.3 - t) / 0.4));
      text(f.text, f.x, f.y - t * 34, f.size * (t < 0.12 ? 0.7 + t * 2.5 : 1), f.color);
    }
    ctx.globalAlpha = 1;
  }
}
