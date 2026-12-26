import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { Level, Destination } from '../src/core/Level';
import { CATALOG } from '../src/data/catalog';
import { FUTURE_ROOMS, KITCHEN, LIVING_ROOM, RUN_ROOMS } from '../src/data/rooms';
import { TOOLS, toolById } from '../src/data/tools';
import { TRINKETS } from '../src/data/trinkets';
import { PLAN } from '../src/data/plan';
import { LevelGenerator } from '../src/gen/LevelGenerator';
import { Grader } from '../src/gen/Grader';
import { Rng } from '../src/gen/Rng';
import { DifficultyCurve } from '../src/gen/DifficultyCurve';
import { deal } from '../src/run/Deck';
import { coinMultiplier, foldConfig, foldProfile, heatOf, LIMITS } from '../src/run/Modifier';
import { BASE_PAY, BIG_UNITS, migrateRun, Run, RUN_VERSION } from '../src/run/Run';
import { Scorer } from '../src/run/Scorer';
import { makeRoute } from '../src/run/Route';
import { MAX_LIVES } from '../src/data/route';
import { makeOffers, rerollCost } from '../src/run/Shop';
import { Meta } from '../src/meta/Meta';
import { MemoryStore } from '../src/meta/Store';

const T = (id: string) => TRINKETS.find((t) => t.id === id)!;
const start = (trinkets: string[] = [], perk: string | null = null, seed = 's1') =>
  Run.start({ seed, trinkets, perk, areas: KITCHEN.areas, pool: TOOLS.map((t) => t.id) });
const tally = (o: Partial<{ stars: number; combos: number; parks: number; sweets: number; bestStreak: number }> = {}) => ({
  stars: 3, combos: 0, parks: 0, sweets: 0, bestStreak: 0, kinds: [], ...o,
});
const AREAS = new Set([...KITCHEN.areas, ...LIVING_ROOM.areas].map((a) => a.id));

describe('trinkets and heat', () => {
  it('sums heat, caps it at 8, and sets the coin multiplier from it', () => {
    expect(heatOf([T('small_tray'), T('narrow_counter')])).toBe(5);
    expect(coinMultiplier(5)).toBe(2);
    expect(coinMultiplier(-3)).toBe(0.5);
    expect(heatOf([...TRINKETS, ...TRINKETS])).toBeLessThanOrEqual(8);
  });

  it('changes the run shape: Long lease adds stops and doubles the last; Quick tidy cuts them', () => {
    expect(foldConfig([T('long_lease')])).toMatchObject({ stops: 8, finalPayout: 2 });
    expect(foldConfig([T('quick_tidy')]).stops).toBe(3);
    expect(foldConfig([T('quick_tidy'), T('quick_tidy'), T('quick_tidy')]).stops).toBe(LIMITS.stopsMin);
  });

  it('never squeezes a level past the limits, however they stack', () => {
    const curve = new DifficultyCurve();
    fc.assert(
      fc.property(fc.subarray([...TRINKETS]), fc.double({ min: 0, max: 1, noNaN: true }), (mods, t) => {
        const p = foldProfile([...mods, ...mods], curve.profileAt(t));
        return (
          p.trayCapacity >= LIMITS.trayMin && p.trayCapacity <= LIMITS.trayMax &&
          p.window >= LIMITS.windowMin && p.window <= LIMITS.windowMax &&
          p.traySlack <= p.trayCapacity - 2 && p.targetBand[0] <= p.targetBand[1] && p.targetBand[0] >= 0
        );
      }),
    );
  });

  it('lowers the target 3-star rate as heat rises', () => {
    const p = new DifficultyCurve().profileAt(0.3);
    const cool = foldProfile([], p).targetBand[0];
    const hot = foldProfile([T('small_tray'), T('narrow_counter')], p).targetBand[0];
    expect(hot).toBeLessThan(cool);
  });
});

describe('the deck', () => {
  it('deals the asked number of stops, never the same area twice in a row', () => {
    const d = deal(KITCHEN.areas, 9, Rng.fromString('d'));
    expect(d).toHaveLength(9);
    for (let i = 1; i < d.length; i++) expect(d[i]!.id).not.toBe(d[i - 1]!.id);
  });

  it('avoids the same room twice in a row when there are two rooms', () => {
    const d = deal([...KITCHEN.areas, ...LIVING_ROOM.areas], 6, Rng.fromString('two'));
    for (let i = 1; i < d.length; i++) expect(d[i]!.roomId).not.toBe(d[i - 1]!.roomId);
  });

  it('deals the same way for the same seed', () => {
    expect(deal(KITCHEN.areas, 6, Rng.fromString('x'))).toEqual(deal(KITCHEN.areas, 6, Rng.fromString('x')));
  });
});

describe('the shop', () => {
  it('offers distinct tools, at least one charge and one passive, and nothing already maxed', () => {
    fc.assert(
      fc.property(fc.string(), fc.integer({ min: 0, max: 8 }), (seed, stop) => {
        const offers = makeOffers(TOOLS, { second_chance: 1, wider_counter: 1 }, 3, stop, 0, Rng.fromString(seed));
        const tools = offers.map((o) => toolById(o.toolId)!);
        return (
          offers.length === 3 &&
          new Set(offers.map((o) => o.toolId)).size === 3 &&
          tools.some((t) => t.kind === 'charge') &&
          tools.some((t) => t.kind === 'passive') &&
          !offers.some((o) => o.toolId === 'second_chance' || o.toolId === 'wider_counter')
        );
      }),
    );
  });

  it('raises prices as the run goes on, and rerolls cost 2 then 4', () => {
    const early = makeOffers(TOOLS, {}, 3, 0, 0, Rng.fromString('p'));
    const late = makeOffers(TOOLS, {}, 3, 6, 0, Rng.fromString('p'));
    expect(late[0]!.price).toBe(early[0]!.price + 3);
    expect([rerollCost(0, 0), rerollCost(1, 0), rerollCost(0, 1), rerollCost(1, 1)]).toEqual([2, 4, 0, 2]);
  });
});

describe('scoring', () => {
  it('pays a combo for 4 baskets closed in a row without parking', () => {
    const s = new Scorer(() => 'blueberry_muffin');
    s.record([{ type: 'toBasket', itemId: 1, basketId: 0, slot: 0 }, { type: 'basketClosed', basketId: 0 }]);
    s.record([{ type: 'basketClosed', basketId: 1 }]);
    expect(s.record([{ type: 'basketClosed', basketId: 2 }])).toBeNull();
    expect(s.record([{ type: 'basketClosed', basketId: 4 }])).toBe(4);
    s.record([{ type: 'toTray', itemId: 9 }]);
    s.record([{ type: 'basketClosed', basketId: 3 }, { type: 'complete', stars: 2 }]);
    expect(s.result()).toMatchObject({ combos: 1, bestStreak: 4, parks: 1, sweets: 1, stars: 2, kinds: ['blueberry_muffin'] });
  });

  it('picks up mid-level from a saved tally', () => {
    const s = new Scorer(() => 'x');
    s.record([{ type: 'basketClosed', basketId: 0 }, { type: 'basketClosed', basketId: 1 }, { type: 'basketClosed', basketId: 2 }]);
    const back = new Scorer(() => 'x', JSON.parse(JSON.stringify(s.toState())));
    expect(back.record([{ type: 'basketClosed', basketId: 3 }])).toBe(4);
  });
});

describe('a run', () => {
  it('goes map, play, shop, map... and ends won after the final stop', () => {
    const r = start();
    expect(r.stopCount).toBe(6);
    for (let i = 0; i < 6; i++) {
      expect(r.state.status).toBe('map');
      r.beginStop({ level: Level.fromSpec(r.withTools(new LevelGenerator(CATALOG, KITCHEN.pool, { playouts: 4 }).generate(r.seedFor(), r.profileFor()).spec)).toState(), undos: 0 });
      expect(r.state.status).toBe('playing');
      r.finishStop(tally({ stars: 3 }));
      if (i < 5) {
        expect(r.state.status).toBe('shop');
        expect(r.state.offers.length).toBe(r.tagAt().id === 'yard_sale' ? 5 : 3);
        r.leaveShop();
      }
    }
    expect(r.state.status).toBe('won');
    expect(r.totals.stars).toBe(18);
  });

  it('a gentle first run climbs the same way but stays easier', () => {
    const setup = { seed: 'g', trinkets: [], perk: null, areas: [...KITCHEN.areas], pool: [] };
    const normal = Run.start(setup);
    const gentle = Run.start({ ...setup, gentle: true });
    for (let stop = 0; stop < normal.stopCount; stop++) expect(gentle.profileFor(stop).targetBand[0]).toBeGreaterThanOrEqual(normal.profileFor(stop).targetBand[0]);
    expect(Run.fromState(gentle.toState(), new Set(KITCHEN.areas.map((a) => a.id)))!.state.gentle).toBe(true);
  });

  it('ramps difficulty across stops and makes the final stop hardest', () => {
    const r = start();
    for (const row of r.state.route!) for (const n of row) n.tag = 'plain';
    const ts = [0, 1, 2, 3, 4, 5].map((s) => r.profileFor(s).t);
    for (let i = 1; i < ts.length; i++) expect(ts[i]!).toBeGreaterThan(ts[i - 1]!);
  });

  it('pays 3 + stars + combos, times the heat multiplier, and passives add their bonus', () => {
    const r = start(['small_tray']);
    r.beginStop({ level: { trayCapacity: 4, window: 3, pile: [], parked: [], tray: [], baskets: [], overflows: 0, rescued: false }, undos: 0 });
    expect(r.coinsFor(tally({ stars: 3, combos: 2 }))).toBe(Math.round(8 * 1.4));
    r.state.tools.sweet_tooth = 1;
    // Sweet tooth: a coin for every 3 sweets.
    expect(r.coinsFor(tally({ stars: 0, sweets: 7 }))).toBe(Math.round(5 * 1.4));
  });

  it('buys, refuses what it can not afford or is maxed, and rerolls for coins', () => {
    const r = start([], 'pocket_change');
    r.beginStop({ level: { trayCapacity: 4, window: 3, pile: [], parked: [], tray: [], baskets: [], overflows: 0, rescued: false }, undos: 0 });
    r.finishStop(tally({ stars: 3 }));
    expect(r.state.coins).toBe(4 + 6);
    const i = r.state.offers.findIndex((o) => o.price <= r.state.coins);
    if (i >= 0) {
      const before = r.state.coins;
      expect(r.buy(i)).toBe(true);
      expect(r.state.coins).toBe(before - r.state.offers[i]!.price);
      expect(r.buy(i)).toBe(false);
    }
    const coins = r.state.coins;
    if (coins >= 2) {
      expect(r.reroll()).toBe(true);
      expect(r.state.coins).toBe(coins - 2);
    }
  });

  it('ends when a level is lost, unless Second wind gives a life', () => {
    const dummy = { level: { trayCapacity: 4, window: 3, pile: [], parked: [], tray: [], baskets: [], overflows: 0, rescued: false }, undos: 0 };
    const a = start();
    a.beginStop(dummy);
    a.loseStop();
    expect(a.state.status).toBe('lost');
    const b = start(['second_wind']);
    b.beginStop(dummy);
    b.loseStop();
    expect(b.state.status).toBe('shop');
    expect(b.state.lives).toBe(0);
  });

  it('uses charges one at a time', () => {
    const r = start([], 'toolbelt');
    expect(r.held('undo')).toBe(1);
    expect(r.use('undo')).toBe(true);
    expect(r.use('undo')).toBe(false);
    expect(r.use('bigger_tray')).toBe(false);
  });

  it('saves and loads exactly, and refuses data it can not read', () => {
    const r = start(['long_lease', 'small_tray'], 'haggler');
    const back = Run.fromState(JSON.parse(JSON.stringify(r.toState())), AREAS)!;
    expect(back.toState()).toEqual(r.toState());
    expect(Run.fromState({ version: 99 }, AREAS)).toBeNull();
    expect(Run.fromState('junk', AREAS)).toBeNull();
    expect(Run.fromState({ ...r.toState(), areas: ['attic:gone'] }, AREAS)).toBeNull();
  });

  it('moves an older save up to the current format through each migration in turn', () => {
    const r = start();
    const old = { ...r.toState(), version: RUN_VERSION - 1, coins: undefined, purse: 7 };
    const steps = { [RUN_VERSION - 1]: (s: Record<string, unknown>) => ({ ...s, coins: s.purse, purse: undefined }) };
    const moved = migrateRun(old, steps) as Record<string, unknown>;
    expect(moved.version).toBe(RUN_VERSION);
    expect(moved.coins).toBe(7);
    expect(migrateRun({ ...r.toState(), version: RUN_VERSION - 1 }, {})).toBeNull();
    expect(migrateRun({ ...r.toState(), version: RUN_VERSION + 1 }, steps)).toBeNull();
  });

  it('giving up ends the run as not won, from the map, the shop or mid-stop', () => {
    for (const where of ['map', 'shop', 'playing'] as const) {
      const r = start();
      if (where !== 'map') r.beginStop({ level: {}, undos: 0 } as never);
      if (where === 'shop') r.finishStop(tally({ stars: 3 }));
      expect(r.state.status).toBe(where);
      r.giveUp();
      expect(r.state.status).toBe('lost');
      expect(r.state.level).toBeNull();
      expect(r.isOver).toBe(true);
    }
  });
});

describe('bought tools only add options', () => {
  it('a level stays solvable with 3 stars after Bigger tray and Wider counter are added', () => {
    const gen = new LevelGenerator(CATALOG, KITCHEN.pool, { playouts: 4 });
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1e6 }), (seed) => {
        const r = start(['narrow_counter']);
        const { spec, witness } = gen.generate(`w:${seed}`, r.profileFor(2));
        r.state.tools = { bigger_tray: 2, wider_counter: 1 };
        const plain = Level.fromSpec(spec);
        const boosted = Level.fromSpec(r.withTools(spec));
        for (const id of witness) {
          const dests = plain.destinations(id);
          const dest: Destination = dests.length ? { basket: dests[0]! } : 'tray';
          plain.place(id, dest);
          if (boosted.place(id, dest)[0]?.type === 'blocked') return false;
        }
        return boosted.isComplete && boosted.stars === 3;
      }),
      { numRuns: 25 },
    );
  });
});

describe('trinket stacks', () => {
  it('every stack makes solvable levels, and hotter stacks are harder for the casual player', () => {
    const gen = new LevelGenerator(CATALOG, KITCHEN.pool, { playouts: 30 });
    const grader = new Grader(60);
    const stacks = [[], ['cozy_blanket'], ['small_tray'], ['small_tray', 'narrow_counter'], ['small_tray', 'narrow_counter', 'deep_clean', 'look_alikes']];
    const rates: number[] = [];
    for (const stack of stacks) {
      let sum = 0;
      for (const seed of ['a', 'b', 'c']) {
        const r = start(stack, null, seed);
        const p = r.profileFor(2);
        const { spec, witness } = gen.generate(r.seedFor(2), p);
        const lv = Level.fromSpec(spec);
        for (const id of witness) lv.tap(id);
        expect(lv.isComplete && lv.stars === 3).toBe(true);
        sum += grader.grade(Level.fromSpec(spec), Rng.fromString(seed)).threeStarRate;
      }
      rates.push(sum / 3);
    }
    // Cozy (heat -1) easiest or close to plain; the hottest stack hardest of all.
    expect(rates[4]!).toBeLessThan(rates[0]!);
    expect(rates[3]!).toBeLessThan(rates[1]!);
  });
});

describe('the house plan', () => {
  const ready = (id: string) => id === 'living_room';

  it('starts with one trinket slot, the starter tools and no perks', () => {
    const m = new Meta(new MemoryStore(), ready);
    expect(m.slots).toBe(1);
    expect(m.tools).toContain('undo');
    expect(m.tools).not.toContain('neat_freak');
    expect(m.perks).toEqual([]);
    expect(m.rooms).toEqual(['kitchen']);
  });

  it('spends keepsakes, needs a node before the one after it, and opens rooms only once drawn', () => {
    const m = new Meta(new MemoryStore(), ready);
    expect(m.buy('slot_2')).toBe(false);
    m.awardKeepsakes('kitchen:counter', 3, 8);
    expect(m.points).toBe(5);
    expect(m.check(PLAN.find((n) => n.id === 'slot_3')!)).toBe('locked');
    expect(m.buy('slot_2')).toBe(true);
    expect(m.slots).toBe(2);
    expect(m.points).toBe(3);
    expect(m.check(PLAN.find((n) => n.id === 'room_bathroom')!)).toBe('soon');
    expect(m.buy('room_living_room')).toBe(true);
    expect(m.rooms).toEqual(['kitchen', 'living_room']);
  });

  it('holds feat nodes until the feat is done', () => {
    const m = new Meta(new MemoryStore());
    m.data.bonusKeepsakes = 10;
    expect(m.check(PLAN.find((n) => n.id === 'tool_neat_freak')!)).toBe('feat');
    m.noteStreak(5);
    expect(m.buy('tool_neat_freak')).toBe(true);
    expect(m.tools).toContain('neat_freak');
  });

  it('equips trinkets up to the slots it has', () => {
    const m = new Meta(new MemoryStore());
    expect(m.toggleTrinket('small_tray')).toBe(true);
    expect(m.toggleTrinket('long_lease')).toBe(false);
    expect(m.toggleTrinket('small_tray')).toBe(true);
    expect(m.data.equipped).toEqual([]);
  });

  it('fills the recipe box and reports only new finds', () => {
    const m = new Meta(new MemoryStore());
    expect(m.find(['apple', 'teapot'])).toEqual(['apple', 'teapot']);
    expect(m.find(['apple', 'egg'])).toEqual(['egg']);
  });

  it('every plan node points at something real', () => {
    const rooms = new Set([...RUN_ROOMS.slice(1), ...FUTURE_ROOMS].map((r) => r.id));
    for (const n of PLAN) {
      for (const r of n.requires) expect(PLAN.some((x) => x.id === r)).toBe(true);
      const u = n.unlock;
      if (u.type === 'tool') expect(toolById(u.id)).toBeTruthy();
      if (u.type === 'trinket') expect(TRINKETS.some((t) => t.id === u.id)).toBe(true);
      if (u.type === 'room') expect(rooms.has(u.id)).toBe(true);
    }
  });
});

describe('furniture styles', () => {
  it('every room has two styles to buy, after the room itself', () => {
    for (const room of RUN_ROOMS)
      for (const style of ['b', 'c']) {
        const node = PLAN.find((n) => n.id === `style_${room.id}_${style}`);
        expect(node, `${room.id} ${style}`).toBeDefined();
        expect(node!.branch).toBe('Furniture');
        expect(node!.requires).toEqual(room.id === 'kitchen' ? [] : [`room_${room.id}`]);
      }
  });

  it('a bought style can be picked; a save keeps the pick and drops nonsense', () => {
    const m = new Meta(new MemoryStore());
    expect(m.styleFor('kitchen')).toBe('a');
    expect(m.chooseStyle('kitchen', 'b')).toBe(false);
    m.data.bonusKeepsakes = 10;
    expect(m.buy('style_kitchen_b')).toBe(true);
    expect(m.stylesFor('kitchen')).toEqual(['a', 'b']);
    expect(m.chooseStyle('kitchen', 'b')).toBe(true);
    expect(m.styleFor('kitchen')).toBe('b');
    expect(Meta.clean(JSON.parse(JSON.stringify(m.data))).furniture).toEqual({ kitchen: 'b' });
    expect(Meta.clean({ ...m.data, furniture: { kitchen: 'zz', nowhere: 'b', study: 7 } }).furniture).toEqual({});
    const other = Meta.clean({ ...m.data, furniture: {}, bought: [] });
    expect(Meta.merge(other, m.data).furniture).toEqual({ kitchen: 'b' });
    expect(m.chooseStyle('kitchen', 'a')).toBe(true);
    expect(m.styleFor('kitchen')).toBe('a');
  });

  it('a style shows as coming soon until its art is in', () => {
    const m = new Meta(new MemoryStore(), () => true, (room, style) => !(room === 'kitchen' && style === 'c'));
    m.data.bonusKeepsakes = 10;
    expect(m.check(PLAN.find((n) => n.id === 'style_kitchen_c')!)).toBe('soon');
    expect(m.check(PLAN.find((n) => n.id === 'style_kitchen_b')!)).toBe('ok');
  });
});


describe('the route', () => {
  const play = (r: Run, stars = 3) => {
    r.beginStop({ level: { trayCapacity: 4, window: 3, pile: [], parked: [], tray: [], baskets: [], overflows: 0, rescued: false }, undos: 0 });
    return r.finishStop(tally({ stars }));
  };

  it('lays out a row of two or three stops for each stop of the run, the final one alone, every stop reachable', () => {
    fc.assert(
      fc.property(fc.integer({ min: 2, max: 10 }), fc.string(), fc.boolean(), (stops, seed, gentle) => {
        const route = makeRoute(KITCHEN.areas, stops, Rng.fromString(seed), gentle);
        expect(route.length).toBe(stops);
        expect(route[stops - 1]!.length).toBe(1);
        route.forEach((row, i) => {
          if (i < stops - 1) expect(row.length === 2 || row.length === 3).toBe(true);
          for (const n of row) expect(KITCHEN.areas.some((a) => a.id === n.area)).toBe(true);
          for (let j = 1; j < row.length; j++) expect(row[j]!.area).not.toBe(row[j - 1]!.area);
          if (i < stops - 1) {
            for (const n of row) expect(n.next.length).toBeGreaterThan(0);
            for (let k = 0; k < route[i + 1]!.length; k++) expect(row.some((n) => n.next.includes(k))).toBe(true);
          }
        });
        if (gentle) expect(route.flat().some((n) => n.tag === 'messy')).toBe(false);
        expect(makeRoute(KITCHEN.areas, stops, Rng.fromString(seed), gentle)).toEqual(route);
      }),
      { numRuns: 60 },
    );
  });

  it('lets you pick the next stop only from those your path reaches, and the pick sets the room', () => {
    const r = start();
    const first = r.choicesAt();
    expect(first.length).toBeGreaterThanOrEqual(2);
    const pick = first[first.length - 1]!;
    expect(r.choose(pick)).toBe(true);
    expect(r.area).toBe(r.state.route![0]![pick]!.area);
    play(r);
    r.leaveShop();
    expect(r.choicesAt()).toEqual(r.state.route![0]![pick]!.next);
    const off = r.state.route![1]!.map((_, i) => i).find((i) => !r.choicesAt().includes(i));
    if (off !== undefined) expect(r.choose(off)).toBe(false);
    // Saved and loaded, the route and the path come back as they were.
    const back = Run.fromState(r.toState(), AREAS)!;
    expect(back.state.route).toEqual(r.state.route);
    expect(back.choicesAt()).toEqual(r.choicesAt());
  });

  it('badges change the stop: Extra messy is harder and pays more, Light tidy is easier and pays half', () => {
    const r = start();
    const n = r.state.route![0]![r.state.path![0]!]!;
    n.tag = 'plain';
    const plainPay = r.coinsFor(tally({ stars: 3, combos: 2 }));
    const plainT = r.profileFor().t;
    n.tag = 'messy';
    expect(r.coinsFor(tally({ stars: 3, combos: 2 }))).toBe(Math.round(plainPay * 1.5));
    expect(r.profileFor().t).toBeGreaterThan(plainT);
    n.tag = 'light';
    expect(r.coinsFor(tally({ stars: 3, combos: 2 }))).toBe(Math.round(plainPay * 0.5));
    expect(r.profileFor().t).toBeLessThan(plainT);
  });

  it('a Yard sale stop opens a bigger, cheaper shop; a Helping hand stop gives a spare life; an Heirloom gives one tool free for 3 stars', () => {
    const plain = start();
    plain.state.route![0]![plain.state.path![0]!]!.tag = 'plain';
    play(plain);
    const sale = start();
    sale.state.route![0]![sale.state.path![0]!]!.tag = 'yard_sale';
    play(sale);
    expect(sale.state.offers.length).toBe(plain.state.offers.length + 2);
    const priceOf = (r: Run, id: string) => r.state.offers.find((o) => o.toolId === id)?.price;
    for (const o of sale.state.offers) {
      const p = priceOf(plain, o.toolId);
      if (p !== undefined) expect(o.price).toBe(p - 1);
    }
    const help = start();
    help.state.route![0]![help.state.path![0]!]!.tag = 'helper';
    play(help);
    expect(help.state.lives).toBe(1);
    help.state.lives = MAX_LIVES;
    help.leaveShop();
    help.state.route![1]![help.state.path![1]!]!.tag = 'helper';
    play(help);
    expect(help.state.lives).toBe(MAX_LIVES);
    const heir = start();
    heir.state.route![0]![heir.state.path![0]!]!.tag = 'heirloom';
    play(heir, 3);
    expect(heir.heirloomEarned).toBe(true);
    // Any one offer is free, even with no coins; taking it puts the rest back to their prices.
    heir.state.coins = 0;
    expect(heir.state.offers.every((o) => o.price === 0)).toBe(true);
    expect(heir.buy(0)).toBe(true);
    expect(heir.state.offers.slice(1).every((o) => o.price > 0)).toBe(true);
    expect(heir.buy(1)).toBe(false);
    // A reroll before taking it keeps the gift; leaving the shop drops it.
    const keep = start();
    keep.state.route![0]![keep.state.path![0]!]!.tag = 'heirloom';
    play(keep, 3);
    keep.state.coins = 2;
    keep.reroll();
    expect(keep.state.offers.every((o) => o.price === 0)).toBe(true);
    keep.leaveShop();
    expect(keep.state.freebie).toBeUndefined();
    const near = start();
    near.state.route![0]![near.state.path![0]!]!.tag = 'heirloom';
    play(near, 2);
    expect(near.heirloomEarned).toBe(false);
  });

  it('a run saved before routes plays on in a straight line, one stop at a time', () => {
    const r = start();
    const old = r.toState() as unknown as Record<string, unknown>;
    delete old.route;
    delete old.path;
    const back = Run.fromState(old, AREAS)!;
    expect(back.choicesAt()).toEqual([0]);
    expect(back.tagAt().id).toBe('plain');
    expect(back.area).toBe(r.state.areas[0]);
    // A route that doesn't fit the run is dropped rather than trusted.
    const bad = { ...r.toState(), route: [[{ area: 'nowhere', tag: 'plain', next: [] }]] };
    expect(Run.fromState(bad, AREAS)!.state.route).toBeUndefined();
  });
});

describe('tools that combo', () => {
  const play = (r: Run) => r.beginStop({ level: { trayCapacity: 4, window: 3, pile: [], parked: [], tray: [], baskets: [], overflows: 0, rescued: false }, undos: 0 });
  const plainStop = (r: Run) => {
    r.state.route![0]![r.state.path![0]!]!.tag = 'plain';
    return r;
  };

  it('Sorting tray keeps the streak through a park; the tally counts tray-to-basket moves and one-family baskets', () => {
    const closes = (s: Scorer, from: number) => [0, 1, 2, 3].map((i) => s.record([{ type: 'basketClosed', basketId: from + i }]));
    const plain = new Scorer(() => 'x');
    plain.record([{ type: 'basketClosed', basketId: 0 }, { type: 'basketClosed', basketId: 1 }]);
    plain.record([{ type: 'toTray', itemId: 1 }]);
    closes(plain, 2);
    expect(plain.result().combos).toBe(1);
    const sorted = new Scorer(() => 'x', undefined, { parkKeepsStreak: true, isSet: (id) => id % 2 === 0 });
    sorted.record([{ type: 'basketClosed', basketId: 0 }, { type: 'basketClosed', basketId: 1 }]);
    sorted.record([{ type: 'toTray', itemId: 1 }]);
    expect(sorted.record([{ type: 'basketClosed', basketId: 2 }, { type: 'basketClosed', basketId: 3 }])).toBe(4);
    sorted.record([{ type: 'trayToBasket', itemId: 1, basketId: 4, slot: 0 }]);
    expect(sorted.result()).toMatchObject({ parks: 1, fromTray: 1, sets: 2, bestStreak: 4 });
  });

  it('Pack rat, Matching set and Overtime add their coins; Elbow grease makes Extra messy stops pay double', () => {
    const base = plainStop(start(['small_tray']));
    play(base);
    const t = tally({ stars: 3, combos: 1, fromTray: 4, sets: 2 } as never);
    // 3 + 3 stars + 1 combo, at workload 2 (×1.4).
    expect(base.coinsFor(t)).toBe(Math.round(7 * 1.4));
    const r = plainStop(start(['small_tray']));
    play(r);
    r.state.tools.pack_rat = 1;
    expect(r.coinsFor(t)).toBe(Math.round((7 + 2) * 1.4));
    r.state.tools.matching_set = 1;
    expect(r.coinsFor(t)).toBe(Math.round((7 + 2 + 6) * 1.4));
    // Overtime's coin per point of workload comes on top, after the workload bonus, so it grows evenly.
    r.state.tools.overtime = 1;
    expect(r.coinsFor(t)).toBe(Math.round((7 + 2 + 6) * 1.4) + 2);
    const messy = start();
    messy.state.route![0]![messy.state.path![0]!]!.tag = 'messy';
    play(messy);
    const once = messy.coinsFor(tally({ stars: 3 }));
    messy.state.tools.elbow_grease = 1;
    expect(messy.coinsFor(tally({ stars: 3 }))).toBe(Math.round((once / 1.5) * 2));
  });

  it('Overtime pays one coin a stop per point of workload, however high spring cleaning takes it', () => {
    for (const spring of [0, 4, 12]) {
      const r = plainStop(Run.start({ seed: 's1', trinkets: ['small_tray', 'narrow_counter'], perk: null, areas: KITCHEN.areas, pool: TOOLS.map((t) => t.id), spring }));
      play(r);
      const t = tally({ stars: 3, combos: 1 } as never);
      const without = r.coinsFor(t);
      r.state.tools.overtime = 1;
      expect(r.coinsFor(t) - without, `spring ${spring}`).toBe(Math.max(0, r.heat));
    }
  });

  it('a gained charge stops at what a run can hold, and the shop knows what a tool goes with', () => {
    const r = start(['look_alikes']);
    for (let i = 0; i < 8; i++) r.gain('magnifier');
    expect(r.held('magnifier')).toBe(toolById('magnifier')!.max);
    expect(r.pairsHeld('matching_set')).toContain('look_alikes');
    r.state.tools.neat_freak = 1;
    expect(r.pairsHeld('clean_streak')).toEqual(expect.arrayContaining(['neat_freak', 'magnifier']));
    expect(r.pairsHeld('pack_rat')).toEqual([]);
  });

  it('every tool a tool pairs with is a real tool, house rule or badge', () => {
    const known = new Set([...TOOLS.map((t) => t.id), ...TRINKETS.map((t) => t.id), 'messy', 'light', 'yard_sale', 'heirloom', 'helper']);
    for (const t of TOOLS) for (const p of t.pairs ?? []) expect(known.has(p), `${t.id} -> ${p}`).toBe(true);
  });
});

describe('spring cleaning', () => {
  it('is bought with keepsakes, a level at a time, each a keepsake dearer, and never runs out', () => {
    const m = new Meta(new MemoryStore());
    m.data.bonusKeepsakes = 200;
    const before = m.points;
    for (let i = 0; i < 12; i++) {
      const node = m.springNode;
      expect(node.cost).toBe(3 + i);
      expect(m.check(node)).toBe('ok');
      expect(m.buy(node.id)).toBe(true);
    }
    expect(m.data.spring).toBe(12);
    expect(before - m.points).toBe([...Array(12).keys()].reduce((s, i) => s + 3 + i, 0));
    expect(m.plan.some((n) => n.id === m.springNode.id)).toBe(true);
    m.data.bonusKeepsakes = 0;
    expect(m.check(m.springNode)).toBe('points');
    // Chosen per run, up to what's bought; it survives a reload.
    m.setSpring(5);
    expect(m.data.springOn).toBe(5);
    m.setSpring(99);
    expect(m.data.springOn).toBe(12);
    const back = new Meta(new MemoryStore());
    back.data = Meta.clean(JSON.parse(JSON.stringify(m.data)));
    expect(back.data.spring).toBe(12);
  });

  it('adds workload on top of the house rules: harder stops, more coins, and keepsakes past workload 8', () => {
    const base = Run.start({ seed: 's', trinkets: ['small_tray', 'narrow_counter', 'quick_tidy', 'deep_clean', 'look_alikes'], perk: null, areas: KITCHEN.areas, pool: [] });
    const spring = Run.start({ seed: 's', trinkets: ['small_tray', 'narrow_counter', 'quick_tidy', 'deep_clean', 'look_alikes'], perk: null, areas: KITCHEN.areas, pool: [], spring: 4 });
    // Look-alikes adds no workload until the Kitchen has look-alikes to add.
    expect(base.heat).toBe(7);
    expect(spring.heat).toBe(11);
    expect(spring.multiplier).toBeCloseTo(coinMultiplier(11));
    expect(spring.profileFor(1).t).toBeGreaterThan(base.profileFor(1).t);
    expect(Run.fromState(spring.toState(), AREAS)!.heat).toBe(11);
    const m = new Meta(new MemoryStore());
    expect(m.awardKeepsakes('kitchen:counter', 3, 12)).toBe(7);
  });
});

describe('a run with a big room', () => {
  const areas = RUN_ROOMS.slice(0, 3).flatMap((r) => r.areas);
  const start = (extra: Partial<Parameters<typeof Run.start>[0]> = {}) =>
    Run.start({ seed: 'big', trinkets: [], perk: null, areas, pool: TOOLS.map((t) => t.id), big: 'kitchen:counter', ...extra });

  it('has three stops: short ones either side of two ways into the big room', () => {
    const r = start();
    const route = r.state.route!;
    expect(route.length).toBe(3);
    expect(route[1]!.length).toBe(2);
    expect(route[1]!.every((n) => n.area === 'kitchen:counter')).toBe(true);
    expect(route[1]![0]!.tag === 'plain' && route[1]![1]!.tag === 'plain').toBe(false);
    for (const i of [0, 2]) expect(route[i]!.every((n) => n.area !== 'kitchen:counter')).toBe(true);
    // Longer and shorter runs keep the big room near the middle.
    expect(start({ trinkets: ['long_lease'] }).state.route!.length).toBe(6);
    expect(start({ trinkets: ['quick_tidy'] }).state.route!.length).toBe(2);
  });

  it('opens the shop at the big room\'s breaks, goes back to it, and pays about as much as the stops it stands for', () => {
    const r = start();
    const tally = (combos: number, stars = 0) => ({ stars, combos, bestStreak: 4, parks: 3, sweets: 0, kinds: [] });
    r.beginStop({} as never);
    r.finishStop(tally(0, 3));
    r.leaveShop();
    expect(r.isBig).toBe(true);
    r.beginStop({ level: {} } as never);
    const before = r.state.coins;
    const a = r.breakStop(tally(1));
    expect(r.state.status).toBe('shop');
    expect(r.state.midway).toBe(true);
    expect(r.state.offers.length).toBeGreaterThan(0);
    r.leaveShop();
    expect(r.state.status).toBe('playing');
    expect(r.state.stop).toBe(1);
    const b = r.breakStop(tally(1));
    r.leaveShop();
    // The end pays only what came after the last break: no combo paid twice.
    const c = r.finishStop(tally(2, 3));
    expect(r.state.results[1]!.coins).toBe(a + b + c);
    expect(r.state.coins - before).toBe(a + b + c);
    // Three breaks' worth plus one more base: like the four short stops it stands for.
    const p = r.state.results[1]!.tag === 'messy' ? 1.5 : r.state.results[1]!.tag === 'light' ? 0.5 : 1;
    expect(a + b + c).toBe(Math.round((BASE_PAY + 1) * p) + Math.round(BASE_PAY * p) + Math.round((BASE_PAY + 3 + 1) * p) + BASE_PAY);
    expect(r.state.status).toBe('shop');
    expect(r.state.midway).toBeUndefined();
  });

  it('reads back a run saved partway through the big room', () => {
    const r = start();
    r.beginStop({} as never);
    r.finishStop({ stars: 3, combos: 0, bestStreak: 0, parks: 0, sweets: 0, kinds: [] });
    r.leaveShop();
    r.beginStop({ level: {} } as never);
    r.breakStop({ stars: 0, combos: 1, bestStreak: 4, parks: 0, sweets: 0, kinds: [] });
    const back = Run.fromState(JSON.parse(JSON.stringify(r.toState())), new Set(areas.map((a) => a.id)))!;
    expect(back.state.midway).toBe(true);
    expect(back.state.breaks).toBe(1);
    expect(back.state.big).toBe('kitchen:counter');
  });
});

describe('keepsakes from a big room', () => {
  it('3 stars there earn as many keepsakes as the short stops it stands for, once each, and the room still reads as tidied', () => {
    const m = new Meta(new MemoryStore());
    expect(m.awardKeepsakes('kitchen:counter', 3, 0, BIG_UNITS)).toBe(BIG_UNITS);
    expect(m.awardKeepsakes('kitchen:counter', 3, 0, BIG_UNITS)).toBe(0);
    expect(m.hasKeepsake('kitchen:counter')).toBe(true);
  });
});

describe('a run that is the big Kitchen', () => {
  const areas = KITCHEN.areas;
  const start = (extra: Partial<Parameters<typeof Run.start>[0]> = {}) =>
    Run.start({ seed: 'only', trinkets: [], perk: null, areas, pool: TOOLS.map((t) => t.id), big: 'kitchen:counter', only: true, plans: ['b', 'c', 'a'], ...extra });
  const tally = (combos: number, stars = 0) => ({ stars, combos, bestStreak: 4, parks: 3, sweets: 0, kinds: [] });

  it('is one stop, the big Kitchen, with no choice to make; Long lease adds a harder second Kitchen and Quick tidy makes it smaller', () => {
    const r = start();
    expect(r.state.areas).toEqual(['kitchen:counter']);
    expect(r.choicesAt()).toEqual([0]);
    expect(r.isBig).toBe(true);
    expect(r.isFinal).toBe(true);
    expect(r.planFor()).toBe('b');
    expect(r.state.small).toBeUndefined();
    const t0 = r.profileFor().t;
    expect(t0).toBeGreaterThan(0.3);
    const long = start({ trinkets: ['long_lease'] });
    expect(long.state.areas).toEqual(['kitchen:counter', 'kitchen:counter']);
    expect(long.planFor(1)).toBe('c');
    expect(long.profileFor(1).t).toBeGreaterThan(long.profileFor(0).t);
    const quick = start({ trinkets: ['quick_tidy'] });
    expect(quick.state.areas.length).toBe(1);
    expect(quick.state.small).toBe(true);
    expect(quick.profileFor().t).toBeGreaterThan(t0);
    // A smaller cut earns half the big room's keepsakes.
    quick.beginStop({ level: {} } as never);
    expect(quick.keepsakeWorth).toBe(BIG_UNITS / 2);
    // A first run is gentler.
    expect(start({ gentle: true }).profileFor().t).toBeLessThan(t0);
  });

  it('pays more at its breaks, since the room is the whole run, and a third with no spill earns one free tool, once', () => {
    const r = start();
    r.beginStop({ level: {} } as never);
    const a = r.breakStop(tally(1), 0);
    expect(a).toBe(2 * BASE_PAY + 1);
    expect(r.state.freebie).toBe(true);
    expect(r.state.offers.every((o) => o.price === 0)).toBe(true);
    r.leaveShop();
    expect(r.state.status).toBe('playing');
    r.breakStop(tally(1), 0);
    expect(r.state.freebie).toBeUndefined();
    r.leaveShop();
    r.finishStop(tally(2, 3));
    expect(r.state.status).toBe('won');
  });

  it("a spare life keeps the room going instead of skipping it", () => {
    const r = start({ trinkets: ['second_wind'] });
    r.beginStop({ level: {} } as never);
    expect(r.canCarryOn).toBe(true);
    expect(r.carryOn()).toBe(true);
    expect(r.state.lives).toBe(0);
    expect(r.state.status).toBe('playing');
    expect(r.canCarryOn).toBe(false);
  });

  it('keeps its plans and smaller room through a save', () => {
    const r = start({ trinkets: ['quick_tidy'] });
    const back = Run.fromState(JSON.parse(JSON.stringify(r.toState())), new Set(areas.map((a) => a.id)))!;
    expect(back.state.plans).toEqual(['b']);
    expect(back.state.small).toBe(true);
    expect(back.planFor()).toBe('b');
  });
});

describe('keepsakes from the big Kitchen', () => {
  it('are earned for each of its plans, so all three are worth tidying', () => {
    const m = new Meta(new MemoryStore());
    expect(m.awardKeepsakes('kitchen:counter/a', 3, 0, BIG_UNITS)).toBe(BIG_UNITS);
    expect(m.awardKeepsakes('kitchen:counter/b', 3, 0, BIG_UNITS)).toBe(BIG_UNITS);
    expect(m.awardKeepsakes('kitchen:counter/a', 3, 0, BIG_UNITS)).toBe(0);
  });
});
