import { ItemCatalog } from '../core/ItemCatalog';
import { Level, ROOM_W } from '../core/Level';
import { ROOM_INTENT } from '../data/intent';
import { CATALOG } from '../data/catalog';
import { KITCHEN_ANGLED, KITCHEN_SET, PLAN_SIZES } from '../data/kitchenAngled';
import { type AngledArea } from '../gen/AngledStop';
import { buildBigStop, type BigStopShape } from '../gen/BigStop';
import type { DifficultyProfile } from '../gen/DifficultyCurve';
import type { SceneStop } from '../gen/SceneStop';

/** The area played as the big angled room. */
const BIG_AREA = 'kitchen:counter';
/** The Kitchen counter is the big angled room; `?flat` in the address plays it the old way. */
const angledOn = () => !(typeof location !== 'undefined' && new URLSearchParams(location.search).has('flat'));
import { RUN_ROOMS } from '../data/rooms';
import { DifficultyCurve } from '../gen/DifficultyCurve';
import { GENERATOR_VERSION, LevelGenerator, TOP_SCALE, type LevelSpec } from '../gen/LevelGenerator';
import { Rng } from '../gen/Rng';
import { forView, pileSurfaces, roomPieces, sceneFurniture, SCENE_ITEM, spriteId, StyleId, View, WIDE_ITEM, WIDE_SCENES } from '../data/furniture';
import { applyRule } from '../gen/RoomRules';
import { oldStars } from '../meta/Legacy';
import { Meta } from '../meta/Meta';
import { PlaySession } from '../meta/PlaySession';
import { Resume, ResumePoint } from '../meta/Resume';
import { Updates, updates } from './Updates';
import { Area, Room } from '../meta/Room';
import { readJson, Store } from '../meta/Store';
import { AssetLoader } from '../render/AssetLoader';
import { bleedOf, fitView, FRAME_H, frameOffset, Insets, Point, VIEW_H, VIEW_W } from '../render/Layout';
import { Motion } from '../render/Motion';
import { Sfx } from '../render/Sfx';
import { Run } from '../run/Run';
import { CollectionScreen } from './CollectionScreen';
import { GameScreen } from './GameScreen';
import { HomeScreen } from './HomeScreen';
import { HousePlanScreen } from './HousePlanScreen';
import { FurnishScreen } from './FurnishScreen';
import { HouseScreen } from './HouseScreen';
import { DemoMode, RunMode } from './PlayMode';
import { RunEndScreen, RunScreen } from './RunScreen';
import { RunSetupScreen } from './RunSetupScreen';
import { Screen } from './Screen';
import { SettingsScreen } from './SettingsScreen';
import { Text } from './Text';

const RUN_KEY = 'run';

/**
 * Owns the canvas, the frame loop and input, and switches between screens. Every screen that
 * holds state saves it as it changes, so the app can be closed at any moment and reopened in
 * the same place.
 */
export class App {
  private readonly ctx: CanvasRenderingContext2D;
  private screen: Screen | null = null;
  private loading: string | null = null;
  private scale = 1;
  private offset = { x: 0, y: 0 };
  private bleed: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  readonly meta: Meta;
  readonly resume: Resume;
  readonly sfx = new Sfx();
  run: Run | null = null;
  private readonly areas = new Map<string, Area>();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    readonly assets: AssetLoader,
    readonly catalog: ItemCatalog,
    readonly store: Store,
  ) {
    this.ctx = canvas.getContext('2d')!;
    for (const r of RUN_ROOMS) for (const a of r.areas) this.areas.set(a.id, a);
    this.meta = new Meta(store, (id) => this.roomReady(id), (room, style) => roomPieces(room, (area) => this.widthOf(area) > ROOM_W).every((p) => this.assets.has(spriteId(p, style as StyleId))));
    // Stars from the fixed levels earlier versions had become keepsakes.
    this.meta.absorbStars(oldStars(readJson(store, 'progress')));
    this.sfx.enabled = this.meta.data.sound;
    this.resume = new Resume(store);
    const saved = readJson(store, RUN_KEY);
    this.run = Run.fromState(saved, new Set(this.areas.keys()));
    // A run saved in a format this version can't read or bring up to date is gone for good: clear it.
    if (saved !== null && !this.run) store.remove(RUN_KEY);
  }

  /** A room joins runs only once all of its art is in. */
  roomReady(id: string): boolean {
    const room = RUN_ROOMS.find((r) => r.id === id);
    return !!room && room.art.every((a) => this.assets.has(a));
  }

  area(id: string): Area | undefined {
    return this.areas.get(id);
  }

  roomOf(areaId: string): Room | undefined {
    const a = this.areas.get(areaId);
    return a && RUN_ROOMS.find((r) => r.id === a.roomId);
  }

  start(): void {
    this.resize();
    addEventListener('resize', () => this.resize());
    const c = this.canvas;
    const active = () => (this.loading ? null : this.screen);
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      this.sfx.unlock();
      active()?.pointerDown(this.toView(e));
    });
    c.addEventListener('pointermove', (e) => active()?.pointerMove(this.toView(e)));
    c.addEventListener('pointerup', (e) => active()?.pointerUp(this.toView(e)));
    // Treat a cancelled press as one that slid away, so it never counts as a tap.
    c.addEventListener('pointercancel', () => active()?.pointerMove({ x: -1e4, y: -1e4 }));
    // Phones close apps without warning; save on the way out as well as after every move.
    const flush = () => this.screen?.persist?.();
    addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.putAway();
    });
    this.watchUpdates(updates);
    if (!this.openFromAddress()) this.pickUp(this.resume.load());
    const frame = (ms: number) => {
      requestAnimationFrame(frame);
      this.render(ms / 1000);
    };
    requestAnimationFrame(frame);
  }

  /** `?demo` plays a throwaway Kitchen level by itself; `?demo=study` shows that room's twist. Nothing is saved. */
  private openFromAddress(): boolean {
    const q = new URLSearchParams(location.search);
    if (!q.has('demo')) return false;
    const room = RUN_ROOMS.find((r) => r.id === q.get('demo')) ?? RUN_ROOMS[0]!;
    this.after('Making a mess…', () => {
      const seed = `demo:${Date.now()}`;
      const area = room.areas[0]!.id;
      const view = this.viewOf(area);
      const width = this.widthOf(area);
      const made = new LevelGenerator(CATALOG, room.pool, { playouts: 40, ...this.placing(area, 'a') }).generate(seed, forView(new DifficultyCurve().profileAt(0.3), view, width, this.wideItem(area)));
      const ruled = applyRule(room.rule, made, CATALOG, room.kinds, Rng.fromString(seed));
      const spec = { ...ruled.spec, furniture: sceneFurniture(area, 'a', view, width), width };
      const game = new GameScreen(this, new DemoMode(this, room), new PlaySession(Level.fromSpec(spec)));
      game.autoplay = true;
      return game;
    });
    return true;
  }

  /** Opens wherever the game was left. Anything unreadable lands on the home screen. */
  private pickUp(p: ResumePoint): void {
    try {
      switch (p.screen) {
        case 'run':
          if (this.run) return this.openRun();
          break;
        case 'setup':
          return this.openSetup();
        case 'plan':
          return this.openPlan();
        case 'house':
          return this.openHouse();
        case 'box':
          return this.openBox();
        case 'settings':
          return this.openSettings();
      }
    } catch (e) {
      console.warn('Could not pick up where the game was left', e);
    }
    this.home();
  }

  private show(screen: Screen): void {
    this.screen = screen;
    this.loading = null;
    this.shownAt = null;
    this.calmMoment();
  }

  private updates: Updates | null = null;

  /** Reloads into a new version of the game at the first calm moment. */
  watchUpdates(u: Updates): void {
    this.updates = u;
    u.listen(() => this.calmMoment());
  }

  /** The app went into the background: save everything, and take a waiting update now. */
  putAway(): void {
    this.screen?.persist?.();
    this.updates?.applyNow();
  }

  /** A waiting update loads unless a stop is on screen; then it waits for the stop to end or the app to be put away. */
  private calmMoment(): void {
    if (!this.updates?.waiting || this.screen instanceof GameScreen) return;
    this.screen?.persist?.();
    this.updates.applyNow();
  }

  /** When the current screen first drew: screens fade in over a moment. */
  private shownAt: number | null = null;

  /** Shows a loading line, then builds the next screen; generating a level can take a moment. */
  private after(text: string, build: () => Screen): void {
    this.loading = text;
    setTimeout(() => {
      try {
        this.show(build());
      } catch (e) {
        console.error(e);
        this.loading = null;
        this.home();
      }
    }, 30);
  }

  home(): void {
    this.resume.save({ screen: 'home' });
    this.show(new HomeScreen(this));
  }

  /** Her very first run is a gentle one. */
  get firstRun(): boolean {
    return this.meta.data.records.runs === 0 && !this.run;
  }

  /** Whether runs are played at the angled camera (the big Kitchen alone); `?flat` plays the old way. */
  get angled(): boolean {
    return angledOn();
  }

  backgroundsFor(room: Room): string[] {
    const ids = room.areas.map((a) => a.background).filter((id) => this.assets.has(id));
    return ids.length ? ids : [`bg_${room.id}`];
  }

  // ---- runs ----

  saveRun(): void {
    if (this.run) this.store.save(RUN_KEY, JSON.stringify(this.run.toState()));
    else this.store.remove(RUN_KEY);
  }

  openSetup(): void {
    this.resume.save({ screen: 'setup' });
    this.show(new RunSetupScreen(this));
  }

  /**
   * Starts a run with the house rules set aside for it and goes straight in. At the angled camera a run
   * is the big Kitchen alone (the other rooms wait to be redrawn at the angle), its three plans taken
   * in turn from run to run.
   */
  startRun(): void {
    const meta = this.meta;
    const seed = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
    const gentle = this.firstRun;
    const angled = angledOn();
    const areas = angled
      ? (RUN_ROOMS.find((r) => r.id === 'kitchen')?.areas ?? [])
      : meta.rooms.flatMap((id) => RUN_ROOMS.find((r) => r.id === id)?.areas ?? []);
    const keys = Object.keys(KITCHEN_SET.plans).sort();
    const first = meta.data.records.runs % keys.length;
    const plans = keys.map((_, i) => keys[(first + i) % keys.length]!);
    this.run = Run.start({
      seed,
      trinkets: meta.data.equipped,
      perk: meta.data.perk,
      areas,
      pool: meta.tools,
      gentle,
      spring: gentle ? 0 : meta.data.springOn,
      ...(angled ? { big: BIG_AREA, only: true, plans } : {}),
    });
    this.saveRun();
    this.openRun();
  }

  /**
   * Ends the run in progress as not won, from inside the room, and settles it (records kept, finds and
   * keepsakes stay) without showing how it went: the room's own card offers a fresh run at once.
   */
  endRun(): void {
    if (!this.run) return;
    this.run.giveUp();
    this.settleRun();
  }

  /** Settles a finished run once: records and a keepsake for finishing, then it's gone. */
  private settleRun(): { run: Run; bonus: number } | null {
    const run = this.run;
    if (!run || !run.isOver) return null;
    const bonus = this.meta.recordRun(run.state.status === 'won', run.heat, run.totals.coins);
    this.run = null;
    this.saveRun();
    this.resume.save({ screen: 'home' });
    return { run, bonus };
  }

  /** Ends the run in progress as not won and shows how it went. */
  giveUpRun(): void {
    if (!this.run) return;
    this.run.giveUp();
    this.saveRun();
    this.openRun();
  }

  /** The run's map, shop or ending, or straight back into the level in progress. */
  openRun(): void {
    const run = this.run;
    if (!run) return this.home();
    const s = run.state;
    if (s.status === 'won' || s.status === 'lost') {
      const done = this.settleRun()!;
      this.show(new RunEndScreen(this, done.run, done.bonus));
      return;
    }
    this.resume.save({ screen: 'run' });
    if (s.status === 'playing' && s.level) {
      // A stop laid out by an older version starts again with today's layout, so a change to how
      // rooms look shows up without giving up the run. Only this stop's moves are lost.
      if (s.layout !== GENERATOR_VERSION) {
        run.restartStop();
        this.saveRun();
        return this.playStop();
      }
      this.show(new GameScreen(this, new RunMode(this, run), PlaySession.fromState(s.level)));
      return;
    }
    // A run that is only the big room has no route to look at: straight in.
    if (s.status === 'map' && run.onlyBig) return this.playStop();
    this.show(new RunScreen(this, run));
  }

  /** How clutter comes to rest in an area: on its furniture's surfaces as the art draws them, each item at its own height. */
  /** Whether an area is drawn from above: once its backdrop is the overhead art. */
  viewOf(areaId: string): View {
    const bg = this.area(areaId)?.background;
    return bg && this.assets.info(bg)?.view === 'top' ? 'top' : 'side';
  }

  /**
   * How wide an area's room is: wider than the screen once its overhead backdrop is drawn that wide
   * and the area has a wide layout, otherwise one screen.
   */
  widthOf(areaId: string): number {
    const wide = WIDE_SCENES[areaId];
    const bg = this.area(areaId)?.background;
    const w = bg ? (this.assets.info(bg)?.w ?? 0) : 0;
    return wide && this.viewOf(areaId) === 'top' && w >= wide.width ? wide.width : ROOM_W;
  }

  /** How much bigger items are drawn in a wide room: less in one built from scenes, so its furniture fills up. */
  /** The angled camera's area for an area id: the Kitchen counter, unless `?flat` is in the address. Stops already made keep the camera they were made with. */
  private angledOf(areaId: string): AngledArea | null {
    if (!angledOn() || areaId !== BIG_AREA) return null;
    return KITCHEN_ANGLED;
  }

  private wideItem(areaId: string): number {
    return ROOM_INTENT[areaId.split(':')[0]!] ? SCENE_ITEM : WIDE_ITEM;
  }

  private placing(areaId: string, style: StyleId) {
    const view = this.viewOf(areaId);
    const width = this.widthOf(areaId);
    return {
      ...(view === 'top' ? { itemScale: TOP_SCALE * (width > ROOM_W ? this.wideItem(areaId) : 1), area: width / ROOM_W, intent: ROOM_INTENT[areaId.split(':')[0]!] } : {}),
      surfaces: pileSurfaces(areaId, (sprite) => this.assets.info(sprite)?.spots, style, (sprite) => this.assets.info(sprite)?.tops, view, width),
      halfHeight: (kind: string, r: number) => {
        const info = this.assets.info(kind);
        if (!info?.bbox || !info.footprintRadius) return r * 0.75;
        return (r * (info.bbox[3] - info.bbox[1])) / 2 / info.footprintRadius;
      },
      aspect: (kind: string) => {
        const b = this.assets.info(kind)?.bbox;
        return b ? (b[3] - b[1] + 1) / (b[2] - b[0] + 1) : 1;
      },
    };
  }

  /**
   * The big room's stop, built in a worker where the browser has them so the screen keeps moving
   * while it's made (a few seconds on a phone); here and now otherwise.
   */
  private bigStop(seed: string, profile: DifficultyProfile, shape: BigStopShape = {}): Promise<SceneStop> {
    const artOf = (k: string) => this.assets.info(k) ?? {};
    if (typeof Worker === 'undefined') return Promise.resolve(buildBigStop(seed, profile, artOf, shape));
    return new Promise((resolve) => {
      let worker: Worker;
      try {
        worker = new Worker(new URL('../gen/bigStopWorker.ts', import.meta.url), { type: 'module' });
      } catch {
        return resolve(buildBigStop(seed, profile, artOf, shape));
      }
      const kinds = [...CATALOG.all().map((k) => k.id), ...Object.keys(PLAN_SIZES)];
      const done = (stop: SceneStop | null) => {
        worker.terminate();
        resolve(stop ?? buildBigStop(seed, profile, artOf, shape));
      };
      worker.onmessage = (e: MessageEvent<{ stop?: SceneStop }>) => done(e.data.stop ?? null);
      worker.onerror = () => done(null);
      worker.postMessage({ seed, profile, art: this.assets.itemInfos(kinds), shape });
    });
  }

  /** Makes the level for the run's current stop and starts it. */
  playStop(): void {
    const run = this.run;
    if (!run || run.state.status !== 'map') return;
    if (this.angledOf(run.area)) {
      // The big room takes a few seconds: the loading screen keeps moving while a worker builds it.
      const seed = run.seedFor();
      this.loading = 'Getting the room ready…';
      this.bigStop(seed, run.profileFor(), { plan: run.planFor(), small: run.state.small })
        .then((made) => {
          if (this.run !== run || run.state.status !== 'map') return;
          this.show(this.startStop(run, made, true));
        })
        .catch((e) => {
          console.error(e);
          this.loading = null;
          this.home();
        });
      return;
    }
    this.after('Making a mess…', () => {
      const room = this.roomOf(run.area) ?? RUN_ROOMS[0]!;
      const seed = run.seedFor();
      const style = this.meta.styleFor(room.id);
      const view = this.viewOf(run.area);
      const width = this.widthOf(run.area);
      const made = new LevelGenerator(CATALOG, room.pool, { playouts: 60, ...this.placing(run.area, style) }).generate(seed, forView(run.profileFor(), view, width, this.wideItem(run.area)));
      const ruled = applyRule(room.rule, made, CATALOG, room.kinds, Rng.fromString(`${seed}:${room.rule}`));
      return this.startStop(run, { ...ruled, spec: { ...ruled.spec, furniture: sceneFurniture(run.area, style, view, width), width } }, false);
    });
  }

  /** Starts a made stop: tools applied, saved, and on screen. */
  private startStop(run: Run, made: { spec: LevelSpec }, ruleIt: boolean): GameScreen {
    const room = this.roomOf(run.area) ?? RUN_ROOMS[0]!;
    const spec = ruleIt ? applyRule(room.rule, made as never, CATALOG, room.kinds, Rng.fromString(`${run.seedFor()}:${room.rule}`)).spec : made.spec;
    const session = new PlaySession(Level.fromSpec(run.withTools(spec)), run.held('undo'));
    run.beginStop(session.toState(), GENERATOR_VERSION);
    this.saveRun();
    this.resume.save({ screen: 'run' });
    return new GameScreen(this, new RunMode(this, run), session);
  }

  // ---- other screens ----

  openPlan(): void {
    this.resume.save({ screen: 'plan' });
    this.show(new HousePlanScreen(this));
  }

  openHouse(): void {
    this.resume.save({ screen: 'house' });
    this.show(new HouseScreen(this));
  }

  openFurnish(room: Room): void {
    this.resume.save({ screen: 'house' });
    this.show(new FurnishScreen(this, room));
  }

  openBox(): void {
    this.resume.save({ screen: 'box' });
    this.show(new CollectionScreen(this));
  }

  openSettings(): void {
    this.resume.save({ screen: 'settings' });
    this.show(new SettingsScreen(this));
  }

  private resize(): void {
    const dpr = devicePixelRatio || 1;
    const w = innerWidth;
    const h = innerHeight;
    const v = fitView(w, h, this.safeArea(), FRAME_H);
    this.scale = v.scale;
    this.offset = { x: v.x, y: v.y };
    this.bleed = bleedOf(v, w, h);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
  }

  private insetProbe: HTMLElement | null = null;

  /** The phone's safe-area insets (notch, status bar, home bar), read from CSS env(). */
  private safeArea(): Insets {
    const none = { top: 0, right: 0, bottom: 0, left: 0 };
    if (typeof getComputedStyle !== 'function') return none;
    if (!this.insetProbe) {
      const d = document.createElement('div');
      d.style.cssText =
        'position:fixed;inset:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
      document.body.append(d);
      this.insetProbe = d;
    }
    const cs = getComputedStyle(this.insetProbe);
    const px = (v: string) => parseFloat(v) || 0;
    return { top: px(cs.paddingTop), right: px(cs.paddingRight), bottom: px(cs.paddingBottom), left: px(cs.paddingLeft) };
  }

  private toView(e: PointerEvent): Point {
    const r = this.canvas.getBoundingClientRect();
    const down = frameOffset(!!this.screen?.tall);
    return { x: (e.clientX - r.left - this.offset.x) / this.scale, y: (e.clientY - r.top - this.offset.y) / this.scale - down };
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
    // A play screen draws its room out to the screen's edges; a menu stays inside its 640 in the frame's middle.
    const tall = !!this.screen?.tall;
    const b = this.bleed;
    const h = tall ? FRAME_H : VIEW_H;
    ctx.translate(0, frameOffset(tall));
    if (this.screen) this.screen.bleed = tall ? b : undefined;
    ctx.beginPath();
    if (tall) ctx.rect(-b.left, -b.top, VIEW_W + b.left + b.right, FRAME_H + b.top + b.bottom);
    else ctx.rect(0, 0, VIEW_W, VIEW_H);
    ctx.clip();
    this.screen?.update(now);
    this.screen?.draw(ctx);
    this.shownAt ??= now;
    const fade = Motion.reduced ? 1 : Math.min(1, (now - this.shownAt) / 0.18);
    if (fade < 1) {
      ctx.fillStyle = `rgba(239, 226, 194, ${1 - fade})`;
      ctx.fillRect(-b.left, -b.top - 60, VIEW_W + b.left + b.right, h + b.top + b.bottom + 120);
    }
    if (this.loading) {
      ctx.fillStyle = 'rgba(42, 29, 44, 0.6)';
      ctx.fillRect(-b.left, -b.top - 60, VIEW_W + b.left + b.right, h + b.top + b.bottom + 120);
      Text.draw(ctx, this.loading, VIEW_W / 2, h / 2, { size: 20, color: '#fffdf7' });
      // Three dots that keep bobbing while a level is made, so a long wait never looks frozen.
      ctx.fillStyle = '#fffdf7';
      for (let i = 0; i < 3; i++) {
        const lift = Motion.reduced ? 0 : Math.max(0, Math.sin(now * 6 - i * 0.9)) * 6;
        ctx.beginPath();
        ctx.arc(VIEW_W / 2 + (i - 1) * 16, h / 2 + 30 - lift, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
