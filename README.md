# Tidy Simulator

A calm, ad-free tidying game. A room is covered in a pile of odds and ends; baskets at the top each ask for three things. Drag an item that nothing is drawn over (covered items are shaded, and covering follows each item's drawn outline) into the basket you choose, or onto the tray to set it aside. When the tray is full, the oldest item in it goes back on the pile and you lose a star. The third spill ends the level.

The whole game is runs: short trips through the house, a few minutes a stop, that pick up exactly where they were left.

Play it at https://lesps.github.io/tidy-simulator/. On a phone, use Share > Add to Home Screen and it works offline.

## How it plays

- **Choosing:** drag an item onto any basket that wants it, or onto the tray. A quick tap still works: it goes straight in when only one basket wants the item, and when two do, the item lights up and a small card for each of those baskets pops up right beside it (above it, or below when it's near the top), so a short tap picks one; the baskets up top light up too and still take a tap or a drag. Tray items can be dragged or tapped into a basket the same way.
- **Covered items:** items that something is resting on look darker. Tapping one shakes whatever is on top of it.
- **Stacks:** later levels pile mixed items on top of each other, so you dig from the top down.
- **Furniture and a spotless finish:** each area is furnished (a big piece, a small piece and a rug, `src/data/furniture.ts`) and seen from above: the floor fills the play area, the big piece stands against the back wall, the small piece beside it, the rug in front (`topScene`). Clutter is a low carpet laid by `src/gen/Settle.ts` over every furniture top, the rug and the open floor (cut into hand-sized pieces clear of the furniture), each part of the room taking its share by area and each item going where it covers the most bare room, so the mess reads as one carpet with every shelf bay and corner filled. In rooms not yet built from scenes, items are drawn smaller than in the old side view, lie at all angles, rest on the surface or lean on a neighbour, never more than one layer up except in a short stack, and are drawn back to front with a soft shadow. Thin things often lie on their side. Everything on screen goes in a basket, so every stop ends with the room empty; it shows for a moment, with a shine across it, before the stop's card. 60 pieces, each drawn in 3 styles. An area plays from above once its backdrop's manifest entry has `view: "top"` (all 24 do); the old side view and its layout are still there for any that don't.
- **Scenes:** the Kitchen is built from little scenes rather than a scatter: a fruit display on the island, a row of jars along a shelf, a dessert table round the cake stand, cookware set down in a row on the floor as if a cupboard's been emptied, the shopping unpacked beside the grocery bag, the washing up on the mat. Every piece of furniture holds something that suits it, and tables and worktops are the dense displays. Mugs and jars stand up straight, plates and cutters lie flat, cutlery and lollipops lie on their side, and only the odd thing lies tipped over on the floor. Food and glassware never go on the floor. What's in each scene, and where, still changes every stop, and each stop is about three to five kinds of scene.
- **Wide rooms:** a room can be wider than the phone (the Kitchen's Pantry and Breakfast table are 640 view pixels across). Drag sideways anywhere in the room to look around; a drag up or down from an item still carries it to a basket or the tray, since those are above and below. A fling drifts on and slows. A hint brings what it lights up into view, the first wide stop says once to swipe sideways, and the view is saved with the stop. In a wide room items are scaled up by `WIDE_ITEM` (1.25; the furniture sitting further back takes some of that away), or by `SCENE_ITEM` (1.0) in a room built from scenes, so its shelves and tables fill up, the pieces of each area are laid out across the whole width (`WIDE_SCENES`), and the stop has baskets in step with the extra floor.
- **The big Kitchen:** the Kitchen counter is one big room drawn at an angle, about two screens wide and tall, with about 270 to 290 things from about 95 kinds across three room plans that take turns (`BIG_ROOM` in `src/gen/AngledStop.ts`). Finding things is the game: each basket's three are spread around the room, partly hidden (up to 70% behind a chair or a table's front) but always with part of them showing, and only the first few baskets of a gentle stop come from the opening screen. Drag anywhere to look around (it drifts on and slows); a tap puts a thing away. Something in front of a thing doesn't block it, only what's heaped on it does. Four baskets show at once. Arrows at the edges come up with Peek, or after ten seconds with nothing wanted on screen, and count what the baskets want that way (a tap goes there); a Hint goes to the wanted thing that shows most, wherever it is. Stacks of plates, bowls and boards count as three; a stack that fits no basket whole splits across the baskets on show. The stop breaks into thirds with the shop open between them, and spills start over at each break (stars still count them all).
- **Variety:** seen from above, a stop mixes about three different kinds for every four baskets (`TOP_VARIETY`), as far as the room's items go, so each kind turns up about four times instead of eight.
- **Look-alikes:** muffins, cupcakes, donuts, cookies and mugs come in varieties. Press and hold any item, basket icon or tray item to see its name.
- **Stars and losing:** 3 stars for no spills, 2 for one, 1 for two. A third spill ends the stop (in the big Kitchen, a third spill between two breaks).
- **Tray:** 5 slots, dropping to 4 on harder stops.
- **Help:** Undo, Magnifier (lights up something a basket wants) and Peek come from the shop, and sit at the bottom right while you hold any.
- **On screen:** the baskets stand on a shelf whose edge fills as the run goes on (a stud marks each shop), and the tray's studs are the spills left. Pause, at the bottom left, lists what's in play and has New run, the house and sound.
- **Home:** one big button starts a run or carries on the one in progress. Below it: House rules (choose the rules for the next run), the house plan, the recipe box, settings, and a picture of the house that opens the full view.
- **First run:** gentle: the stops climb at half the usual height, the first one shows two tips, and hints light up by themselves after a pause.

## Runs

A run is the big Kitchen: Play goes straight into it, with no map before it. The room comes in three parts with the shop open between them, and its three layouts take turns from one run to the next. Long lease adds a second, slightly harder Kitchen that pays double; Quick tidy makes it a smaller, messier cut of the room that earns half the keepsakes. The other rooms are left out of runs until they are redrawn at the angle (what's bought for them stays bought). Runs saved before 0.22 keep their own route of short stops. `?flat` in the address plays runs the old way: six short stops through the rooms you have, with a shop between each, and the route, badges and other room rules below.

- **The route** (`src/run/Route.ts`): the run screen shows the whole trip as columns of stops, two or three to a column, the final stop alone at the end. You pick each next stop from those your path reaches, so you can plan toward a stop you want. Some stops carry a badge (`src/data/route.ts`): **Extra messy** (harder, pays ×1.5), **Light tidy** (easier, pays half), **Yard sale** (the shop after it has 2 more offers, each a coin cheaper), **Heirloom** (3 stars makes one tool free at the next shop) and **Helping hand** (finishing gives a spare life, up to 2). A first run keeps Extra messy off the route and starts with two plain stops.

- **Coins** come from each stop: 3, plus a coin per star and per combo. Each third of the big Kitchen pays 6 plus its combos at its break (3 when the run also has short stops), and its end pays its stars and one more 3, about what four short stops pay (closing 4 baskets in a row without parking anything). Workload multiplies them by 1 + 0.2 per point. Shop prices start at 3 (Undo, Magnifier) up to 11 (Wider counter) and creep up a coin every two stops, so a shop usually affords one thing, not everything.
- **Shop:** three offers between stops, weighted by rarity. Charges (Undo, Magnifier, Peek, Second chance) are used up; passives (Bigger tray, Wider counter and the rest) last the run. Tools only ever add options: board changes are applied after the level is made.
- **Builds:** passives that reward a way of playing, and work together. Streak: Neat freak (+2 coins a combo, -1 a park), Clean streak (a Magnifier for every combo), Sorting tray (parking keeps the streak). Tray: Pack rat (+1 coin per 2 items from the tray into a basket), with Bigger tray and Sorting tray. Families: Sweet tooth, Matching set (+3 coins per basket filled from one family), with the Look-alikes house rule. Mess: Elbow grease (Extra messy stops pay double; in the big Kitchen alone, at workload 4 or more, everything pays ×1.5), Overtime (+1 coin a stop per point of workload), with the harder house rules. A shop offer says what it goes with when the run already has it (`ToolDef.pairs`, `Run.pairsHeld`). Pack rat, Matching set and Elbow grease are in the shop from the start; Clean streak, Sorting tray and Overtime are on the house plan.
- **House rules** are tradeoffs chosen before a run, as many as the house plan allows. Each adds workload (a work glove: harder) or takes it away (a cup of tea: easier). The run's total workload sets the coin multiplier (+20% a point) and lowers the 3-star target. In the code a house rule is a trinket and workload is `heat`.
- **A new run:** in the room, press Pause and then New run, or hold Pause until its ring closes. The new room opens at once, with no question. Until the first thing is put away in it, Back to the last room returns to the old run exactly as it was, even after closing the app; from then on the old run is settled. The run screen and Settings still have Give up this run (a second tap confirms). Either way the run ends as not won; finds and keepsakes stay.
- **Losing a stop** ends the run, unless Second wind or a Helping hand stop gave a spare life. In the big Kitchen alone, Second wind keeps the room going: the tray goes back on the pile and that part starts over. Second chance (a rare tool) empties the tray back onto the pile once, for no stars. In the big Kitchen alone, a third of the room finished with no spill makes one tool free at that break's shop, once a run.
- **Spring cleaning** never runs out: on the house plan, each level costs one keepsake more than the last (3, 4, 5, ...) and lets runs take on one more point of workload beyond the house rules' cap of 8. Pick the level for each run on Plan your run, from none up to what you've bought. Each level also makes stops a little messier.
- **Keepsakes:** 3 stars at a stop earns that area's keepsake for each workload tier up to the run's workload (0, 2, 4, ... and on past 8 with spring cleaning), four for the big Kitchen (for each of its three layouts, so all three are worth tidying; two for Quick tidy's smaller cut), and finishing a run earns one. They buy nodes on the **house plan**: rooms for the deck, furniture styles, house rules, room for more house rules, shop tools and perks. While runs are the big Kitchen alone, the plan leaves out rooms and furniture styles (bought ones stay bought). Nothing on the plan makes levels easier.
- **Rooms:** the Kitchen, then the Living room, Bedroom, Study, Bathroom, Craft room, Attic and Garage, bought on the house plan (3 to 6 keepsakes, rising). Each room has three areas with their own backdrop. Each room after the Kitchen adds a twist:
  - **Living room, category baskets:** some slots take any item of a kind, such as "something to read", marked "any" and cycling through what fits.
  - **Bedroom, pairs:** some baskets want a pair, both halves of one sock, shoe or earring.
  - **Study, drawers:** a few items start in closed drawers; tap a drawer to open it.
  - **Bathroom, fragile:** glass and china can't go in the tray; tapping one with no basket for it bounces it.
  - **Craft room, dust:** dusty items need one tap to wipe them, then another to put them away.
  - **Attic, chest and key:** putting the key in its basket opens the chest, and more items come out.
  - **Garage, boxes:** some baskets are boxes, packed straight from the pile, never from the tray.
- **Feel:** items drop into the pile when a level starts, tumble a little as they fly, and pop into their basket slot; baskets dip as they fill and sparkle as they close; a spill shakes the board; a finished level gets confetti and its stars pop in one at a time. Every effect is short, nothing waits on one, a tap on the end card shows it all at once, and the phone's reduce-motion setting turns the movement off. On Android a light buzz goes with landings, closes and spills while sound is on.
- **House rules:** four to start (Long lease, Quick tidy, Small tray, Cozy blanket); the other five are on the house plan, and the run setup lists them as locked.
- **Your house:** a cutaway house where every room shows its real backdrop and furniture in the style picked for it, with a little clutter until every area has a keepsake. Keepsakes earned show as small charms in the room. The home screen is the house on the art's sky and lawn (`ui_title_bg`) under the logo, with a coral Play button, House rules and House plan beside it, and Recipes and Settings in the top corners. Rooms not opened yet show drawn curtains. Tapping a room you have opens its furniture: its first style to start, two more bought on the house plan (2 and 3 keepsakes, after the room itself), each named by its art (Kitchen: Classic, Cottage, Retro diner). Looks only; a style shows as coming soon until its art is in.
- **Recipe box:** every item you put away is collected, room by room.

## Saves and backups

Everything saves as you go: after every move (mid-level included), after every shop purchase, and when the app is hidden. Opening it again lands exactly where it was left, on the same pile. The one exception: a stop laid out by an older version of the level maker (`GENERATOR_VERSION`, recorded as the run's `layout`) starts again with today's layout, so looks changes reach a run in progress.

- Saves live in localStorage under `tidy:progress`, `tidy:meta`, `tidy:run`, `tidy:lastrun` (the run left for a new one, until that one is begun) and `tidy:resume`. Each has a version and is cleaned on load: ids a version doesn't know are dropped, and data that can't be read is kept aside under `<key>:unreadable` rather than lost. The run save is the exception: a run in a format this version can't read or migrate (`RUN_MIGRATIONS` in `src/run/Run.ts`) is erased, since it's only the trip in progress.
- The installed app checks for a new version whenever it comes back on screen and hourly while open. A new version takes over in the background and the page reloads into it at a calm moment: straight away on any screen but a stop, after a stop, or when the app is put away (`src/ui/Updates.ts`). Every move is saved, so it picks up exactly where it was.
- **Settings > Save a backup** shares or downloads a `tidy-YYYY-MM-DD.json` file (same approach as the Banana app). **Load a backup** shows what's in it, then **Merge** (keeps the best of both) or **Replace everything** (asks for a second tap).
- At start the game asks the browser to keep its storage (`navigator.storage.persist()`).

## Running it

```
npm install
npm run dev        # local server
npm test           # rules, generator and level tests
npm run build      # type-check and build to dist/
```

Add `?demo` to the address to watch a throwaway Kitchen level play itself, or `?demo=study` (any room id) to see that room's twist. Nothing is saved in a demo.

Every push to `main` runs the tests, builds, and deploys to GitHub Pages (`.github/workflows/deploy.yml`).

## How the code is laid out

| Folder | What lives there |
| --- | --- |
| `src/core` | The rules, with no drawing: `Item`, `ItemCatalog`, `LayeredPile`, `Basket`, `BasketQueue`, `Tray`, `Level` |
| `src/gen` | Level generation: `Rng`, `DifficultyCurve`, `LevelGenerator`, `PlayerModel`, `Grader` |
| `src/meta` | `Room` and its `Area`s, `Meta` (house plan, trinkets, recipe box, keepsakes, records), `PlaySession` (undo, hints, Second chance), `Resume` (where the game was left), `Backup`, `Legacy` (old Kitchen stars into keepsakes), `Store` |
| `src/run` | `Run` (a run as plain, saved state), `Modifier` (how trinkets and perks fold into the run and the level profile), `Route` (the branching route), `Deck`, `Shop`, `Scorer` (combos and coin tallies) |
| `src/render` | `AssetLoader` (the only code that knows where art lives), `Layout`, `BoardView`, `Fx` (sparkles, floating text), `Sfx` (sounds made with Web Audio), `Icons` (UI icons, with drawn stand-ins for missing art), `Paint` (the shared look: colors, shadows, discs, paper, the wooden shelf and tray) |
| `src/ui` | `App` (canvas, scaling, input, screens, picking up where it was left), `GameScreen` with a `PlayMode` (a run stop, or a demo) and its `RoomControls` (pause, tools, New run), `HomeScreen`, `RunSetupScreen`, `RunScreen`, `HousePlanScreen`, `CollectionScreen`, `SettingsScreen`, `MenuScreen` (scrolling list base) |
| `src/data` | Item catalog, rooms, trinkets, perks, tools, and the house plan |

### Levels are solvable by construction

`LevelGenerator` fills the baskets, writes a perfect tap order (the witness), then places items in reverse order so the last item tapped goes in first, at the bottom. Stacks are columns placed during that reverse pass. A depth cap limits how deep anything is buried. Each candidate is graded by a simple model of a casual player, and kept when its 3-star rate lands in the band the difficulty curve asks for. The tests check solvability, depth, stacks, varieties and difficulty with property tests (`npm run test:deep` runs 10,000 cases each).

### Changing things

- **A new item:** add it to `src/data/catalog.ts`, draw its sprite, and run `npm run art -- <art folder>`. An item with no sprite shows a lettered placeholder.
- **Art:** `npm run art -- <art folder>` copies the sprites listed in that folder's `manifest.json` into `public/art`. The art is original cartoon art drawn by code (Python + Pillow) and rendered smooth at HD size, kept outside this repo.
- **Difficulty:** `src/gen/DifficultyCurve.ts` maps 0 to 1 onto the generator's knobs, and `Run.profileFor` picks the point for each stop. Bump `GENERATOR_VERSION` when the generator's output changes for the same seed.
- **A new room for runs:** add its items to the catalog and a `Room` with its areas (one background each) to `RUN_ROOMS` in `src/data/rooms.ts`. The house plan gives it a node, priced by its place in the list. It shows as coming soon until all of its art is in the manifest, and it needs `keepsake_<area>`, a slot on `ui_house_shell` and its furniture in `src/data/furniture.ts` (`test/rooms.test.ts` checks all of this).
- **A room twist:** a `RoomRule` in `src/gen/RoomRules.ts`. It rewrites a generated level around its perfect run (only where the run allows it), then replays the run; if the run no longer clears with 3 stars the level is kept as it was. The rules themselves live in `Level` (events `dusted`, `refused`, `opened`), and `BoardView` draws them.
- **A trinket or perk:** one `Modifier` entry in `src/data/trinkets.ts` or `perks.ts` (a `config` and/or `profile` function and a heat), plus a node in `src/data/plan.ts` if it should be unlocked. Limits in `src/run/Modifier.ts` keep stacks sane.
- **A shop tool:** an entry in `src/data/tools.ts`; a charge also needs its button in `GameScreen`, a passive its effect in `Run.withTools` or `Run.coinsFor`.
- **A save format change:** bump that save's version and teach its `clean` to read the old one. Never drop a save silently.
- **UI art:** `ART.md` lists every sprite id the game looks for.
