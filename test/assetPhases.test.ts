import { describe, expect, it } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { neededFirst, packOf } from '../src/render/AssetLoader';
import { KITCHEN_TURNED, TURNED_SET } from '../src/data/kitchenAngled';

const man = JSON.parse(readFileSync('public/art/manifest.json', 'utf8'));
const all = [...Object.entries(man.items), ...Object.entries(man.ui)] as [string, { file: string; fileHD?: string }][];
const size = (e: { file: string; fileHD?: string }) => statSync(`public/art/${e.fileHD ?? e.file}`).size;

// The rooms on hold's packs load only when a run needs them (test/roomPacks.test.ts); the rest in two goes.
const loose = all.filter(([, e]) => !packOf(e));

describe('pictures in two goes', () => {
  it('loads first what the title and a new run need: the Kitchen’s things, today’s plans and every menu picture', () => {
    const first = new Set(loose.filter(([id, e]) => neededFirst(id, e as never)).map(([id]) => id));
    for (const p of Object.values(KITCHEN_TURNED.plans)) expect(first.has(p.room.id), p.room.id).toBe(true);
    for (const p of Object.values(KITCHEN_TURNED.set)) for (const l of p.layers as { id: string }[]) expect(first.has(l.id), l.id).toBe(true);
    for (const [id, e] of Object.entries(man.items) as [string, { room?: string }][]) if (e.room === 'kitchen') expect(first.has(id), id).toBe(true);
    for (const [id, e] of Object.entries(man.ui) as [string, { file: string }][]) if (e.file.startsWith('ui/')) expect(first.has(id), id).toBe(true);
    expect(TURNED_SET).toBeGreaterThan(1);
  });

  it('leaves the other rooms out and the earlier plans for after the first screen, well under half the bytes first', () => {
    const firstBytes = loose.filter(([id, e]) => neededFirst(id, e as never)).reduce((a, [, e]) => a + size(e), 0);
    const allBytes = all.reduce((a, [, e]) => a + size(e), 0);
    expect(firstBytes / allBytes).toBeLessThan(0.5);
    expect(packOf(man.items.red_book)).toBe('living_room');
    expect(packOf(man.items.bread)).toBeNull();
    expect(neededFirst('trn_kitchen_plan_a_room', man.ui.trn_kitchen_plan_a_room)).toBe(false);
  });
});
