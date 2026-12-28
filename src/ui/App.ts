import { ZoomTiles } from '../render/ZoomTiles';
import { outside } from '../core/outside';
import { ItemCatalog } from '../core/ItemCatalog';
import { Level, ROOM_W } from '../core/Level';
import { ROOM_INTENT } from '../data/intent';
import { CATALOG } from '../data/catalog';
import { BIG_AREA, KITCHEN_ANGLED, KITCHEN_SET, TURNED_SET, turnedSet } from '../data/kitchenAngled';
import { type AngledArea } from '../gen/AngledStop';
import { buildBigStop, stopArt, type BigStopShape } from '../gen/BigStop';
import { barColorOf, setStatusBar } from './StatusBar';
import type { DifficultyProfile } from '../gen/DifficultyCurve';
import type { SceneStop } from '../gen/SceneStop';

/** The area played as the big angled room. */
/** The Kitchen counter is the big angled room; `?flat` in the address plays it the old way. */
/** Seconds an older run waits for its pictures before it goes Home (kept, to open again). */
export const ART_WAIT = 25;
/** The line shown for a moment before such a run goes Home. */
export const ART_SORRY = 'Can’t fetch this run’s pictures. Try again online.';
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
import { UpdateNotice } from './UpdateNotice';
import { Updates, updates } from './Updates';
import { Area, Room } from '../meta/Room';
import { readJson, Store } from '../meta/Store';
import { AssetLoader } from '../render/AssetLoader';
import { bleedOf, fitView, FRAME_H, frameOffset, Insets, Point, VIEW_H, VIEW_W } from '../render/Layout';
import { movementFor } from '../render/Faces';
import { Motion } from '../render/Motion';
import { shade } from '../render/Paint';
import { Sfx } from '../render/Sfx';
import { Run } from '../run/Run';
import { GameScreen } from './GameScreen';
import { HomeScreen, type HomeView } from './HomeScreen';
import { HousePlanScreen } from './HousePlanScreen';
import { FurnishScreen } from './FurnishScreen';
import { HouseScreen } from './HouseScreen';
import { DemoMode, RunMode } from './PlayMode';
import { RunScreen } from './RunScreen';
import { StallScreen } from './StallScreen';
import { Screen } from './Screen';
import { Text } from './Text';

const RUN_KEY = 'run';
/** The run set aside for a new one, kept until something is put away in the new one. */
const LAST_KEY = 'lastrun';
/** Seconds a new room takes to open out from the button that asked for it. */
const OPEN_TIME = 0.4;
/** From the title the camera moves in for this share of that time before the room opens. */
const ZOOM_LEAD = 0.55;
/** What hops while a room is being made. */
const LOADERS = ['teapot', 'blueberry_muffin', 'apple'];

/** The next run and its room, made ahead so that starting it takes no wait. */
interface Spare {
  key: string;
  run: Run;
  room: Promise<SceneStop>;
}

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
  /** The run left for the one in progress, while it can still be gone back to. */
  private last: Run | null = null;
  private spare: Spare | null = null;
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
    // The old square-on game (`?flat`) plays every room, so it fetches the rooms on hold's packs.
    if (!angledOn()) for (const r of RUN_ROOMS) void this.assets.loadPack?.(r.id);
    this.sfx.enabled = this.meta.data.sound;
    this.resume = new Resume(store);
    const saved = readJson(store, RUN_KEY);
    this.run = Run.fromState(saved, new Set(this.areas.keys()));
    // A run saved in a format this version can't read or bring up to date is gone for good: clear it.
    if (saved !== null && !this.run) store.remove(RUN_KEY);
    this.last = Run.fromState(readJson(store, LAST_KEY), new Set(this.areas.keys()));
    // The way back only lasts while the new run is untouched.
    if (this.last && !this.run?.fresh) this.settleLast();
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
    const active = () => (this.loading !== null ? null : this.screen);
    // Each point carries its finger's id, so the room can tell two fingers (a pinch) from one.
    const at = (e: PointerEvent) => ({ ...this.toView(e), id: e.pointerId, primary: e.isPrimary });
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      this.sfx.unlock();
      active()?.pointerDown(at(e));
    });
    c.addEventListener('pointermove', (e) => active()?.pointerMove(at(e)));
    c.addEventListener('pointerup', (e) => active()?.pointerUp(at(e)));
    // Treat a cancelled press as one that slid away, so it never counts as a tap.
    const gone = (e: PointerEvent) => active()?.pointerMove({ x: -1e4, y: -1e4, id: e.pointerId } as Point);
    c.addEventListener('pointercancel', gone);
    // A finger whose capture was lost without a lift (iOS does this at times) is gone as well.
    c.addEventListener('lostpointercapture', (e) => e.pointerType === 'touch' && gone(e));
    // The game's own pinch zooms the room, never the page: Safari's page zoom ignores the viewport's ban.
    const still = (e: Event) => e.preventDefault();
    for (const name of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(name, still, { passive: false } as AddEventListenerOptions);
    document.addEventListener('touchmove', (e) => (e as TouchEvent).touches.length > 1 && e.preventDefault(), { passive: false });
    document.addEventListener('dblclick', still, { passive: false });
    // Phones close apps without warning; save on the way out as well as after every move.
    // Opened again after closing while sharper tiles were held (perhaps out of memory): none this time.
    ZoomTiles.startSession();
    const flush = () => this.screen?.persist?.();
    addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => {
      // Fingers on the glass when the app went away never lift as far as it knows.
      this.screen?.resetGestures?.();
      if (document.visibilityState === 'hidden') {
        this.putAway();
        ZoomTiles.pageHidden();
      }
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
    if (!this.assets.complete) {
      this.loading = 'Making a mess…';
      void this.assets.whenAll().then(() => {
        this.loading = null;
        this.openFromAddress();
      });
      return true;
    }
    const room = RUN_ROOMS.find((r) => r.id === q.get('demo')) ?? RUN_ROOMS[0]!;
    this.after('Making a mess…', () => {
      const seed = `demo:${outside.seed()}`;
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
        case 'garden':
          return this.openGarden();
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

  /** A new room opening over the old one, as a circle from a point on screen. */
  private opening: { from: Screen; at: Point; since: number | null; zoom: boolean } | null = null;
  private openFrom: Point | null = null;
  /** The next opening moves in on its point first, as from the title. */
  private zoomIn = false;

  private show(screen: Screen): void {
    this.opening = this.openFrom && this.screen && !Motion.reduced ? { from: this.screen, at: this.openFrom, since: null, zoom: this.zoomIn } : null;
    this.openFrom = null;
    this.zoomIn = false;
    if (this.opening) screen.arrive?.();
    this.screen = screen;
    setStatusBar(barColorOf(screen));
    this.loading = null;
    this.shownAt = null;
    this.calmMoment();
  }

  private updates: Updates | null = null;
  /** What tells of a new version, on whatever screen is up. */
  notice = new UpdateNotice(new Updates());

  /** Reloads into a new version of the game at the first calm moment. */
  watchUpdates(u: Updates): void {
    this.updates = u;
    this.notice = new UpdateNotice(u);
    u.listen(() => this.calmMoment());
  }

  /** The app went into the background: save everything, and take a waiting update now. */
  putAway(): void {
    this.screen?.persist?.();
    this.updates?.applyNow();
  }

  /** Loads a waiting update now, at a tap on its notice. */
  updateNow(): void {
    this.screen?.persist?.();
    this.updates?.applyNow();
  }

  /**
   * A waiting update loads by itself unless a stop is on screen; then it waits for the run to end, a new
   * one to open or the app to be put away. It also waits for its bar to be seen full, and for a sheet,
   * the charms or a finger to be out of the way.
   */
  private calmMoment(): void {
    if (!this.updates?.waiting || this.screen instanceof GameScreen || this.screen?.busy || this.loading !== null || !this.notice.done) return;
    this.updateNow();
  }

  /** Once a frame, before the screen moves on. */
  tick(now: number): void {
    this.notice.tick(now, movementFor(this.meta.data.movement, Motion.reduced));
    this.calmMoment();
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
    this.makeSpare();
  }

  /** Her very first run is a gentle one. */
  get firstRun(): boolean {
    return this.meta.data.records.runs === 0 && (!this.run || this.run.fresh);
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

  /** The title with the charm drawer open. */
  openSetup(): void {
    const title = new HomeScreen(this);
    this.show(title);
    title.doors.openDrawer();
    this.makeSpare();
  }

  /** From the title into the run: the camera goes in at the Kitchen's window. Carries on the run in progress unless it's to be a new one. */
  enter(window: Point, fresh = false): void {
    this.openFrom = window;
    this.zoomIn = true;
    // A run nothing was put away in gives way when the rules were changed since it was made: house rules,
    // or the game's own (category baskets, today's plans), so an untouched run saved by an earlier version
    // never carries its rules forward.
    const s = this.run?.state;
    const m = this.meta.data;
    const next = this.nextSetup();
    const own = (r: { turned?: boolean; turnedSet?: number; sorting?: boolean; singles?: boolean; eye?: boolean; two?: boolean; dealt?: boolean; flows?: boolean; scores?: boolean }) => [!!r.turned, r.turned ? (r.turnedSet ?? 1) : 0, !!r.sorting, !!r.singles, !!r.eye, !!r.two, !!r.dealt, !!r.flows, !!r.scores];
    const changed =
      !!s?.fresh &&
      (JSON.stringify([s.trinkets, s.tree]) !== JSON.stringify([m.equipped, next.tree]) ||
        JSON.stringify(own(s)) !== JSON.stringify(own(next)));
    if (this.run && !fresh && !changed) this.openRun();
    else this.startRun();
  }

  /**
   * Starts a run and goes straight in. A run already in progress is set aside, not lost: it can be gone
   * back to until something is put away in the new one, and only then is it settled as ended.
   */
  startRun(): void {
    const old = this.run;
    const spare = this.spare?.key === this.nextKey() ? this.spare : null;
    const next = spare?.run ?? this.makeRun();
    // A run nothing was put away in leaves no trace, and the run before it stays the one to go back to.
    if (old && !old.isOver && !old.fresh) {
      this.settleLast();
      this.last = old;
      this.store.save(LAST_KEY, JSON.stringify(old.toState()));
    }
    this.spare = null;
    this.ready = spare;
    this.run = next;
    this.saveRun();
    this.openRun();
  }

  /** Swaps the run for a fresh one from inside the room; the new room opens out from `from`. */
  newRun(from: Point): void {
    this.openFrom = from;
    this.startRun();
  }

  get canGoBack(): boolean {
    return this.last !== null && this.run?.fresh === true;
  }

  /** Back to the run that was left for this one, exactly as it was. */
  goBack(from: Point): void {
    if (!this.canGoBack) return;
    this.openFrom = from;
    this.run = this.last;
    this.last = null;
    this.store.remove(LAST_KEY);
    this.saveRun();
    this.openRun();
  }

  /** Something was put away: the run counts from here, and the one before it is over for good. */
  firstMove(): void {
    if (!this.run?.fresh) return;
    this.run.begin();
    this.settleLast();
    this.saveRun();
    this.makeSpare();
  }

  /** Settles the run that was set aside, as ended and not won. Its finds and keepsakes stay. */
  private settleLast(): void {
    const old = this.last;
    this.last = null;
    this.store.remove(LAST_KEY);
    if (!old || old.isOver) return;
    old.giveUp();
    this.meta.recordRun(false, old.workload, old.pay?.total, old.score?.bare);
  }

  /** The plan the next run's Kitchen starts on: the one after this run's, so rooms take turns even when runs are swapped untouched. */
  private nextPlans(): string[] {
    const keys = Object.keys(KITCHEN_SET.plans).sort();
    const now = this.run?.planFor(0) ?? this.lastPlan;
    const first = now ? keys.indexOf(now) + 1 : this.meta.data.records.runs;
    return keys.map((_, i) => keys[(first + i) % keys.length]!);
  }

  /** Everything the next run is made from, but its seed. */
  private nextSetup() {
    const meta = this.meta;
    const angled = angledOn();
    const gentle = this.firstRun;
    return {
      trinkets: meta.data.equipped,
      perk: null,
      // At the angled camera a run is the big Kitchen alone; the other rooms wait to be redrawn at the angle.
      areas: angled ? (RUN_ROOMS.find((r) => r.id === 'kitchen')?.areas ?? []) : meta.rooms.flatMap((id) => RUN_ROOMS.find((r) => r.id === id)?.areas ?? []),
      pool: angled ? [] : meta.tools,
      gentle,
      tree: meta.helpers,
      ...(angled ? { big: BIG_AREA, only: true, plans: this.nextPlans(), turned: true, turnedSet: TURNED_SET, sorting: true, singles: true, eye: true, dealt: true, flows: true, scores: true, recent: meta.data.dealt } : {}),
    };
  }

  private nextKey(): string {
    return JSON.stringify(this.nextSetup());
  }

  private makeRun(): Run {
    const seed = outside.seed();
    return Run.start({ seed, ...this.nextSetup() });
  }

  /** The spare whose run is starting now. */
  private ready: Spare | null = null;

  /** Makes the next run's room in the background, once, so that the next Play or New run opens at once. */
  makeSpare(): void {
    if (!angledOn() || typeof Worker === 'undefined') return;
    const key = this.nextKey();
    if (this.spare?.key === key) return;
    const run = this.makeRun();
    this.spare = { key, run, room: this.bigStop(run.seedFor(), run.profileFor(), run.bigShape()) };
  }

  /** Settles a finished run once: records and the keepsakes it pays (returned), then it's gone. */
  finishRun(): number {
    const run = this.run;
    if (!run || !run.isOver) return 0;
    this.lastPlan = run.planFor(0);
    const bonus = this.meta.recordRun(run.state.status === 'won', run.workload, run.pay?.total, run.score?.bare);
    this.run = null;
    this.saveRun();
    this.resume.save({ screen: 'home' });
    this.makeSpare();
    return bonus;
  }

  /** The plan the last finished run started on, so the next one takes its turn. */
  private lastPlan: string | undefined;

  /** Ends the run in progress as not won. */
  giveUpRun(): void {
    if (!this.run) return;
    this.settleLast();
    this.run.giveUp();
    this.saveRun();
    this.openRun();
  }

  /**
   * The pictures this run draws that load after the first screen: an older run's turned plans, or for a
   * room or camera other than today's big Kitchen, everything that loads later.
   */
  private artOf(run: Run): string[] {
    if (run.onlyBig && run.state.turned) {
      if (run.state.turnedSet === TURNED_SET) return [];
      const set = turnedSet(run.state.turnedSet);
      const ids = [...Object.values(set.plans).map((p) => p.room.id), ...Object.values(set.set).flatMap((p) => (p.layers as { id: string }[]).map((l) => l.id))];
      return ids.filter((id) => this.assets.later.has(id));
    }
    return [...this.assets.later, ...this.roomsOf(run).flatMap((r) => this.assets.packIds(r))];
  }

  /** The rooms a run goes through, by id, for their packs. */
  private roomsOf(run: Run): string[] {
    return [...new Set(((run.state.areas ?? []) as string[]).map((a) => a.split(':')[0]!))];
  }

  /**
   * Runs `go` once this run's pictures are in, with the loading line up meanwhile. A picture that failed
   * is tried once more; if any is still missing, or the pictures take longer than `ART_WAIT`, it says so
   * for a moment and goes Home instead (the run is kept, to open again later), so a run never opens with pieces missing and
   * the wait always ends.
   */
  private withArt(run: Run, go: () => void): boolean {
    const ids = this.artOf(run);
    const missing = () => ids.filter((id) => this.assets.failed.has(id));
    if (!ids.length || ids.every((id) => this.assets.has(id))) return false;
    this.loading = 'Making a mess…';
    const stop = new Promise<'late'>((r) => setTimeout(() => r('late'), ART_WAIT * 1000));
    // A room on hold's pictures aren't kept offline: they come now, the first time a run there opens.
    const packs = Promise.all(this.roomsOf(run).map((r) => this.assets.loadPack(r)));
    void Promise.race([Promise.all([this.assets.whenAll(), packs]).then(async () => (missing().length ? ((await this.assets.retry(missing())).length ? 'missing' : 'ok') : 'ok')), stop]).then((how) => {
      if (this.run !== run) return;
      if (how === 'ok') {
        this.loading = null;
        return go();
      }
      this.loading = ART_SORRY;
      setTimeout(() => {
        if (this.loading !== ART_SORRY) return;
        this.loading = null;
        this.home();
      }, 2500);
    });
    return true;
  }

  /** The run's map, shop or ending, or straight back into the level in progress. */
  openRun(): void {
    const run = this.run;
    if (!run) return this.home();
    if (this.withArt(run, () => this.openRun())) return;
    const s = run.state;
    if (s.status === 'won' || s.status === 'lost') {
      this.finishRun();
      return this.home();
    }
    this.resume.save({ screen: 'run' });
    if ((s.status === 'playing' || (s.status === 'shop' && s.midway && s.layout === GENERATOR_VERSION)) && s.level) {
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
    this.show(s.status === 'shop' ? new StallScreen(this, run) : new RunScreen(this, run));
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
      const done = (stop: SceneStop | null) => {
        worker.terminate();
        resolve(stop ?? buildBigStop(seed, profile, artOf, shape));
      };
      worker.onmessage = (e: MessageEvent<{ stop?: SceneStop }>) => done(e.data.stop ?? null);
      worker.onerror = () => done(null);
      worker.postMessage({ seed, profile, art: this.assets.itemInfos(stopArt()), shape });
    });
  }

  /** Makes the level for the run's current stop and starts it. */
  playStop(): void {
    const run = this.run;
    if (!run || run.state.status !== 'map') return;
    if (this.withArt(run, () => this.playStop())) return;
    if (this.angledOf(run.area)) {
      // The big room takes a few seconds: the loading screen keeps moving while a worker builds it.
      this.loading = '';
      const spare = this.ready?.run === run ? this.ready : null;
      this.ready = null;
      (spare?.room ?? this.bigStop(run.seedFor(), run.profileFor(), run.bigShape()))
        .then((made) => {
          if (this.run !== run || run.state.status !== 'map') return;
          // Remembered before the next room is made, so that it's another one.
          if (made.dealt) {
            run.noteDealt(made.dealt);
            this.meta.data.dealt = made.dealt;
            this.meta.save();
          }
          this.show(this.startStop(run, made, true));
          this.makeSpare();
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
    // Nothing in it has been touched yet: a waiting update opens it.
    this.updates?.applyNow();
    return new GameScreen(this, new RunMode(this, run), session);
  }

  // ---- other screens ----

  /** The title on screen, or a new one, looking at the title or in on the house. */
  private title(view: HomeView): HomeScreen {
    if (this.screen instanceof HomeScreen) {
      this.screen.look(view);
      return this.screen;
    }
    const home = new HomeScreen(this, view);
    home.look(view);
    this.show(home);
    this.makeSpare();
    return home;
  }

  /** Where keepsakes are spent: the upgrade tree, the garden once the tree is done, or the whole plan as a list for the runs of short stops. */
  openPlan(): void {
    if (this.angled) return void this.title(this.meta.treeDone ? 'garden' : 'house');
    this.resume.save({ screen: 'plan' });
    this.show(new HousePlanScreen(this));
  }

  /** Down to the garden, or the tree while the garden is still shut. */
  openGarden(): void {
    this.title(this.angled && this.meta.gardenOpen ? 'garden' : 'house');
  }

  openHouse(): void {
    if (this.angled) return void this.title('house');
    this.resume.save({ screen: 'house' });
    this.show(new HouseScreen(this));
  }

  openFurnish(room: Room): void {
    this.resume.save({ screen: 'house' });
    this.show(new FurnishScreen(this, room));
  }

  openBox(): void {
    this.title(this.angled ? 'house' : 'title').openBox();
  }

  openSettings(): void {
    this.title('title').openSettings();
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
    const open = this.opening;
    if (open) this.drawUnder(ctx, open, now, b);
    ctx.beginPath();
    if (tall) ctx.rect(-b.left, -b.top, VIEW_W + b.left + b.right, FRAME_H + b.top + b.bottom);
    else ctx.rect(0, 0, VIEW_W, VIEW_H);
    ctx.clip();
    if (open) {
      open.since ??= now;
      const t = (now - open.since) / OPEN_TIME - (open.zoom ? ZOOM_LEAD : 0);
      const k = Math.min(1, Math.max(0, t));
      if (k >= 1) this.opening = null;
      ctx.beginPath();
      ctx.arc(open.at.x, open.at.y, t < 0 ? 0 : 24 + (1 - (1 - k) ** 2) * 860, 0, Math.PI * 2);
      ctx.clip();
    }
    this.tick(now);
    this.screen?.update(now);
    this.screen?.draw(ctx);
    this.shownAt ??= now;
    const fade = Motion.reduced || open ? 1 : Math.min(1, (now - this.shownAt) / 0.18);
    if (fade < 1) {
      ctx.fillStyle = `rgba(239, 226, 194, ${1 - fade})`;
      ctx.fillRect(-b.left, -b.top - 60, VIEW_W + b.left + b.right, h + b.top + b.bottom + 120);
    }
    if (this.loading !== null) this.drawLoading(ctx, now, h, b);
    ctx.restore();
  }

  /** The screen being left, still behind the new one while that opens; from the title, growing around the window gone in at. */
  private drawUnder(ctx: CanvasRenderingContext2D, open: NonNullable<App['opening']>, now: number, b: Insets): void {
    const { from: screen, at } = open;
    ctx.save();
    if (open.zoom) {
      const k = Math.min(1, (now - (open.since ?? now)) / (OPEN_TIME * (1 + ZOOM_LEAD)));
      const z = 1 + 3.2 * k * k;
      ctx.translate(at.x, at.y);
      ctx.scale(z, z);
      ctx.translate(-at.x, -at.y);
    }
    if (!screen.tall) ctx.translate(0, frameOffset(false));
    screen.bleed = screen.tall ? b : undefined;
    screen.draw(ctx);
    ctx.restore();
  }

  /** Something is being made: the screen dims a little and three things from the kitchen hop in turn, so a wait never looks frozen. */
  private drawLoading(ctx: CanvasRenderingContext2D, now: number, h: number, b: Insets): void {
    ctx.fillStyle = shade(0.5);
    ctx.fillRect(-b.left - 2, -b.top - 60, VIEW_W + b.left + b.right + 4, h + b.top + b.bottom + 120);
    LOADERS.forEach((id, i) => {
      const lift = Motion.reduced ? 0 : Math.max(0, Math.sin(now * 6 - i * 0.9)) * 22;
      const x = VIEW_W / 2 + (i - 1) * 62;
      ctx.fillStyle = shade(0.35 - lift * 0.008);
      ctx.beginPath();
      ctx.ellipse(x, h / 2 + 25, 20 - lift * 0.3, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      this.assets.get(id).drawIcon(ctx, x, h / 2 - lift, 46);
    });
    if (this.loading) Text.draw(ctx, this.loading, VIEW_W / 2, h / 2 + 58, { size: 17, color: '#fffdf7' });
  }
}
