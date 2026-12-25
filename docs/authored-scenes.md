# Building stops from hand-composed scenes

Status: proposal, Dec 25. Nothing here is live; 0.19.4 stays as it is. Written for the build and art sides and for the coordinator.

## Why the current placer can't get there

Today's generator (0.19.x) picks a theme for each surface, picks the kinds, then searches for free spots near the theme's middle under rules (inside the furniture, side by side, what may rest on what). The rules only forbid bad results. Nothing in it knows what a moment in a kitchen looks like: a bowl with a whisk lying in it, flour spilt beside it, eggs waiting. So it produces neat rows of related things. Tuning it makes the rows fuller or emptier, not more believable.

The audit below also shows the rules don't hold as drawn. They test an item's footprint circle, but the pictures are wider and taller than that circle.

## What changes

A room has a **library of small scenes**, each hand-composed by the art side as slots: a position, a layer, a pose, a lean and which kinds may fill it. A stop is **chosen and filled** from that library. It is not searched for. Composition comes from the artist. Variety comes from which scenes are chosen, which kinds fill each slot, mirroring, and optional slots thinning a scene out.

The slot format is agreed with the art side (sent Dec 25), one JSON file per scene in `art/scenes/<room>/<id>.json`:

- **Scene:** `id`, `host` (top, shelf, seat, floor or mat), optional `pieces`, `story` tags, `size` (footprint in px at the 360-wide room's scale and 80% item size), `origin` (front-left of the host surface), `mirror`, `slots`, and optional `spill` slots that carry the scene onto the floor in front of its host.
- **Slot:** `id`, `x`, `y`, `layer` (higher covers lower), `pose`, `tilt` range, `size`, `accepts` (kind ids or named groups), `on` (rests on another slot; only real holders hold), `required`, and `twin` (same kind as another slot).

## How a stop is built

1. **Story.** Each area gets one story per stop, for example baking midway, breakfast left out, shopping half unpacked, the washing-up pile, tea for guests or jam-making. About 70% of the scenes come from that story; the rest are lived-in scenes any story allows, like shelf rows and cupboard things. One story is what makes the area read as one moment.
2. **Fit scenes to furniture.** Every piece of furniture gets at least one scene, as `Compose` does today. Scenes are packed along each surface's width by footprint, and shelf boards take row scenes end to end. Spill slots go in front of their host. The front band of floor, above the tray, is filled by spills and by low pieces (bag, crate, basket). Today's furniture ends around y 465 in the 640 frame, the lowest ground line is at 505 and the tray starts at about 532, which is why Spencer's screenshots show a bare band there.
3. **Fill slots.** The difficulty profile sets a basket count, capped by how many slots the chosen scenes have. Kinds are assigned so that every kind appears a multiple of three times, because baskets take three:
   - Required slots first, by story weight and variety.
   - Then optional slots, to bring each kind's count up to a multiple of three.
   - Optional slots still empty are dropped, so the scene thins out.
   - Twins get the same kind.
4. **Geometry.** Each item takes its slot's place, layer and pose, with a small jitter, and its size from the catalog at `SCENE_ITEM`. A mirrored scene flips x and tilt. Covering comes from layer plus the drawn outlines (`Item.overlaps`), so it is fixed by the composition.
5. **Order and baskets.** Covering only goes from higher layers to lower ones, so it can never loop, and a tap order that clears the stop always exists. Today we pick the tap order and then place items to fit it. Here it is the other way round:
   - Sample a tap order that respects covering.
   - Run today's `planWitness` simulation on the real pile instead of a flat one, with the out-of-order knob reaching for buried things, to set the basket queue.
   - Window and tray work as today.
   - The grader's playouts measure the three-star rate. The band loop nudges basket order, window and tray first. Only if those fail does it swap a scene for a flatter or more layered one.
6. **Taps.** Targeting stays as it is: nearest free item within a thumb's reach of 44 points. The rules a scene must meet are tested once per scene:
   - Things on the same layer are at least 0.6 of a diameter apart.
   - A covered thing shows at least a quarter of its picture.
   - A tap 10 to 14 points off centre picks the right item at least 99% of the time. 0.19.4 manages 99.7%.

### Difficulty knobs, old to new

| Today | With authored scenes |
|---|---|
| density, item count | how many scenes, and how many optional slots are kept |
| coverage, stack rate | flat scenes against layered ones (a bowl with things in it, a stack of plates) |
| out of order | how deep the next baskets' things sit in the tap order |
| window, tray | unchanged |

## How many scenes a room needs

| Host | Scenes per stop | Library (about 3 times use) |
|---|---|---|
| Worktops, island, stove | 3 to 4 | 10 to 12 |
| Table | 2 | 6 |
| Shelf boards (rows) | 4 to 6 | 6 (rows look different once filled) |
| Seats, crate, bag, cart | 3 to 4 | 8 |
| Floor and mat spills | 3 to 4 | 10 |
| Kitchen total | about 15 to 18 | about 40 |

Mirroring and thinned optional slots stretch each authored scene, so about 25 to 30 hand-made scenes cover the Kitchen without visible repeats. Rule: never the same scene twice in one stop, and not within three stops of the same area. **For a first believability test, 12 to 15 scenes for one story is enough.**

## What carries over

- **intent.ts:** the pose map (a slot's default pose), `offFloor` (validation), themes (become kind groups and story tags), `holds` (which hosts a scene may use).
- **Compose.ts:** every piece gets a scene first; floor groups go next to the furniture they belong with (becomes spill placement). The merge logic is no longer needed.
- **Settle.ts:** the inside-the-furniture and edge rules become library validation, fixed to use drawn outlines. Kept: `depthWith`, the cover tracker, `Item.overlaps`. Dropped: the candidate search, `sceneScore`, rescue rounds.
- **LevelGenerator.ts:** the band loop, grader, `nudge`, `planWitness` (on the real pile) and the version and seed split. Dropped: `holds`, `SCENE_PACK`, `SCENE_FILL` and the capacity estimates; slot count is the capacity now.
- **Tests:** `intent.test.ts` checks become per-scene validation, plus the tap check.

## Findings on 0.19.4 (from Spencer's screenshots)

- **Version.** His phone is very likely on 0.19.4. The counter has the grocery bag (0.19.3 and later), and stop 1 holds 28 baskets (84 things), which matches 0.19.4's 80% size; 0.19.3 stops held 57 to 72 things. The app updates on reopen, and 0.19.4 had been live about four hours. His exact stop can't be rebuilt without his run's seed.
- **The rules fail as drawn.** An audit of 18 stops of 0.19.4 (1,434 things):
  - 12% hang past their furniture's sides as drawn.
  - 8% reach more than a little past a worktop's back edge.
  - 6 things hang off the mat.
  - 26 pitchers stand on bare floor.

  Causes:
  - The side rule keeps the footprint circle 0.6 of a radius inside the edge, but bowls, teapots and baguettes are drawn wider than that circle.
  - The back rule only tests the bottom of the picture, so heaped fruit and tall things rise past the back.
  - A glass on a bagel is allowed because any flat or round-flat kind counts as a holder, food included.
  - Pitchers in a floor row are allowed because the cupboard theme includes them.

  The library's validation fixes all four. In the meantime the current rules could be patched to use drawn outlines, but placement changes are on hold.
- **Bands on his phone.** The game is a fixed 360x640 frame fitted inside the safe area. On his iPhone (393x852 points) that leaves 89 points of plain colour above the room (59 of it status bar) and 64 below (34 home bar). About 30 points top and bottom are inside the safe area and simply unused, because the phone is taller than 9:16. It could fill the screen in two steps:
  - Draw the backdrop full-bleed behind the status and home bars.
  - Let the view grow taller on taller phones (about 695 instead of 640 here), giving the extra height to the room between the baskets and the tray.

  That is a layout change for later, not part of this proposal.

## Covered-thing shading

Today covered things are drawn 30% darker (×0.70, 0.68, 0.74), which reads as brown smudges. Two lighter options, pictures only, in the full phone frame:

- **Lighter:** 14% darker.
- **Lighter, softer colour:** 18% darker with a third of the colour taken out.

Take: the softer one. Covered things stay recognisable as what they are, and the loss of colour says "not yet" more clearly than darkness alone. Free things are untouched.

## Next steps (on a branch, nothing live)

1. Load and validate the art side's first scenes; build one test stop; phone-frame pictures next to the target picture.
2. Slot filling, tap order, baskets and the difficulty band; simulation against 0.19.4.
3. Spencer judges by playing a preview. Ship behind a layout version bump only after he likes it.
