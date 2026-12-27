import { applyBackup, backupName, BackupFile, makeBackup, parseBackup, summarize } from '../meta/Backup';
import { Point, VIEW_W } from '../render/Layout';
import { CORAL, INK, LEAF, line, paper, pill, SOFT } from '../render/Paint';
import type { App } from './App';
import { install, lastBackupText, pickFile, saveFile } from './files';
import { Sheet } from './Sheet';
import { Text } from './Text';
import { UpdateNotice } from './UpdateNotice';
import { BASKET_FACE, FACE_CAST, Faces, movementFor, Movement } from '../render/Faces';
import { Motion } from '../render/Motion';

declare const __APP_VERSION__: string;

const X = 32;
const RIGHT = VIEW_W - 28;
const FIRST = 46;
const STEP = 54;
const GREY = '#fbeee4';
/** The Movement choice: one track, a white thumb on the pick. */
const TRACK = { x: RIGHT - 186, y: FIRST + STEP - 19, w: 62, h: 38 };
const LEVELS: readonly [Movement, string][] = [
  ['none', 'None'],
  ['some', 'Some'],
  ['lots', 'Lots'],
];
/** The two who act the choice out, on the sheet's top edge. */
const BASKET = { x: 300, y: 3 };
const EGG = { x: 252, y: -14, size: 34 };

/** A new version's notice stands in for the last line. */
const NEWS_Y = FIRST + 3 * STEP + 50;
const newsX = (n: UpdateNotice) => (VIEW_W - UpdateNotice.width(n.ready)) / 2;

interface Pill {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  look: 'grey' | 'coral' | 'red' | 'switch' | 'thumb' | 'track';
  run(): void;
}

/** Sound, backups and playing offline, in one short sheet over the title. */
export class SettingsSheet extends Sheet {
  private message: string | null = null;
  private loaded: BackupFile | null = null;
  /** Replacing everything asks for a second tap. */
  private armed = false;
  private readonly faces: Faces;

  constructor(
    private readonly app: App,
    closed: () => void,
  ) {
    super(closed);
    this.faces = new Faces(movementFor(app.meta.data.movement, Motion.reduced));
  }

  protected get height(): number {
    return this.loaded ? 296 : 286;
  }

  private get pills(): Pill[] {
    const { app } = this;
    const at = (row: number) => FIRST + row * STEP;
    if (this.loaded)
      return [
        { x: X - 4, y: 122, w: VIEW_W - 2 * (X - 4), h: 54, label: 'Merge', look: 'coral', run: () => this.apply('merge') },
        { x: X - 4, y: 190, w: VIEW_W - 2 * (X - 4), h: 44, label: this.armed ? 'Tap again to replace' : 'Replace everything', look: this.armed ? 'red' : 'grey', run: () => this.apply('replace') },
      ];
    const picked = movementFor(app.meta.data.movement, Motion.reduced);
    const out: Pill[] = [
      { x: RIGHT - 54, y: at(0) - 16, w: 54, h: 32, label: '', look: 'switch', run: () => (app.sfx.enabled = app.meta.toggleSound()) },
      ...LEVELS.map(([m, label], i): Pill => ({ x: TRACK.x + i * TRACK.w, y: TRACK.y, w: TRACK.w, h: TRACK.h, label, look: picked === m ? 'thumb' : 'track', run: () => this.move(m) })),
      { x: RIGHT - 144, y: at(2) - 18, w: 68, h: 36, label: 'Save', look: 'grey', run: () => void this.save() },
      { x: RIGHT - 68, y: at(2) - 18, w: 68, h: 36, label: 'Load', look: 'grey', run: () => void this.load() },
    ];
    if (!install.installed && install.available) out.push({ x: RIGHT - 84, y: at(3) - 18, w: 84, h: 36, label: 'Install', look: 'grey', run: () => void install.prompt() });
    return out;
  }

  /** Picks how much moves, and has the two on the edge show it. */
  private move(m: Movement): void {
    this.app.meta.setMovement(m);
    this.faces.level = m;
    this.faces.landed(0);
    const egg = this.faces.get(1, 'egg');
    if (this.faces.moving(egg)) egg.react('perk', this.now, 0.32, { delay: 0.12 });
  }

  override update(now: number): void {
    super.update(now);
    this.faces.tick(now);
  }

  // The two of them watch the finger while it's down.
  override pointerDown(p: Point): void {
    this.faces.watch({ x: p.x, y: p.y - this.top });
    super.pointerDown(p);
  }

  override pointerMove(p: Point): void {
    this.faces.watch({ x: p.x, y: p.y - this.top });
    super.pointerMove(p);
  }

  override pointerUp(p: Point): void {
    this.faces.watch(null);
    super.pointerUp(p);
  }

  protected tap(p: Point): void {
    const news = this.app.notice;
    if (!this.loaded && news.offers(p, newsX(news), NEWS_Y)) return this.app.updateNow();
    const hit = this.pills.find((b) => p.x >= b.x - 4 && p.x <= b.x + b.w + 4 && p.y >= b.y - 6 && p.y <= b.y + b.h + 6);
    if (!hit) return;
    hit.run();
    this.app.sfx.pop(2);
  }

  private async save(): Promise<void> {
    const now = new Date();
    const done = await saveFile(backupName(now), JSON.stringify(makeBackup(this.app.store, now), null, 1));
    if (!done) return;
    this.app.meta.markExported(now.getTime());
    this.message = null;
  }

  private async load(): Promise<void> {
    const text = await pickFile();
    if (text == null) return;
    const parsed = parseBackup(text);
    this.loaded = parsed.ok ? parsed.file : null;
    this.message = parsed.ok ? null : parsed.error;
    this.armed = false;
  }

  private apply(mode: 'merge' | 'replace'): void {
    if (!this.loaded) return;
    if (mode === 'replace' && !this.armed) {
      this.armed = true;
      return;
    }
    this.app.resume.save({ screen: 'settings' });
    applyBackup(this.app.store, this.loaded, mode);
    // Everything reads its save again from the start.
    location.reload();
  }

  protected override drawBehind(ctx: CanvasRenderingContext2D): void {
    if (this.loaded) return;
    const { faces, app } = this;
    const basket = faces.get(0, 'basket');
    basket.at = { x: BASKET.x, y: BASKET.y - 18 };
    app.assets.get('ui_basket').draw(ctx, BASKET.x, BASKET.y - faces.hopOf(basket), 1.02);
    ctx.save();
    ctx.translate(basket.at.x, basket.at.y - faces.hopOf(basket));
    faces.draw(ctx, basket, BASKET_FACE);
    ctx.restore();
    const egg = faces.get(1, 'egg');
    const y = EGG.y - egg.v.hop * 5;
    egg.at = { x: EGG.x, y };
    app.assets.get('egg').drawIcon(ctx, EGG.x, y, EGG.size);
    const [, down, size] = FACE_CAST.egg!;
    ctx.save();
    ctx.translate(EGG.x, y + (down! - 0.5) * EGG.size);
    faces.draw(ctx, egg, size! * EGG.size * 0.76);
    ctx.restore();
  }

  protected drawBody(ctx: CanvasRenderingContext2D): void {
    if (this.loaded) this.drawLoaded(ctx, this.loaded);
    else this.drawRows(ctx);
    if (!this.loaded) {
      ctx.fillStyle = GREY;
      ctx.beginPath();
      ctx.roundRect(TRACK.x, TRACK.y, TRACK.w * 3, TRACK.h, TRACK.h / 2);
      ctx.fill();
    }
    for (const b of this.pills) {
      if (b.look === 'thumb' || b.look === 'track') {
        const on = b.look === 'thumb';
        if (on) paper(ctx, b.x + 3, b.y + 3, b.w - 6, b.h - 6, (b.h - 6) / 2);
        Text.draw(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: 16, weight: 900, color: on ? INK : SOFT });
        continue;
      }
      if (b.look === 'switch') {
        const on = this.app.meta.data.sound;
        ctx.fillStyle = on ? LEAF : '#cfc3bd';
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.w, b.h, b.h / 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(on ? b.x + b.w - 16 : b.x + 16, b.y + b.h / 2, 12.5, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      if (b.look === 'coral') pill(ctx, b.x, b.y, b.w, b.h);
      else {
        ctx.fillStyle = b.look === 'red' ? '#b8462b' : GREY;
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.w, b.h, b.h / 2);
        ctx.fill();
      }
      Text.draw(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: b.look === 'coral' ? 22 : 16, weight: 900, color: b.look === 'grey' ? INK : '#fff', maxW: b.w - 16 });
    }
  }

  private drawRows(ctx: CanvasRenderingContext2D): void {
    const row = (i: number, s: string) => Text.draw(ctx, s, X, FIRST + i * STEP + 1, { size: 19, weight: 800, align: 'left', color: INK });
    row(0, 'Sound');
    row(1, 'Movement');
    row(2, 'Backup');
    const y = FIRST + 3 * STEP;
    if (install.installed) {
      row(3, 'Works offline');
      line(ctx, [[RIGHT - 20, y], [RIGHT - 14, y + 6], [RIGHT - 2, y - 7]], 4, LEAF);
    } else if (install.available) row(3, 'Play offline');
    else {
      row(3, 'Play offline');
      Text.draw(ctx, install.isIos ? 'Share, Add to Home Screen' : 'Install from the browser menu', RIGHT, y + 1, { size: 13, weight: 700, align: 'right', color: SOFT, maxW: 172 });
    }
    const news = this.app.notice;
    if (news.on && !this.message) return news.draw(ctx, newsX(news), NEWS_Y, { asks: true });
    const m = this.message;
    const version = typeof __APP_VERSION__ === 'string' ? `  ·  ${__APP_VERSION__}` : '';
    Text.draw(ctx, m ?? `${lastBackupText(this.app.meta.data.lastExport)}${version}`, VIEW_W / 2, y + 50, { size: 13, weight: 700, color: m ? CORAL : SOFT, maxW: VIEW_W - 40 });
  }

  private drawLoaded(ctx: CanvasRenderingContext2D, file: BackupFile): void {
    const s = summarize(file);
    const when = s.exported ? new Date(s.exported).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'an unknown day';
    Text.draw(ctx, `Backup from ${when}`, VIEW_W / 2, 44, { size: 20, weight: 900, color: INK, maxW: VIEW_W - 50 });
    Text.draw(ctx, `${s.found} finds, ${s.keepsakes} keepsakes${s.runInProgress ? ', a run in progress' : ''}`, VIEW_W / 2, 72, { size: 14, weight: 700, color: SOFT, maxW: VIEW_W - 50 });
    Text.draw(ctx, 'Merge keeps the best of both', VIEW_W / 2, 96, { size: 14, weight: 700, color: SOFT });
  }
}
