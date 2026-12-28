import { FRAME_H, Insets, Point, VIEW_W } from '../render/Layout';
import { Motion } from '../render/Motion';
import type { App } from './App';
import { BoxSheet } from './BoxSheet';
import { Doors } from './Doors';
import { between, Cottage, CottageView, onCottage, openingOf, SKY_TOP, TITLE_VIEW, TREE_VIEW } from '../render/Cottage';
import { Faces, movementFor } from '../render/Faces';
import { Tree } from '../render/Tree';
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

export type HomeView = 'title' | 'house';

/**
 * Where every session starts: the house on its lawn with the upgrade tree on its roof, one button into a
 * run, and a door to each side of it. The tree is the same picture with the camera further back, and
 * settings and the recipe box are sheets over it, so nothing here is another page.
 */
export class HomeScreen implements Screen {
  readonly tall = true;
  /** Its sky runs on up behind the phone's status bar. */
  readonly barColor = SKY_TOP;
  bleed?: Insets;
  readonly doors: Doors;
  readonly tree: TreeView;
  private readonly cottage = new Cottage([TITLE_VIEW, TREE_VIEW]);
  private readonly foliage: Tree;
  /** The sun's face. */
  readonly faces: Faces;
  sheet: Sheet | null = null;
  private view: HomeView;
  private movedAt = -9;
  private now = 0;
  /** A finger is down. */
  private touched = false;
  private pressed: 'gear' | 'box' | 'house' | 'doors' | 'tree' | 'sheet' | null = null;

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
    this.tree = new TreeView({ app, go, onGo: () => app.enter(this.window), back: () => this.look('title'), grew: (id) => Motion.reduced || this.foliage.pop(id, this.now) });
  }

  /** Moves the camera to the title or back to the whole tree. */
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

  /** How far back the camera is: 0 on the title, 1 on the tree. */
  private get near(): number {
    const t = Motion.reduced ? 1 : Math.min(1, (this.now - this.movedAt) / MOVE_TIME);
    const e = t * t * (3 - 2 * t);
    return this.view === 'house' ? e : 1 - e;
  }

  get busy(): boolean {
    return this.sheet !== null || this.doors.drawer !== null || this.touched;
  }

  /** Where the camera stands now. */
  private get camera(): CottageView {
    return between(TITLE_VIEW, TREE_VIEW, this.near);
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
    this.sheet?.update(now);
    if (this.sheet?.gone) this.sheet = null;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const a = this.app.assets;
    const k = this.near;
    this.cottage.draw(ctx, cottageScene(this.app, this.camera, this.faces, this.now), this.bleed);
    // Runs of short stops (`?flat`) buy from a list, and have no tree to look at.
    if (this.app.angled) this.foliage.draw(ctx, treeScene(this.app.meta), this.camera, k, this.now, this.bleed);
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
    if (k > 0) this.tree.draw(ctx, k);
    if (k === 0) this.app.notice.draw(ctx, NEWS.x, NEWS.y, { tail: NEWS.tail });
    else if (k === 1) this.app.notice.draw(ctx, NEWS_IN.x, NEWS_IN.y);
    a.get('ui_settings').drawIcon(ctx, GEAR.x, GEAR.y + (this.pressed === 'gear' ? 1.5 : 0), 25);
    const box = this.app.angled ? k : 1;
    if (box > 0) a.get('ui_recipe_box').drawIcon(ctx, BOX.x, BOX.y + (this.pressed === 'box' ? 1.5 : 0), 29, box);
    this.doors.drawOver(ctx, this.bleed);
    this.sheet?.draw(ctx, this.bleed);
  }

  private hit(p: Point): 'gear' | 'box' | 'house' | null {
    if (Math.hypot(p.x - GEAR.x, p.y - GEAR.y) < REACH) return 'gear';
    // Runs of short stops keep the old house pages, so the recipe box stays on the title there.
    if ((this.view === 'house' || !this.app.angled) && Math.hypot(p.x - BOX.x, p.y - BOX.y) < REACH) return 'box';
    if (this.view === 'house') return null;
    const up = p.x > CANOPY.x && p.x < CANOPY.x + CANOPY.w && p.y > CANOPY.top && p.y < CANOPY.bottom;
    return up || onCottage(p, TITLE_VIEW) ? 'house' : null;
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
    this.pressed = this.hit(p) ?? 'tree';
    if (this.pressed === 'tree') this.tree.down(p);
  }

  pointerMove(p: Point): void {
    // A press the phone takes away is reported far off the screen.
    if (p.x < -1000) this.touched = false;
    this.faces.watch(p);
    if (this.pressed === 'sheet') return this.sheet?.pointerMove(p);
    if (this.pressed === 'doors') return this.doors.move(p);
    if (this.pressed === 'tree') return this.tree.move(p);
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
    if (!was || this.hit(p) !== was) return;
    if (was === 'gear') this.openSettings();
    else if (was === 'box') this.openBox();
    else this.app.openPlan();
  }
}
