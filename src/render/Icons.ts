import { AssetLoader } from './AssetLoader';

/**
 * UI icons by sprite id. When the art isn't in yet, a simple drawn stand-in is used, so a new
 * sprite is only a file drop plus a manifest entry. The ids are listed in ART.md.
 */
/** Sprite ids that don't follow the plain `<kind>_<id>` pattern. */
const ICON_IDS: Record<string, string> = { trinket_look_alikes: 'trinket_lookalikes' };

/** Workload (heat in the code) is shown with a work glove, and a lighter one with a cup of tea. */
export const workloadIcon = (workload: number) => (workload < 0 ? 'teacup' : 'orange_work_glove');

/** A workload as players read it: 3, 0, or −1 with a proper minus. */
export const workloadText = (workload: number) => (workload < 0 ? `−${-workload}` : String(workload));

/** A change in workload: +2 or −1. */
export const signed = (n: number) => (n > 0 ? `+${n}` : workloadText(n));

export const iconFor = (kind: 'trinket' | 'tool' | 'emblem', id: string) => ICON_IDS[`${kind}_${id}`] ?? `${kind}_${id}`;

/** A head start's picture: its own once it's drawn, a stand-in from the art until then. */
export const perkIcon = (id: string) => ({ pocket_change: 'ui_coin', toolbelt: 'tool_magnifier', haggler: 'tag_yard_sale' })[id] ?? `perk_${id}`;

export const Icons = {
  draw(ctx: CanvasRenderingContext2D, assets: AssetLoader, id: string, x: number, y: number, size: number): void {
    if (assets.has(id)) {
      const s = assets.get(id);
      s.draw(ctx, x, y, s.fit(size));
      return;
    }
    const r = size / 2;
    ctx.save();
    ctx.lineWidth = Math.max(1.5, size / 14);
    ctx.strokeStyle = '#2a1d2c';
    switch (id) {
      case 'ui_coin':
        circle(ctx, x, y, r * 0.85, '#f2b631');
        ctx.fillStyle = '#ffe08a';
        ctx.fillRect(x - r * 0.15, y - r * 0.45, r * 0.3, r * 0.9);
        break;
      case 'ui_heat':
        ctx.fillStyle = '#e8613c';
        ctx.beginPath();
        ctx.moveTo(x, y - r);
        ctx.quadraticCurveTo(x + r, y, x + r * 0.55, y + r * 0.8);
        ctx.quadraticCurveTo(x, y + r * 1.05, x - r * 0.55, y + r * 0.8);
        ctx.quadraticCurveTo(x - r, y, x, y - r);
        ctx.fill();
        ctx.stroke();
        circle(ctx, x, y + r * 0.4, r * 0.3, '#ffd45c', false);
        break;
      case 'ui_keepsake':
        ctx.fillStyle = '#b5523b';
        ctx.fillRect(x - r * 0.45, y, r * 0.3, r);
        ctx.fillRect(x + r * 0.15, y, r * 0.3, r);
        circle(ctx, x, y - r * 0.15, r * 0.6, '#f2b631');
        break;
      case 'ui_trinket':
      case 'ui_trinket_slot':
        ctx.strokeStyle = '#8c6a3f';
        ctx.beginPath();
        ctx.arc(x, y - r * 0.55, r * 0.25, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#2a1d2c';
        if (id === 'ui_trinket') diamond(ctx, x, y + r * 0.15, r * 0.65, '#7fb7c9');
        else {
          ctx.setLineDash([3, 3]);
          diamond(ctx, x, y + r * 0.15, r * 0.65, 'rgba(255,255,255,0.4)');
          ctx.setLineDash([]);
        }
        break;
      case 'ui_lock':
        ctx.beginPath();
        ctx.arc(x, y - r * 0.15, r * 0.4, Math.PI, 0);
        ctx.stroke();
        ctx.fillStyle = '#a08a96';
        ctx.beginPath();
        ctx.roundRect(x - r * 0.6, y - r * 0.15, r * 1.2, r * 0.95, 3);
        ctx.fill();
        ctx.stroke();
        break;
      case 'ui_recipe_box':
        ctx.fillStyle = '#c98f5a';
        ctx.beginPath();
        ctx.roundRect(x - r * 0.9, y - r * 0.4, r * 1.8, r * 1.2, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fffaec';
        ctx.fillRect(x - r * 0.6, y - r * 0.8, r * 1.2, r * 0.5);
        ctx.strokeRect(x - r * 0.6, y - r * 0.8, r * 1.2, r * 0.5);
        break;
      case 'ui_house':
        ctx.fillStyle = '#e9a66b';
        ctx.beginPath();
        ctx.moveTo(x - r, y);
        ctx.lineTo(x, y - r);
        ctx.lineTo(x + r, y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fffaec';
        ctx.fillRect(x - r * 0.7, y, r * 1.4, r * 0.9);
        ctx.strokeRect(x - r * 0.7, y, r * 1.4, r * 0.9);
        break;
      case 'ui_life':
        ctx.fillStyle = '#e0607e';
        ctx.beginPath();
        ctx.moveTo(x, y + r * 0.8);
        ctx.bezierCurveTo(x - r * 1.2, y - r * 0.1, x - r * 0.5, y - r, x, y - r * 0.35);
        ctx.bezierCurveTo(x + r * 0.5, y - r, x + r * 1.2, y - r * 0.1, x, y + r * 0.8);
        ctx.fill();
        ctx.stroke();
        break;
      case 'ui_settings': {
        // A cog: a ring with teeth.
        ctx.fillStyle = '#b9a6b5';
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          ctx.save();
          ctx.translate(x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72);
          ctx.rotate(a);
          ctx.fillRect(-r * 0.18, -r * 0.18, r * 0.36, r * 0.36);
          ctx.strokeRect(-r * 0.18, -r * 0.18, r * 0.36, r * 0.36);
          ctx.restore();
        }
        circle(ctx, x, y, r * 0.65, '#b9a6b5');
        circle(ctx, x, y, r * 0.25, '#fffaec');
        break;
      }
      default: {
        // A tool or anything else: a round badge with its initials.
        const name = id.replace(/^(tool|ui|trinket|perk|tag)_/, '');
        const hue = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
        circle(ctx, x, y, r * 0.9, `hsl(${hue} 55% 72%)`);
        const label = name.split('_').map((w) => w[0]!.toUpperCase()).join('').slice(0, 2);
        ctx.fillStyle = '#2a1d2c';
        ctx.font = `800 ${Math.round(size * 0.42)}px ui-rounded, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x, y + 1);
      }
    }
    ctx.restore();
  },
};

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, stroke = true): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  if (stroke) ctx.stroke();
}

function diamond(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.75, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r * 0.75, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}
