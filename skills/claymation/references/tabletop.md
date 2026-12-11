# Tabletop: the set on a real table

A real clay set sits on a board, on a desk, in a room, with the maker's mess around it. Seeing the edge of the set
and the full-size world around it is what makes it read as tiny and handmade. One line, LAST in `scene()`, after the
ground and the shots (it reads both):

```js
import { tabletop } from './lib/clay-table.js';
tabletop(stage, { surface: 'desk', base: 'board', backdrop: 'room', clutter: 0.6 });
```

It cuts every clay material to the base (the ground that ran to the horizon stops at a rough clay rim), puts the base
on a table at true size, hides the painted sky behind a soft room, and adds the shots `bts` and `desk-level`.
Scale comes from `thumb`: one thumbprint is about 18 mm, so `thumb: 0.5` makes 1 unit = 36 mm.

## Options

| Option | Default | What it does |
|---|---|---|
| `surface` | `'desk'` | `desk` oiled oak, 3 planks; `bench` worn beech with stains; `kitchen` pale pine, 6 planks |
| `base` | `'board'` | `board` 12 mm plywood, layered edge; `mat` green cutting mat, 10 mm grid (strongest scale cue); `cake` round foil cake board; `card` 2.5 mm kraft card |
| `backdrop` | `'room'` | `room` wall, window showing the mood's sky, shelves, string lights; `sweep` curved paper under and behind the set; `sky` the room, plus a painted sky behind the set for shots that look up or along the ground (it steps aside for `bts` and any other camera that looks down on the whole desk); `none` keeps the sky and drops the room |
| `clutter` | `0.5` | 0 none. 0.3 a clay block, a tool, crumbs. 0.6 adds tape, mug, knife, ruler, sketch. 1 adds wire, phone on a tripod, jar |
| `lamp` | `true` (`false` with `sky`) | an arm lamp; at night or dusk it is the warm light on the set. Under a `sky` backdrop it would hang in the sky of every low shot, so it is off unless you ask |
| `paper` | `'#e9ddcc'` | sweep colour |
| `size` | fits the clay | `[w, d]` of the clay area in scene units, if the fit cuts something off |
| `yaw` | from the shots | quarter turns of the table; front faces where the scene's own cameras stand |
| `seed` | `3` | moves the clutter |

Low side-on cameras near the base's edge show plywood and the room past it. Shoot the set from its front, or call
`tabletop` with a `size` big enough to give the set a margin.

## Which to use

| Brief | Pick |
|---|---|
| Cosy, "made at home", behind the scenes | `desk` + `board` + `room` |
| Workshop, process, maker video | `bench` + `mat` + `room`, `clutter: 0.9` |
| Clean product or character shot | `kitchen` + `cake` + `sweep`, `clutter: 0.3` |
| Craft or school project | `desk` + `card` + `room` |
| A world that should feel endless (no table) | do not call it |

The night and dusk moods dim the room and light the lamp; the window always shows the mood's sky.
Clutter is spare clay in the scene's own colours, wooden and metal tools, tape, a mug, crumbs. Only the clay is clay:
wood, paper, metal and ceramic are plain materials, and that contrast is the point. Tall props never stand between
the scene's own cameras and their subject.

## The two shots

| Shot | What it shows | Use |
|---|---|---|
| `bts` | pull-back: the whole table, the set about 40% of the frame, slow push in | the reveal at the end ("it was all on a desk"), a thumbnail |
| `desk-level` | eye just above the table, across it into the set; base edge low in frame, clay crumbs soft in front | an opener, a hero moment, anything that should feel like a phone on the table |

Both have a tall version for Reels. A film that ends on `bts` reads as making-of: `{ shot: 'bts', seconds: 4 }` last.

## Notes

- The scene's own wide and close shots still work: the room shows as soft shapes behind.
- Cost: about 20 to 25 k triangles and 9 draw calls; about 0.3 s of build plus shader compile.
- If the rim rises too high (a building crosses the edge), pass a `size` that keeps it inside.
