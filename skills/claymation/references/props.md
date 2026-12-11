# Props: one line per object

`lib/clay-props.js` holds ready-made clay props. Use them for everything that is not the hero, and often for the hero
too. Read this page, not the source. Picture of every prop: `assets/gallery/props.jpg`. Four complete scenes to start
from: `assets/starters/` (`city-block`, `room`, `market-street`, `landscape`); copy one over `scene.js` and edit it.

```js
import { usePalette, put, crowd, spread, make, move, tone, tree, house, person, cat } from './lib/clay-props.js';
const P = usePalette({ leaf: '#3fae7d', roof: '#d8503c' });          // once, at the top: every prop's default colours
put(stage, house({ kind: 'cottage', shutters: P.leaf }), [-3, 0, -1], 0.3);         // static prop: lumps -> model, placed
stage.add(crowd((seed) => tree({ kind: 'pine', seed }), spread({ n: 30, x: [-8, 8], z: [-6, -3] }), { sway: 0.03 }));
const kid = person({ pose: 'walk', path: [[-3, 0], [3, 0], [3, 2]], every: 10 }); stage.add(kid);   // living: ticks itself
```

## Rules

- **Scale**: toy scale, base at y 0, front facing +z. A person is 1.1 tall, a door 0.65, a cottage 2, a car 1.6 long.
  Grow anything with `size` (static) or the `scale` argument of `put`. Sizes below are at `size: 1`.
- **Static props** return a lumps array (with their own wobble/boil). `put(stage, lumps, at, turn, scale)` makes and adds
  one; `make(lumps)` returns the model; `move(lumps, at, turn, k)` shifts lumps so you can merge several props into
  ONE model (`make([...bowl(), ...move(cup(), [0.4, 0, 0])])`): one draw call instead of two.
- **Crowds**: `crowd((seed, k) => prop({ seed }), items, { kinds: 3, sway })` makes `kinds` variants, one draw each.
  `items` are scatter items `{ at, rot, scale }`; `spread({ n, x, z, gap, seed, y, size, avoid })` makes them (`y` and
  `avoid` may be functions of `(x, z)`). The group has `.place(fn)` like a scatter, with global indexes.
- **Living props** return a Group with `.tick(t)`; `stage.add(it)` runs it. Change `.pose` any time (pure in `t`).
  `path: [[x, z] | [x, y, z], ...]` + `every` (seconds a lap) + `phase` drive it round a loop (open paths jump back).
  Handles for acting: `.face` (kit face: `act({ open, mouth })`), `.head`, `.arms[0|1]`, `.legs`, `.tail`.
  To add an action: `stage.add(p, (t) => { p.tick(t); p.arms[1].rotation.x = -1.2; })`.
- **Colours**: palette roles `ground leaf wood wall roof accent cream ink sky glow skin stone`. Every colour option
  defaults to a role, so a scene stays in its palette; `tone(hex, k)` gives a lighter (k > 0) or darker shade.
- **Night**: windows, lamps, lanterns, headlights and the moon glow by themselves. Real light needs `stage.lamp`;
  `lamp()` returns `.light`, the bulb's offset.

## Catalogue

Triangles at `size: 1` (draws in brackets for living props; static props are one or two draws).
In a `crowd` they cost about 60%.

| Prop | What | Key options | Tris |
|---|---|---|---|
| `tree` | tree, about 1.7 tall | `kind` round, pine, tall, palm; `leaf`, `trunk`, `fruit` colour | 1.5 to 7 k |
| `bush` | heap of leafy balls, 0.6 tall | `flowers` colour, `pot` colour | 4 k |
| `flower` | flower on a stem, 0.4 | `kind` daisy, tulip; `color`, `centre` | 1.7 k |
| `grass` | tuft of fat blades, 0.3 | `n`, `color` | 1.6 k |
| `rock` | 1 to 3 squashed stones | `n`, `color` | 2 k |
| `hill` | hill or mountain | `kind` hill, mountain; `w`, `h`, `snow` colour | 1 to 2 k |
| `cloud` | cotton cloud, centred | `string` (thread length up), `color` | 2.6 k |
| `sun` | sun with rays, or crescent moon (glows at night); centred, faces +z | `kind` sun, moon | 0.6 to 3 k |
| `house` | house with door and glowing windows | `kind` cottage, town (2 floors, 2.4 tall), hut; `wall`, `roof`, `shutters` | 4 to 7 k |
| `shop` | shop with striped awning, big window, sign | `awning: [c1, c2]`, `icon`, `sign` | 10 k |
| `tower` | block of flats, lit windows front and +x side | `floors` (0.5 each), `w`, `d`, `wall` | 8 k |
| `stall` | market stall, counter 0.82 high, awning | `goods` fruit, bowls, buns, null; `awning`, `cloth`, `w` | 20 k |
| `crate` | open crate heaped with fruit | `fill`, `w` | 4 k |
| `lamp` | lamp; `.light` is the bulb offset | `kind` street, post, floor; `h` | 2.5 k |
| `lanterns` | living: paper lanterns swinging on a sagging string | `from`, `to`, `n`, `sag`, `colors`, `poles` | 13 k (5) |
| `sign` | board with a raised icon | `kind` post, hang, wall; `icon` star, heart, fish, cup, arrow; `w`, `h` | 2 k |
| `fence` | fence along x, centred | `length`, `kind` picket, rail | 5 k |
| `bench` | bench, seat 0.33 high | `w`, `color`, `legs` | 1 k |
| `chair` / `table` | chair (seat 0.32) / table (top 0.55) with chairs round it | `kind` round, square; `chairs`, `cloth`, `cushion` | 2 / 9 k |
| `door` / `window` | flat pieces to press onto a wall: `move(window(), [x, y, wallZ], turn)` | `w`, `h`, `shutters`, `bars`, `glow`, `arch` | 0.5 k |
| `bridge` | stone arch bridge along x; `.deck(x)` is its path height | `span`, `width`, `h` | 11 k |
| `puddle` | wet oval with lamp-colour glints | `w`, `d`, `glints` (a list of colours) | 1 k |
| `bowl` / `cup` / `bread` / `fruit` | food: bowl 0.44 across, mug 0.25 tall | bowl `fill` noodles, rice, soup; cup `kind` mug, tea; bread `kind` loaf, bun, baguette; fruit `kind` apple, orange, pear, banana, grapes | 0.5 to 3 k |
| `figure` | far-away person for crowds, 1 tall | `top`, `skin`, `hair`, `umbrella` colour | 3 to 7 k |
| `person` | living: person with a face, 1.1 tall | `pose` stand, wave, walk, sit, cheer, sleep; `style` bob, bun, cap, curly, none; `top`, `bottom`, `skin`, `hair`, `umbrella`, `path` | 12 k (16) |
| `cat` | living: cat, 0.7 long | `pose` sit, stand, walk, sleep; `fur`, `belly`, `stripes` (or null) | 12 k (13) |
| `dog` | living: dog, 0.8 long | `pose` stand, sit, walk, wag, sleep; `fur`, `ears`, `patch` | 10 k (13) |
| `bird` | living: small bird | `pose` perch (hops, pecks), fly (flaps; give `path` with y) | 5 k (9) |
| `fish` | living: fish, centred, swims toward +z | `color`, `fin`, `path` | 5 k (2) |
| `car` | living: round car, 1.6 long, wheels turn on a `path` | `color`, `trim`, `glass` | 9 k (7) |
| `van` | living: van 2.1 long or bus 3.2 | `kind` van, bus; `color`, `stripe` | 8 to 9 k (7) |
| `bike` | living: fat-tyred bike, leans when parked | `color`, `basket` | 7 k (3) |
| `boat` | living: boat that rocks; root at the waterline | `kind` row, sail; `color`, `sail` | 4 k (1) |
| `rain` | living: falling drops (one draw). Drops near the lens look huge: keep them out of the strip in front of the camera with `avoid`, or shrink them | `x`, `z` (ranges), `n`, `top`, `low` (the height drops stop at: a number or `(x, z) =>`), `avoid` (`(x, z) =>` true where none should fall), `color`, `size` (1; 0.6 for fine rain) | 0.3 k each |
| `steam` | living: cotton puffs rising and fading | `at`, `size`, `n`, `every`, `rise` | 2 k |

## Placing living things

- Sitting: put a `person({ pose: 'sit' })` on the seat top (bench 0.33, chair 0.32), 0.1 in front of the seat's middle,
  facing the same way as the seat. Feet dangle a little: that is the toy look.
- On a counter: `stall` counter top is 0.82; a `cat({ pose: 'sleep', size: 2 })` there reads from a wide shot.
- Keep walkers' paths out of the line between a close camera and its subject, or they fill the frame as they pass.
- Faces cost draw calls (about 8 each). Use `figure` crowds for anyone further than a close-up.
