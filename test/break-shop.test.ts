import { describe, expect, it } from 'vitest';
import type { LevelState } from '../src/core/Level';
import type { SessionState } from '../src/meta/PlaySession';
import { PlaySession } from '../src/meta/PlaySession';
import { Run } from '../src/run/Run';

const BIG = 'kitchen:counter';
const known = new Set([BIG]);
const tally = { stars: 0, combos: 0, bestStreak: 0, parks: 0, sweets: 0, kinds: [] };
const level = (trayCapacity: number, window: number): SessionState => ({
  level: { trayCapacity, window, pile: [], parked: [], tray: [], baskets: [{ wants: ['apple'], filled: [false] }], overflows: 0, rescued: false } as LevelState,
  undos: 0,
});

/** A Kitchen run with the shop open at its first break. */
function atBreak(opts: { tray?: number; window?: number; spills?: number; coins?: number } = {}): Run {
  const r = Run.start({ seed: 'x', trinkets: [], perk: null, areas: [{ id: BIG, name: 'Counter', background: 'bg_kitchen' }] as never, pool: ['undo', 'magnifier', 'bigger_tray', 'wider_counter'], big: BIG, only: true, plans: ['a'] });
  r.beginStop(level(opts.tray ?? 5, opts.window ?? 4));
  r.state.coins = opts.coins ?? 100;
  r.breakStop(tally, opts.spills ?? 1);
  return r;
}
/** Puts a tool on the first shelf place and buys it. */
function buy(r: Run, id: string, i = 0): void {
  r.state.offers[i] = { toolId: id, price: 5, sold: false };
  expect(r.buy(i)).toBe(true);
}

describe('what a break shop sells', () => {
  it('reaches the room in progress: tray, baskets and undos', () => {
    const r = atBreak();
    buy(r, 'bigger_tray', 0);
    buy(r, 'wider_counter', 1);
    buy(r, 'undo', 2);
    r.leaveShop();
    expect(r.state.level!.level.trayCapacity).toBe(6);
    expect(r.state.level!.level.window).toBe(5);
    expect(PlaySession.fromState(r.state.level!).undos).toBe(1);
  });

  it('is fitted once, however many breaks follow and however often the run is reloaded', () => {
    let r = atBreak();
    buy(r, 'bigger_tray');
    r.leaveShop();
    r = Run.fromState(r.toState(), known)!;
    r.breakStop(tally, 1);
    r.leaveShop();
    expect(r.state.level!.level.trayCapacity).toBe(6);
  });

  it('is given to a room from before 0.23.1 that was paid for and never got it', () => {
    const r = atBreak();
    r.leaveShop();
    const old = r.toState();
    old.tools = { bigger_tray: 1, undo: 2 };
    delete old.fitted;
    const back = Run.fromState(old, known)!;
    expect(back.state.level!.level.trayCapacity).toBe(6);
    expect(back.state.level!.undos).toBe(2);
    expect(Run.fromState(back.toState(), known)!.state.level!.level.trayCapacity).toBe(6);
  });

  it('never offers a tool that could not do anything', () => {
    for (let i = 0; i < 12; i++) {
      const r = atBreak({ tray: 7, window: 5 });
      for (let k = 0; k <= i; k++) r.reroll();
      expect(r.state.offers.map((o) => o.toolId).filter((id) => id === 'bigger_tray' || id === 'wider_counter')).toEqual([]);
    }
  });
});

describe('giving a thing back', () => {
  it('refunds exactly what it cost', () => {
    const r = atBreak();
    const before = { coins: r.state.coins, tools: { ...r.state.tools } };
    buy(r, 'magnifier');
    expect(r.state.coins).toBe(before.coins - 5);
    expect(r.giveBack(0)).toBe(true);
    expect({ coins: r.state.coins, tools: r.state.tools }).toEqual(before);
    expect(r.giveBack(0)).toBe(false);
  });

  it('gives the free pick back with a free thing', () => {
    const r = atBreak({ spills: 0 });
    const usual = r.state.offers.map((o) => o.free);
    expect(r.state.offers.every((o) => o.price === 0)).toBe(true);
    r.buy(0);
    expect(r.state.offers[1]!.price).toBe(usual[1]);
    r.buy(1);
    const coins = r.state.coins;
    r.giveBack(0);
    expect(r.state.freebie).toBe(true);
    expect(r.state.coins).toBe(coins);
    expect(r.state.offers[0]!.price).toBe(0);
    r.giveBack(1);
    expect(r.state.coins).toBe(coins + usual[1]!);
    expect(r.state.offers.map((o) => o.price)).toEqual(r.state.offers.map(() => 0));
    expect(r.state.offers.map((o) => o.free)).toEqual(usual);
  });

  it('ends when the shop is left', () => {
    const r = atBreak();
    buy(r, 'undo');
    r.leaveShop();
    expect(r.giveBack(0)).toBe(false);
  });
});
