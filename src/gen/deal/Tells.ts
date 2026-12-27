/** Looks for what would give the scenes away, using only what a player can see: kinds and places. */
export interface Seen { kind: string; x: number; y: number; group: string | number }

/** How evenly things are spread: the mean gap to the nearest thing over what chance would give. 1 is chance, higher is more like a grid. */
export function evenness(t: readonly Seen[], area: number): number {
  if (t.length < 3) return NaN;
  const gaps = t.map((a) => Math.min(...t.filter((b) => b !== a).map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
  return gaps.reduce((a, b) => a + b, 0) / gaps.length / (0.5 / Math.sqrt(t.length / area));
}

/**
 * Tries to find the groups by eye: joins things nearer than a cut-off into clumps, at every cut-off, and
 * scores the best guess against the real groups (adjusted Rand: 1 finds them all, 0 is no better than chance).
 */
export function guessable(t: readonly Seen[]): number {
  let best = 0;
  for (let cut = 10; cut <= 90; cut += 5) {
    const root = t.map((_, i) => i);
    const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i]!)));
    for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) if (Math.hypot(t[i]!.x - t[j]!.x, t[i]!.y - t[j]!.y) < cut) root[find(i)] = find(j);
    best = Math.max(best, rand(t.map((_, i) => find(i)), t.map((a) => a.group)));
  }
  return best;
}
function rand(a: (string | number)[], b: (string | number)[]): number {
  const c2 = (n: number) => (n * (n - 1)) / 2;
  const count = (k: (string | number)[]) => { const m = new Map<string | number, number>(); for (const x of k) m.set(x, (m.get(x) ?? 0) + 1); return [...m.values()].reduce((s, n) => s + c2(n), 0); };
  const [A, B, both, all] = [count(a), count(b), count(a.map((x, i) => `${x}|${b[i]}`)), c2(a.length)];
  const want = (A * B) / all;
  return (A + B) / 2 === want ? 0 : (both - want) / ((A + B) / 2 - want);
}

/** Every trio of different kinds that lie close together, as names. */
export function trios(t: readonly Seen[], near = 48): Set<string> {
  const out = new Set<string>();
  const close = t.map((a) => t.filter((b) => b !== a && Math.hypot(a.x - b.x, a.y - b.y) < near));
  t.forEach((a, i) => { const c = close[i]!; for (let j = 0; j < c.length; j++) for (let k = j + 1; k < c.length; k++) if (Math.hypot(c[j]!.x - c[k]!.x, c[j]!.y - c[k]!.y) < near) { const s = [...new Set([a.kind, c[j]!.kind, c[k]!.kind])].sort(); if (s.length === 3) out.add(s.join('+')); } });
  return out;
}
/** The share of one room's close trios that turn up in another. */
export const repeats = (a: Set<string>, b: Set<string>): number => [...a].filter((x) => b.has(x)).length / Math.max(1, a.size);

/**
 * The share of a room's places that look the same in another room: a round of floor or worktop as wide as a
 * fingertip or two, with a few things in it, where half of them stand where a thing of the same sort stood
 * before (an orange for a peach counts: at a glance it's the same bowl of fruit).
 */
export function samePlaces(a: readonly Seen[], b: readonly Seen[], sort: (kind: string) => string = (k) => k): { share: number; where: { x: number; y: number }[] } {
  const [WIDE, NEAR, FEW] = [46, 20, 4];
  const where: { x: number; y: number }[] = [];
  let places = 0;
  for (let x = 40; x <= 600; x += 28) for (let y = 170; y <= 740; y += 28) {
    const here = (r: readonly Seen[]) => r.filter((t) => Math.hypot(t.x - x, t.y - y) < WIDE);
    const [p, q] = [here(a), here(b)];
    if (p.length < FEW || q.length < FEW) continue;
    places++;
    const left = [...q];
    let same = 0;
    for (const t of p) { const i = left.findIndex((o) => sort(o.kind) === sort(t.kind) && Math.hypot(o.x - t.x, o.y - t.y) < NEAR); if (i >= 0) { left.splice(i, 1); same++; } }
    if (same / Math.max(p.length, q.length) >= 0.5) where.push({ x, y });
  }
  return { share: where.length / Math.max(1, places), where };
}

/**
 * Groups in one room that a player would know again from another, wherever in the room they lie: a thing with
 * three or more close by, most of them of the same sort and in the same arrangement (or its mirror image)
 * around it as around one like it there. Says where in `b`, and what share of its groups that is.
 */
export function sameGroups(a: readonly Seen[], b: readonly Seen[], sort: (kind: string) => string = (k) => k): { share: number; where: { x: number; y: number }[] } {
  const [WIDE, NEAR, FEW] = [54, 13, 3];
  const around = (r: readonly Seen[]) => r.map((t) => ({ t, near: r.filter((o) => o !== t && Math.hypot(o.x - t.x, o.y - t.y) < WIDE) })).filter((g) => g.near.length >= FEW);
  const was = around(a);
  const now = around(b);
  const alike = (g: (typeof now)[number], h: (typeof now)[number], m: 1 | -1): boolean => {
    const left = [...h.near];
    let same = 0;
    for (const o of g.near) {
      const i = left.findIndex((q) => sort(q.kind) === sort(o.kind) && Math.hypot((q.x - h.t.x) * m - (o.x - g.t.x), q.y - h.t.y - (o.y - g.t.y)) < NEAR);
      if (i >= 0) { left.splice(i, 1); same++; }
    }
    return same >= FEW && same / Math.max(g.near.length, h.near.length) >= 0.6;
  };
  const where = now.filter((g) => was.some((h) => sort(h.t.kind) === sort(g.t.kind) && (alike(g, h, 1) || alike(g, h, -1)))).map((g) => ({ x: g.t.x, y: g.t.y }));
  return { share: where.length / Math.max(1, now.length), where };
}
