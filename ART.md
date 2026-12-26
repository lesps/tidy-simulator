# Art the game looks for

Sprites come from the art folder's `manifest.json` (`npm run art -- <folder>`). Anything missing draws a stand-in, so the game always runs. An entry may add `fileHD` (smooth art at `hdScale` times the size); the game draws it smoothed into the same box and falls back to `file` if it can't load. Every entry in the current set has `fileHD`, so the service worker precaches only the `@Nx` files (`vite.config.ts`).

| Sprite | Used for | In now? |
| --- | --- | --- |
| item ids in `src/data/catalog.ts` | the items | Kitchen and Living room yes |
| `bg_kitchen`, `_blue`, `_butter` | Kitchen areas: Counter, Pantry, Breakfast table | yes |
| `bg_living_room`, `_blue`, `_green` | Living room areas: Sofa, Bookshelf, Coffee table | yes |
| `ui_basket`, `ui_basket_closed`, `ui_tray_slot`, `ui_star` | the board | yes |
| `ui_coin`, `ui_trinket_slot`, `ui_workload`, `ui_workload_light` | coins, house rule slots, workload (`ui_heat` and `ui_cool` are no longer used) | yes, drawn here by `scripts/icons.cjs` |
| `tool_<id>` | shop and tool list (ids in `src/data/tools.ts`) | yes |
| `trinket_<id>` (`trinket_lookalikes` for Look-alikes) | house rule badges: run setup and house plan | yes |
| `tag_messy`, `tag_light`, `tag_yard_sale`, `tag_heirloom`, `tag_helper` | route badges: run screen overview (a badged stop is drawn as its badge) and stop cards (spec in the art folder's route-badges.md) | yes |
| `emblem_<room>` | run map and house plan room nodes | yes |
| `ui_keepsake` | keepsakes on the plan and run end | yes |
| `ui_lock` | locked plan nodes | yes |
| `ui_house`, `ui_recipe_box`, `ui_settings` | home screen buttons | yes |
| `ui_life` | spare lives on the run map | yes |

| `keepsake_<area>` | keepsakes standing in the house picture | yes, all 24 |

| `ui_pair_badge`, `ui_pair_half` | Bedroom pair slots | yes |
| `ui_drawer_closed`, `ui_drawer_open` | Study drawers | yes |
| `ui_fragile_badge`, `ui_tray_blocked` | Bathroom fragile items | yes |
| `ui_dust_s`, `ui_dust_m`, `ui_dust_l` | Craft room dust covers | yes |
| `ui_chest_closed`, `ui_chest_open`, `ui_lock_badge` | Attic chest | yes |
| `ui_box_open`, `ui_box_sealed`, `ui_box_badge` | Garage boxes | yes |

The tool, charm (`trinket_`), head start (`perk_`) and small interface icons (`ui_coin`, `ui_star`, `ui_keepsake`, `ui_house`, `ui_recipe_box`, `ui_settings`, `ui_workload*`) are drawn here by `scripts/icons.cjs` and marked `local`, as are the kawaii `ui_basket`, `ui_basket_closed`, `ui_logo` and `ui_trinket_slot` taken from the art side's `kb_` set. Awnings are drawn by `Paint.awning`.

Not used yet: `ui_dust_texture`, `ui_dust_puff`, `ui_box_packed`, `tool_shuffle`, `ui_book_frame`, `ui_book_slot`.

A room joins runs once every background and item it lists is in the manifest (`Room.art`).

## Wide rooms

An area with a `WIDE_SCENES` entry in `src/data/furniture.ts` scrolls once its overhead backdrop's manifest entry has `w` of that width (640 for the Kitchen); until then it plays one screen wide. Brief: the art folder's `wide-rooms.md` (backdrops 640 x 640, a back wall that doesn't repeat across the width, and four new Kitchen pieces: `kitchen_stove`, `kitchen_hutch`, `kitchen_bench`, `kitchen_cart`). A backdrop narrower than its room repeats, as a stand-in. The Kitchen's are in (0.18.0). Items may have `sizeClass` `XL` (64 px) or `XXL` (80 px) for statement pieces; they turn up once a stop. Families whose members differ in shape: the art folder's `item-variety.md`.

## Furniture

Since 0.13.0 rooms are drawn from above: backdrops and furniture carry `view: "top"`, and furniture boxes are the overhead sizes in the art folder's `overhead-rooms.md` (the game draws them at 0.9). The side-view notes below still describe the fields.

`furn_<piece>_<style>` (style `a` Classic, `b` Cottage, `c` Retro), in the manifest's `ui` section, drawn into each piece's box from `src/data/furniture.ts` (the anchor is honoured). Optional `tops` give each surface's top face as `[left, back edge, right, front edge]` (fractions of the box) for the 2.5D room, and replace `spots` for that sprite; every piece has them since 0.12.1 (brief: `furniture-tops.md` in the art folder); without them the game falls back to a shallow band under each spot. Optional `spots` (fractions of the box) move where items sit; optional `styleName` renames a style. The full piece list with sizes is `furniture-list.md` in the art folder. A missing piece draws a plain stand-in; a style is offered on the house plan only once every piece of that room has it.

## House

Since 0.32.0 the title and the house are a cottage drawn in code (`src/render/Cottage.ts`); the pictures below are only for `?flat`. `ui_window_kitchen_messy` and `_tidy` still show through the Kitchen's window and on its card.

`ui_house_shell` (360x520, 8 transparent openings of `slotSize` at `slots`) is the house the home screen and Your house draw, with each room's backdrop and furniture drawn into its opening. Rooms not opened show `ui_room_closed` (curtains) with the lock on top. The title screen draws `ui_title_bg` full screen and `ui_logo` at the top; layout in the art folder's `title-screen.md`. The old `ui_house_frame` and `before_`/`after_` scenes were removed in 0.12.1.

