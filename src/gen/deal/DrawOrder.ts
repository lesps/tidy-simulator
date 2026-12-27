/** What is drawn before what at the turned camera: the art side's footprint rule (its compose/turned.py), for any room. */
import { isLow, type Piece, type Room } from './Room';
import type { Thing } from './Stager';

interface Op { piece?: string; layer?: 'body' | 'front'; thing?: Thing; fp: [number, number, number, number] | null; grp: string | null; sub: number[]; prio: number[] }
const less = (a: number[], b: number[]) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! < b[i]!; return false; };

export function drawOrder(room: Room, things: readonly Thing[]): { ranks: Map<string, { body?: number; front?: number }>; rankOf: Map<Thing, number> } {
  const ops: Op[] = [];
  const mid = (f: [number, number, number, number]) => -room.depthOf((f[0] + f[2]) / 2, (f[1] + f[3]) / 2);
  for (const p of room.pieces.values()) {
    const fp = (p.rug ? null : [p.x, p.y, p.x + p.w, p.y + p.d]) as Op['fp'];
    const pr = p.rug ? [0, p.name === 'carpet' ? 0 : 1, 0] : [1, mid(fp!), 0];
    ops.push({ piece: p.name, layer: 'body', fp, grp: p.rug ? null : p.name, sub: [0, 0, 0], prio: pr });
    if (p.split) ops.push({ piece: p.name, layer: 'front', fp, grp: p.name, sub: [2, 0, 0], prio: pr });
  }
  things.forEach((t, i) => {
    const p: Piece | undefined = t.piece === 'floor' ? undefined : room.pieces.get(t.piece);
    if (p) ops.push({ thing: t, fp: [p.x, p.y, p.x + p.w, p.y + p.d], grp: p.name, sub: [p.split && isLow(t.surface) ? 1 : 3, t.key, i], prio: [1, mid([p.x, p.y, p.x + p.w, p.y + p.d]), i] });
    else ops.push({ thing: t, fp: [t.x, t.y, t.x, t.y], grp: null, sub: [0, t.key, i], prio: [1, t.key, i] });
  });
  const n = ops.length;
  const after: number[][] = ops.map(() => []);
  const wait = new Array<number>(n).fill(0);
  const edge = (a: number, b: number) => { after[a]!.push(b); wait[b]!++; };
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const [a, b] = [ops[i]!, ops[j]!];
      if (!a.fp || !b.fp) continue;
      if (a.grp !== null && a.grp === b.grp) { less(a.sub, b.sub) ? edge(i, j) : edge(j, i); continue; }
      if (a.grp === null && b.grp === null) continue;
      const aFront = a.fp[3] <= b.fp[1] || a.fp[0] >= b.fp[2];
      const bFront = b.fp[3] <= a.fp[1] || b.fp[0] >= a.fp[2];
      if (aFront && !bFront) edge(j, i);
      else if (bFront && !aFront) edge(i, j);
      else if (!aFront && !bFront) { if (a.grp === null) edge(i, j); else if (b.grp === null) edge(j, i); }
    }
  const ranks = new Map<string, { body?: number; front?: number }>();
  const rankOf = new Map<Thing, number>();
  const done = new Array<boolean>(n).fill(false);
  for (let k = 0; k < n; k++) {
    let best = -1;
    for (let i = 0; i < n; i++) if (!done[i] && wait[i] === 0 && (best < 0 || less(ops[i]!.prio, ops[best]!.prio))) best = i;
    if (best < 0) for (let i = 0; i < n; i++) if (!done[i] && (best < 0 || less(ops[i]!.prio, ops[best]!.prio))) best = i;
    done[best] = true;
    const o = ops[best]!;
    if (o.piece) ranks.set(o.piece, { ...ranks.get(o.piece), [o.layer!]: k });
    else rankOf.set(o.thing!, k);
    for (const j of after[best]!) wait[j]!--;
  }
  return { ranks, rankOf };
}
