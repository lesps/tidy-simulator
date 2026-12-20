# Tidy Simulator

Ad-free tidying game (TypeScript, Vite, Canvas 2D, PWA). See README.md for how it plays and the folder layout.

## Commands

- `npm test` runs all tests (Vitest + fast-check). `npm run test:deep` runs the property tests 10,000 times.
- `npm run build` type-checks (`tsc --noEmit`) and builds to `dist/`.
- Bump `GENERATOR_VERSION` in `src/gen/LevelGenerator.ts` whenever the generator's output changes for the same seed.
- `npm run art -- <folder>` copies sprites named in that folder's `manifest.json` into `public/art`.

## Rules for changes

- Keep game rules in `src/core` free of drawing and DOM code; tests run them in Node.
- Only `src/render/AssetLoader.ts` knows where art comes from. Missing sprites must keep falling back to placeholders.
- When two or more baskets want a tapped item, `GameScreen.lift` marks it lifted and `BoardView.pickerSpots` lays out one choice card per basket beside it (`pickerAt` hit-tests them; `chooseFor` checks the cards before the basket row), so the choice is in thumb reach.
- Economy knobs: `BASE_PAY` and `SWEETS_PER_COIN` (`Run.coinsFor`), `COMBO` (`Scorer`), tool `basePrice` (`src/data/tools.ts`), `priceOf` creep (`Shop.ts`) and `coinMultiplier` (`Modifier.ts`). Aim for about one buy per shop.
- `Level.place(itemId, destination)` is the move; `Level.tap` is the shortcut that picks the first basket. The third overflow (`MAX_OVERFLOWS`) ends the level with a `failed` event, and the grader's player model chooses baskets too.
- Every generated level must stay solvable with 3 stars: the generator places items in reverse witness order. Don't add placement that breaks that.
- Stacks are mixed items piled on each other, not piles of one kind.
- Drawing happens in a 360x640 logical space (`src/render/Layout.ts`); `App` scales it to the screen.
- Write tests first for rule or generator changes. Keep README, CHANGELOG and this file accurate to the code.
- Players never see the words heat or trinket: a trinket is a **house rule** and heat is **workload** (`workloadIcon`, `workloadText`, `signed` in `src/render/Icons.ts`). `test/words.test.ts` checks the data and every screen.
- Runs, trinkets and the house plan only widen choice. Trinkets fold into the difficulty profile before generation; bought tools change the spec after it (`Run.withTools`), so they can only help. Keep it that way.
- Save on every change. `GameScreen` calls `mode.save` after every move, `App` flushes the current screen on `pagehide` and `visibilitychange`, and `Resume` records which screen to reopen. A new screen that holds state must save it too.
- Saves are versioned and cleaned on load (`Meta.clean`, `Run.fromState`, `Resume.load`). Never let a newer build wipe or throw on older data, with one exception: a run save (`tidy:run`) that `migrateRun` can't bring up to `RUN_VERSION` is erased, because it's only the trip in progress. Bump `GENERATOR_VERSION` whenever placement or looks of a level change: a run's stop saved with another `layout` is made again on resume. When the run format changes, bump `RUN_VERSION` and add a step to `RUN_MIGRATIONS` where the old save can be carried over, and add a fixture under `test/fixtures/` from the old build; `readJson` keeps unreadable data under `<key>:unreadable`. Backups (`src/meta/Backup.ts`) must cover every key in `SAVE_KEYS`. The old `progress` key (stars from the fixed Kitchen levels removed in 0.7.0) is still carried and read by `Legacy.oldStars`, which `Meta.absorbStars` turns into keepsakes on every start; it only ever adds.
- Room twists never touch the generator: `applyRule` in `src/gen/RoomRules.ts` rewrites a finished level around its witness and must replay it to 3 stars, or give the level back unchanged. A witness step is an item id or a drawer id (`Level.step`). New item or level fields are optional, so older saves read the same.
- Rooms are seen from above when an area's backdrop has `view: "top"` (`App.viewOf`): `topScene` lays out the pieces, `pileSurfaces(..., 'top')` gives each top face plus the open floor, items use `TOP_SCALE` and lie at angles (`Surface.scatter`), and `forView` scales a stop's baskets by `TOP_BASKETS`. Overhead placement scores each spot by how much bare room it covers (`CoverGrid`, `COVER_GAIN`/`COVER_HIDE` in `Settle.ts`); a shelf board's `rise` is its bay. `test/rooms.test.ts` checks that every shelf bay holds something and less than 25% of the room is bare. Taps reach any item within `FINGER` view pixels and prefer an uncovered item (`BoardView.targetAt`).
- Furniture (`Level.furniture`) is drawn only: the rules, the witness and the grader never see it. The generator settles clutter onto the area's surfaces (`pileSurfaces` in `src/data/furniture.ts`, overridable per sprite by the manifest's `spots`) with `Settler` (`src/gen/Settle.ts`): every surface is a top face with depth (`y0` back edge to `y1` front edge, a perspective `scale`, a `weight` for its share of the clutter); items rest on a ground line in it, or on a lower item, using each kind's `bbox` height, and carry `ground` and `surface` for their shadow. A later item may never touch the picture of one further forward in the room, so drawing in z order is always back to front. An item only rests on something that is itself on the surface (a dome-shaped lean, so neighbours overlap sideways); only stacks go higher, capped at `STACK_CAP`. Tipped items have `|tilt| > 0.8` and half height `TIPPED_HALF`; the generator's `aspect` option decides which kinds tip. Placement order is still reverse witness order, so the witness holds whatever the shapes. A pile that won't settle falls back to the old free heap rather than fail. Every item is wanted by a basket, so a won stop leaves the pile empty.
- Animations are decoration only: they never block input or the rules, stay under about half a second, and check `Motion.reduced` (`src/render/Motion.ts`).
- `test/ui.test.ts` drives the screens with a canvas that draws nothing; keep it passing when screens change.
- `test/layout.test.ts` draws every screen into a canvas that records where text lands and fails when words run off the side or sit on other words (widths measured a little wider than SF Pro Rounded). Give a line that could run long `maxW` in its `Text.draw` style (it shrinks to fit, down to 70%), or wrap it with `Text.wrap`/`Text.para`.
- The game is a fixed 360x640 view, scaled to fit inside the phone's safe area (`fitView` in `src/render/Layout.ts`, insets read from CSS `env(safe-area-inset-*)`).
- Deploys go out from `main` through `.github/workflows/deploy.yml`; the Vite base path is `/tidy-simulator/`.
