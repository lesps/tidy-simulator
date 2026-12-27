import { Cottage, SKY_TOP, STALL_VIEW } from '../render/Cottage';
import { Faces, movementFor } from '../render/Faces';
import { Insets, Point } from '../render/Layout';
import { Motion } from '../render/Motion';
import type { Run } from '../run/Run';
import type { App } from './App';
import { cottageScene } from './HouseView';
import { Screen } from './Screen';
import { RunMode } from './PlayMode';
import { RoomControls } from './RoomControls';
import { Stall, STALL_BAR } from './Stall';

/** The stall between two rooms, set up on the lawn: there's no room in progress to roll it up over. */
export class StallScreen implements Screen {
  readonly tall = true;
  bleed?: Insets;
  /** Its sky runs on up behind the phone's status bar. */
  readonly barColor = SKY_TOP;
  readonly stall: Stall;
  readonly controls: RoomControls;
  private readonly cottage = new Cottage([STALL_VIEW]);
  private readonly faces: Faces;
  private now = 0;

  constructor(
    private readonly app: App,
    run: Run,
  ) {
    this.faces = new Faces(movementFor(app.meta.data.movement, Motion.reduced));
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
      notice: () => app.notice,
      update: () => app.updateNow(),
    });
    this.controls.barY = STALL_BAR;
  }

  update(now: number): void {
    this.now = now;
    this.faces.tick(now);
    this.controls.update(now);
    if (!this.controls.paused) this.stall.update(now);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    // The cottage stands a little way behind it.
    this.cottage.draw(ctx, cottageScene(this.app, STALL_VIEW, this.faces, this.now), this.bleed);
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
