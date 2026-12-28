import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Level } from '../src/core/Level';
import { finishable } from '../src/core/TwoBaskets';
import { TURNED_SET } from '../src/data/kitchenAngled';
import { KITCHEN } from '../src/data/rooms';
import { TOOLS } from '../src/data/tools';
import { buildBigStop, stopArt } from '../src/gen/BigStop';
import { PlayerModel } from '../src/gen/PlayerModel';
import { Rng } from '../src/gen/Rng';
import { replay } from '../src/gen/RoomRules';
import { Meta } from '../src/meta/Meta';
import { MemoryStore } from '../src/meta/Store';
import { MESS, Run, type RunSetup } from '../src/run/Run';

const man = JSON.parse(readFileSync('public/art/manifest.json', 'utf8'));
const art = (k: string) => man.items[k] ?? {};
const setup: RunSetup = { seed: 'dealt', trinkets: [], perk: null, areas: KITCHEN.areas, pool: TOOLS.map((t) => t.id), big: 'kitchen:counter', only: true, plans: ['a', 'b', 'c'], turned: true, turnedSet: TURNED_SET, sorting: true, singles: true, eye: true, dealt: true, tree: {}, flows: true };
const run = (more: Partial<RunSetup> = {}) => Run.start({ ...setup, ...more });
const build = (r: Run) => buildBigStop(r.seedFor(), r.profileFor(), art, r.bigShape());
const known = new Set(KITCHEN.areas.map((a) => a.id));

describe('a run in a dealt Kitchen', () => {
  it('starts calm for a first run, messy for an ordinary one, and messier with house rules that mess it up', () => {
    expect(run({ gentle: true }).messFor()).toBe(MESS.first);
    expect(run().messFor()).toBe(MESS.plain);
    for (const id of ['deep_clean', 'quick_tidy', 'look_alikes']) expect(run({ trinkets: [id] }).messFor(), id).toBeGreaterThan(MESS.plain);
    expect(run({ spring: 40 }).messFor()).toBeLessThanOrEqual(1);
  });

  it('has a messier second Kitchen with Long lease', () => {
    const r = run({ trinkets: ['long_lease'] });
    expect(r.stopCount).toBe(2);
    expect(r.messFor(1)).toBeGreaterThan(r.messFor(0));
  });

  it('is about half as long as the art side’s plans, with three baskets on show and a tray of 5', () => {
    const s = build(run()).spec;
    const n = Level.fromSpec(s).pile.items().length;
    expect(n).toBeGreaterThan(115);
    expect(n).toBeLessThan(150);
    expect(s.window).toBe(3);
    expect(s.trayCapacity).toBe(5);
    expect(s.parts).toHaveLength(2);
  });

  it('is one part for a first run', () => {
    const s = build(run({ gentle: true })).spec;
    expect(Level.fromSpec(s).pile.items().length).toBeLessThan(80);
    expect(s.parts ?? []).toHaveLength(0);
  });

  it('is the same room when the run is saved and opened again', () => {
    const r = run({ recent: { days: ['baking'], rooms: [['mixing']], places: ['table.top.0.52|mixing'], loud: [['carrots']] } });
    const back = Run.fromState(JSON.parse(JSON.stringify(r.toState())), known)!;
    expect(back.bigShape()).toEqual(r.bigShape());
    expect(build(back).spec).toEqual(build(r).spec);
  });

  it('is the same room built on the page or in the worker, which has only the art it is sent', () => {
    const sent = new Set(stopArt());
    const r = run();
    const there = buildBigStop(r.seedFor(), r.profileFor(), (k) => (sent.has(k) ? art(k) : {}), r.bigShape());
    expect(there.spec).toEqual(build(r).spec);
  });

  it('remembers what was dealt, for the next Kitchen', () => {
    const r = run({ trinkets: ['long_lease'] });
    const first = build(r);
    expect(first.dealt!.days).toHaveLength(1);
    r.noteDealt(first.dealt);
    expect(r.bigShape(1).deal!.recent).toEqual(first.dealt);
  });

  it('leaves a run from before it on the art side’s plans', () => {
    const old = JSON.parse(JSON.stringify(run({ dealt: false }).toState()));
    expect(old.dealt).toBeUndefined();
    expect(Run.fromState(old, known)!.bigShape().deal).toBeUndefined();
  });
});

describe('things that fit two baskets, in a run of 0.43 or 0.44', () => {
  it('are there, and leave the room finishable whichever basket they go in', () => {
    let twice = 0;
    for (const [n, trinkets] of [[], ['narrow_counter'], ['deep_clean', 'bottom_pile']].entries()) {
      const { spec } = build(run({ seed: `two${n}`, trinkets, two: true }));
      for (let p = 0; p < 3; p++) {
        const lv = Level.fromSpec(spec);
        const rng = Rng.fromString(`two:${n}:${p}`);
        const player = new PlayerModel(0.7, 0.02, 0.004, 0.5, 0.2);
        for (let i = 0; i < 2000 && !lv.isOver; i++) {
          const m = player.move(lv, rng);
          const to = lv.destinations(m.itemId);
          if (to.length > 1) twice++;
          // Not the basket the game would pick, but any: the worst a drag can do.
          lv.place(m.itemId, m.dest !== 'tray' && to.length > 1 ? { basket: rng.pick(to) } : m.dest);
          expect(finishable(lv), `${trinkets} play ${p} move ${i}`).toBe(true);
        }
        expect(lv.isOver).toBe(true);
      }
    }
    expect(twice).toBeGreaterThan(0);
  });
});

describe('one basket for each thing', () => {
  it('no thing has two baskets on show, and the room is solvable, in a run from 0.45 on', () => {
    for (const trinkets of [[], ['deep_clean']]) {
      const { spec, witness } = build(run({ seed: 'one', trinkets }));
      expect(spec.also).toBeUndefined();
      const lv = Level.fromSpec(spec);
      const player = new PlayerModel(1, 0, 0, 1, 0);
      const rng = Rng.fromString('one');
      for (let i = 0; i < 2000 && !lv.isOver; i++) {
        for (const it of lv.pile.freeItems()) expect(lv.destinations(it.id).length).toBeLessThan(2);
        const m = player.move(lv, rng);
        lv.place(m.itemId, m.dest);
      }
      expect(replay(spec, witness)).toBeTruthy();
    }
  });
});

describe('what was dealt lately, in the save', () => {
  const recent = { days: ['rainy'], rooms: [['den']], places: ['floor.rug.1.2|den'], loud: [[]] };
  it('lasts between runs and cleans up what it can’t read', () => {
    const store = new MemoryStore();
    const m = new Meta(store);
    expect(m.data.dealt).toBeUndefined();
    m.data.dealt = recent;
    m.save();
    expect(new Meta(store).data.dealt).toEqual(recent);
    expect(Meta.clean({ dealt: { days: 3 } }).dealt).toBeUndefined();
    expect(Meta.clean({ dealt: { ...recent, days: ['rainy', 4] } }).dealt).toEqual(recent);
  });
});

describe('house rules for a dealt Kitchen', () => {
  const things = (r: Run) => Level.fromSpec(build(r).spec).pile.items().length;

  it('Deep clean deals a chaotic one, long enough for one more part', () => {
    const r = run({ trinkets: ['deep_clean'] });
    expect(r.messFor()).toBeGreaterThan(0.95);
    const seeds = ['one', 'two', 'three'];
    const all = (more: Partial<RunSetup>) => seeds.reduce((n, seed) => n + things(run({ seed, ...more })), 0);
    expect(all({ trinkets: ['deep_clean'] })).toBeGreaterThan(all({}) * 1.15);
    expect(build(r).spec.parts!.length).toBeGreaterThan(build(run()).spec.parts!.length);
  });

  it('Quick tidy deals a smaller one, with three baskets still on show', () => {
    const r = run({ trinkets: ['quick_tidy'] });
    expect(things(r)).toBeLessThan(things(run()) * 0.92);
    expect(build(r).spec.window).toBe(3);
  });

  it('Narrow counter shows two baskets', () => {
    expect(build(run({ trinkets: ['narrow_counter'] })).spec.window).toBe(2);
  });

  it('Bottom of the pile asks for more that lies under other things, and can still be cleared', () => {
    // How much of what a basket asks for isn't free to take when it opens, along the perfect run.
    const under = (r: Run) => {
      // The perfect run is planned as if each thing had one basket, as rooms are graded.
      const { spec: { also: _also, ...spec }, witness } = build(r);
      const lv = Level.fromSpec(spec);
      let hid = 0;
      let all = 0;
      const seen = new Set<unknown>();
      const look = () => {
        for (const b of lv.queue.visible()) {
          if (seen.has(b)) continue;
          seen.add(b);
          const free = lv.pile.freeItems().filter((it) => spec.categories![it.kind] === b.category).length;
          hid += Math.max(0, b.openKinds().length - free);
          all += b.openKinds().length;
        }
      };
      look();
      for (const id of witness) {
        lv.tap(id);
        look();
      }
      expect(lv.isComplete).toBe(true);
      return hid / all;
    };
    const mean = (trinkets: string[]) => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].reduce((a, i) => a + under(run({ seed: `deep${i}`, trinkets })), 0) / 10;
    const [plain, deep] = [mean([]), mean(['bottom_pile'])];
    expect(deep).toBeGreaterThan(plain * 1.25);
  });

  it('all of them at once can still be cleared', () => {
    const { spec, witness, dealt } = build(run({ trinkets: ['bottom_pile', 'deep_clean', 'narrow_counter', 'small_tray', 'look_alikes'] }));
    expect(dealt).toBeDefined();
    expect(replay(spec, witness)).toBeTruthy();
  });
});
