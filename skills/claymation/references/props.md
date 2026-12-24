# Props: one line per object

`lib/clay-props.js` holds ready-made clay props. Use them for everything that is not the hero, and often for the hero
too. Read this page, not the source. Picture of every prop: `assets/gallery/props.jpg`. Four complete scenes to start
from: `assets/starters/` (`city-block`, `room`, `market-street`, `landscape`); copy one over `scene.js` and edit it. For a whole short film to change, see
`new.mjs --story` in SKILL.md.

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
  Handles for acting: `.face` (kit face: `act({ open, mouth, feel })`, see Faces), `.head`, `.arms[0|1]`, `.legs`, `.tail`.
  To add an action: `stage.add(p, (t) => { p.tick(t); p.strike({ lift: 0.45 }); })`. Walkers take steps that match their speed and their feet
  stay where they land, so pick `every` for a believable pace: about 1 unit a second is a walk, 2 is a run.
- **Colours**: palette roles `ground leaf wood wall roof accent cream ink sky glow skin stone blush`. Every colour option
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
| `house` | house with door and glowing windows | `kind` cottage, town (2 floors, 2.4 tall), hut, farm (Himalayan farmhouse, 2.25 tall: white ground floor, timber upper floor with painted windows, shingle roof lifted on posts, stones on it; `door` is the timber colour); `wall`, `roof`, `shutters` | 4 to 8 k |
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
| `person` | living: person with a face, 1.1 tall | `pose` stand, wave, walk, sit, cheer, sleep; `style` bob, bun, curly, crop, afro, coils, locs, braids, ponytail, long, cap, or none (bald: pick it on purpose, never by cycling a list); `top`, `bottom`, `skin`, `hair`, `umbrella`, `path`; `hat` bobble, beanie, top + `hatColor`; `scarf` (a colour). Hats and scarves are knitted clay (`knit: false` for plain clay, `knit: 'chunky'` for real wool). Not clay: `hat: 'felt'`, `coat` (a colour: a felt coat with sleeves), `glasses: true` (wire). `brows: true` (or a colour) for a face that always has eyebrows | 16 k (16 to 18); 45 k (26) in felt coat, hat, scarf and glasses |
| `cat` | living: cat, 0.7 long | `pose` sit, stand, walk, sleep; `fur`, `belly`, `stripes` (or null) | 12 k (10) |
| `dog` | living: dog, 0.8 long | `pose` stand, sit, walk, wag, sleep; `fur`, `ears`, `patch` | 10 k (10) |
| `bird` | living: small bird | `pose` perch (hops, pecks), fly (flaps; give `path` with y) | 5 k (6) |
| `fish` | living: fish, centred, swims toward +z | `color`, `fin`, `path` | 5 k (2) |
| `car` | living: round car, 1.6 long, wheels turn on a `path` | `color`, `trim`, `glass` | 9 k (7) |
| `van` | living: van 2.1 long or bus 3.2 | `kind` van, bus; `color`, `stripe` | 8 to 9 k (7) |
| `bike` | living: fat-tyred bike, leans when parked | `color`, `basket` | 7 k (3) |
| `boat` | living: boat that rocks; root at the waterline | `kind` row, sail; `color`, `sail` | 4 k (1) |
| `rain` | living: falling drops (one draw). No drop comes within `near` of the lens | `x`, `z` (ranges), `n`, `top`, `low` (the height drops stop at: a number or `(x, z) =>`), `avoid` (`(x, z) =>` true where none should fall), `color`, `streak` (3, a falling streak; 1 a round bead), `splash` (true: a crown where each lands), `size` (1; 0.6 for fine rain), `near` (2.5) | 0.3 k each |
| `ripples` | living: rings spreading on a puddle or pond. Put it just above the water | `w`, `d` (the area), `n` (6), `every` (1.1 s), `color`, `size` | 0.2 k each |
| `drips` | living: water beads running down a window in stops and starts. Origin at the pane's bottom centre, facing +z | `w`, `h` (the pane), `n` (6), `every` (4 s), `color`, `size` | 0.2 k each |
| `snow` | living: slow flakes that drift (one draw), cotton. None within `near` of the lens | `x`, `z`, `n` (260), `top`, `low`, `fall` (seconds to land, 11), `drift`, `size`, `near` (3), `avoid` | 0.1 k each |
| `snowman` | living: three balls, coal, stick arms, carrot, scarf, top hat; 1.6 tall. `.head` lifts off and carries `.carrot`, `.eyes`, `.hat`; `.scarf` | `scarf`, `hat`, `band`, `size` | 9 k (10) |
| `drift` | a low heap of snow, sand or flour | `w`, `d`, `h`, `color` | 0.8 k |
| `gift` | wrapped box with ribbon and bow, 0.4 across | `color`, `ribbon`, `size` | 1 k |
| `steam` | living: cotton puffs rising and fading | `at`, `size`, `n`, `every`, `rise` | 2 k |
| `dancer` | living: festival dancer with a face, 1.6 tall with the hat: brocade robe that flares as it spins, wide hat with a crown, ribbons, a hand drum (arm 0) and a curved beater (arm 1). It spins an inner group, so the turn you give the root stays | `pose` spin (hold, drum beat, a whole turn in a few frames, settle; once every `every` 2.4 s), stand (still, drum held up); `phase` (0 to 1, a share of the cycle); `robe`, `trim`, `apron`, `crown`, `hat`, `skin`, `drum`; `lead: true` (gold crown) | 17 k (14) |
| `horn` | long ochre horn with gold bands and a bell, lying along +z from its mouthpiece at the origin. For a person: see Festival and temple | `length` (2.3), `color`, `band` | 4 k |
| `prayerWheel` | living: big red-and-gold prayer wheel on an axle, 1.4 tall; turns in clay-frame steps. `.wheel` | `house: true` (a small open-fronted shelter round it, hipped roof, gold finial; 2.6 tall, open to +z); `color`, `band`, `wall`, `roof`, `speed`, `size` | 10 k (2); 15 k (3) with the house |
| `prayerFlags` | living: sagging string of small five-colour flags (blue, white, red, green, yellow) fluttering in clay-frame steps | `from`, `to` (world points, like `lanterns`), `sag` (0.6), `gap` (0.3 between flags), `colors`, `cord`, `poles` | 0.25 k a flag (2) |
| `flagPole` | living: tall pale pole with a long white banner down one side that swings in steps | `h` (2.9), `color` (banner), `pole`, `tip` | 3.5 k (2) |
| `terraces` | not a model: `{ height, color }` for `land()`. Fields step up by `rise` every `step` outside a flat area; risers are earth, fields alternate `colors` in patches | `out(x, z)` (how far outside the flat area, 0 or less inside), `step` (1.25), `rise` (0.5), `colors`, `earth`, `floor`, `patch`, `base`. Example in `references/sculpting.md`, Land | (the land's) |

**Not in the table?** Then it is not in the kit: importing a name that is not here stops the page loading. The
living animals are `cat`, `dog`, `bird` and `fish`; people are `person`, `dancer`, `figure` and `buddy`. Anything else (a
tortoise, a rabbit, an octopus, a robot, a glass wall) you sculpt from lumps: see "A character of your own" and the
Recipes in `references/sculpting.md`.

## Snow

`snow: true` (or a colour) on `tree`, `house`, `shop` and `lamp` adds a cap of snow. Ground: your own ground in an
off-white, `drift()` heaps in a `crowd`, `mat: 'cotton'`. Air: `stage.add(snow({ x, z }))` over the whole set.

## Festival and temple

A Himalayan festival (picture: `assets/gallery/props-festival.jpg`): `dancer`, `horn`, `prayerWheel`, `prayerFlags`,
`flagPole`, `house({ kind: 'farm' })`, and `terraces` for the hills round it.

```js
import { dancer, horn, prayerWheel, prayerFlags, flagPole, terraces, house, person, make } from './lib/clay-props.js';
const d = dancer({ lead: true, phase: 0.3 }); d.position.set(0, 0, 1); d.rotation.y = 0.3; stage.add(d);
const shrine = prayerWheel({ house: true }); shrine.position.set(3, 0, -1); stage.add(shrine);
stage.add(prayerFlags({ from: [-3, 2.6, -2], to: [3, 2.4, -2] }));
// a horn for a person: a pivot at the mouth on the body. rotation.x 0.36 rests the bell on the ground, 0 holds it level
const monk = person({ top: '#8e2f22', bottom: '#8e2f22', style: 'none' }), pivot = new THREE.Group();
pivot.position.set(0, 0.9, 0.2); pivot.add(make(horn())); monk.body.add(pivot);
stage.add(monk, (t) => { monk.tick(t); monk.strike({ lift: 0.45, look: 0 }); pivot.rotation.x = 0.36 - blow(t).up * 0.36; });   // blow: beats()
```

- A dancer has elbows and hands too: `reach` and `watch` work as on `person()`.
- Dancers in a ring: give each its own `phase` so they do not all spin on the same frame. To circle the ring, move
  the root yourself; the spin stays inside.
- A farmhouse on `terraces` needs a field deeper than the house (1.2): use `step: 1.8` or more, and put it in the
  middle of one field with `T.height(x, z)`.

## Acting: pose to pose

A clay animator holds a pose, then gets to the next one in a few frames: a small move the wrong way first, a fast
move, a little too far, and it settles. Write the poses as a list of beats and let `beats()` do the rest.
People have `.hands[0|1]`, `.elbows[0|1]`, `.body`, `.head`, `.hat`. Call `strike`, `throwAt` and the rest after `p.tick(t)`; each is pure in `t`.
Their feet stay planted and their knees bend, whatever the body does. Arm and hand 1 are their left, 0 their right: use the one nearer the thing.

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
kid.hold(lantern);                                      // once, while building: it now moves with the hand, in a closed fist
```

| `strike` channel | Does |
|---|---|
| `duck`, `flinch` | 0 to 1: down behind something with hands over the head; knocked back and squashed |
| `lift` | 0 to 1 for both arms (0.45 carries in front, 1 is overhead), or `[arm 0, arm 1]` |
| `swing` | `[arm 0, arm 1]`, radians forward |
| `elbows` | radians for both, or `[arm 0, arm 1]`: 0 straight, 2.4 folded |
| `lean`, `sway`, `twist`, `up` | the body: radians forward, sideways, round; height off the ground |
| `squash` | 0.2 is a fifth shorter and wider (a dip before a jump or a cheer); negative stretches |
| `look`, `nod`, `tilt` | the head, radians |
| `hands` | `open`, `rest`, `cup`, `fist`, `point`, or `[hand 0, hand 1]`: how the fingers are |
| `place` | where the hands go, `[arm 0, arm 1]`: `hips` `cheeks` `mouth` `chin` `chest` `clasp` `hands` `belly` `ears` `behind`, or `[side, height, front]`. `reach` 0 to 1 is how far they have got there |
| `eyes`, `mouth` | 0 shut to 1 wide; a mouth by name (see Faces) |
| `feel`, `brows`, `lids`, `cheeks` | a whole expression by name, or only that part of it (see Faces) |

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

### Reach, take, look, arrive

Never work out an arm angle by hand. Say what the hand goes to and the arm finds its own way there, elbow and all.

```js
const mug = put(stage, cup(), [-0.22, 0.52, 0.02]);                     // on the table
const sip = beats([[0, { hold: [0.2, 0.6, 0.3] }], [4.4, { hold: [0.12, 0.86, 0.33] }, { back: 0 }], [5.2, { hold: [0.2, 0.6, 0.3] }, { back: 0 }]]);
stage.add(kid, (t) => {
  kid.tick(t);
  kid.walkTo(t, [[-3, 0.7], [-1.6, 0.3], [-0.68, 0.14]], 0, 2.5);       // in from the left, standing at the table by 2.5
  kid.watch(mug, bump(2.4, 2.7, 6, 6.3, t));                            // looks before reaching: the eyes lead
  kid.take(t, mug, { at: 3.2, until: 6, hold: sip(t).hold });           // picks it up at 3.2, drinks, puts it back by 6
});
stage.add(dog, (t) => { dog.tick(t); dog.watch(mug); });                // cats and dogs can watch too
```

| Call | Does |
|---|---|
| `reach(target, k, hand, how)` | the palm goes to a point, or lies flat on the surface of a thing. `k` 0 to 1 is how far along (a `beats()` channel). `hand` 0, 1 (default) or `'both'`, one each side of a thing. `how` is in the next table |
| `take(t, thing, { at, until, to, hand, hold })` | picks the thing up at second `at`, carries it, puts it down at `to` (default: where it lay) by `until`. It lies still before and after. `hold` is where the hand carries it, from the body: `[side, height, front]`; the mouth is about `[0.12, 0.86, 0.33]`. `by: [x, y, z]` is the place on the thing, in its own space, where it is held: a handle, the tail of a bow |
| `watch(target, k)` | eyes first, then the head, as far as a neck turns. People, cats and dogs |
| `walkTo(t, path, from, to)` | stands at the start of `path`, walks it between those seconds, stands at its end, feet together. True while walking. For someone who arrives and then acts; use `pose: 'stand'` |

| `how` for `reach` | Use |
|---|---|
| `from` | the side the palm comes to: `near` (by the shoulder, the default), `side` (round it, like a cup), `top` (a button, a dog's head), `under` (a tray), or a direction `[x, y, z]` |
| `high`, `by` | how far up the thing, 0 its foot to 1 its top; or an exact place on it, `[x, y, z]` in its own space |
| `off` | how far above the surface the palm waits: `kid.reach(button, k, 0, { from: 'top', off: 0.1 * (1 - press) })` |
| `palm` | for a point instead of a thing: the way the palm faces, `[0, -1, 0]` is down |
| `shape` | `open`, `cup`, `fist`, `point`: left out, the fingers close until they meet the clay |

**Hands hold the real surface.** The palm lies on the clay itself, the wrist bends to fit and the fingers wrap as far as the thing lets them. So give
`reach` the thing, not a point you worked out near it, and move the thing before anyone reaches for it in the tick. Then run `capture.mjs my-scene hands`:
one picture with a close-up of every hold, and the distance from each palm to the clay. Look at it before any final render: a hand that
holds air is invisible in a small storyboard and the first thing a viewer sees.

A target is `[x, y, z]` in the world or an object: a character means their face. For `watch`, a thing means its middle. An arm is about a third
of a unit long (0.45 with a stretch), so stand people close to what they touch: `check` says `Pip's hand is 0.2 short of the tree between
4.5 and 6 s` when they are not. Call `strike` with a `lean` before `reach`, not after, or the hand moves off its target. Have
people look at whoever is acting: `watch` on two or three bystanders ties a scene together more than any prop.

`kid.handAt()` is where the hand is now, for a toss that starts exactly there. Whatever someone carries should sit on
the hands and clear their own coat and whatever they stand next to: stand them a step out and turn them three-quarters
to the lens. Nothing should rise by itself: lift it, then toss it the last bit. Set `.pose` before `tick(t)`. Something that happens once in a film
(a head put on a snowman) is a carry and a `toss()`, plus `popIn(part, t, at)` for what appears. Check any action with
`capture.mjs my-scene motion=1,FROM`: see Judging movement in `references/motion-and-film.md`.

`take` also has `palm: [side, up, front]`: which side of the thing the hand is on, when the usual one hides it from the lens.
`walkTo(..., { back: true })` walks backwards. `turnTo(t, target, at, seconds)` turns someone on the spot with small steps.

**Order inside a tick:** everybody's `tick(t)`, then the walks, then whatever moves things (`take`, `pass`, `carry`), then `watch`. Someone who
looks at a mug before it is moved looks at where it was a frame ago. Call `take` and `pass` on every tick, not only in some seconds.

### A walk and habits of their own

```js
person({ gait: 'shuffle', habits: ['glasses', 'hips'] })
```

- `gait`: `stroll`, `bouncy`, `shuffle`, `march`, `tiptoe`, `waddle` or `strut`, or your own `{ stride, swing, bounce, sway, lean }`. Give the
  grandparent and the child different ones: people are recognised by their walk before their face.
- `habits`: small things they do by themselves while they stand or sit: `glasses`, `scratch`, `hips`, `rub`, `yawn`, `bounce`, `tilt`, `chin`, `chest`.
  Two each. They stop while someone reaches or acts; `p.busy = [[from, to]]` keeps them still for a moment that matters.
  `habit(t, name, k)` does one on cue.

### Two people, one thing

`lib/clay-duet.js` is for what needs both. Call these in one tick, after both have had their `tick(t)`. A whole film of it is `assets/examples/snow-day.js`.

```js
import { place, arrive, pass, hug } from './lib/clay-duet.js';
const way = arrive(gran, kid, 'give', [-3.3, 2.1]);                     // a path that ends where the two can reach each other
stage.add(kid); stage.add(gran);
stage.tick((t) => {
  gran.tick(t); kid.tick(t); kid.walkTo(t, way, 0, 4.1);
  pass(t, mug, [{ who: kid, hand: 'both' }, { who: gran, at: 5.9 }, { at: 14.9, to: [0.8, 0.38, 0.2] }]);   // kid has it, gran takes it, down on the stump
  hug(gran, kid, act(t).hug);                                           // k 0 to 1, a beats() channel
});
```

| Call | Does |
|---|---|
| `place(a, b, how, { side })` | stands `b` where it works. `how`: `give`, `hug`, `five`, `talk` (face to face), `hands`, `pat` (side by side), `stroke` (beside an animal). Sizes are allowed for |
| `arrive(a, b, how, from)` | the path for `b.walkTo` that ends there, coming in the right way round |
| `pass(t, thing, steps)` | one thing through several hands. A step is `{ who, at, hand, hold, by }` or `{ at, to }` to put it down. Both hold on for a quarter of a second, and look where people look |
| `hug(a, b, k, { side })` | the small one's face goes to the big one's chest. If it is turned away from the lens, `side: -1` |
| `highFive(t, a, b, at)` | hands up, a wait, a clap at second `at` |
| `holdHands(a, b, k, { t })` | the near hands meet; pass `t` and they swing. Works walking, if both paths have the same shape |
| `pat(t, a, b, k)`, `stroke(t, who, animal, k)` | a hand on a shoulder; a hand on a dog that shuts its eyes |
| `carry(t, a, b, box, { path, at, until })` | they bend, lift, walk it along `path` and put it down. One walks backwards. A slim end is clasped between two hands, a wide one held from under, and the smaller one's end rides lower (`level: true` for a cake). Stand them with `carrySpots(a, b, box, path)` |

People turned exactly face to face show the lens two ears. Turn each about 20 degrees toward it while they talk, square on for the hug.

### Someone you will use again

A character you like is worth keeping: same face, clothes, walk and habits in the next film, whatever colours that one uses.

```
node <this skill>/scripts/cast.mjs make                       # a page where the user makes one by hand, and saves them to the shelf
node <this skill>/scripts/cast.mjs list                       # who is on the shelf already. Look before inventing someone
node <this skill>/scripts/cast.mjs new my-scene Pip           # my-scene/cast/pip.js, to fill in
node <this skill>/scripts/cast.mjs show my-scene pip          # a picture: front, side, back, walking
node <this skill>/scripts/cast.mjs save my-scene pip          # on the shelf (~/.claymation/cast), with its picture
node <this skill>/scripts/cast.mjs add other-scene pip        # into another project
```

```js
import pip from './cast/pip.js';
const p = stage.add(pip({ pose: 'stand' }));                  // only this scene's business: pose, path, umbrella, a coat for the weather
```

The file is `export default character(name, look, extra)` from `lib/clay-cast.js`: `look` is `person()`'s options, `extra(p)` hangs on what no option covers. It may only
import from `../lib/`. `save` and `add` refuse to overwrite a different one without `--replace`. Save someone when the user says they like them, or asks for a series.

### What they leave behind

`lib/clay-marks.js`. Marks tell a story in a still: someone came this way, someone was hungry.

```js
import { footprints, eaten, dented } from './lib/clay-marks.js';
stage.add(footprints(kid, { path: way, from: 0, to: 4.1 }));            // the same path and seconds as walkTo; each print appears as its foot lands
stage.add(footprints(dog));                                             // someone on a `path` of their own; paws for a cat or dog. Filled in before they come round again
const bun = stage.add(eaten(bread({ kind: 'bun' }), 3, { side: -1 }));  // three bites, from the left
bun.eat(t, [2, 3.5, 5]);                                                // in the tick
const cushion = stage.add(dented(lumps, { at: [0, 0.5, 0], r: 0.33 })); cushion.at(t, [1]);
```

`color` is the pressed ground: a shade darker than what they walk on, bluer for snow, browner for sand. `rim: null` for mud.

## Faces: a drawer of mouths

As in a puppet studio, every mouth is its own little sculpt and one is swapped for the next between frames: they snap,
they never blend. Works on `person`, `cat`, `dog`, `snowman`, `dancer` and `buddy` (whose resting smile does not
show: give it a mouth). A `bird` has brows and lids but keeps its beak.

| `act` and `strike` | Names |
|---|---|
| `feel` (the whole face) | `surprised` `worried` `cross` `sleepy` `delighted` `sly` `sad` `hopeful` `awe` `proud` `shy` `love` `content` `determined` `yuck` |
| `mouth`, speech | `closed` `small` `wide` `round` `teeth` `tongue` |
| `mouth`, feelings | `grin` `smirk` `gritted` `laugh` `pout` `frown` `wavy` |
| `mouth`, the first four | `smile` (the resting face) `sad` `flat` `o` |
| `brows` | `rest` `up` `worried` `cross` `flat` `sly` |
| `lids` | `half` `cross` `worried` `shut` |
| `cheeks` | `rest` `up` `flush` `puff` `low`. A `grin` or a `laugh` pushes them up by itself |
| `eyes` | 0 shut to 1 wide, or `wide` `shiny` `squeezed` |

```js
p.face.act({ feel: 'cross' });                          // on anything with a .face, after its tick(t)
p.face.act({ feel: 'worried', mouth: 'small' });        // what you name yourself wins over the feeling
kid.strike({ feel: 'delighted', lift: 0.5 });           // with a pose, and as a channel in beats()
sleeper.face.act({ lids: 'shut' });                     // asleep: a lid over the eye, calmer than eyes: 0
```

Leave a thing out and it goes back to rest, so give the whole face each frame. An unknown name warns in the console and
keeps the resting face. `EXPRESSIONS` in `claykit.js` lists every name. For a straight mouth on a person use `closed`:
`flat` sits half hidden under the nose. On a `cat` or `dog` the first four are mostly behind the muzzle: use the others.

**A whole reaction.** `react(who, t, at, feel, { seconds: 1.6, size: 1, hands: true })` from `lib/clay-acting.js` does the face, the head, the body and
the hands together, with a wind-up and a settle. Call it in the tick, after `who.tick(t)`. Give `hands: false` to someone who is holding something.

```js
react(kid, t, 5.2, 'awe', { seconds: 2 });              // the cake comes in
react(pup, t, 13.2, 'content', { seconds: 5 });         // cats and dogs use head, tail and face
```

**Listening is free.** While somebody speaks, everyone near looks at them, nods or tilts their head, and shows a little of the feeling, unless your tick
already gave them something to do. Turn it off with `who.listens = false`, or for one line with `stage.say(..., { heard: false })`: use that for a sigh
nobody should notice, and in a cut where something else must be the only thing that moves. Blinks are free as well.

**Speaking aloud.** `stage.say(who, at, line, options)` is the whole of it: a babble voice, the mouth, and a nod on the strong
syllables. Call it once while building, not in a tick. It returns `{ from, to, seconds }`, to time the next line and the cuts by.

```js
const a = stage.say(kid, 0.5, 'Nana! I brought you something warm.', { feel: 'delighted' });
const b = stage.say(nana, a.to + 0.35, '*ooh* Is that for me?', { feel: 'surprised' });     // *ooh* is a noise, not a word
stage.say(pup, b.to + 0.3, '*whine* Me too');                                              // a dog barks its words, a cat mews them, a bird chirps
```

Keep acting with `strike()` as before: while a line lasts, its mouth wins, and its feeling shows unless you set one. Everybody
has a voice from their size and seed. Give a lead one of their own: `person({ voice: 'kid' })`, or in `cast/<name>.js`. Voices,
feelings and noises are in `references/sound.md`. The words themselves cannot be made out, so the picture has to tell the story.

**Mouths only.** `talk(t, line)` turns plain text into mouth shapes, two clay frames to a sound, with a closed mouth on m, b, p
and at commas and full stops. It is worked out from the spelling, not from sound, so it needs no audio and is the same
every time. Outside the line it returns `rest` (nothing, unless you give one).

```js
import { beats, talk } from './lib/clay-acting.js';
const LINE = 'Hello! Have you seen my other boot?', SAY = 0.5, END = SAY + talk.seconds(LINE);
const act = beats([[0, { brows: 'rest' }], [SAY + 0.2, { lift: [0, 0.75], brows: 'up' }, { move: 0.25 }], [END + 0.3, { lift: 0.5, feel: 'delighted' }]]);
stage.add(kid, (t) => { kid.tick(t); kid.strike({ ...act(t), mouth: talk(t - SAY, LINE, { rest: t < END ? 'smile' : undefined }) }); });
talk(t - 4, ['round', 'wide', 'closed', ['wide', 4]]);  // or the shapes yourself, with the frames each is held: a bark, a song
talk(t - SAY, LINE, { seconds: 3.2 });                  // fitted to a recording of that length
```

Let the head and a hand carry the line as well: a mouth alone reads as a puppet on a shelf. Check it with
`motion=2,FROM` on a close shot.

## What hangs loose

Braids, ponytails, long hair, locs, scarf ends, the bobble on a hat and a dog's ears swing by themselves: they lag when the body sets
off, go past when it stops, and settle. Nothing to call, and any frame of the film still comes out the same. So give a lead something that
swings, and a reason to stop short. `settings.swing: false` holds everything still. For a part of your own:

```js
import { loose } from './lib/clay-swing.js';
kid.body.add(loose([0.2, 0.55, 0.2], model([{ ball: 0.05, at: [0.2, 0.42, 0.2], color: '#f2c94c' }]), { len: 0.14, in: [0, 0, -1] }));   // the point it hangs from; the model where it belongs
```

Options: `dir` which way it hangs (`[0, -1, 0]`), `len` how long (short swings wider), `beat` swings a second (2.1), `damp` how soon it settles (0.24),
`give` how much bigger than life (1.8), `max` the widest, in radians (0.65), `in` the way to the body it must not go through.

## Other materials: only clay is clay

Puppet makers mix in felt, wool, cotton, wire, paper, card and cloth. One or two next to clay make the clay look more like
clay; everything in felt is a different film. Keep the ground, the buildings and the skin in clay.

**On your own lumps**, as `mat`: `felt`, `wool` (knitted), `fluff` (cotton wool), `wire` (bare metal), `paper` (a crumpled
sheet), `card` (corrugated box), `fabric` (woven cloth).

```js
import { fabric, fuzzy, cutOut, strand, shift, assemble, feltHat, knitScarf, wireTree, paperSign, bunting } from './lib/clay-craft.js';
stage.add(model([{ box: [0.4, 0.3, 0.3], color: '#fbe3c0' }], { mat: fabric({ check: '#d8503c', size: 0.1 }) }));   // gingham
stage.add(fuzzy(model([{ ball: 0.3, at: [0, 0.3, 0], color: '#a8674a' }], { mat: 'felt' })));                      // with stray fibres. Same draw
```

**Ready made.** These are finished models, not lumps: `stage.add(it)` and set `.position`, not `put()`. All take `color`,
`size` and `seed`, and follow the palette.

| Piece | What | Key options | Tris (draws) |
|---|---|---|---|
| `feltHat` | soft brimmed hat, blanket stitch. Origin at the head's middle | `band`, `thread` | 10 k (1) |
| `feltCoat` / `feltSleeve` | wrap coat with collar, pocket, buttons; use `person({ coat })` | `button`, `thread` | 11 k (2) / 2 k (1) |
| `knitScarf` | chunky striped scarf with fringe, for `person.body` | `stripe` (or null), `out` (0.05 over a coat) | 5 k (1) |
| `knitHat` | knitted hat with a turned-up cuff | `cuff`, `pom` (a colour, or null) | 7 k (2) |
| `yarnBall` | ball of yarn with a loose end, 0.4 across | | 9 k (1) |
| `cottonWool` | teased-out cotton: cloud, smoke, a sheep's coat. Centred | `puffs: [[x, y, z, radius], ...]` | 10 k (1) |
| `wireTree` | twisted wire tree with paper leaves, 1.2 tall | `leaves` (or null), `n` wires, `h` | 16 k (2) |
| `wireGlasses` | round spectacles, for `person({ glasses: true })` | `r` | 1.5 k (1) |
| `paperSign` | words on paper, taped to cardboard | `text` (`\n` for a new line), `w`, `h`, `paper`, `ink`, `kind` stand, board | 3 k (2) |
| `bunting` | living: flags on a string | `from`, `to`, `sag`, `n`, `colors`, `mat` paper, felt, `fabric()` | 0.4 k a flag (2) |
| `tableCloth` | round cloth in folds. Origin at the middle of the table top | `r`, `drop`, `check` (or null), `folds` | 7 k (1) |

```js
const kid = person({ hat: 'felt', hatColor: '#e9a93a', coat: '#4f9a78', scarf: '#b8577a', knit: 'chunky', glasses: true, brows: true });
other.head.add(feltHat({ color: '#3fae7d' })); other.body.add(knitScarf());       // or by hand, on someone made already
const s = paperSign({ text: 'FRESH\nBUNS' }); s.position.set(1, 0, 0); stage.add(s);
stage.add(bunting({ from: [-3, 2.4, -1], to: [3, 2.4, -1], mat: 'felt' }));
```

**Your own**, from flat shapes and threads joined into one draw:

```js
const star = Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2, r = i % 2 ? 0.12 : 0.28; return [Math.sin(a) * r, Math.cos(a) * r]; });
const kite = assemble([cutOut(star, { color: '#f2a33c', bend: (x, y, z) => [x, y, z + x * x] }),      // cut with scissors, then curled
  shift(strand([[0, 0, 0], [0.1, -0.3, 0], [0, -0.6, 0]], 0.012, '#d8503c'), [0, -0.12, 0])], 'paper');   // a thread; plain: true for wire
```

`cutOut` takes `thick`, `edge`, `split` (0 to 3: how finely it can bend) and `kind` (`paper`, `card`, `cloth`). `assemble(parts,
mat, { hairs: { n: 400, len: 0.015 } })` adds a soft edge. All the materials share one extra shader, so the second costs
nothing more to load than the first. They show best within about 5 units of the lens; in a wide shot use clay.

## Placing living things

- Sitting: put a `person({ pose: 'sit' })` on the seat top (bench 0.33, chair 0.32), 0.1 in front of the seat's middle,
  facing the same way as the seat. Feet dangle a little: that is the toy look.
- On a counter: `stall` counter top is 0.82; a `cat({ pose: 'sleep', size: 2 })` there reads from a wide shot.
- Keep walkers' paths out of the line between a close camera and its subject, or they fill the frame as they pass.
- Faces cost draw calls (4 each, one more for eyebrows and one for eyelids while they show). Use `figure` crowds for anyone further than a close-up.
