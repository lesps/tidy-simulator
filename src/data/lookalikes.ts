import type { ItemKind } from '../core/ItemCatalog';

/**
 * The Kitchen's lookalikes (art/LOOKALIKES-kitchen.md): each passes for its twin, a kind of another
 * category, and belongs to its own; a guess by looks sends it to the tray. Until their art is in they
 * are drawn as their twin. The coloured pencil (a birthday candle's double) and the candles are listed,
 * and turn up once the art gives candles places in the room; the party hat, thimble and spool wait for art.
 */
export const LOOKALIKES: readonly { id: string; twin: string }[] = [
  { id: 'tomato_pincushion', twin: 'tomato' },
  { id: 'big_button', twin: 'sugar_cookie' },
  { id: 'peach_yarn', twin: 'peach' },
  { id: 'pingpong_ball', twin: 'egg' },
  { id: 'yo_yo', twin: 'pink_macaron' },
  { id: 'bouncy_ball', twin: 'apple' },
  { id: 'felt_cupcake', twin: 'pink_cupcake' },
  { id: 'cheese_sponge', twin: 'cheese' },
  { id: 'party_blower', twin: 'red_lollipop' },
  // Spencer's own example: comes in once the art gives birthday candles places in the room.
  { id: 'coloured_pencil', twin: 'birthday_candle' },
];

export const LOOKALIKE_KINDS: ItemKind[] = [
  { id: 'tomato_pincushion', name: 'Tomato pincushion', size: 'S', imitates: 'tomato' },
  { id: 'big_button', name: 'Big button', size: 'S', imitates: 'sugar_cookie' },
  { id: 'peach_yarn', name: 'Ball of yarn', size: 'S', imitates: 'peach' },
  { id: 'pingpong_ball', name: 'Ping-pong ball', size: 'S', imitates: 'egg' },
  { id: 'yo_yo', name: 'Yo-yo', size: 'S', imitates: 'pink_macaron' },
  { id: 'bouncy_ball', name: 'Bouncy ball', size: 'S', imitates: 'apple' },
  { id: 'felt_cupcake', name: 'Felt toy cupcake', size: 'S', imitates: 'pink_cupcake' },
  { id: 'cheese_sponge', name: 'Cheese sponge', size: 'S', imitates: 'cheese' },
  { id: 'party_blower', name: 'Party blower', size: 'S', imitates: 'red_lollipop' },
  { id: 'coloured_pencil', name: 'Coloured pencil', size: 'S', imitates: 'birthday_candle' },
  // Plain members of the new categories.
  { id: 'birthday_candle', name: 'Birthday candle', size: 'S' },
];

/** The categories only lookalikes belong to for now: their baskets open late, so a guess by looks is usually wrong. */
export const LOOKALIKE_CATEGORIES = ['crafts', 'toys', 'party'] as const;

/** The share of a stop's things that are lookalikes: only where baskets sort by category. */
export const lookalikesFor = (sorting: boolean, share: number): number => (sorting ? share : 0);
