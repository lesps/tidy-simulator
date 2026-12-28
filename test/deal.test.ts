import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Level } from '../src/core/Level';
import { KITCHEN_DECK } from '../src/data/kitchenDeck';
import { TURNED_SET, TURNED_SIZES } from '../src/data/kitchenAngled';
import { buildBigStop } from '../src/gen/BigStop';
import { type Ask, Dealer, type Dealt } from '../src/gen/deal/Dealer';
import { drawOrder } from '../src/gen/deal/DrawOrder';
import { familyOf, footOf, Kinds, lies } from '../src/gen/deal/Kinds';
import { sameGroups, samePlaces, type Seen } from '../src/gen/deal/Tells';
import { DifficultyCurve } from '../src/gen/DifficultyCurve';
import { replay } from '../src/gen/RoomRules';

const man = JSON.parse(readFileSync('public/art/manifest.json', 'utf8'));
const art = (k: string) => man.items[k] ?? {};
const kinds = new Kinds(KITCHEN_DECK.set, TURNED_SIZES, art);
const dealer = new Dealer(KITCHEN_DECK, kinds);
const deal = (i: number, mess: number, more: Partial<Ask> = {}): Dealt => dealer.deal({ seed: `t${i}`, layout: 'abc'[i % 3]!, mess, ...more });
const LEVELS = [0.1, 0.5, 0.95];
const rooms = LEVELS.flatMap((m) => Array.from({ length: 8 }, (_, i) => deal(i, m)));
const plain = (d: Dealt) => JSON.stringify(dealer.asSet(d).slots);

describe('a scene', () => {
  it('keeps everything of its calmer version in a messier one', () => {
    for (const s of KITCHEN_DECK.scenes) for (let l = 1; l < 4; l++) expect(s.at(l).slice(0, s.at(l - 1).length), s.id).toEqual(s.at(l - 1));
  });

  it('names only things there are pictures for, and rests a thing only on one already there', () => {
    for (const s of KITCHEN_DECK.scenes) {
      const there = new Set<string>();
      for (const p of s.at(3)) {
        for (const k of [p.kind, ...(p.or ?? [])]) expect(man.items[k], `${s.id}: ${k}`).toBeDefined();
        if (p.in) expect(there.has(p.in), `${s.id}: ${p.in}`).toBe(true);
        if (p.as) there.add(p.as);
      }
    }
  });
});

describe('a dealt room', () => {
  it('is the same for the same ask, and another for another seed', () => {
    expect(plain(deal(1, 0.5))).toBe(plain(deal(1, 0.5)));
    expect(plain(deal(1, 0.5))).not.toBe(plain(deal(1, 0.5, { seed: 'other' })));
  });

  it('holds more the messier it is, near what was asked for', () => {
    for (let i = 0; i < 6; i++) {
      const n = LEVELS.map((m) => deal(i, m).things.length);
      expect(n[0]!).toBeLessThan(n[1]!);
      expect(n[1]!).toBeLessThan(n[2]!);
      LEVELS.forEach((m, j) => expect(Math.abs(n[j]! - dealer.thingsAt(m)) / dealer.thingsAt(m), `${m}: ${n[j]}`).toBeLessThan(0.2));
    }
  });

  it('floats nothing: whatever is raised rests on something', () => {
    for (const d of rooms) for (const t of d.things) {
      const base = t.piece === 'floor' ? 0 : d.room.surface(t.piece, t.surface).z;
      if (t.packed || t.z <= base + 0.01) continue;
      expect(d.things.includes(t.on!), t.kind).toBe(true);
      expect(t.on!.z).toBeLessThanOrEqual(t.z);
    }
  });

  it('cuts nothing through a thing standing beside it, or through furniture', () => {
    const r = (kind: string) => footOf(kinds.of(kind))[0]!.r;
    for (const d of rooms) {
      const standing = d.things.filter((t) => !t.packed && !t.on && !lies(kinds.of(t.kind)));
      standing.forEach((a, i) => {
        for (const b of standing.slice(i + 1)) if (a.piece === b.piece && a.surface === b.surface) expect(Math.hypot(a.x - b.x, a.y - b.y) - (r(a.kind) + r(b.kind)) * 0.85, `${a.kind} and ${b.kind}`).toBeGreaterThan(-0.01);
      });
      for (const t of d.things) if (t.piece === 'floor' && !t.on) for (const [x0, y0, x1, y1] of d.room.blocks()) expect(t.x > x0 && t.x < x1 && t.y > y0 && t.y < y1, `${t.kind} in furniture`).toBe(false);
    }
  });

  it('keeps everything in the part of the room that can be reached', () => {
    for (const d of rooms) for (const t of d.things) {
      const [x, y] = d.room.toScreen(t.x, t.y, t.z);
      expect(x > 0 && x < 640 && y > 150 && y < 783, `${t.kind} at ${x}, ${y}`).toBe(true);
    }
  });

  it('gives everything its own place in the draw order, after what it rests on', () => {
    for (const d of rooms.filter((_, i) => i % 4 === 0)) {
      const { rankOf } = drawOrder(d.room, d.things);
      expect(new Set(rankOf.values()).size).toBe(d.things.length);
      for (const t of d.things) if (t.on) expect(rankOf.get(t)!, t.kind).toBeGreaterThan(rankOf.get(t.on)!);
    }
  });

  it('has one kettle, no scene twice and no cupboard bare', () => {
    for (const d of rooms) {
      expect(d.things.filter((t) => t.kind === 'kettle').length).toBeLessThanOrEqual(1);
      expect(new Set(d.hands.map((h) => h.scene)).size).toBe(d.hands.length);
      for (const p of d.room.pieces.keys()) if (/^(pantry|dresser|wallshelf)/.test(p)) expect(d.things.some((t) => t.piece === p), `${p} at ${d.ask.mess}`).toBe(true);
    }
  });

  it('leaves out the scenes of furniture not owned yet, and has them once it is', () => {
    for (let i = 0; i < 6; i++) {
      expect(deal(i, 0.8, { without: ['cart'] }).things.some((t) => t.piece === 'cart')).toBe(false);
      expect(deal(i, 0.8).things.some((t) => t.piece === 'cart')).toBe(true);
    }
  });
});

describe('one dealt room after another', () => {
  const sort = (k: string) => familyOf.get(k)?.[0] ?? k;
  const seen = (d: Dealt): Seen[] => d.things.map((t) => { const [x, y] = d.room.toScreen(t.x, t.y, t.z); return { kind: t.kind, x, y, group: t.hand }; });

  it('is another day, with few of the same scenes', () => {
    let again = 0;
    let anew = 0;
    for (let i = 0; i < 12; i++) {
      const was = deal(i, 0.3);
      const had = new Set(was.hands.map((h) => h.scene));
      const recent = dealer.remember(undefined, was);
      const count = (d: Dealt) => d.hands.filter((h) => had.has(h.scene)).length;
      again += count(deal(100 + i, 0.3, { recent }));
      anew += count(deal(100 + i, 0.3));
      expect(deal(100 + i, 0.3, { recent }).day.id).not.toBe(was.day.id);
    }
    expect(again).toBeLessThan(anew * 0.85);
  });

  it('is told apart by a check that finds a bowl of fruit moved by a finger, with a peach for an orange', () => {
    const bowl = (fruit: string[], x: number): Seen[] => ['mixing_bowl', ...fruit].map((kind, i) => ({ kind, x: x + i * 9, y: 300 - i, group: 0 }));
    const one = bowl(['apple', 'orange', 'pear', 'lemon'], 400);
    expect(samePlaces(one, one, sort).share).toBe(1);
    expect(samePlaces(one, bowl(['peach', 'orange', 'apple', 'lemon'], 408), sort).share).toBeGreaterThan(0.5);
    expect(samePlaces(one, bowl(['knife', 'cheese', 'cabbage', 'tomato'], 400), sort).share).toBe(0);
  });

  it('has no place looking as it did in the last three rooms', () => {
    for (const mess of [0.3, 0.62, 0.95]) {
      const was: Seen[][] = [];
      let recent: Ask['recent'];
      let sum = 0;
      let n = 0;
      for (let i = 0; i < 14; i++) {
        // One layout all along: the hardest case.
        const d = deal(300 + i, mess, { recent, layout: 'a' });
        for (const r of was.slice(-3)) (sum += samePlaces(r, seen(d), sort).share), n++;
        was.push(seen(d));
        recent = dealer.remember(recent, d);
      }
      expect(sum / n, `at ${mess}`).toBeLessThan(0.015);
    }
  });
});

describe('runs in a row', () => {
  const sort = (k: string) => familyOf.get(k)?.[0] ?? k;
  const seen = (d: Dealt): Seen[] => d.things.map((t) => { const [x, y] = d.room.toScreen(t.x, t.y, t.z); return { kind: t.kind, x, y, group: t.hand }; });
  /** As a player gets them: each dealt with the ones before it in mind, the layouts taking turns. */
  const row = (mess: number, n = 18): Dealt[] => {
    const out: Dealt[] = [];
    let recent: Ask['recent'];
    for (let i = 0; i < n; i++) { const d = deal(700 + i, mess, { recent }); out.push(d); recent = dealer.remember(recent, d); }
    return out;
  };
  const rows = [0.1, 0.7, 0.95].map((mess) => ({ mess, runs: row(mess) }));
  const on = (d: Dealt, shelf: boolean) => d.hands.filter((h) => (KITCHEN_DECK.scenes.find((s) => s.id === h.scene)!.fits('shelf')) === shelf).map((h) => h.scene);

  it('bring no scene back in the next three, and no shelf in the next two', () => {
    for (const { mess, runs } of rows) for (const shelf of [false, true]) {
      let back = 0;
      let all = 0;
      runs.forEach((d, i) => { const had = new Set(runs.slice(Math.max(0, i - (shelf ? 2 : 3)), i).flatMap((r) => on(r, shelf))); for (const s of on(d, shelf)) (all++, back += had.has(s) ? 1 : 0); });
      expect(back / all, `${shelf ? 'shelves' : 'the rest'} at ${mess}`).toBeLessThan(mess > 0.9 ? 0.05 : 0.02);
    }
  });

  it('show a loud thing, like carrots, in at most one of any three', () => {
    for (const { mess, runs } of rows) runs.forEach((d, i) => {
      const had = new Set(runs.slice(Math.max(0, i - 2), i).flatMap((r) => r.things.map((t) => t.kind)));
      for (const k of KITCHEN_DECK.loud) if (had.has(k)) expect(d.things.some((t) => t.kind === k), `${k} again at ${mess}, run ${i}`).toBe(false);
    });
  });

  it('never put the same pan on the hob twice in a row', () => {
    for (const { mess, runs } of rows) {
      const first = runs.map((d) => KITCHEN_DECK.scenes.find((s) => s.id === d.hands.find((h) => h.spot.includes('.hob'))?.scene)?.spec.beats[0][0]!.kind);
      first.forEach((k, i) => i && expect(k, `run ${i} at ${mess}`).not.toBe(first[i - 1]));
    }
  });

  it('hold no group a player would know again, wherever it lies', () => {
    for (const { mess, runs } of rows) {
      let sum = 0;
      let n = 0;
      runs.forEach((d, i) => { for (const r of runs.slice(Math.max(0, i - 5), i)) (sum += sameGroups(seen(r), seen(d), sort).share), n++; });
      expect(sum / n, `at ${mess}`).toBeLessThan(0.01);
    }
  });

  it('are told apart by a check that finds the same spill moved across the room, or mirrored', () => {
    const spill = (x: number, y: number, m = 1): Seen[] => ([['strawberry', 0, 0], ['pink_cupcake', 22, -6], ['chocolate_cupcake', 34, 10], ['spatula', 12, 24]] as const).map(([kind, u, v]) => ({ kind, x: x + u * m, y: y + v, group: 0 }));
    expect(sameGroups(spill(100, 500), spill(380, 610), sort).share).toBe(1);
    expect(sameGroups(spill(100, 500), spill(380, 610, -1), sort).share).toBe(1);
    expect(sameGroups(spill(100, 500), spill(100, 500).map((t, i) => ({ ...t, x: t.x + i * 17, y: t.y - i * 14 })), sort).share).toBe(0);
  });
});

describe('a stop built from a dealt room', () => {
  const stop = (i: number, mess: number) => buildBigStop(`deal${i}`, new DifficultyCurve().profileAt(0.3), art, { turned: true, set: TURNED_SET, categories: true, singles: true, eye: true, deal: { seed: `deal${i}`, layout: 'abc'[i % 3]!, mess } });

  it('is cleared by its own perfect run, with nearly everything dealt still in it', () => {
    for (let i = 0; i < 6; i++) {
      const mess = [0.15, 0.6, 0.95][i % 3]!;
      const s = stop(i, mess);
      expect(replay(s.spec, s.witness)).toBeTruthy();
      expect(Level.fromSpec(s.spec).pile.items().length).toBeGreaterThan(dealer.thingsAt(mess) * 0.75);
    }
  });

  it('is the art side’s own plan when no deal is asked for', () => {
    const profile = new DifficultyCurve().profileAt(0.3);
    const shape = { turned: true, set: TURNED_SET, categories: true, singles: true, eye: true, plan: 'a' };
    expect(buildBigStop('same', profile, art, shape).spec.items.length).toBeGreaterThan(230);
  });
});
