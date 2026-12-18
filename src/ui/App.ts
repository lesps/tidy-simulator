import { ItemCatalog } from '../core/ItemCatalog';
import { LevelRef, LevelSource } from '../levels/LevelSource';
import { Progression } from '../meta/Progression';
import { Room } from '../meta/Room';
import { AssetLoader } from '../render/AssetLoader';
import { Point, VIEW_H, VIEW_W } from '../render/Layout';
import { GameScreen } from './GameScreen';
import { HomeScreen } from './HomeScreen';
import { Screen } from './Screen';
import { Text } from './Text';

/** Owns the canvas, the frame loop and input, and switches between screens. */
export class App {
  private readonly ctx: CanvasRenderingContext2D;
  private screen: Screen | null = null;
  private loading: string | null = null;
  private scale = 1;
  private offset = { x: 0, y: 0 };

  constructor(
    private readonly canvas: HTMLCanvasElement,
    readonly assets: AssetLoader,
    readonly catalog: ItemCatalog,
    readonly progression: Progression,
    readonly levels: LevelSource,
    readonly rooms: readonly Room[],
  ) {
    this.ctx = canvas.getContext('2d')!;
  }

  start(): void {
    this.resize();
    addEventListener('resize', () => this.resize());
    const c = this.canvas;
    const active = () => (this.loading ? null : this.screen);
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      active()?.pointerDown(this.toView(e));
    });
    c.addEventListener('pointermove', (e) => active()?.pointerMove(this.toView(e)));
    c.addEventListener('pointerup', (e) => active()?.pointerUp(this.toView(e)));
    // Treat a cancelled press as one that slid away, so it never counts as a tap.
    c.addEventListener('pointercancel', () => active()?.pointerMove({ x: -1e4, y: -1e4 }));
    this.home();
    this.openFromAddress();
    const frame = (ms: number) => {
      requestAnimationFrame(frame);
      this.render(ms / 1000);
    };
    requestAnimationFrame(frame);
  }

  /** ?level=N opens a Kitchen level directly; adding &demo makes it play itself. */
  private openFromAddress(): void {
    const q = new URLSearchParams(location.search);
    const n = Number(q.get('level'));
    const room = this.rooms[0]!;
    if (!Number.isInteger(n) || n < 1 || n > room.levelCount) return;
    this.play({ mode: 'campaign', room, index: n - 1 }, q.has('demo'));
  }

  home(room: Room = this.rooms[0]!): void {
    this.screen = new HomeScreen(this, room);
  }

  play(ref: LevelRef, autoplay = false): void {
    this.loading = 'Making a mess…';
    // Let the loading text paint before generating, which can take a moment for endless levels.
    setTimeout(() => {
      const spec = this.levels.get(ref);
      const game = new GameScreen(this, ref, spec);
      game.autoplay = autoplay;
      this.screen = game;
      this.loading = null;
    }, 30);
  }

  backgroundsFor(room: Room): string[] {
    const ids = [`bg_${room.id}`, `bg_${room.id}_blue`, `bg_${room.id}_butter`].filter((id) => this.assets.has(id));
    return ids.length ? ids : [`bg_${room.id}`];
  }

  private resize(): void {
    const dpr = devicePixelRatio || 1;
    const w = innerWidth;
    const h = innerHeight;
    this.scale = Math.min(w / VIEW_W, h / VIEW_H);
    this.offset = { x: (w - VIEW_W * this.scale) / 2, y: (h - VIEW_H * this.scale) / 2 };
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
  }

  private toView(e: PointerEvent): Point {
    const r = this.canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left - this.offset.x) / this.scale, y: (e.clientY - r.top - this.offset.y) / this.scale };
  }

  private render(now: number): void {
    const ctx = this.ctx;
    const dpr = devicePixelRatio || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#efe2c2';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(this.scale * dpr, 0, 0, this.scale * dpr, this.offset.x * dpr, this.offset.y * dpr);
    ctx.imageSmoothingEnabled = false;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, VIEW_W, VIEW_H);
    ctx.clip();
    this.screen?.update(now);
    this.screen?.draw(ctx);
    if (this.loading) {
      ctx.fillStyle = 'rgba(42, 29, 44, 0.6)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      Text.draw(ctx, this.loading, VIEW_W / 2, VIEW_H / 2, { size: 20, color: '#fffdf7' });
    }
    ctx.restore();
  }
}
