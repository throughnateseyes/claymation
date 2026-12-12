# Props: one line per object

`lib/clay-props.js` holds ready-made clay props. Use them for everything that is not the hero, and often for the hero
too. Read this page, not the source. Picture of every prop: `assets/gallery/props.jpg`. Four complete scenes to start
from: `assets/starters/` (`city-block`, `room`, `market-street`, `landscape`); copy one over `scene.js` and edit it.

```js
import { usePalette, put, crowd, spread, make, move, tone, tree, house, person, cat, snow } from './lib/clay-props.js';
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
| `puddle` | wet oval with lamp-colour glints. Sit it on top of the floor (paving is often 0.05 to 0.1 thick, and hides a puddle at 0) | `w`, `d`, `glints` (a list of colours) | 1 k |
| `bowl` / `cup` / `bread` / `fruit` | food: bowl 0.44 across, mug 0.25 tall | bowl `fill` noodles, rice, soup; cup `kind` mug, tea; bread `kind` loaf, bun, baguette; fruit `kind` apple, orange, pear, banana, grapes | 0.5 to 3 k |
| `figure` | far-away person for crowds, 1 tall | `top`, `skin`, `hair`, `umbrella` colour | 3 to 7 k |
| `person` | living: person with a face, 1.1 tall | `pose` stand, wave, walk, sit, cheer, sleep; `style` bob, bun, cap, curly, none; `top`, `bottom`, `skin`, `hair`, `umbrella`, `path`; `hat` bobble, beanie, top + `hatColor`; `scarf` (a colour). Hats and scarves are knitted (`knit: false` for clay) | 12 k (16 to 18) |
| `cat` | living: cat, 0.7 long | `pose` sit, stand, walk, sleep; `fur`, `belly`, `stripes` (or null) | 12 k (13) |
| `dog` | living: dog, 0.8 long | `pose` stand, sit, walk, wag, sleep; `fur`, `ears`, `patch` | 10 k (13) |
| `bird` | living: small bird | `pose` perch (hops, pecks), fly (flaps; give `path` with y) | 5 k (9) |
| `fish` | living: fish, centred, swims toward +z | `color`, `fin`, `path` | 5 k (2) |
| `car` | living: round car, 1.6 long, wheels turn on a `path` | `color`, `trim`, `glass` | 9 k (7) |
| `van` | living: van 2.1 long or bus 3.2 | `kind` van, bus; `color`, `stripe` | 8 to 9 k (7) |
| `bike` | living: fat-tyred bike, leans when parked | `color`, `basket` | 7 k (3) |
| `boat` | living: boat that rocks; root at the waterline | `kind` row, sail; `color`, `sail` | 4 k (1) |
| `rain` | living: falling drops (one draw). No drop comes within `near` of the lens | `x`, `z` (ranges), `n`, `top`, `low` (the height drops stop at: a number or `(x, z) =>`), `avoid` (`(x, z) =>` true where none should fall), `color`, `streak` (3, a falling streak; 1 a round bead), `splash` (true: a crown where each lands), `size` (1; 0.6 for fine rain), `near` (2.5) | 0.3 k each |
| `ripples` | living: rings spreading on a puddle or pond. Put it just above the water | `w`, `d` (the area), `n` (6), `every` (1.1 s), `color`, `size` | 0.2 k each |
| `drips` | living: water beads running down a window in stops and starts. Origin at the pane's bottom centre, facing +z | `w`, `h` (the pane), `n` (6), `every` (4 s), `color`, `size` | 0.2 k each |
| `snow` | living: slow flakes that drift (one draw), cotton. None within `near` of the lens | `x`, `z`, `n` (260), `top`, `low`, `fall` (seconds to land, 11), `drift`, `size`, `near` (3), `avoid` | 0.1 k each |
| `snowman` | living: three balls, coal, stick arms, carrot, scarf, top hat; 1.6 tall. `.head` lifts off and carries `.carrot`, `.eyes`, `.hat`; `.scarf` | `scarf`, `hat`, `band`, `size` | 9 k (12) |
| `drift` | a low heap of snow, sand or flour | `w`, `d`, `h`, `color` | 0.8 k |
| `gift` | wrapped box with ribbon and bow, 0.4 across | `color`, `ribbon`, `size` | 1 k |
| `steam` | living: cotton puffs rising and fading | `at`, `size`, `n`, `every`, `rise` | 2 k |

**Not in the table?** Then it is not in the kit: importing a name that is not here stops the page loading. The
living animals are `cat`, `dog`, `bird` and `fish`; people are `person`, `figure` and `buddy`. Anything else (a
tortoise, a rabbit, an octopus, a robot, a glass wall) you sculpt from lumps: see "A character of your own" and the
Recipes in `references/sculpting.md`.

## Snow

`snow: true` (or a colour) on `tree`, `house`, `shop` and `lamp` adds a cap of snow. Ground: your own ground in an
off-white, `drift()` heaps in a `crowd`, `mat: 'cotton'`. Air: `stage.add(snow({ x, z }))` over the whole set.

## Acting: pose to pose

A clay animator holds a pose, then gets to the next one in a few frames: a small move the wrong way first, a fast
move, a little too far, and it settles. Write the poses as a list of beats and let `beats()` do the rest.
People have `.hands[0|1]`, `.body`, `.head`, `.hat`. Call `strike` and `throwAt` after `p.tick(t)`; each is pure in `t`.

```js
import { toss } from './lib/claykit.js';
import { beats, jiggle } from './lib/clay-acting.js';
const ball = stage.add(model([{ ball: 0.13, color: '#f4f7ff' }], { mat: 'cotton' }));
// [second the pose is reached, pose, options]. A channel a beat leaves out stays as it was.
const duckAct = beats([[0, { duck: 0, mouth: 'smile' }],
  [2.8, { duck: 1, mouth: 'o' }, { move: 0.25 }],                       // down behind the wall by 2.8: starts 3 frames earlier, then holds
  [3.6, { duck: 0, mouth: 'smile' }]]);                                 // up again by 3.6 (the default move is 0.33 s, four frames)
const hitAct = beats([[0, { flinch: 0 }],
  [3.29, { flinch: 1 }, { move: 0.09, back: 0, over: 0.3 }],            // hit at 3.2: no wind-up, one frame, well past the pose
  [3.95, { flinch: 0 }, { move: 0.4, back: 0 }]]);
stage.add(kid, (t) => {
  kid.tick(t); other.tick(t);
  kid.throwAt(t, 2.5);                                  // winds up from 1.9, releases at 2.5, follows through
  toss(ball, [x0, 1.2, z0], [x1, 1.3, z1], t, 2.5, 0.7, 0.45);   // the ball: from, to, t, release time, seconds in the air, arc height. Hidden before and after
  other.strike(duckAct(t)); kid.strike(hitAct(t));
  kid.hat.rotation.x = jiggle(t, 3.2, 0.1);             // a loose part keeps going after the body stops. Keep it small
});
kid.hold(lantern);                                      // once, while building: it now moves with the hand
```

| `strike` channel | Does |
|---|---|
| `duck`, `flinch` | 0 to 1: down behind something with hands over the head; knocked back and squashed |
| `lift` | 0 to 1 for both arms (0.45 carries in front, 1 is overhead), or `[arm 0, arm 1]` |
| `swing` | `[arm 0, arm 1]`, radians forward |
| `lean`, `sway`, `twist`, `up` | the body: radians forward, sideways, round; height off the ground |
| `squash` | 0.2 is a fifth shorter and wider (a dip before a jump or a cheer); negative stretches |
| `look`, `nod`, `tilt` | the head, radians |
| `eyes`, `mouth` | 0 shut to 1 wide; `'smile' \| 'sad' \| 'flat' \| 'o'` |

| Beat option | Default | Use |
|---|---|---|
| `move` | 0.33 s | how long the move takes. 0.1 to 0.25 is snappy; over 0.6 reads slow and heavy |
| `back` | 0.14 | how far it first goes the wrong way. 0 for a reaction: a hit has no wind-up |
| `over` | 0.12 | how far past the pose it goes. 0 for something heavy or tired, 0.3 or more for a shock |
| `settle` | 0.25 s | how long it takes to come to rest |

Rules that make it read as hand-animated:

- One move at a time per character, with at least 4 still frames between moves. Cascading moves leave no hold.
- When one character acts, the others hold. The eye follows what moves.
- A dip before a big move (`squash: 0.2` landing two frames before a cheer), and a toss only after the lift has settled.
- Any numbers can be beats, not only a person's: `const p = beats([[0, { x: -0.4 }], [0.8, { x: 0 }, { move: 0.5 }]])(t)`
  moves a pushed ball in shoves instead of a glide. `step(t, 2)` holds time for two frames, for background characters.
- `kid.duck(k)`, `kid.lift(k, arm)` and `kid.flinch(k)` still work directly for a pose that never changes.

`kid.handAt()` is where the hand is now, for a toss that starts exactly there. Whatever someone carries should sit on
the hands and clear their own coat and whatever they stand next to: stand them a step out and turn them three-quarters
to the lens. Nothing should rise by itself: lift it, then toss it the last bit. Set `.pose` before `tick(t)`. Something that happens once in a film
(a head put on a snowman) is a carry and a `toss()`, plus `popIn(part, t, at)` for what appears. Check any action with
`capture.mjs my-scene motion=1,FROM`: see Judging movement in `references/motion-and-film.md`.

## Placing living things

- Sitting: put a `person({ pose: 'sit' })` on the seat top (bench 0.33, chair 0.32), 0.1 in front of the seat's middle,
  facing the same way as the seat. Feet dangle a little: that is the toy look.
- On a counter: `stall` counter top is 0.82; a `cat({ pose: 'sleep', size: 2 })` there reads from a wide shot.
- Keep walkers' paths out of the line between a close camera and its subject, or they fill the frame as they pass.
- Faces cost draw calls (about 8 each). Use `figure` crowds for anyone further than a close-up.
