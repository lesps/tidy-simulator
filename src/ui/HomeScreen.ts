import { FRAME_H, Insets, Point, VIEW_W } from '../render/Layout';
import { Motion } from '../render/Motion';
import type { App } from './App';
import { BoxSheet } from './BoxSheet';
import { Doors } from './Doors';
import { between, Cottage, CottageView, onCottage, openingOf, SKY_TOP, TITLE_VIEW, TREE_VIEW } from '../render/Cottage';
import { Faces, movementFor } from '../render/Faces';
import { gardenView } from '../render/Garden';
import { Tree } from '../render/Tree';
import { GardenView } from './GardenView';
import { cottageScene } from './HouseView';
import { Screen } from './Screen';
import { SettingsSheet } from './SettingsSheet';
import type { Sheet } from './Sheet';
import { Text } from './Text';
import { treeScene, TreeView } from './TreeView';

const LOGO = { y: 12, s: 0.7 };
/** The new version's notice: over the letterbox on the title, between the signs at the top of the tree. */
const NEWS = { x: 177, y: 510, tail: 250 };
const NEWS_IN = { x: 94, y: 20 };
const GEAR = { x: VIEW_W - 30, y: 20 };
const BOX = { x: VIEW_W - 78, y: 20 };
/** How far from the middle of a sign a tap still counts: 44 points across on the smallest phone. */
const REACH = 24;
/** How long the camera takes between the title and the tree. */
const MOVE_TIME = 0.4;
/** Where a tap on the title counts as one on the tree over the roof. */
const CANOPY = { x: 24, w: 290, top: 48, bottom: 216 };

export type HomeView = 'title' | 'house' | 'garden';
/** How long the last thing bought on the tree is looked at before the camera goes down to the garden it opened. */
const DOWN_AFTER = 1.1;
/** From here down a tap on the title is on the lawn. */
const LAWN_Y = 526;

/**
 * Where every session starts: the house on its lawn with the upgrade tree on its roof, one button into a
 * run, and a door to each side of it. The tree is the same picture with the camera further back, the
 * garden is down the path once the tree is done, and
 * settings and the recipe box are sheets over it, so nothing here is another page.
 */
export class HomeScreen implements Screen {
  readonly tall = true;
  /** Its sky runs on up behind the phone's status bar. */
  readonly barColor = SKY_TOP;
  bleed?: Insets;
  readonly doors: Doors;
  readonly tree: TreeView;
  readonly garden: GardenView;
  private readonly cottage = new Cottage([TITLE_VIEW, TREE_VIEW]);
  private readonly foliage: Tree;
  /** The sun's face. */
  readonly faces: Faces;
  sheet: Sheet | null = null;
  private view: HomeView;
  /** Where the camera came from, and when it goes down to a garden that just opened. */
  private from: HomeView = 'title';
  private down: number | null = null;
  private movedAt = -9;
  private now = 0;
  /** A finger is down. */
  private touched = false;
  private pressed: 'gear' | 'box' | 'house' | 'lawn' | 'doors' | 'tree' | 'garden' | 'sheet' | null = null;

  constructor(
    private readonly app: App,
    view: HomeView = 'title',
  ) {
    this.view = view;
    this.foliage = new Tree(app.assets);
    this.faces = new Faces(movementFor(app.meta.data.movement, Motion.reduced));
    const run = app.run;
    // A run nothing was put away in is no run to carry on: it opens as if it were new.
    const waiting = !!run && !run.fresh;
    const go = waiting ? 'Carry on' : 'Play';
    this.doors = new Doors(app, {
      go,
      onGo: () => app.enter(this.window),
      ...(waiting ? { extras: [{ label: 'New run', run: () => app.enter(this.window, true) }] } : {}),
    });
    const ways = { app, go, onGo: () => app.enter(this.window), back: () => this.look('title') };
    let open = app.meta.gardenOpen;
    this.tree = new TreeView({
      ...ways,
      grew: (id) => {
        if (!Motion.reduced) this.foliage.pop(id, this.now);
        if (!open && app.meta.gardenOpen) this.down = this.now + DOWN_AFTER;
        open = app.meta.gardenOpen;
      },
    });
    this.garden = new GardenView(ways);
    if (view === 'garden') this.garden.enter();
  }

  /** Moves the camera to the title, back to the whole tree or down to the garden. */
  look(view: HomeView): void {
    this.app.resume.save({ screen: view === 'title' ? 'home' : view });
    this.down = null;
    if (view === this.view) return;
    if (view === 'garden') this.garden.enter();
    this.from = this.view;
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

  /** How far the camera has come from the last view to this one, 0 to 1. */
  private get come(): number {
    const t = Motion.reduced ? 1 : Math.min(1, (this.now - this.movedAt) / MOVE_TIME);
    return t * t * (3 - 2 * t);
  }

  /** How near the camera is to a view: 1 when it's there. */
  private near(view: HomeView): number {
    return this.view === view ? this.come : this.from === view ? 1 - this.come : 0;
  }

  get busy(): boolean {
    return this.sheet !== null || this.doors.drawer !== null || this.touched;
  }

  /** Where the camera stands now. */
  private get camera(): CottageView {
    const at = (v: HomeView) => (v === 'garden' ? gardenView(this.garden.up) : v === 'house' ? TREE_VIEW : TITLE_VIEW);
    return between(at(this.from), at(this.view), this.come);
  }

  /** The middle of the Kitchen's window: the way into a run. */
  private get window(): Point {
    const b = openingOf('kitchen', this.camera);
    return b ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : { x: VIEW_W / 2, y: FRAME_H / 2 };
  }

  update(now: number): void {
    this.now = now;
    this.faces.level = movementFor(this.app.meta.data.movement, Motion.reduced);
    this.faces.tick(now);
    this.doors.update(now);
    this.tree.update(now);
    this.garden.update(now);
    if (this.down !== null && now > this.down && !this.busy) this.look('garden');
    this.sheet?.update(now);
    if (this.sheet?.gone) this.sheet = null;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const a = this.app.assets;
    const k = this.near('house');
    const g = this.near('garden');
    const away = 1 - this.near('title');
    this.cottage.draw(ctx, cottageScene(this.app, this.camera, this.faces, this.now), this.bleed);
    // Runs of short stops (`?flat`) buy from a list, and have no tree to look at. From the garden more of it shows.
    const b = this.bleed ?? { top: 0, right: 0, bottom: 0, left: 0 };
    if (this.app.angled) this.foliage.draw(ctx, treeScene(this.app.meta), this.camera, k, this.now, this.app.meta.gardenOpen ? { ...b, top: 500, left: b.left + 260, right: b.right + 260 } : b);
    if (g > 0) this.garden.drawLawn(ctx, this.camera, g, this.bleed);
    if (away < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - away;
      ctx.translate(0, -away * 70);
      if (a.has('ui_logo')) {
        const logo = a.get('ui_logo');
        logo.draw(ctx, (VIEW_W - logo.w * LOGO.s) / 2 + logo.anchor[0] * LOGO.s, LOGO.y + logo.anchor[1] * LOGO.s, LOGO.s);
      } else Text.draw(ctx, 'Tidy Simulator', VIEW_W / 2, 60, { size: 30, weight: 900 });
      ctx.restore();
      ctx.save();
      ctx.translate(0, away * 200);
      this.doors.draw(ctx);
      ctx.restore();
    }
    if (k > 0) this.tree.draw(ctx, k);
    if (g > 0) this.garden.draw(ctx, g, this.bleed);
    if (away === 0) this.app.notice.draw(ctx, NEWS.x, NEWS.y, { tail: NEWS.tail });
    else if (k === 1 || g === 1) this.app.notice.draw(ctx, NEWS_IN.x, NEWS_IN.y);
    // The garden has its own number there.
    if (g < 1) a.get('ui_settings').drawIcon(ctx, GEAR.x, GEAR.y + (this.pressed === 'gear' ? 1.5 : 0), 25, 1 - g);
    const box = this.app.angled ? k : 1;
    if (box > 0) a.get('ui_recipe_box').drawIcon(ctx, BOX.x, BOX.y + (this.pressed === 'box' ? 1.5 : 0), 29, box);
    this.doors.drawOver(ctx, this.bleed);
    this.sheet?.draw(ctx, this.bleed);
  }

  private hit(p: Point): 'gear' | 'box' | 'house' | 'lawn' | null {
    if (this.view === 'garden') return null;
    if (Math.hypot(p.x - GEAR.x, p.y - GEAR.y) < REACH) return 'gear';
    // Runs of short stops keep the old house pages, so the recipe box stays on the title there.
    if ((this.view === 'house' || !this.app.angled) && Math.hypot(p.x - BOX.x, p.y - BOX.y) < REACH) return 'box';
    if (this.view === 'house') return null;
    const up = p.x > CANOPY.x && p.x < CANOPY.x + CANOPY.w && p.y > CANOPY.top && p.y < CANOPY.bottom;
    if (up || onCottage(p, TITLE_VIEW)) return 'house';
    return this.app.angled && this.app.meta.gardenOpen && p.y > LAWN_Y ? 'lawn' : null;
  }

  pointerDown(p: Point): void {
    this.touched = true;
    this.app.sfx.unlock();
    this.faces.watch(p);
    if (this.sheet) {
      this.pressed = 'sheet';
      return this.sheet.pointerDown(p);
    }
    if (this.doors.drawer || this.view === 'title') {
      if (this.doors.down(p)) return void (this.pressed = 'doors');
      this.pressed = this.hit(p);
      return;
    }
    this.pressed = this.hit(p) ?? (this.view === 'garden' ? 'garden' : 'tree');
    if (this.pressed === 'garden') this.garden.down(p);
    if (this.pressed === 'tree') this.tree.down(p);
  }

  pointerMove(p: Point): void {
    // A press the phone takes away is reported far off the screen.
    if (p.x < -1000) this.touched = false;
    this.faces.watch(p);
    if (this.pressed === 'sheet') return this.sheet?.pointerMove(p);
    if (this.pressed === 'doors') return this.doors.move(p);
    if (this.pressed === 'tree') return this.tree.move(p);
    if (this.pressed === 'garden') return this.garden.move(p);
    if (this.pressed && this.hit(p) !== this.pressed) this.pressed = null;
  }

  pointerUp(p: Point): void {
    this.touched = false;
    this.faces.watch(null);
    const was = this.pressed;
    this.pressed = null;
    if (was === 'sheet') return this.sheet?.pointerUp(p);
    if (was === 'doors') return void this.doors.up(p);
    if (was === 'tree') return this.tree.up(p);
    if (was === 'garden') return this.garden.lift(p);
    if (!was || this.hit(p) !== was) return;
    if (was === 'gear') this.openSettings();
    else if (was === 'box') this.openBox();
    else if (was === 'lawn') this.app.openGarden();
    // The house is the way to its tree, whatever keepsakes are for now.
    else if (this.app.angled) this.app.openHouse();
    else this.app.openPlan();
  }
}
