import { pileSurfaces, sceneFurniture } from '../data/furniture';
import { BIG_AREA, KITCHEN_SET } from '../data/kitchenAngled';
import { RUN_ROOMS } from '../data/rooms';
import { Room } from '../meta/Room';
import { Box, CottageScene, CottageView } from '../render/Cottage';
import { Faces } from '../render/Faces';
import { drawFurniture } from '../render/Furniture';
import { Icons } from '../render/Icons';
import { BoardLayout } from '../render/Layout';
import type { App } from './App';

/** The cutaway dollhouse: rooms are drawn into its openings. */
const SHELL = 'ui_house_shell';
/** The part of a room's 360x640 scene shown through its opening: the furnished floor. */
const VIEW = { x: 0, y: 140, w: 360, h: 380 };

/** The house art in use, and its size at scale 1. */
export function houseArt(app: App): { id: string; w: number; h: number } | null {
  const info = app.assets.info(SHELL);
  return info && app.assets.has(SHELL) ? { id: SHELL, w: info.w, h: info.h } : null;
}

/** A room's opening in the house, drawn at (x0, y0) and scale s. */
export function roomBox(app: App, roomId: string, x0: number, y0: number, s: number): Box | null {
  const art = houseArt(app);
  const info = art && app.assets.info(art.id);
  const at = info?.slots?.[roomId];
  if (!info || !at) return null;
  const [w, h] = info.slotSize ?? [100, 106];
  return { x: x0 + at[0] * s, y: y0 + at[1] * s, w: w * s, h: h * s };
}

/** Deterministic small numbers from a string, so a room's mess is the same every time it's drawn. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  // Mix the bits, so strings that differ only at the end still land far apart.
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/**
 * What there is to tidy in a room, and which of it has a keepsake: its three areas, or the three layouts
 * of the big Kitchen where that's what is played.
 */
export function roomParts(app: App, room: Room): { icon: string; done: boolean }[] {
  const big = app.angled && room.id === 'kitchen' ? Object.keys(KITCHEN_SET.plans).sort() : null;
  return room.areas.map((ar, i) => ({ icon: `keepsake_${ar.id.split(':')[1]}`, done: app.meta.hasKeepsake(ar.id) || (big !== null && app.meta.hasKeepsake(`${BIG_AREA}/${big[i]}`)) }));
}

/**
 * One room as it really looks: its backdrop and its furniture in the style picked for it, and,
 * until every part of it has a keepsake, a little clutter left about.
 */
export function drawRoom(ctx: CanvasRenderingContext2D, app: App, room: Room, box: Box): void {
  const a = app.assets;
  const area = room.areas[0]!;
  const parts = roomParts(app, room);
  const tidy = parts.every((p) => p.done);
  // The Kitchen as it's played, at its angle: a picture of the room itself.
  const plate = `ui_window_${room.id}_${tidy ? 'tidy' : 'messy'}`;
  if (app.angled && a.has(plate)) {
    const s = a.get(plate);
    s.draw(ctx, box.x, box.y, box.w / s.w);
    return;
  }
  // Fill the opening with the middle of the room's view, keeping its shape.
  const k = Math.max(box.w / VIEW.w, box.h / VIEW.h);
  const vx = VIEW.x + (VIEW.w - box.w / k) / 2;
  const vy = VIEW.y + (VIEW.h - box.h / k) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.w, box.h);
  ctx.clip();
  ctx.translate(box.x, box.y);
  ctx.scale(k, k);
  ctx.translate(-vx, -vy);
  const bg = app.backgroundsFor(room)[0]!;
  if (a.has(bg)) a.get(bg).draw(ctx, 0, 0, 1);
  const view = app.viewOf(area.id);
  for (const f of sceneFurniture(area.id, app.meta.styleFor(room.id), view)) drawFurniture(ctx, a, f);
  if (!tidy) {
    const L = new BoardLayout();
    const surfaces = pileSurfaces(area.id, undefined, app.meta.styleFor(room.id), (sp) => a.info(sp)?.tops, view);
    const kinds = room.pool.filter((kind) => a.has(kind));
    for (let i = 0; i < 10 && kinds.length && surfaces.length; i++) {
      const s = surfaces[Math.floor(hash(`${room.id}:s${i}`) * surfaces.length)]!;
      const kind = kinds[Math.floor(hash(`${room.id}:k${i}`) * kinds.length)]!;
      const sprite = a.get(kind);
      const size = 64;
      const scale = size / (sprite.footprint * 2);
      const gx = s.x0 + hash(`${room.id}:x${i}`) * (s.x1 - s.x0);
      const gy = s.y0 + hash(`${room.id}:y${i}`) * (s.y1 - s.y0);
      const p = L.pileToScreen(gx, gy);
      ctx.save();
      ctx.translate(p.x, p.y - size * 0.4);
      ctx.rotate((hash(`${room.id}:t${i}`) - 0.5) * 0.5);
      sprite.draw(ctx, 0, 0, scale);
      ctx.restore();
    }
  }
  ctx.restore();
}

/** The cottage as this player has it: which rooms are open, how they look and what's in bloom. */
export function cottageScene(app: App, view: CottageView, faces: Faces, now: number): CottageScene {
  const rooms: Record<string, { open: boolean; keepsakes: boolean[]; look?: string }> = {};
  for (const room of RUN_ROOMS) {
    const open = app.meta.rooms.includes(room.id);
    rooms[room.id] = { open, keepsakes: open ? roomParts(app, room).map((p) => p.done) : [], look: app.meta.styleFor(room.id) };
  }
  return { view, rooms, faces, now, picture: (ctx, id, box) => drawRoom(ctx, app, RUN_ROOMS.find((r) => r.id === id)!, box) };
}

/**
 * The old dollhouse, for `?flat`: every room shows its real furniture through its opening, messy until each of its
 * parts has a keepsake, then tidy. Rooms not yet opened are dimmed with a lock.
 */
export function drawHouse(ctx: CanvasRenderingContext2D, app: App, x0: number, y0: number, s: number): void {
  const art = houseArt(app);
  if (!art) return;
  const a = app.assets;
  const m = app.meta;
  for (const room of RUN_ROOMS) {
    const box = roomBox(app, room.id, x0, y0, s);
    if (!box) continue;
    const open = m.rooms.includes(room.id);
    if (!open) {
      // A room not opened yet: drawn curtains, and the lock on them.
      if (a.has('ui_room_closed')) {
        const c = a.get('ui_room_closed');
        c.draw(ctx, box.x + c.anchor[0] * (box.w / c.w), box.y + c.anchor[1] * (box.w / c.w), box.w / c.w);
      } else {
        drawRoom(ctx, app, room, box);
        ctx.fillStyle = 'rgba(42, 29, 44, 0.5)';
        ctx.fillRect(box.x, box.y, box.w, box.h);
      }
      // While the other rooms wait to be redrawn there's nothing to unlock: just curtains.
      if (!app.angled) Icons.draw(ctx, a, 'ui_lock', box.x + box.w / 2, box.y + box.h / 2, Math.max(12, 22 * s));
      continue;
    }
    drawRoom(ctx, app, room, box);
    // Keepsakes earned here, as small charms along the bottom of the opening.
    const got = roomParts(app, room).filter((p) => p.done);
    got.forEach(({ icon }, i) => {
      const size = Math.max(10, 16 * s);
      if (a.has(icon)) Icons.draw(ctx, a, icon, box.x + box.w - size * (0.7 + i * 1.05), box.y + box.h - size * 0.7, size);
    });
  }
  a.get(art.id).draw(ctx, x0, y0, s);
}

/** The room whose opening holds a point, if any. */
export function roomAt(app: App, x0: number, y0: number, s: number, p: { x: number; y: number }): Room | null {
  for (const room of RUN_ROOMS) {
    const b = roomBox(app, room.id, x0, y0, s);
    if (b && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) return room;
  }
  return null;
}
