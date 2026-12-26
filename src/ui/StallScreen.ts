import { Insets, Point, VIEW_W } from '../render/Layout';
import { wallOf } from '../render/Paint';
import type { Run } from '../run/Run';
import type { App } from './App';
import { Screen } from './Screen';
import { RunMode } from './PlayMode';
import { RoomControls } from './RoomControls';
import { Stall, STALL_BAR, STALL_TOP } from './Stall';

/** The stall between two rooms, set up on the lawn: there's no room in progress to roll it up over. */
export class StallScreen implements Screen {
  readonly tall = true;
  bleed?: Insets;
  /** The wall it fills its top with runs on up behind the phone's status bar. */
  readonly barColor = wallOf(undefined);
  readonly stall: Stall;
  readonly controls: RoomControls;

  constructor(
    private readonly app: App,
    run: Run,
  ) {
    this.stall = new Stall({
      run,
      assets: app.assets,
      sfx: app.sfx,
      save: () => app.saveRun(),
      go: run.state.midway ? 'Keep tidying' : 'Next room',
      leave: () => {
        run.leaveShop();
        app.saveRun();
        // With one way on there's nothing to pick on the route.
        if (run.state.status === 'map' && run.choicesAt().length <= 1) app.playStop();
        else app.openRun();
      },
    });
    const mode = new RunMode(app, run);
    this.controls = new RoomControls(app.assets, {
      tools: () => [],
      useTool: () => {},
      newRun: (from) => app.newRun(from),
      canGoBack: () => false,
      goBack: () => {},
      home: () => app.home(),
      sound: () => app.sfx.enabled,
      toggleSound: () => (app.sfx.enabled = app.meta.toggleSound()),
      gear: () => mode.gear(),
    });
    this.controls.barY = STALL_BAR;
  }

  update(now: number): void {
    this.controls.update(now);
    if (!this.controls.paused) this.stall.update(now);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const b = this.bleed ?? { top: 0, right: 0, bottom: 0, left: 0 };
    ctx.fillStyle = wallOf(undefined);
    ctx.fillRect(-b.left - 2, -b.top - 2, VIEW_W + b.left + b.right + 4, 700 + b.top + b.bottom);
    // The lawn shows above the awning, so the stall stands on it.
    const bg = this.app.assets.get('ui_title_bg');
    const k = (VIEW_W + b.left + b.right) / VIEW_W;
    bg.draw(ctx, -b.left, STALL_TOP + 40 - bg.h * k, k);
    this.stall.bare = this.controls.paused;
    this.stall.draw(ctx, this.bleed);
    this.controls.draw(ctx, true);
    this.controls.drawPaused(ctx, this.bleed);
  }

  pointerDown(p: Point): void {
    this.app.sfx.unlock();
    if (!this.controls.down(p)) this.stall.down(p);
  }

  pointerMove(p: Point): void {
    this.controls.move(p);
    this.stall.move(p);
  }

  pointerUp(p: Point): void {
    if (!this.controls.up(p)) this.stall.up(p);
  }
}
