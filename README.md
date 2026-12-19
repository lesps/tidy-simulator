# Tidy Simulator

A calm, ad-free tidying game. A room is covered in a pile of odds and ends; baskets at the top each ask for three things. Drag an item that nothing is resting on into the basket you choose, or onto the tray to set it aside. When the tray is full, the oldest item in it goes back on the pile and you lose a star. The third spill ends the level.

Play it at https://lesps.github.io/tidy-simulator/. On a phone, use Share > Add to Home Screen and it works offline.

## How it plays

- **Choosing:** drag an item onto any basket that wants it, or onto the tray. A quick tap still works: it goes straight in when only one basket wants the item, and when two do, the item lights up with those baskets and your next tap picks one. Tray items can be dragged or tapped into a basket the same way.
- **Covered items:** items that something is resting on look darker. Tapping one shakes whatever is on top of it.
- **Stacks:** later levels pile mixed items on top of each other, so you dig from the top down.
- **Look-alikes:** muffins, cupcakes, donuts, cookies and mugs come in varieties. Press and hold any item, basket icon or tray item to see its name.
- **Stars and losing:** 3 stars for no spills, 2 for one, 1 for two. A third spill ends the level, with Try again, or Undo if it's still unused.
- **Tray:** 5 slots, dropping to 4 on the hardest levels (Kitchen 11 and 12, and their turns in Endless).
- **Help:** one free undo per level, and a hint that lights up something a basket wants. The hint also turns on by itself after 20 seconds without a move.
- **Rooms:** 12 levels per room. Level 10 is an easier breather. Finishing level 12 opens Endless, which makes a fresh level each time. 24 stars opens the next room once there is one.

## Runs

A run is a trip through the house: a handful of short stops dealt from the rooms you have, each a little harder, with a shop between them and a harder final stop.

- **Coins** come from each stop: 3, plus a coin per star and per combo (closing 3 baskets in a row without parking anything). Heat multiplies them.
- **Shop:** three offers between stops, weighted by rarity. Charges (Undo, Magnifier, Peek, Second chance) are used up; passives (Bigger tray, Wider counter, Neat freak, Sweet tooth) last the run. Tools only ever add options: board changes are applied after the level is made.
- **Trinkets** are tradeoffs worn before a run, as many as you have slots. Each has heat (+ harder, - easier). Total heat sets the coin multiplier (+25% per heat) and lowers the 3-star target.
- **Losing a stop** ends the run, unless Second wind gives a spare life. Second chance (a rare tool) empties the tray back onto the pile once, for no stars.
- **Keepsakes:** 3 stars at a stop earns that area's keepsake for each heat tier up to the run's heat (0, 2, 4, 6, 8), and finishing a run earns one. They buy nodes on the **house plan**: rooms for the deck, trinkets, trinket slots, shop tools and perks. Nothing on the plan makes levels easier.
- **Rooms:** the Kitchen, then the Living room, Bedroom, Study, Bathroom, Craft room, Attic and Garage, bought on the house plan (3 to 6 keepsakes, rising). Each room has three areas with their own backdrop. Each room after the Kitchen adds a twist:
  - **Living room, category baskets:** some slots take any item of a kind, such as "something to read", marked "any" and cycling through what fits.
  - **Bedroom, pairs:** some baskets want a pair, both halves of one sock, shoe or earring.
  - **Study, drawers:** a few items start in closed drawers; tap a drawer to open it.
  - **Bathroom, fragile:** glass and china can't go in the tray; tapping one with no basket for it bounces it.
  - **Craft room, dust:** dusty items need one tap to wipe them, then another to put them away.
  - **Attic, chest and key:** putting the key in its basket opens the chest, and more items come out.
  - **Garage, boxes:** some baskets are boxes, packed straight from the pile, never from the tray.
- **Feel:** items drop into the pile when a level starts, tumble a little as they fly, and pop into their basket slot; baskets dip as they fill and sparkle as they close; a spill shakes the board; a finished level gets confetti and its stars pop in one at a time. Every effect is short, nothing waits on one, a tap on the end card shows it all at once, and the phone's reduce-motion setting turns the movement off. On Android a light buzz goes with landings, closes and spills while sound is on.
- **Trinkets:** four to start (Long lease, Quick tidy, Small tray, Cozy blanket); the other five are on the house plan, and the run setup lists them as locked.
- **Your house:** the house plan's **See your house** shows each room messy until every area has a keepsake, then tidy, with the keepsakes earned standing in it.
- **Recipe box:** every item you put away is collected, room by room.

## Saves and backups

Everything saves as you go: after every move (mid-level included), after every shop purchase, and when the app is hidden. Opening it again lands exactly where it was left, on the same pile.

- Saves live in localStorage under `tidy:progress`, `tidy:meta`, `tidy:run` and `tidy:resume`. Each has a version and is cleaned on load: ids a version doesn't know are dropped, and data that can't be read is kept aside under `<key>:unreadable` rather than lost.
- **Settings > Save a backup** shares or downloads a `tidy-YYYY-MM-DD.json` file (same approach as the Banana app). **Load a backup** shows what's in it, then **Merge** (keeps the best of both) or **Replace everything** (asks for a second tap).
- At start the game asks the browser to keep its storage (`navigator.storage.persist()`).

## Running it

```
npm install
npm run dev        # local server
npm test           # rules, generator and level tests
npm run build      # type-check and build to dist/
```

Add `?level=3` to the address to open a level directly, and `?level=3&demo` to watch the game play it by itself (handy for checking a build).

Every push to `main` runs the tests, builds, and deploys to GitHub Pages (`.github/workflows/deploy.yml`).

## How the code is laid out

| Folder | What lives there |
| --- | --- |
| `src/core` | The rules, with no drawing: `Item`, `ItemCatalog`, `LayeredPile`, `Basket`, `BasketQueue`, `Tray`, `Level` |
| `src/gen` | Level generation: `Rng`, `DifficultyCurve`, `LevelGenerator`, `PlayerModel`, `Grader` |
| `src/meta` | `Room` and its `Area`s, `Progression` (campaign stars), `Meta` (house plan, trinkets, recipe box, keepsakes, records), `PlaySession` (undo, hints, Second chance), `Resume` (where the game was left), `Backup`, `Store` |
| `src/run` | `Run` (a run as plain, saved state), `Modifier` (how trinkets and perks fold into the run and the level profile), `Deck`, `Shop`, `Scorer` (combos and coin tallies) |
| `src/levels` | `LevelSource`: baked campaign levels, or a fresh endless level |
| `src/render` | `AssetLoader` (the only code that knows where art lives), `Layout`, `BoardView`, `Fx` (sparkles, floating text), `Sfx` (sounds made with Web Audio), `Icons` (UI icons, with drawn stand-ins for missing art) |
| `src/ui` | `App` (canvas, scaling, input, screens, picking up where it was left), `GameScreen` with a `PlayMode` (campaign, endless or a run stop), `HomeScreen`, `RunSetupScreen`, `RunScreen`, `HousePlanScreen`, `CollectionScreen`, `SettingsScreen`, `MenuScreen` (scrolling list base) |
| `src/data` | Item catalog, rooms, trinkets, perks, tools, the house plan, and `levels.json` (baked campaign levels) |

### Levels are solvable by construction

`LevelGenerator` fills the baskets, writes a perfect tap order (the witness), then places items in reverse order so the last item tapped goes in first, at the bottom. Stacks are columns placed during that reverse pass. A depth cap limits how deep anything is buried. Each candidate is graded by a simple model of a casual player, and kept when its 3-star rate lands in the band the difficulty curve asks for. The tests check solvability, depth, stacks, varieties and difficulty with property tests (`npm run test:deep` runs 10,000 cases each).

### Changing things

- **A new item:** add it to `src/data/catalog.ts`, draw its sprite, and run `npm run art -- <art folder>`. An item with no sprite shows a lettered placeholder.
- **Art:** `npm run art -- <art folder>` copies the sprites listed in that folder's `manifest.json` into `public/art`. The art is original pixel art made by code (Python + Pillow), kept outside this repo.
- **Difficulty:** tune `src/gen/DifficultyCurve.ts`, then run `npm run bake` to regenerate the campaign. Bump `GENERATOR_VERSION` when the generator's output changes for the same seed.
- **A new room for runs:** add its items to the catalog and a `Room` with its areas (one background each) to `RUN_ROOMS` in `src/data/rooms.ts`. The house plan gives it a node, priced by its place in the list. It shows as coming soon until all of its art is in the manifest, and it needs `keepsake_<area>`, `before_<room>`, `after_<room>` and a slot on `ui_house_frame` (`test/rooms.test.ts` checks all of this).
- **A new campaign room:** add it to `ROOMS` too, and rebake.
- **A room twist:** a `RoomRule` in `src/gen/RoomRules.ts`. It rewrites a generated level around its perfect run (only where the run allows it), then replays the run; if the run no longer clears with 3 stars the level is kept as it was. The rules themselves live in `Level` (events `dusted`, `refused`, `opened`), and `BoardView` draws them.
- **A trinket or perk:** one `Modifier` entry in `src/data/trinkets.ts` or `perks.ts` (a `config` and/or `profile` function and a heat), plus a node in `src/data/plan.ts` if it should be unlocked. Limits in `src/run/Modifier.ts` keep stacks sane.
- **A shop tool:** an entry in `src/data/tools.ts`; a charge also needs its button in `GameScreen`, a passive its effect in `Run.withTools` or `Run.coinsFor`.
- **A save format change:** bump that save's version and teach its `clean` to read the old one. Never drop a save silently.
- **UI art:** `ART.md` lists every sprite id the game looks for.
