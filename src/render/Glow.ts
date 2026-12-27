/**
 * What a thing's state adds under its picture: the soft glow of one that can be picked up, and the hard
 * edges of the covered sign and the hint. All are drawn from how far each point is from the picture, so
 * they are even all round and never build up in a corner. (Safari has no canvas blur, so nothing here uses it.)
 */

/** How strong the glow round a free thing is: 1 is slight, 1.6 a bit stronger. */
export const GLOW = 1;

/** One colour under the picture, in room px at today's view: how far out it reaches and how softly it ends. */
export interface Layer {
  grow: number;
  blur: number;
  rgb: readonly [number, number, number];
  alpha: number;
}

/** Apricot, which shows on white cupboards, with cream inside it, which shows on wood and dark things. */
export function glowLayers(strength = GLOW): Layer[] {
  const soft = Math.sqrt(strength);
  return [
    { grow: 1.6 * strength, blur: 1.8 * soft, rgb: [255, 154, 92], alpha: Math.min(1, 0.55 * soft) },
    { grow: 1.1 * strength, blur: 0.8 * soft, rgb: [255, 243, 220], alpha: Math.min(1, 0.9 * soft) },
  ];
}

/** Yellow only ever means "this lies on it". */
export const ON_IT: readonly Layer[] = [
  { grow: 2.8, blur: 0.15, rgb: [150, 84, 30], alpha: 0.75 },
  { grow: 2.3, blur: 0.15, rgb: [255, 207, 58], alpha: 1 },
];

/** The hint, the easiest thing on the screen to find: white against the picture, a broad green ring, and a green haze. */
export const HINT_EDGE: readonly Layer[] = [
  { grow: 6.5, blur: 2.2, rgb: [58, 176, 98], alpha: 0.6 },
  { grow: 5, blur: 0.15, rgb: [58, 176, 98], alpha: 1 },
  { grow: 2.4, blur: 0.15, rgb: [255, 253, 247], alpha: 1 },
];

/** The shadow of a thing that lies flat: its own shape, soft, seen just past its lower edge. */
export const FLAT_SHADOW: readonly Layer[] = [{ grow: 0.6, blur: 0.9, rgb: [74, 36, 64], alpha: 0.2 }];

/** A thing that's in the hand: a crisp white edge over the shadow it throws on the room below. */
export const HELD: readonly Layer[] = [
  { grow: 3.4, blur: 2.2, rgb: [74, 36, 64], alpha: 0.32 },
  { grow: 1.5, blur: 0.15, rgb: [255, 255, 255], alpha: 1 },
];
/** What it leaves on its spot. */
export const LEFT_BEHIND: readonly Layer[] = [{ grow: 0.4, blur: 0.9, rgb: [74, 36, 64], alpha: 0.42 }];

/** With the whole room in view the glow is drawn wider for its things, so it still shows. */
export const FAR_VIEW = 0.75;
export const FAR_GLOW = 1.42;

export const widen = (layers: readonly Layer[], k: number): Layer[] => layers.map((l) => ({ ...l, grow: l.grow * k, blur: l.blur * k }));

/** How far out the layers reach before nothing is left to see. */
export const glowWidth = (layers: readonly Layer[]): number => Math.max(...layers.map((l) => l.grow + 2.6 * l.blur));

/** Each point's distance to the nearest solid one, in px, 0 on it: Felzenszwalb and Huttenlocher's two passes. */
export function distances(alpha: Uint8Array | Uint8ClampedArray, w: number, h: number): Float32Array {
  const FAR = 1e9;
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = alpha[i]! > 127 ? 0 : FAR;
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  const pass = (start: number, step: number, len: number) => {
    for (let q = 0; q < len; q++) f[q] = d[start + q * step]!;
    let k = 0;
    v[0] = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    for (let q = 1; q < len; q++) {
      let s = 0;
      for (;;) {
        const p = v[k]!;
        s = (f[q]! + q * q - (f[p]! + p * p)) / (2 * q - 2 * p);
        if (s > z[k]! || k === 0) break;
        k--;
      }
      if (s > z[k]!) k++;
      v[k] = q;
      z[k] = k === 0 ? -Infinity : s;
      z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < len; q++) {
      while (z[k + 1]! < q) k++;
      const p = v[k]!;
      d[start + q * step] = (q - p) ** 2 + f[p]!;
    }
  };
  for (let x = 0; x < w; x++) pass(x, w, h);
  for (let y = 0; y < h; y++) pass(y * w, 1, w);
  for (let i = 0; i < d.length; i++) d[i] = Math.sqrt(d[i]!);
  return d;
}

/** How much of a layer is left at distance `d`: full near the picture, half at `grow`, ending as softly as a blur would. */
const left = (d: number, l: Layer): number => l.alpha / (1 + Math.exp((1.7 * (d - l.grow)) / l.blur));

/** The layers as pixels (RGBA), the first at the bottom, for distances measured at `res` px to a room px. */
export function underlay(dist: Float32Array, res: number, layers: readonly Layer[], out = new Uint8ClampedArray(dist.length * 4)): Uint8ClampedArray {
  for (let i = 0; i < dist.length; i++) {
    let [r, g, b, a] = [0, 0, 0, 0];
    for (const l of layers) {
      const c = left(dist[i]! / res, l);
      const under = a * (1 - c);
      const sum = c + under;
      if (sum <= 0) continue;
      r = (l.rgb[0] * c + r * under) / sum;
      g = (l.rgb[1] * c + g * under) / sum;
      b = (l.rgb[2] * c + b * under) / sum;
      a = sum;
    }
    out[i * 4] = r;
    out[i * 4 + 1] = g;
    out[i * 4 + 2] = b;
    out[i * 4 + 3] = a * 255;
  }
  return out;
}
