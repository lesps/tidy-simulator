# Art the game looks for

Sprites come from the art folder's `manifest.json` (`npm run art -- <folder>`). Anything missing draws a stand-in, so the game always runs.

| Sprite | Used for | In now? |
| --- | --- | --- |
| item ids in `src/data/catalog.ts` | the items | Kitchen and Living room yes |
| `bg_kitchen`, `_blue`, `_butter` | Kitchen areas: Counter, Pantry, Breakfast table | yes |
| `bg_living_room`, `_blue`, `_green` | Living room areas: Sofa, Bookshelf, Coffee table | yes |
| `ui_basket`, `ui_basket_closed`, `ui_tray_slot`, `ui_star` | the board | yes |
| `ui_coin`, `ui_heat`, `ui_cool`, `ui_trinket_slot` | coins, heat (+ and -), trinket slots | yes |
| `tool_<id>` | shop and tool list (ids in `src/data/tools.ts`) | yes |
| `trinket_<id>` (`trinket_lookalikes` for Look-alikes) | run setup and house plan | yes |
| `emblem_<room>` | run map and house plan room nodes | yes |
| `ui_keepsake` | keepsakes on the plan and run end | yes |
| `ui_lock` | locked plan nodes | yes |
| `ui_house`, `ui_recipe_box`, `ui_settings` | home screen buttons | yes |
| `ui_life` | spare lives on the run map | yes |

| `keepsake_<area>` | keepsakes standing in the house picture | yes, all 24 |
| `before_<room>`, `after_<room>` (with `keepsakeSpots`) | room pictures in Your house | yes |
| `ui_house_frame` (with `slots`, `slotSize`) | the house picture's frame | yes |

Each room's mechanic UI (pairs, drawers, fragile, dust, chest and key, boxes) is in the art folder but not used until those rules are built.

A room joins runs once every background and item it lists is in the manifest (`Room.art`).
