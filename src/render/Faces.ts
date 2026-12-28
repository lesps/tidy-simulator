/**
 * Living faces (the UX side's "Living faces", style B): one small state machine per face, drawn as
 * shapes over a picture that has none. Drawing only: the rules and saves never see a face. A face naps
 * while something lies on its thing, blinks and glances at rest, watches a carried thing, and a basket
 * hops as a thing lands and beams when it fills. How much moves is the player's Movement setting.
 */
import type { Point } from './Layout';

export type Movement = 'none' | 'some' | 'lots';

/** Things in the room have faces now the kawaii art gives each a calm place; `?nofaces` in the address hides them (baskets keep theirs). */
export const thingFacesOn = (): boolean => !(typeof location !== 'undefined' && /[?&]nofaces\b/.test(location.search ?? ''));

/** The Movement setting as played: the player's pick, or None on a phone that asks for less motion. */
export const movementFor = (picked: Movement | undefined, reduced: boolean): Movement => picked ?? (reduced ? 'none' : 'lots');

/**
 * Where a kind's face sits on its drawing: the middle's x and y and the face's size, as shares of the
 * visible picture, and how many of the kind have one (all, when left out). A manifest's `face` takes over
 * once the art gives one. Under about one thing in eight has a face.
 */
export const FACE_CAST: Record<string, readonly number[]> = {
  kettle: [0.5, 0.66, 0.42],
  teapot: [0.47, 0.62, 0.38],
  turned_teapot: [0.47, 0.62, 0.38],
  cookie_jar: [0.5, 0.62, 0.42],
  saucepan: [0.36, 0.6, 0.4],
  casserole: [0.5, 0.62, 0.36],
  stand_mixer: [0.62, 0.3, 0.3],
  honey_jar: [0.5, 0.66, 0.44],
  egg: [0.5, 0.6, 0.74, 0.5],
  cabbage: [0.5, 0.52, 0.6],
  bread_boule: [0.5, 0.6, 0.5],
  milk_carton: [0.4, 0.66, 0.5],
  mixing_bowl: [0.5, 0.66, 0.44],
  sugar_cookie: [0.5, 0.5, 0.5, 0.5],
};

/** The art's face anchor (manifest `face`), in picture px: the face's middle, its size, its lean in degrees, the plain patch under it, and how many of the kind wear it. */
export interface FaceAnchor {
  x: number;
  y: number;
  size: number;
  tilt?: number;
  calm?: readonly number[];
  odds?: number;
}

type FaceArt = { face?: FaceAnchor; bbox?: readonly number[]; w?: number; h?: number } | undefined;

/**
 * A kind's face as [x, y, size, odds, lean]: x, y and size as shares of the visible picture, odds of a thing
 * of the kind wearing one, lean in degrees. From the drawn picture's own anchor (`look`, such as a turned
 * drawing), else the kind's (as shares, so it carries to another drawing of it), else the table. The art's
 * odds where it gives them, else the table's.
 */
export function faceCastOf(kind: string, info: (id: string) => FaceArt, look = kind, twin?: string): readonly number[] | undefined {
  // A lookalike wears its twin's face at the twin's odds: where its own picture has an anchor, there.
  if (twin) {
    const theirs = faceCastOf(twin, info);
    if (!theirs) return undefined;
    const own = [info(look), info(kind)].find((a) => a?.face) ? faceCastOf(kind, info, look) : undefined;
    return own ? [own[0]!, own[1]!, own[2]!, theirs[3] ?? 1, own[4] ?? 0] : theirs;
  }
  const table = FACE_CAST[kind] ?? FACE_CAST[look];
  const art = [info(look), info(kind)].find((a) => a?.face);
  if (!art) return table;
  const a = art.face!;
  const [l, t, r, b] = art.bbox ?? [0, 0, (art.w ?? 32) - 1, (art.h ?? 32) - 1];
  const w = r! - l! + 1;
  const h = b! - t! + 1;
  return [(a.x - l!) / w, (a.y - t!) / h, a.size / Math.min(w, h), a.odds ?? table?.[3] ?? 1, a.tilt ?? 0];
}

/** A basket's face: 31 px across on its front. */
export const BASKET_FACE = 31;

const EYE = '#4a2a34';
const BLUSH = '255,138,160';
const LEVEL: Record<Movement, number> = { none: 0, some: 1, lots: 2 };
/** How near where a tapped thing was a face must be to watch it fly. */
const FLIGHT_WATCH = 120;

function rnd(seed: number): () => number {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Look {
  gx: number;
  gy: number;
  open: number;
  smile: number;
  beam: number;
  oh: number;
  shy: number;
  sleep: number;
  hop: number;
}

interface Act {
  kind: 'perk' | 'beam' | 'oh' | 'shy';
  from: number;
  till: number;
  hops?: number;
  look?: Point;
}

const REST: Look = { gx: 0, gy: 0, open: 1, smile: 1, beam: 0, oh: 0, shy: 0, sleep: 0, hop: 0 };

export class Face {
  readonly r: () => number;
  readonly lag: number;
  readonly pace: number;
  v: Look = { ...REST };
  at: Point = { x: 0, y: 0 };
  nextBlink: number;
  nextGlance: number;
  blinkAt = -9;
  act: Act | null = null;
  asleep = false;
  seen = false;
  wokeAt = -9;
  look: { gx: number; gy: number; till: number } | null = null;
  drawn = -9;

  constructor(
    readonly id: number,
    readonly kind: string,
  ) {
    this.r = rnd(id * 7919 + 13);
    this.lag = 0.04 + this.r() * 0.14;
    this.pace = 0.85 + this.r() * 0.3;
    this.nextBlink = 1 + this.r() * 5;
    this.nextGlance = 2 + this.r() * 7;
  }

  /** A short reaction: it replaces whatever was going on, and ends by itself. */
  react(kind: Act['kind'], now: number, dur: number, o: { delay?: number; hops?: number; look?: Point } = {}): void {
    const from = now + (o.delay ?? this.lag);
    this.act = { kind, from, till: from + dur, ...(o.hops ? { hops: o.hops } : {}), ...(o.look ? { look: o.look } : {}) };
  }
}

/** Basket faces are keyed apart from things' faces. */
const basketKey = (id: number) => -1 - id;

export class Faces {
  private readonly all = new Map<number, Face>();
  private now = 0;
  private focus: { x: number; y: number; since: number } | null = null;
  private blinks: number[] = [];
  /** Tapped things in flight, and who watches each: the baskets and the faces near where it was. */
  private flights: { from: Point; to: Point; start: number; dur: number; who: Set<Face> }[] = [];
  private moves: number[] = [];

  /** `things`: whether things have faces too, or only the baskets. */
  constructor(
    public level: Movement = 'lots',
    private readonly things = true,
  ) {}

  /** The face of a thing (by item id) or of a basket (kind `basket`, by basket id). */
  get(id: number, kind: string): Face {
    const key = kind === 'basket' ? basketKey(id) : id;
    let f = this.all.get(key);
    if (!f) this.all.set(key, (f = new Face(id, kind)));
    return f;
  }

  /** Whether this thing has a face: by its kind, and for kinds that only sometimes do, by its id alone. */
  has(id: number, kind: string, cast: readonly number[] | undefined = FACE_CAST[kind]): boolean {
    if (!cast || !this.things) return false;
    const odds = cast[3];
    return odds === undefined || odds >= 1 || rnd(id * 31 + 7)() < odds;
  }

  moving(f: Face): boolean {
    const l = LEVEL[this.level];
    return l === 2 || (l === 1 && f.kind === 'basket');
  }

  /** Covered things nap at every level; one that comes free wakes, with a blink or two where it may move. */
  sleep(f: Face, on: boolean): void {
    if (f.asleep && !on && f.seen) f.wokeAt = this.now + 0.08;
    f.asleep = on;
    f.seen = true;
  }

  /** Every awake face that may move watches this point (a carried thing), until null. */
  watch(p: Point | null): void {
    if (!p) this.focus = null;
    else if (this.focus) Object.assign(this.focus, { x: p.x, y: p.y });
    else this.focus = { x: p.x, y: p.y, since: this.now };
  }

  private reactAll(pred: (f: Face) => boolean, kind: Act['kind'], dur: number, o?: (f: Face) => { delay?: number; hops?: number; look?: Point }): void {
    for (const f of this.all.values()) if (this.moving(f) && pred(f) && !(f.asleep && f.kind !== 'basket')) f.react(kind, this.now, dur, o?.(f) ?? {});
  }

  /** A tapped thing flies from `from` to `to` over `dur` seconds: the baskets and the faces within reach of where it was watch it go. */
  follow(from: Point, to: Point, dur: number): void {
    const who = new Set<Face>();
    for (const f of this.all.values()) if (f.kind === 'basket' || Math.hypot(f.at.x - from.x, f.at.y - from.y) < FLIGHT_WATCH) who.add(f);
    this.flights.push({ from, to, start: this.now, dur, who });
  }

  /** Where a flight this face watches is now, if any. */
  private flightFor(f: Face): Point | null {
    for (let i = this.flights.length - 1; i >= 0; i--) {
      const fl = this.flights[i]!;
      if (!fl.who.has(f)) continue;
      const k = Math.min(1, (this.now - fl.start) / fl.dur);
      return { x: fl.from.x + (fl.to.x - fl.from.x) * k, y: fl.from.y + (fl.to.y - fl.from.y) * k };
    }
    return null;
  }

  /** A thing landed in this basket: it hops, wide-eyed. */
  landed(basketId: number): void {
    this.reactAll((f) => f.kind === 'basket' && f.id === basketId, 'perk', 0.32, () => ({ delay: 0 }));
  }

  /** This basket filled: it beams until it leaves, and the others give a small hop, one after the other. */
  filled(basketId: number): void {
    this.reactAll((f) => f.kind === 'basket' && f.id === basketId, 'beam', 1.75, () => ({ delay: 0 }));
    this.reactAll((f) => f.kind === 'basket' && f.id !== basketId, 'perk', 0.32, (f) => ({ delay: 0.1 + 0.08 * Math.abs(f.id - basketId) }));
  }

  /** The tray spilled: wide eyes toward it, spreading out from it, then a smile again. */
  spilled(tray: Point): void {
    this.reactAll(() => true, 'oh', 0.75, (f) => ({ delay: Math.hypot(f.at.x - tray.x, f.at.y - tray.y) / 1400, look: tray }));
  }

  /** A wrong guess landed in the tray: the basket it looked like glances at it and away, pink-cheeked. */
  shy(basketId: number, at: Point): void {
    this.reactAll((f) => f.kind === 'basket' && f.id === basketId, 'shy', 0.9, () => ({ look: at }));
  }

  /** The room is tidy: the baskets beam and hop twice in a wave. */
  finished(): void {
    this.reactAll((f) => f.kind === 'basket', 'beam', 1.5, (f) => ({ delay: f.id * 0.12, hops: 2 }));
  }

  /** Steps every face drawn lately (or all of them, `everyone`) on to `now`. */
  tick(now: number, everyone = false): void {
    const dt = Math.min(0.05, Math.max(0, now - this.now));
    this.now = now;
    this.blinks = this.blinks.filter((t) => now - t < 0.2);
    this.moves = this.moves.filter((t) => now - t < 1.1);
    this.flights = this.flights.filter((fl) => now - fl.start < fl.dur + 0.15);
    for (const f of this.all.values()) {
      if (!everyone && now - f.drawn > 0.4) continue;
      const v = f.v;
      const T: Look = { ...REST, sleep: f.asleep ? 1 : 0 };
      if (!this.moving(f)) {
        // Still: never caught mid-blink, which would read as a nap.
        Object.assign(v, T);
        continue;
      }
      const a = f.act && now < f.act.till ? f.act : (f.act = null);
      const on = !!a && now >= a.from;
      const wake = now - f.wokeAt;
      if (f.asleep) {
        // Breathing only.
      } else if (wake >= 0 && wake < 0.55) T.open = wake < 0.2 ? 0.55 : wake < 0.28 ? 0.1 : wake < 0.36 ? 0.8 : wake < 0.42 ? 0.1 : 1.12;
      else if (on && a) {
        const k = (now - a.from) / (a.till - a.from);
        if (a.kind === 'perk') Object.assign(T, { open: 1.18, smile: 1.5, hop: Math.sin(Math.min(1, k * 2) * Math.PI) });
        if (a.kind === 'beam') Object.assign(T, { beam: 1, hop: a.hops ? Math.max(0, Math.sin(k * Math.PI * 2 * a.hops)) : Math.sin(Math.min(1, k * 2.4) * Math.PI) });
        if (a.kind === 'oh') Object.assign(T, { oh: k < 0.62 ? 1 : 0, open: k < 0.62 ? 1.3 : 1, smile: k < 0.62 ? 0 : 0.8 }, a.look ? this.toward(f, a.look) : {});
        if (a.kind === 'shy') Object.assign(T, { shy: 1, smile: 0.35 }, k < 0.45 && a.look ? this.toward(f, a.look) : { gx: -0.7, gy: 0.5 });
      } else if (this.flightFor(f)) Object.assign(T, this.toward(f, this.flightFor(f)!));
      else if (this.focus && now >= this.focus.since + Math.min(0.25, Math.hypot(f.at.x - this.focus.x, f.at.y - this.focus.y) / 2200) + f.lag) Object.assign(T, this.toward(f, this.focus));
      else {
        if (now > f.nextGlance && this.moves.length < 2) {
          this.moves.push(now);
          const s = f.r() * 6.28;
          f.look = { gx: Math.cos(s) * 0.8, gy: Math.sin(s) * 0.45, till: now + 0.7 + f.r() * 0.6 };
          f.nextGlance = now + 5 + f.r() * 8;
        }
        if (f.look && now < f.look.till) Object.assign(T, { gx: f.look.gx, gy: f.look.gy });
      }
      if (!f.asleep && !(on && a?.kind !== 'shy') && now > f.nextBlink && this.blinks.length < 2) {
        this.blinks.push(now);
        f.blinkAt = now;
        f.nextBlink = now + 2.6 + f.r() * 4.4;
      }
      if (now - f.blinkAt < 0.14) T.open *= 0.06;
      const ease = (key: keyof Look, tau: number) => {
        v[key] += (T[key] - v[key]) * (1 - Math.exp(-dt / (tau * f.pace)));
      };
      ease('gx', 0.085);
      ease('gy', 0.085);
      ease('open', 0.022);
      ease('smile', 0.06);
      ease('beam', 0.035);
      ease('oh', 0.03);
      ease('shy', 0.08);
      ease('sleep', f.asleep ? 0.18 : 0.05);
      ease('hop', 0.02);
    }
  }

  /** Something is on the move: carried, or on its way to a basket or the tray. */
  get watching(): boolean {
    return this.focus !== null || this.flights.length > 0;
  }

  private toward(f: Face, p: Point): { gx: number; gy: number } {
    const dx = p.x - f.at.x;
    const dy = p.y - f.at.y;
    const d = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, d / 60);
    return { gx: (dx / d) * k, gy: (dy / d) * k };
  }

  /** How far up a basket's face (and the basket with it) is lifted now, in px. */
  hopOf(f: Face): number {
    return f.v.hop * 3;
  }

  /** Draws a face `S` across at 0, 0. The eyes have no whites, so a glance slides the features over the body. */
  draw(c: CanvasRenderingContext2D, f: Face, S: number, alpha = 1): void {
    const v = f.v;
    f.drawn = this.now;
    c.save();
    c.globalAlpha *= alpha;
    c.lineCap = 'round';
    const lookX = v.gx * 0.13 * S;
    const lookY = v.gy * 0.085 * S;
    const lw = Math.max(0.85, 0.05 * S);
    const ew = Math.max(1.25, 0.085 * S);
    const eh = Math.max(1.65, 0.118 * S);
    for (const s of [-1, 1]) {
      const n = 1 - 0.12 * s * -v.gx;
      const x = lookX + s * 0.2 * S * n;
      const y = lookY - 0.04 * S;
      c.fillStyle = `rgba(${BLUSH},${0.46 + 0.3 * Math.max(v.shy, v.beam * 0.5)})`;
      c.beginPath();
      c.ellipse(lookX * 0.6 + s * 0.34 * S, lookY * 0.6 + 0.13 * S, 0.13 * S * (1 + 0.12 * v.shy), 0.075 * S * (1 + 0.12 * v.shy), 0, 0, 7);
      c.fill();
      c.fillStyle = EYE;
      c.strokeStyle = EYE;
      const closed = Math.max(v.beam, v.sleep);
      if (closed > 0.5) {
        c.lineWidth = lw * 1.15;
        c.beginPath();
        if (v.beam >= v.sleep) c.arc(x, y + eh * 0.55, ew * 1.35, Math.PI * 1.12, Math.PI * 1.88);
        else c.arc(x, y - eh * 0.35, ew * 1.35, Math.PI * 0.12, Math.PI * 0.88);
        c.stroke();
      } else {
        const h = Math.max(lw * 0.5, eh * Math.min(1.35, v.open) * (1 - closed * 1.6));
        c.beginPath();
        c.ellipse(x, y, ew * (1 + 0.08 * v.oh), h, 0, 0, 7);
        c.fill();
        if (h > eh * 0.5) {
          c.fillStyle = '#fff';
          c.beginPath();
          c.arc(x - ew * 0.28 + v.gx * ew * 0.3, y - h * 0.36 + v.gy * h * 0.2, ew * 0.42, 0, 7);
          c.fill();
        }
      }
    }
    const mx = lookX * 1.1;
    const my = lookY * 1.05 + 0.1 * S;
    c.fillStyle = EYE;
    c.strokeStyle = EYE;
    c.lineWidth = lw;
    c.beginPath();
    if (v.oh > 0.4) {
      c.ellipse(mx, my + 0.02 * S, 0.055 * S * v.oh + 0.3, 0.075 * S * v.oh + 0.3, 0, 0, 7);
      c.fill();
    } else if (v.beam > 0.5) {
      c.arc(mx, my - 0.01 * S, 0.13 * S, 0, Math.PI);
      c.closePath();
      c.fill();
    } else if (v.sleep > 0.5) {
      c.arc(mx, my - 0.02 * S, 0.05 * S, 0.2 * Math.PI, 0.8 * Math.PI);
      c.stroke();
    } else {
      const w = (0.09 + 0.045 * v.smile) * S * (1 - 0.4 * v.shy);
      c.arc(mx, my - 0.055 * S * v.smile, w, (0.14 + 0.12 * v.shy) * Math.PI, (0.86 - 0.12 * v.shy) * Math.PI);
      c.stroke();
    }
    c.restore();
  }

  /** A face on a drawing drawn with its anchor at 0, 0 and scale k (the item's own transform already set). */
  on(c: CanvasRenderingContext2D, f: Face, spr: { bbox?: readonly number[]; w: number; h: number; anchor: readonly number[] }, k: number, cast: readonly number[], alpha = 1): void {
    const [x, y, z] = cast as [number, number, number];
    const [l, t, r, b] = spr.bbox ?? [0, 0, spr.w - 1, spr.h - 1];
    const w = (r! - l! + 1) * k;
    const h = (b! - t! + 1) * k;
    c.save();
    c.translate((l! - spr.anchor[0]!) * k + x * w, (t! - spr.anchor[1]!) * k + y * h);
    if (cast[4]) c.rotate((cast[4] * Math.PI) / 180);
    this.draw(c, f, z * Math.min(w, h), alpha);
    c.restore();
  }
}
