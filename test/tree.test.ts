import { describe, expect, it } from 'vitest';
import { Basket } from '../src/core/Basket';
import { BasketQueue } from '../src/core/BasketQueue';
import { KITCHEN } from '../src/data/rooms';
import { SHOP_STOCK, toolById, TOOLS } from '../src/data/tools';
import { furnishingById } from '../src/data/furnishings';
import { JAR, levelIn, TREE, treeById } from '../src/data/tree';
import { trinketById } from '../src/data/trinkets';
import { emptyMeta, Meta } from '../src/meta/Meta';
import { MemoryStore } from '../src/meta/Store';
import { Rng } from '../src/gen/Rng';
import { payFor } from '../src/run/Pay';
import { Run } from '../src/run/Run';

const areas = KITCHEN.areas;
const known = new Set(areas.map((a) => a.id));
const start = (tree: Record<string, number> | undefined, trinkets: string[] = []) =>
  Run.start({ seed: 'tree', trinkets, perk: null, areas, pool: SHOP_STOCK, big: 'kitchen:counter', only: true, plans: ['a', 'b', 'c'], turned: true, turnedSet: 4, sorting: true, singles: true, eye: true, two: true, dealt: true, ...(tree ? { tree } : {}) });
const tally = (stars = 0) => ({ stars, combos: 0, bestStreak: 0, parks: 0, sweets: 0, kinds: [] });
const again = (r: Run) => Run.fromState(JSON.parse(JSON.stringify(r.toState())), known)!;
const spec = { trayCapacity: 5, window: 3 } as never;
const board = (r: Run) => {
  const s = r.withTools(spec) as unknown as { trayCapacity: number; window: number };
  return [s.trayCapacity, s.window];
};
const saved = (data: object) => {
  const store = new MemoryStore();
  store.save('meta', JSON.stringify(data));
  return new Meta(store);
};
const old = (o: object = {}) => ({ version: 1, bought: [], equipped: [], perk: null, found: [], keepsakes: [], bonusKeepsakes: 0, fromStars: 0, records: { runs: 5, runsWon: 4, bestHeat: 2, bestStreak: 3, bestCoins: 20 }, spring: 0, springOn: 0, ...o });
const rich = (points = 1000) => {
  const m = new Meta(new MemoryStore());
  m.data.bonusKeepsakes = points;
  return m;
};
/** Buys everything there is, in whatever order it can be had. */
function growAll(m: Meta): void {
  for (let i = 0; i < 200; i++) if (!TREE.some((n) => m.grow(n.id))) return;
}

describe('the upgrade tree', () => {
  it('every branch grows from another or from the trunk, gives something real, and has a price for each level', () => {
    expect(new Set(TREE.map((n) => n.id)).size).toBe(TREE.length);
    for (const n of TREE) {
      if (n.from) expect(treeById(n.from), n.id).toBeTruthy();
      if (n.charm) expect(trinketById(n.charm), n.id).toBeTruthy();
      expect(!!n.helps || !!n.charm || !!n.hooks || !!furnishingById(n.id), n.id).toBe(true);
      n.levels.forEach((l, i) => {
        expect(l.says.length, l.says).toBeGreaterThan(3);
        if (i >= (n.free ?? 0)) expect(l.cost, `${n.id} ${i + 1}`).toBeGreaterThan(0);
        if (i > 0) expect(l.cost).toBeGreaterThan(n.levels[i - 1]!.cost);
      });
    }
  });

  it('leaves a finger’s width between any two branches', () => {
    for (const a of TREE) for (const b of TREE) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.id} ${b.id}`).toBeGreaterThan(47);
  });

  it('a charm is earned over a few runs, more the further along its bough, and nothing takes much longer than any other', () => {
    // An ordinary run pays 3, and the first one 1.
    for (const n of TREE.filter((t) => t.charm && !t.free)) {
      const cost = n.levels[0]!.cost;
      expect(cost, n.id).toBeGreaterThanOrEqual(8);
      const from = n.from && treeById(n.from)!;
      if (from) expect(cost, n.id).toBeGreaterThan(from.levels[0]!.cost);
    }
    // The Fridge, last of the furniture, is the dearest: about seven ordinary runs.
    for (const n of TREE) for (const l of n.levels) expect(l.cost, n.id).toBeLessThanOrEqual(n.id === 'fridge' ? 22 : 20);
    expect(treeById('undo')!.levels[0]!.cost).toBe(1);
  });

  it('what was bought at an older price stays bought at it', () => {
    const d = Meta.clean({ version: 2, tree: { deep_clean: 1, hooks: 2 }, paid: { deep_clean: 3, hooks: 9 }, bonusKeepsakes: 20 });
    const store = new MemoryStore();
    store.save('meta', JSON.stringify(d));
    const m = new Meta(store);
    expect(m.trinkets).toContain('deep_clean');
    expect(m.slots).toBe(3);
    expect(m.points).toBe(8);
  });

  it('the first run can buy the first branch, and a branch shows once what it grows from is owned', () => {
    const m = rich(1);
    const [undo, magnifier] = [treeById('undo')!, treeById('magnifier')!];
    expect(m.shown(undo)).toBe(true);
    expect(m.shown(magnifier)).toBe(false);
    expect(m.grow('magnifier')).toBe(false);
    expect(m.grow('undo')).toBe(true);
    expect(m.points).toBe(0);
    expect(m.shown(magnifier)).toBe(true);
    expect(m.canGrow(magnifier)).toBe(false);
    m.data.bonusKeepsakes += 2;
    expect(m.grow('magnifier')).toBe(true);
    expect(m.points).toBe(0);
  });

  it('levels cost more each time and stop at the last; what a save owns is read back', () => {
    const m = rich();
    const n = treeById('undo')!;
    for (const l of n.levels) {
      expect(m.nextLevel(n)).toEqual(l);
      expect(m.grow('undo')).toBe(true);
    }
    expect(m.nextLevel(n)).toBeNull();
    expect(m.grow('undo')).toBe(false);
    expect(m.spent).toBe(n.levels.reduce((s, l) => s + l.cost, 0));
    const back = Meta.clean(JSON.parse(JSON.stringify(m.data)));
    expect(back.tree).toEqual({ undo: 3 });
    expect(back.paid).toEqual(m.data.paid);
    // Levels this version doesn't have, and branches it doesn't know, are dropped.
    expect(Meta.clean({ ...m.data, tree: { undo: 9, nowhere: 2, tray: -1 } }).tree).toEqual({ undo: 3 });
  });

  it('can be bought whole, once', () => {
    const m = rich();
    growAll(m);
    for (const n of TREE) expect(m.level(n.id), n.id).toBe(n.levels.length);
    expect(m.grow('cat')).toBe(false);
    expect(m.slots).toBe(5);
    expect(m.spent).toBe(TREE.reduce((s, n) => s + n.levels.reduce((a, l) => a + l.cost, 0), 0));
  });

  it('a new charm goes on by itself while there is a hook free, and never pushes another off', () => {
    const m = rich();
    m.grow('look_alikes');
    expect(m.level('look_alikes')).toBe(0);
    m.grow('deep_clean');
    expect(m.data.equipped).toEqual(['deep_clean']);
    m.grow('look_alikes');
    expect(m.trinkets).toContain('look_alikes');
    expect(m.data.equipped).toEqual(['deep_clean']);
  });

  it('two saves become one with the further grown branch of each', () => {
    const a = rich(100);
    a.grow('undo');
    a.grow('undo');
    const b = rich(60);
    b.grow('undo');
    b.grow('tray');
    const both = Meta.merge(a.data, b.data);
    expect(both.tree).toEqual({ undo: 2, tray: 1 });
    expect(both.paid).toEqual({ undo: 6, tray: 5 });
    expect(both.bonusKeepsakes).toBe(100);
  });
});

describe('a save from before the tree', () => {
  it('keeps the hooks, charms and helpers it paid for, at what it paid', () => {
    const m = saved(old({ bought: ['slot_2', 'slot_3', 'trinket_deep_clean', 'trinket_narrow_counter', 'tool_wider_counter', 'perk_toolbelt', 'perk_haggler', 'trinket_second_wind'], bonusKeepsakes: 50, equipped: ['deep_clean', 'narrow_counter'] }));
    expect(m.slots).toBe(3);
    expect(m.data.equipped).toEqual(['deep_clean', 'narrow_counter']);
    expect(m.helpers).toEqual({ undo: 1, magnifier: 1, broom: 1, tray: 1, shelf: 1 });
    // The Haggler was for the shop there was: its 2 keepsakes are back.
    expect(m.points).toBe(50 - (2 + 4 + 1 + 2 + 3 + 2 + 2));
    expect(new Meta((m as unknown as { store: MemoryStore }).store).points).toBe(m.points);
  });

  it('gets back what it spent on tools that only made coins, Pocket change and spring cleaning', () => {
    const m = saved(old({ bought: ['tool_sweet_tooth', 'tool_sorting_tray', 'tool_overtime', 'tool_neat_freak', 'tool_clean_streak', 'perk_pocket_change'], bonusKeepsakes: 20, spring: 3, springOn: 2, perk: 'pocket_change' }));
    expect(m.points).toBe(20);
    expect(m.spent).toBe(0);
  });

  it('gives the Cozy blanket’s tray slot to anyone who has finished a run, for nothing, and takes the blanket off its hook', () => {
    const m = saved(old({ equipped: ['cozy_blanket'] }));
    expect(m.level('tray')).toBe(1);
    expect(m.spent).toBe(0);
    expect(m.data.equipped).toEqual([]);
    const fresh = saved(old({ records: { runs: 0 } }));
    expect(fresh.level('tray')).toBe(0);
    // Once saved by this version, nothing is given twice.
    const later = saved({ ...emptyMeta(), records: { runs: 9 } });
    expect(later.level('tray')).toBe(0);
  });

  it('what Bargain hunter cost comes back, and keepsakes earned stay earned', () => {
    const m = saved(old({ bought: ['trinket_bargain_hunter'], keepsakes: ['kitchen:counter/a@0', 'kitchen:counter/b@0'], bonusKeepsakes: 3, fromStars: 1 }));
    expect(m.earned).toBe(6);
    expect(m.points).toBe(6);
    expect(m.hasKeepsake('kitchen:counter/a')).toBe(true);
  });

  it('keeps rooms and furniture styles', () => {
    const m = saved(old({ bought: ['room_living_room', 'style_kitchen_b'], bonusKeepsakes: 9 }));
    expect(m.data.bought).toEqual(['room_living_room', 'style_kitchen_b']);
    expect(m.points).toBe(9 - 3 - 2);
  });
});

describe('helpers in a run', () => {
  it('start tools and the spare life come from the levels owned, and in a run begun with it, the Haggler’s offers', () => {
    const r = start({ undo: 2, magnifier: 1, peek: 1, broom: 1, haggler: 2 });
    expect(r.state.tools).toEqual({ undo: 2, magnifier: 1, peek: 1 });
    expect(r.state.lives).toBe(1);
    expect(r.config.freeRerolls).toBe(1);
    expect(r.config.shopOffers).toBe(4);
    expect(start({ haggler: 1 }).config.shopOffers).toBe(3);
  });

  it('a bigger tray and a wider counter are added to the board, up to 7 slots and 5 baskets, with the shop’s on top', () => {
    expect(board(start({}))).toEqual([5, 3]);
    expect(board(start({ tray: 1 }))).toEqual([6, 3]);
    const r = start({ tray: 2, shelf: 1 });
    expect(board(r)).toEqual([7, 4]);
    r.gain('bigger_tray');
    r.gain('wider_counter');
    expect(board(r)).toEqual([7, 5]);
    expect(r.withTools({ trayCapacity: 7, window: 5 } as never)).toMatchObject({ trayCapacity: 7, window: 5 });
  });

  it('a charm outranks a helper: Small tray and Narrow counter hold whatever is owned', () => {
    const owned = { tray: 2, shelf: 1, undo: 1 };
    expect(board(start(owned, ['small_tray']))).toEqual([5, 4]);
    expect(board(start(owned, ['narrow_counter']))).toEqual([7, 3]);
    expect(start(owned, ['small_tray', 'narrow_counter']).held('undo')).toBe(1);
    // What the shop sells still counts.
    const r = start(owned, ['small_tray']);
    r.gain('bigger_tray');
    expect(board(r)).toEqual([6, 4]);
  });

  it('keeps what it started with: buying on the tree changes the next run, not this one', () => {
    const r = again(start({ tray: 1, list: 1, jar: 1, hooks: 2, nonsense: 4 }));
    expect(r.state.tree).toEqual({ tray: 1, list: 1, jar: 1 });
    expect(r.showsNext).toBe(true);
    expect(board(r)).toEqual([6, 3]);
  });
});

describe('what a run pays', () => {
  const play = (r: Run, breaks = 2) => {
    r.beginStop({ level: { trayCapacity: 5, window: 3 }, undos: 0 } as never);
    for (let i = 0; i < breaks; i++) {
      r.breakStop(tally());
      r.leaveShop();
    }
    return r;
  };

  it('a keepsake for each part, and its workload for the Kitchen', () => {
    const r = play(start({}, ['small_tray', 'deep_clean']));
    r.finishStop(tally(3));
    expect(r.state.status).toBe('won');
    expect(r.pay).toEqual({ parts: 3, workload: 4, jar: 0, total: 7 });
    expect(again(r).pay).toEqual(r.pay);
    // Stars change nothing: a Kitchen finished with a spill pays the same.
    const plain = play(start({}, ['small_tray', 'deep_clean']));
    plain.finishStop(tally(1));
    expect(plain.pay).toEqual(r.pay);
  });

  it('a lost run keeps what its parts earned, and so does one given up', () => {
    const lost = play(start({ jar: 2 }, ['small_tray']), 2);
    lost.state.coins = 60;
    lost.loseStop();
    expect(lost.pay).toEqual({ parts: 2, workload: 0, jar: 0, total: 2 });
    const left = play(start({}), 1);
    left.giveUp();
    expect(left.pay!.total).toBe(1);
    const none = play(start({}), 0);
    none.giveUp();
    expect(none.pay!.total).toBe(0);
  });

  it('every charm counts, however many; two Kitchens pay the workload twice', () => {
    const all = ['small_tray', 'narrow_counter', 'deep_clean', 'bottom_pile', 'look_alikes'];
    const r = play(start({}, all));
    expect(r.workload).toBe(11);
    r.finishStop(tally());
    expect(r.pay!.workload).toBe(11);
    const two = play(start({}, ['long_lease', 'deep_clean']));
    two.finishStop(tally());
    two.leaveShop();
    play(two);
    two.finishStop(tally());
    expect(two.pay).toEqual({ parts: 6, workload: 4, jar: 0, total: 10 });
  });

  it('the Cookie jar turns coins left over into keepsakes, three at the most', () => {
    const jar = (level: number, coins: number) => {
      const r = play(start({ jar: level }));
      r.finishStop(tally());
      r.state.coins = coins;
      return r.pay!.jar;
    };
    expect(jar(1, 9)).toBe(0);
    expect(jar(1, 20)).toBe(2);
    expect(jar(2, 20)).toBe(3);
    expect(jar(2, 500)).toBe(JAR.most);
    expect(payFor({ parts: 0, kitchens: 0, workload: 5, coins: 99, jar: 0 }).total).toBe(0);
  });

  it('a part done again after a restart pays once', () => {
    const r = play(start({}), 2);
    r.restartStop();
    play(r);
    r.finishStop(tally());
    expect(r.pay!.parts).toBe(3);
  });

  it('coins are the same at any workload, and the shop has none of the tools that only made them', () => {
    const easy = play(start({}), 0);
    const hard = play(start({}, ['small_tray', 'narrow_counter']), 0);
    expect(hard.breakStop(tally())).toBe(easy.breakStop(tally()));
    for (const id of SHOP_STOCK) expect(toolById(id), id).toBeTruthy();
    for (const id of ['neat_freak', 'sweet_tooth', 'pack_rat', 'matching_set', 'elbow_grease', 'overtime', 'sorting_tray']) expect(SHOP_STOCK).not.toContain(id);
    expect(new Meta(new MemoryStore()).tools).toEqual(SHOP_STOCK);
  });

  it('a run from before the tree keeps its rules to the end: coins by workload, keepsakes by stars', () => {
    const r = Run.start({ seed: 'before', trinkets: ['small_tray', 'cozy_blanket'], perk: 'toolbelt', areas, pool: TOOLS.map((t) => t.id), big: 'kitchen:counter', only: true, spring: 2 });
    expect(r.pay).toBeNull();
    expect(r.multiplier).toBeGreaterThan(1);
    const back = again(r);
    expect(back.state.trinkets).toEqual(['small_tray', 'cozy_blanket']);
    expect(back.state.pool).toContain('overtime');
    expect(back.state.perk).toBe('toolbelt');
    expect(back.state.tree).toBeUndefined();
    expect(back.pay).toBeNull();
  });
});

describe('keepsakes on the books', () => {
  it('a run is paid once it is over, and a spotless Kitchen flowers without paying again', () => {
    const m = new Meta(new MemoryStore());
    expect(m.recordRun(true, 5, 8)).toBe(8);
    expect(m.points).toBe(8);
    expect(m.data.records).toMatchObject({ runs: 1, runsWon: 1, bestHeat: 5 });
    expect(m.recordRun(false, 5, 2)).toBe(2);
    expect(m.points).toBe(10);
    m.noteTidied('kitchen:counter/a', 2);
    expect(m.hasKeepsake('kitchen:counter/a')).toBe(false);
    m.noteTidied('kitchen:counter/a', 3);
    m.noteTidied('kitchen:counter/a', 3);
    expect(m.hasKeepsake('kitchen:counter/a')).toBe(true);
    expect(m.data.tidied).toEqual(['kitchen:counter/a']);
    expect(m.points).toBe(10);
    expect(Meta.clean(JSON.parse(JSON.stringify(m.data))).tidied).toEqual(['kitchen:counter/a']);
  });

  it('a free level is owned without being bought', () => {
    expect(levelIn({}, treeById('small_tray')!)).toBe(1);
    expect(new Meta(new MemoryStore()).trinkets).toEqual(['long_lease', 'quick_tidy', 'second_look', 'small_tray']);
  });
});

describe('the Shopping list', () => {
  const cat = (id: number, c: string, n = 2, filled = 0) => new Basket(id, Array(n).fill(`cat:${c}`), Array.from({ length: n }, (_, i) => i < filled));

  it('names the basket that slides in next', () => {
    const q = new BasketQueue([cat(0, 'cups'), cat(1, 'fruit'), cat(2, 'bread'), cat(3, 'cloths')], 3);
    expect(q.next().map((b) => b.id)).toEqual([3]);
    expect(new BasketQueue([cat(0, 'cups')], 3).next()).toEqual([]);
  });

  it('names each it could be when one waits behind another of its kind, the one nearest to coming first', () => {
    const q = new BasketQueue([cat(0, 'cups', 3), cat(1, 'fruit', 3, 2), cat(2, 'cups'), cat(3, 'bread')], 2);
    // Fruit is one thing from full: bread comes, since cups are still on show. If cups close first, more cups do.
    expect(q.next().map((b) => b.id)).toEqual([3, 2]);
  });

  it('is always right: whatever slides in was on the list', () => {
    for (let s = 0; s < 40; s++) {
      const rng = Rng.fromString(`list${s}`);
      const q = new BasketQueue(Array.from({ length: 14 }, (_, i) => cat(i, 'abcde'[rng.int(5)]!, 1 + rng.int(3))), 2 + (s % 3));
      while (!q.isDone) {
        const was = q.visible();
        const said = q.next();
        const b = was[rng.int(was.length)]!;
        b.filled[b.filled.indexOf(false)] = true;
        for (const x of q.visible()) if (!was.includes(x)) expect(said.includes(x), `list ${s}`).toBe(true);
      }
    }
  });
});
