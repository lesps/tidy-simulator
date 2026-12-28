import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PERKS } from '../src/data/perks';
import { PLAN } from '../src/data/plan';
import { TOOLS } from '../src/data/tools';
import { TREE } from '../src/data/tree';
import { TRINKETS } from '../src/data/trinkets';

/** Words from other games' jargon that don't belong in a cozy tidying game's text. */
const OFF_THEME = /\bheat\b|\bhotter\b|trinket|\bworn\b|\bwear\b/i;

describe('words players see', () => {
  it('house rules, tools, perks, the house plan and the upgrade tree speak of workload and house rules, not heat or trinkets', () => {
    const texts = [
      ...TRINKETS.flatMap((t) => [t.name, t.blurb, t.short ?? '']),
      ...PERKS.flatMap((p) => [p.name, p.blurb]),
      ...TOOLS.flatMap((t) => [t.name, t.blurb]),
      ...PLAN.flatMap((n) => [n.name, n.blurb, n.branch]),
      ...TREE.flatMap((n) => [n.name, ...n.levels.map((l) => l.says)]),
    ];
    for (const s of texts) expect(s, s).not.toMatch(OFF_THEME);
  });

  it('no screen shows the words heat or trinket', () => {
    for (const f of readdirSync('src/ui').filter((f) => f.endsWith('.ts'))) {
      const src = readFileSync(`src/ui/${f}`, 'utf8');
      // Text in quotes or backticks, without template expressions.
      const literals = [...src.matchAll(/'([^'\n]*)'|`([^`\n]*)`/g)].map((m) => (m[1] ?? m[2] ?? '').replace(/\$\{[^}]*\}/g, ''));
      for (const s of literals) if (/\s/.test(s)) expect(s, `${f}: ${s}`).not.toMatch(OFF_THEME);
    }
  });
});
