/**
 * Which item drawings have fewer pixels than they cover on a phone: in the turned Kitchen, each kind is
 * drawn at its slots' size (the room's zoom times the art's px) and a phone shows a game pixel as about
 * `PHONE_PX` real ones, so its art needs at least that many pixels along its longest side.
 * Run: npx vite-node scripts/artCheck.ts
 */
import { readFileSync } from 'node:fs';
import { KITCHEN_TURNED } from '../src/data/kitchenAngled';
import { TURNED_ROOM } from '../src/gen/AngledStop';

/** Set once the art side's sharper Kitchen items are in: from then on any drawing short of a phone's pixels fails the tests. */
export const ART_SHARP = false;

/** Real pixels per game pixel on a current phone (a 1206 px wide screen showing the 360 wide game, less its edges). */
export const PHONE_PX = 3.29;

export interface Short {
  /** The drawing's id: a kind, or a kind drawn again for the turned camera. */
  id: string;
  /** Pixels its art has along its longest side, at the art's highest resolution. */
  has: number;
  /** Pixels it covers along that side, at its biggest in the room, on a phone. */
  needs: number;
}

interface Entry { w: number; h: number; bbox?: number[]; hdScale?: number; fileHD?: string }

/** Every drawing the turned Kitchen shows that has fewer pixels than it covers, worst first. */
export function shortOfPixels(manifest: { items: Record<string, Entry> } = JSON.parse(readFileSync('public/art/manifest.json', 'utf8')), phone = PHONE_PX): Short[] {
  const zoom = TURNED_ROOM[3].zoom;
  const biggest = new Map<string, number>();
  for (const slots of Object.values(KITCHEN_TURNED.slots))
    for (const s of slots) {
      const id = s.look ?? s.id;
      const px = (s.look ? s.lookPx ?? s.px : s.px) * zoom;
      biggest.set(id, Math.max(biggest.get(id) ?? 0, px));
    }
  const out: Short[] = [];
  for (const [id, px] of biggest) {
    const e = manifest.items[id];
    if (!e) continue;
    const b = e.bbox ?? [0, 0, e.w - 1, e.h - 1];
    const has = Math.max(b[2]! - b[0]! + 1, b[3]! - b[1]! + 1) * (e.fileHD ? e.hdScale ?? 1 : 1);
    const needs = Math.ceil(px * phone);
    if (has < needs) out.push({ id, has, needs });
  }
  return out.sort((a, b) => b.needs / b.has - a.needs / a.has);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const short = shortOfPixels();
  for (const s of short) console.log(`${s.id.padEnd(24)} has ${String(s.has).padStart(4)} px, needs ${String(s.needs).padStart(4)} (${(s.needs / s.has).toFixed(2)}x)`);
  console.log(`${short.length} drawings short of a phone's pixels`);
}
