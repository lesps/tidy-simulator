import type { ItemKind } from '../core/ItemCatalog';

/**
 * The Kitchen's lookalikes (art/LOOKALIKES-kitchen.md, the art manifest's `lookalikes.pairs`): each passes
 * for its twin, a kind of another category, and belongs to its own; a guess by looks sends it to the tray.
 * The coloured pencil (Spencer's example) and the party things have places of their own in the lookalike
 * plans; the others take the place of a thing of their twin's kind as the room is built.
 */
export const LOOKALIKES: readonly { id: string; twin: string }[] = [
  { id: 'coloured_pencil', twin: 'birthday_candles' },
  { id: 'tomato_pincushion', twin: 'tomato' },
  { id: 'big_button', twin: 'sugar_cookie' },
  { id: 'yarn_ball', twin: 'peach' },
  { id: 'ping_pong_ball', twin: 'egg' },
  { id: 'yo_yo', twin: 'pink_macaron' },
  { id: 'bouncy_ball', twin: 'apple' },
  { id: 'felt_cupcake', twin: 'pink_cupcake' },
  { id: 'cheese_sponge', twin: 'cheese' },
  { id: 'party_blower', twin: 'red_lollipop' },
];

const NAMES: Record<string, string> = {
  coloured_pencil: 'Coloured pencil',
  tomato_pincushion: 'Tomato pincushion',
  big_button: 'Big button',
  yarn_ball: 'Ball of yarn',
  ping_pong_ball: 'Ping-pong ball',
  yo_yo: 'Yo-yo',
  bouncy_ball: 'Bouncy ball',
  felt_cupcake: 'Felt toy cupcake',
  cheese_sponge: 'Cheese sponge',
  party_blower: 'Party blower',
};

export const LOOKALIKE_KINDS: ItemKind[] = [
  ...LOOKALIKES.map((l): ItemKind => ({ id: l.id, name: NAMES[l.id]!, size: 'S', imitates: l.twin })),
  // Plain members of the new categories.
  { id: 'birthday_candles', name: 'Birthday candle', size: 'S' },
  { id: 'party_hat', name: 'Party hat', size: 'S' },
  { id: 'kitchen_thimble', name: 'Thimble', size: 'S' },
  { id: 'cotton_spool', name: 'Cotton reel', size: 'S' },
];

/** The categories only lookalikes belong to for now: their baskets open late, so a guess by looks is usually wrong. */
export const LOOKALIKE_CATEGORIES = ['crafts', 'toys', 'party'] as const;

/** The share of a stop's things that are lookalikes: only where baskets sort by category. */
export const lookalikesFor = (sorting: boolean, share: number): number => (sorting ? share : 0);
