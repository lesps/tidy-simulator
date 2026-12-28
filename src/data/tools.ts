/** How rare a tool is in the shop; rarer tools turn up less often. */
export type Rarity = 'common' | 'uncommon' | 'rare';

export const RARITY_WEIGHT: Record<Rarity, number> = { common: 6, uncommon: 3, rare: 1 };

/**
 * Tools are bought in the run's shop and last until the run ends. A charge is used up when
 * used; a passive works all run. Every tool only adds options: none changes how a level is made.
 */
export interface ToolDef {
  id: string;
  name: string;
  blurb: string;
  /** What it does in a few words, for a list or a shelf. */
  short: string;
  /** What it does when a run is the big Kitchen alone, where that differs. */
  bigBlurb?: string;
  kind: 'charge' | 'passive';
  rarity: Rarity;
  basePrice: number;
  /** Most of this tool a run can hold at once. */
  max: number;
  /** Sprite id for the shop and the play screen. A missing sprite draws a stand-in. */
  icon: string;
  /** Tools, house rules (trinket ids) and route badges it works well with; the shop says so when you have one. */
  pairs?: readonly string[];
}

export const TOOLS: readonly ToolDef[] = [
  { id: 'undo', name: 'Undo', short: 'Take back a move', blurb: 'Take back your last move.', kind: 'charge', rarity: 'common', basePrice: 3, max: 5, icon: 'tool_undo' },
  { id: 'magnifier', name: 'Magnifier', short: 'Points to a wanted thing', blurb: 'Shows an item a basket wants.', kind: 'charge', rarity: 'common', basePrice: 3, max: 5, icon: 'tool_magnifier' },
  { id: 'peek', name: 'Peek', short: 'See under things for 3 seconds', blurb: 'See through the top layer for 3 seconds.', kind: 'charge', rarity: 'common', basePrice: 4, max: 3, icon: 'tool_peek' },
  { id: 'second_chance', name: 'Second chance', short: 'Saves you from the last spill', blurb: 'On the last spill, the tray empties onto the pile and you play on, for no stars.', kind: 'charge', rarity: 'rare', basePrice: 8, max: 1, icon: 'tool_second_chance' },
  { id: 'bigger_tray', name: 'Bigger tray', short: 'One more tray slot', blurb: 'One more tray slot, all run.', kind: 'passive', rarity: 'uncommon', basePrice: 9, max: 2, icon: 'tool_bigger_tray' },
  { id: 'wider_counter', name: 'Wider counter', short: 'One more basket', blurb: 'One more basket on screen, all run.', kind: 'passive', rarity: 'rare', basePrice: 11, max: 1, icon: 'tool_wider_counter' },
  { id: 'neat_freak', name: 'Neat freak', short: '+2 coins a combo, −1 a thing parked', blurb: '+2 coins for every combo, -1 for every item parked.', kind: 'passive', rarity: 'uncommon', basePrice: 6, max: 1, icon: 'tool_neat_freak', pairs: ['clean_streak', 'sorting_tray'] },
  { id: 'sweet_tooth', name: 'Sweet tooth', short: '+1 coin for every 3 sweet treats', blurb: '+1 coin for every 3 muffins, cupcakes, donuts or cookies put away.', kind: 'passive', rarity: 'uncommon', basePrice: 6, max: 1, icon: 'tool_sweet_tooth', pairs: ['matching_set', 'look_alikes'] },
  // Builds: a streak, the tray, families of look-alikes, and taking on mess.
  { id: 'clean_streak', name: 'Clean streak', short: 'Every combo gives a Magnifier', blurb: 'Every combo gives you a Magnifier.', kind: 'passive', rarity: 'uncommon', basePrice: 6, max: 1, icon: 'tool_clean_streak', pairs: ['neat_freak', 'sorting_tray', 'magnifier'] },
  { id: 'sorting_tray', name: 'Sorting tray', short: 'Parking keeps your streak', blurb: 'Parking an item no longer breaks your streak.', kind: 'passive', rarity: 'rare', basePrice: 8, max: 1, icon: 'tool_sorting_tray', pairs: ['pack_rat', 'neat_freak', 'clean_streak', 'bigger_tray'] },
  { id: 'pack_rat', name: 'Pack rat', short: '+1 coin for 2 things out of the tray', blurb: '+1 coin for every 2 items that go from the tray into a basket.', kind: 'passive', rarity: 'uncommon', basePrice: 5, max: 1, icon: 'tool_pack_rat', pairs: ['bigger_tray', 'sorting_tray', 'cozy_blanket'] },
  { id: 'matching_set', name: 'Matching set', short: '+3 coins for a basket of one family', blurb: '+3 coins for every basket filled from one family or one kind, like only muffins in Cakes.', kind: 'passive', rarity: 'uncommon', basePrice: 5, max: 1, icon: 'tool_matching_set', pairs: ['sweet_tooth', 'look_alikes'] },
  { id: 'elbow_grease', name: 'Elbow grease', short: 'Pays ×1.5 at workload 4 or more', blurb: 'Extra messy stops pay double instead of ×1.5.', bigBlurb: 'At workload 4 or more, the Kitchen pays ×1.5.', kind: 'passive', rarity: 'uncommon', basePrice: 5, max: 1, icon: 'tool_elbow_grease', pairs: ['messy', 'overtime', 'deep_clean'] },
  { id: 'overtime', name: 'Overtime', short: '+1 coin for each point of workload', blurb: '+1 coin a stop for every point of workload.', kind: 'passive', rarity: 'rare', basePrice: 7, max: 1, icon: 'tool_overtime', pairs: ['elbow_grease', 'small_tray', 'narrow_counter', 'quick_tidy'] },
];

/** What the shop can offer. The tools that only made coins are out of it, and stay above for runs from before the upgrade tree. */
export const SHOP_STOCK = ['undo', 'magnifier', 'peek', 'second_chance', 'bigger_tray', 'wider_counter', 'clean_streak'];

export const toolById = (id: string) => TOOLS.find((t) => t.id === id);

/** Kinds that count as sweets for Sweet tooth. */
export const isSweet = (kind: string) => /muffin|cupcake|donut|cookie(?!_jar)|pancake/.test(kind);
