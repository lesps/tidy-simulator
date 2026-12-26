import { FRAME_H, Insets, Point, VIEW_W } from '../render/Layout';
import { Motion } from '../render/Motion';
import type { App } from './App';
import { BoxSheet } from './BoxSheet';
import { Doors } from './Doors';
import { drawHouse, houseArt, roomBox } from './HouseView';
import { Screen } from './Screen';
import { SettingsSheet } from './SettingsSheet';
import type { Sheet } from './Sheet';
import { Text } from './Text';
import { Yard, YARD_HOUSE } from './Yard';

const HOUSE = { y: 130, s: 0.92 };
const LOGO = { y: 6, s: 0.86 };
const GEAR = { x: VIEW_W - 30, y: 20 };
const BOX = { x: VIEW_W - 72, y: 20 };
/** How long the camera takes between the title and the house. */
const MOVE_TIME = 0.4;

export type HomeView = 'title' | 'house';

/**
 * Where every session starts: the house on its lawn, one button into a run, and a door to each side of
 * it. The house up close is the same picture with the camera moved in, and settings and the recipe box
 * are sheets over it, so nothing here is another page.
 */
export class HomeScreen implements Screen {
  readonly tall = true;
  bleed?: Insets;
  readonly doors: Doors;
  readonly yard: Yard;
  sheet: Sheet | null = null;
  private view: HomeView;
  private movedAt = -9;
  private now = 0;
  private pressed: 'gear' | 'box' | 'house' | 'doors' | 'yard' | 'sheet' | null = null;

  constructor(
    private readonly app: App,
    view: HomeView = 'title',
  ) {
    this.view = view;
    const run = app.run;
    // A run nothing was put away in is no run to carry on: it opens as if it were new.
    const waiting = !!run && !run.fresh;
    const go = waiting ? 'Carry on' : 'Play';
    this.doors = new Doors(app, {
      go,
      onGo: () => app.enter(this.window),
      ...(waiting ? { extras: [{ label: 'New run', run: () => app.enter(this.window, true) }] } : {}),
    });
    this.yard = new Yard({ app, go, onGo: () => app.enter(this.window), back: () => this.look('title') });
  }

  /** Moves the camera to the title or in on the house. */
  look(view: HomeView): void {
    this.app.resume.save({ screen: view === 'house' ? 'house' : 'home' });
    if (view === this.view) return;
    this.view = view;
    this.movedAt = this.now;
  }

  openSettings(): void {
    this.app.resume.save({ screen: 'settings' });
    this.sheet = new SettingsSheet(this.app, () => this.look(this.view));
  }

  openBox(): void {
    this.app.resume.save({ screen: 'box' });
    this.sheet = new BoxSheet(this.app, () => this.look(this.view));
  }

  /** How far in the camera is: 0 on the title, 1 on the house. */
  private get near(): number {
    const t = Motion.reduced ? 1 : Math.min(1, (this.now - this.movedAt) / MOVE_TIME);
    const e = t * t * (3 - 2 * t);
    return this.view === 'house' ? e : 1 - e;
  }

  /** Where the house picture is now. */
  private get house(): { x: number; y: number; s: number; w: number; h: number } {
    const art = houseArt(this.app);
    const k = this.near;
    const s = HOUSE.s + (YARD_HOUSE.s - HOUSE.s) * k;
    const w = (art?.w ?? 0) * s;
    return { x: (VIEW_W - w) / 2, y: HOUSE.y + (YARD_HOUSE.y - HOUSE.y) * k, s, w, h: (art?.h ?? 0) * s };
  }

  /** The middle of the Kitchen's window: the way into a run. */
  private get window(): Point {
    const h = this.house;
    const b = roomBox(this.app, 'kitchen', h.x, h.y, h.s);
    return b ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : { x: VIEW_W / 2, y: FRAME_H / 2 };
  }

  update(now: number): void {
    this.now = now;
    this.doors.update(now);
    this.yard.update(now);
    this.sheet?.update(now);
    if (this.sheet?.gone) this.sheet = null;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const a = this.app.assets;
    const k = this.near;
    const h = this.house;
    drawSky(ctx, this.app, this.bleed);
    if (h.w > 0) drawHouse(ctx, this.app, h.x, h.y, h.s);
    if (k < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - k;
      ctx.translate(0, -k * 70);
      if (a.has('ui_logo')) {
        const logo = a.get('ui_logo');
        logo.draw(ctx, (VIEW_W - logo.w * LOGO.s) / 2 + logo.anchor[0] * LOGO.s, LOGO.y + logo.anchor[1] * LOGO.s, LOGO.s);
      } else Text.draw(ctx, 'Tidy Simulator', VIEW_W / 2, 60, { size: 30, weight: 900 });
      ctx.restore();
      ctx.save();
      ctx.translate(0, k * 200);
      this.doors.draw(ctx);
      ctx.restore();
    }
    if (k > 0) this.yard.draw(ctx, k);
    a.get('ui_settings').drawIcon(ctx, GEAR.x, GEAR.y + (this.pressed === 'gear' ? 1.5 : 0), 25);
    const box = this.app.angled ? k : 1;
    if (box > 0) a.get('ui_recipe_box').drawIcon(ctx, BOX.x, BOX.y + (this.pressed === 'box' ? 1.5 : 0), 29, box);
    this.doors.drawOver(ctx, this.bleed);
    this.sheet?.draw(ctx, this.bleed);
  }

  private hit(p: Point): 'gear' | 'box' | 'house' | null {
    if (Math.hypot(p.x - GEAR.x, p.y - GEAR.y) < 22) return 'gear';
    // Runs of short stops keep the old house pages, so the recipe box stays on the title there.
    if ((this.view === 'house' || !this.app.angled) && Math.hypot(p.x - BOX.x, p.y - BOX.y) < 22) return 'box';
    if (this.view === 'house') return null;
    const h = this.house;
    return h.w > 0 && p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h ? 'house' : null;
  }

  pointerDown(p: Point): void {
    this.app.sfx.unlock();
    if (this.sheet) {
      this.pressed = 'sheet';
      return this.sheet.pointerDown(p);
    }
    if (this.doors.drawer || this.view === 'title') {
      if (this.doors.down(p)) return void (this.pressed = 'doors');
      this.pressed = this.hit(p);
      return;
    }
    this.pressed = this.hit(p) ?? 'yard';
    if (this.pressed === 'yard') this.yard.down(p);
  }

  pointerMove(p: Point): void {
    if (this.pressed === 'sheet') return this.sheet?.pointerMove(p);
    if (this.pressed === 'doors') return this.doors.move(p);
    if (this.pressed === 'yard') return this.yard.move(p);
    if (this.pressed && this.hit(p) !== this.pressed) this.pressed = null;
  }

  pointerUp(p: Point): void {
    const was = this.pressed;
    this.pressed = null;
    if (was === 'sheet') return this.sheet?.pointerUp(p);
    if (was === 'doors') return void this.doors.up(p);
    if (was === 'yard') return this.yard.up(p);
    if (!was || this.hit(p) !== was) return;
    if (was === 'gear') this.openSettings();
    else if (was === 'box') this.openBox();
    else this.app.openPlan();
  }
}

/** The title's sky and lawn, as 32 bands down the art's height away from its sun and trees, to run it on sideways. */
const SKY_BANDS = ['#cde5f9', '#d0e6fa', '#d2e8fa', '#d5e9fb', '#d7eafb', '#daecfb', '#dcedfc', '#dfeefc', '#e1f0fd', '#e4f1fd', '#e6f2fe', '#e9f4fe', '#ebf5fe', '#edf6ff', '#eef7ff', '#eef7ff', '#eef7ff', '#eef7ff', '#eef7ff', '#eef7ff', '#e6f3f4', '#c4e1c1', '#bfdebb', '#c2e39a', '#bbe08e', '#b4dc87', '#acd781', '#a4d27b', '#9ecd76', '#96c972', '#8dc36a', '#87bd67'];
/** How much wider than its height needs the art may be drawn to fill a wide screen, cropping sky and lawn. */
export const SKY_STRETCH = 1.2;
/** How far into the art its sides fade into the sky and lawn run on past them. */
const SKY_FADE = 36;

/**
 * The art's sky and lawn, out to the screen's edges. On a phone it covers the screen; on a screen much
 * wider than tall (a computer), it is drawn no more than `SKY_STRETCH` times larger than its height needs,
 * so its sky and trees stay in view, and its sky and lawn run on past its sides.
 */
export function drawSky(ctx: CanvasRenderingContext2D, app: App, bleed?: Insets): void {
  const b = bleed ?? { top: 0, right: 0, bottom: 0, left: 0 };
  const w = VIEW_W + b.left + b.right;
  const h = FRAME_H + b.top + b.bottom;
  const bg = app.assets.get('ui_title_bg');
  const kh = h / 640;
  const k = Math.max(kh, Math.min(w / 360, kh * SKY_STRETCH));
  const x = -b.left + (w - 360 * k) / 2;
  // Any crop is taken more from the lawn than the sky, so the sun stays.
  const y = -b.top + (h - 640 * k) * 0.35;
  bg.draw(ctx, x, y, k);
  if (x <= -b.left) return;
  const band = (640 * k) / SKY_BANDS.length;
  for (const [i, c] of SKY_BANDS.entries()) {
    const top = y + i * band - 0.5;
    const tall = i === SKY_BANDS.length - 1 ? h + b.top - top + 1 : band + 1;
    for (const [from, to] of [[x, x + SKY_FADE], [x + 360 * k, x + 360 * k - SKY_FADE]] as const) {
      const g = ctx.createLinearGradient(from, 0, to, 0);
      g.addColorStop(0, c);
      g.addColorStop(1, `${c}00`);
      ctx.fillStyle = g;
      const left = from < to ? -b.left - 1 : to;
      const right = from < to ? to : -b.left + w + 1;
      ctx.fillRect(left, i === 0 ? -b.top - 1 : top, right - left, i === 0 ? tall + (top + b.top) + 1 : tall);
    }
  }
}
