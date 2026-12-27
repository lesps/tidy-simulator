import { describe, expect, it } from 'vitest';
import { Level, type LevelLayout } from '../src/core/Level';
import { finishable } from '../src/core/TwoBaskets';

/** A row of things, none on another, with categories and one thing that also fits a second. */
function room(kinds: string[], baskets: string[][], window = 2, also: Record<string, string> = { tomato: 'fruit' }): Level {
  const categories: Record<string, string> = { apple: 'fruit', pear: 'fruit', plum: 'fruit', tomato: 'veggies', carrot: 'veggies', leek: 'veggies', fork: 'cutlery', spoon: 'cutlery' };
  const spec: LevelLayout = {
    trayCapacity: 5,
    window,
    items: kinds.map((kind, id) => ({ id, kind, x: 0.05 + (id % 8) * 0.12, y: 0.2 + Math.floor(id / 8) * 0.2, z: id, r: 0.02 })),
    categories,
    also,
    baskets,
  };
  return Level.fromSpec(spec);
}

const wants = (lv: Level) => lv.queue.baskets.map((b) => `${b.category ?? '?'}${b.wants.length}`);
const idOf = (lv: Level, kind: string) => lv.pile.items().find((it) => it.kind === kind)!.id;

/** Puts everything left away, picking by `pick` whenever a thing has two baskets on show; fails if anything is ever stuck. */
function playOut(lv: Level, pick: (ids: number[]) => number): void {
  for (let n = 0; n < 200 && !lv.isComplete; n++) {
    const free = lv.pile.freeItems().map((it) => it.id).filter((id) => lv.destinations(id).length > 0);
    const tray = lv.tray.contents().map((e) => e.itemId).filter((id) => lv.destinations(id).length > 0);
    const id = [...tray, ...free][0];
    expect(id, `stuck with ${wants(lv)} and ${lv.pile.items().map((i) => i.kind)}`).toBeDefined();
    const dests = lv.destinations(id!);
    lv.place(id!, { basket: dests.length > 1 ? pick(dests) : dests[0]! });
    expect(finishable(lv)).toBe(true);
  }
  expect(lv.isComplete).toBe(true);
}

describe('a thing that fits two baskets', () => {
  it('goes in either basket', async () => {
    const lv = room(['tomato', 'apple', 'carrot'], [['cat:veggies', 'cat:veggies'], ['cat:fruit']]);
    expect(lv.destinations(idOf(lv, 'tomato')).sort()).toEqual([0, 1]);
  });

  it('put in the other basket, a basket still to come swaps one place, and nobody sees it', () => {
    const lv = room(['tomato', 'apple', 'carrot', 'leek', 'pear', 'plum'], [['cat:veggies', 'cat:veggies'], ['cat:fruit', 'cat:fruit'], ['cat:veggies'], ['cat:fruit']]);
    const ev = lv.place(idOf(lv, 'tomato'), { basket: 1 });
    expect(ev.some((e) => e.type === 'reshaped' && !e.shown)).toBe(true);
    expect(wants(lv)).toEqual(['veggies2', 'fruit2', 'fruit1', 'fruit1']);
    expect(finishable(lv)).toBe(true);
    playOut(lv, (d) => d[0]!);
  });

  it('a tap sends it where the room stays finishable, then to the fuller basket, then the left one', () => {
    // Fruit 1 and Veggies 1 on the shelf, the last apple and the last tomato: the tomato must go to Veggies.
    const lv = room(['tomato', 'apple'], [['cat:fruit'], ['cat:veggies']]);
    lv.tap(idOf(lv, 'tomato'));
    expect(lv.queue.baskets[1]!.isFull).toBe(true);
    expect(lv.queue.baskets[0]!.isFull).toBe(false);
    // Both fine: the fuller one.
    const two = room(['tomato', 'apple', 'carrot', 'pear', 'leek'], [['cat:fruit', 'cat:fruit', 'cat:fruit'], ['cat:veggies', 'cat:veggies']]);
    two.place(idOf(two, 'apple'), { basket: 0 });
    two.place(idOf(two, 'pear'), { basket: 0 });
    two.tap(idOf(two, 'tomato'));
    expect(two.queue.baskets[0]!.isFull).toBe(true);
  });

  it('the corner: dragged into Fruit with the last apple left, the empty Veggies basket turns to Fruit', () => {
    const lv = room(['tomato', 'apple'], [['cat:fruit'], ['cat:veggies']]);
    const ev = lv.place(idOf(lv, 'tomato'), { basket: 0 });
    expect(ev.some((e) => e.type === 'reshaped' && e.shown)).toBe(true);
    expect(lv.queue.baskets[1]!.category).toBe('fruit');
    lv.place(idOf(lv, 'apple'), { basket: 1 });
    expect(lv.isComplete).toBe(true);
  });

  it('a number on show never drops to zero or below what is in it', () => {
    const lv = room(['tomato', 'carrot', 'apple', 'pear'], [['cat:veggies', 'cat:veggies'], ['cat:fruit', 'cat:fruit']]);
    lv.place(idOf(lv, 'carrot'), { basket: 0 });
    lv.place(idOf(lv, 'tomato'), { basket: 1 });
    for (const b of lv.queue.baskets) expect(b.wants.length).toBeGreaterThanOrEqual(b.filled.filter(Boolean).length);
    for (const b of lv.queue.baskets) expect(b.wants.length).toBeGreaterThan(0);
    playOut(lv, (d) => d[0]!);
  });

  it('saves and loads what each basket asks for after a swap', () => {
    const lv = room(['tomato', 'apple', 'carrot', 'leek', 'pear'], [['cat:veggies', 'cat:veggies'], ['cat:fruit'], ['cat:veggies'], ['cat:fruit']]);
    lv.place(idOf(lv, 'tomato'), { basket: 1 });
    const back = Level.fromState(JSON.parse(JSON.stringify(lv.toState())));
    expect(wants(back)).toEqual(wants(lv));
    expect(back.queue.baskets[0]!.also).toEqual({ tomato: 'fruit' });
    playOut(back, (d) => d[d.length - 1]!);
  });

  it('a level with no second baskets plays exactly as before', () => {
    const lv = room(['tomato', 'apple'], [['cat:veggies'], ['cat:fruit']], 2, {});
    expect(lv.destinations(idOf(lv, 'tomato'))).toEqual([0]);
    expect(lv.toState().also).toBeUndefined();
  });

  it('random rooms, played with random and with worst-case picks, never get stuck', () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    const also = { tomato: 'fruit', fork: 'veggies', apple: 'cutlery' };
    const pool = ['apple', 'pear', 'plum', 'tomato', 'carrot', 'leek', 'fork', 'spoon'];
    const cat: Record<string, string> = { apple: 'fruit', pear: 'fruit', plum: 'fruit', tomato: 'veggies', carrot: 'veggies', leek: 'veggies', fork: 'cutlery', spoon: 'cutlery' };
    for (let r = 0; r < 300; r++) {
      const kinds = Array.from({ length: 6 + Math.floor(rnd() * 18) }, () => pool[Math.floor(rnd() * pool.length)]!);
      // Baskets of one category each, sized 1 to 3, covering the things by their usual category.
      const need = new Map<string, number>();
      for (const k of kinds) need.set(cat[k]!, (need.get(cat[k]!) ?? 0) + 1);
      const baskets: string[][] = [];
      for (const [c, n] of need) for (let left = n; left > 0; ) {
        const s = Math.min(left, 1 + Math.floor(rnd() * 3));
        baskets.push(Array(s).fill(`cat:${c}`));
        left -= s;
      }
      for (let i = baskets.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [baskets[i], baskets[j]] = [baskets[j]!, baskets[i]!];
      }
      const mode = r % 3;
      const lv = room(kinds, baskets, 2 + (r % 3), also);
      playOut(lv, (d) => (mode === 0 ? d[Math.floor(rnd() * d.length)]! : mode === 1 ? d[d.length - 1]! : d[0]!));
    }
  });
});
