# Tidy Simulator

Ad-free tidying game (TypeScript, Vite, Canvas 2D, PWA). See README.md for how it plays and the folder layout.

## Commands

- `npm test` runs all tests (Vitest + fast-check). `npm run test:deep` runs the property tests 10,000 times.
- `npm run build` type-checks (`tsc --noEmit`) and builds to `dist/`.
- `npm run bake` regenerates `src/data/levels.json`. Run it after any change to the generator or difficulty curve, and bump `GENERATOR_VERSION` in `src/gen/LevelGenerator.ts`.
- `npm run art -- <folder>` copies sprites named in that folder's `manifest.json` into `public/art`.

## Rules for changes

- Keep game rules in `src/core` free of drawing and DOM code; tests run them in Node.
- Only `src/render/AssetLoader.ts` knows where art comes from. Missing sprites must keep falling back to placeholders.
- `Level.place(itemId, destination)` is the move; `Level.tap` is the shortcut that picks the first basket. The third overflow (`MAX_OVERFLOWS`) ends the level with a `failed` event, and the grader's player model chooses baskets too.
- Every generated level must stay solvable with 3 stars: the generator places items in reverse witness order. Don't add placement that breaks that.
- Stacks are mixed items piled on each other, not piles of one kind.
- Drawing happens in a 360x640 logical space (`src/render/Layout.ts`); `App` scales it to the screen.
- Write tests first for rule or generator changes. Keep README, CHANGELOG and this file accurate to the code.
- Deploys go out from `main` through `.github/workflows/deploy.yml`; the Vite base path is `/tidy-simulator/`.
