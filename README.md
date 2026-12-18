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
| `src/meta` | `Room`, `Progression` (stars and unlocks, saved in localStorage), `PlaySession` (undo and hints) |
| `src/levels` | `LevelSource`: baked campaign levels, or a fresh endless level |
| `src/render` | `AssetLoader` (the only code that knows where art lives), `BoardLayout`, `BoardView`, `Animator` |
| `src/ui` | `App` (canvas, scaling, input, screens), `HomeScreen`, `GameScreen`, `Button`, `Text` |
| `src/data` | The Kitchen item catalog, rooms, and `levels.json` (baked campaign levels) |

### Levels are solvable by construction

`LevelGenerator` fills the baskets, writes a perfect tap order (the witness), then places items in reverse order so the last item tapped goes in first, at the bottom. Stacks are columns placed during that reverse pass. A depth cap limits how deep anything is buried. Each candidate is graded by a simple model of a casual player, and kept when its 3-star rate lands in the band the difficulty curve asks for. The tests check solvability, depth, stacks, varieties and difficulty with property tests (`npm run test:deep` runs 10,000 cases each).

### Changing things

- **A new item:** add it to `src/data/catalog.ts`, draw its sprite, and run `npm run art -- <art folder>`. An item with no sprite shows a lettered placeholder.
- **Art:** `npm run art -- <art folder>` copies the sprites listed in that folder's `manifest.json` into `public/art`. The art is original pixel art made by code (Python + Pillow), kept outside this repo.
- **Difficulty:** tune `src/gen/DifficultyCurve.ts`, then run `npm run bake` to regenerate the campaign. Bump `GENERATOR_VERSION` when the generator's output changes for the same seed.
- **A new room:** add its items and a `Room` in `src/data/rooms.ts`, its backgrounds (`bg_<room>`, plus optional `_blue` and `_butter` variants), and rebake.
