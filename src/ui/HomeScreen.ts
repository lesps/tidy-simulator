import { FRAME_H, Insets, Point, VIEW_W } from '../render/Layout';
import type { App } from './App';
import { Doors } from './Doors';
import { drawHouse, houseArt, roomBox } from './HouseView';
import { Screen } from './Screen';
import { Text } from './Text';

const HOUSE = { y: 130, s: 0.92 };
const LOGO = { y: 6, s: 0.86 };
const GEAR = { x: VIEW_W - 30, y: 20 };
const BOX = { x: 30, y: 20 };

/** Where every session starts: the house on its lawn, one button into a run, and a door to each side of it. */
export class HomeScreen implements Screen {
  readonly tall = true;
  bleed?: Insets;
  readonly doors: Doors;
  /** Where the house picture sits; a tap on it opens the full view. */
  private readonly house = { x: 0, y: HOUSE.y, s: HOUSE.s, w: 0, h: 0 };
  private pressed: 'gear' | 'box' | 'house' | null = null;

  constructor(private readonly app: App) {
    const run = app.run;
    // A run nothing was put away in is no run to carry on: it opens as if it were new.
    const waiting = !!run && !run.fresh;
    const art = houseArt(app);
    if (art) Object.assign(this.house, { w: art.w * HOUSE.s, h: art.h * HOUSE.s, x: (VIEW_W - art.w * HOUSE.s) / 2 });
    this.doors = new Doors(app, {
      go: waiting ? 'Carry on' : 'Play',
      onGo: () => app.enter(this.window),
      ...(waiting ? { extras: [{ label: 'New run', run: () => app.enter(this.window, true) }] } : {}),
    });
  }

  /** The middle of the Kitchen's window: the way into a run. */
  private get window(): Point {
    const b = roomBox(this.app, 'kitchen', this.house.x, this.house.y, this.house.s);
    return b ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : { x: VIEW_W / 2, y: FRAME_H / 2 };
  }

  update(now: number): void {
    this.doors.update(now);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const a = this.app.assets;
    drawSky(ctx, this.app, this.bleed);
    if (this.house.w > 0) drawHouse(ctx, this.app, this.house.x, this.house.y, this.house.s);
    if (a.has('ui_logo')) {
      const logo = a.get('ui_logo');
      logo.draw(ctx, (VIEW_W - logo.w * LOGO.s) / 2 + logo.anchor[0] * LOGO.s, LOGO.y + logo.anchor[1] * LOGO.s, LOGO.s);
    } else Text.draw(ctx, 'Tidy Simulator', VIEW_W / 2, 60, { size: 30, weight: 900 });
    a.get('ui_settings').drawIcon(ctx, GEAR.x, GEAR.y + (this.pressed === 'gear' ? 1.5 : 0), 25);
    a.get('ui_recipe_box').drawIcon(ctx, BOX.x, BOX.y + (this.pressed === 'box' ? 1.5 : 0), 28);
    this.doors.draw(ctx);
    this.doors.drawOver(ctx, this.bleed);
  }

  private hit(p: Point): 'gear' | 'box' | 'house' | null {
    if (Math.hypot(p.x - GEAR.x, p.y - GEAR.y) < 26) return 'gear';
    if (Math.hypot(p.x - BOX.x, p.y - BOX.y) < 26) return 'box';
    const h = this.house;
    return h.w > 0 && p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h ? 'house' : null;
  }

  pointerDown(p: Point): void {
    this.app.sfx.unlock();
    this.pressed = this.doors.down(p) ? null : this.hit(p);
  }

  pointerMove(p: Point): void {
    this.doors.move(p);
    if (this.pressed && this.hit(p) !== this.pressed) this.pressed = null;
  }

  pointerUp(p: Point): void {
    const was = this.pressed;
    this.pressed = null;
    if (this.doors.up(p) || !was || this.hit(p) !== was) return;
    if (was === 'gear') this.app.openSettings();
    else if (was === 'box') this.app.openBox();
    else this.app.openHouse();
  }
}

/** The art's sky and lawn, out to the screen's edges. */
export function drawSky(ctx: CanvasRenderingContext2D, app: App, bleed?: Insets): void {
  const b = bleed ?? { top: 0, right: 0, bottom: 0, left: 0 };
  const w = VIEW_W + b.left + b.right;
  const h = FRAME_H + b.top + b.bottom;
  const bg = app.assets.get('ui_title_bg');
  const k = Math.max(w / 360, h / 640);
  bg.draw(ctx, -b.left + (w - 360 * k) / 2, -b.top + h - 640 * k, k);
}
