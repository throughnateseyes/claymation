# Sculpting: how to build things

Everything is a list of lumps squeezed together, the way you would with your hands.

```js
const mug = model([
  { drum: [0.4, 0.45, 0.9], color: '#e8705f' },
  { ring: [0.26, 0.08], at: [0.5, 0.45, 0], color: '#e8705f' },
  { drum: [0.36, 0.36, 0.04], at: [0, 0.86, 0], color: '#5b3a2e' },
], { wobble: 0.03, seed: 4 });
mug.position.set(1, 0, 0);
stage.add(mug);
```

## Lumps

`at` is the middle of the lump's **base**, except where marked *centre*. Sizes are full sizes, not halves.

| Lump | Makes | `at` is |
|---|---|---|
| `box: [w, h, d]` | a block with fat rounded edges (`round` sets how fat) | base |
| `ball: r` or `[rx, ry, rz]` | a ball, egg or pancake | centre |
| `drum: [rBottom, rTop, h]` | a cylinder, cup or trunk | base |
| `cone: [r, h]` | a soft cone | base |
| `dome: [r, h]` | half a ball, flat side down | base |
| `roof: [w, h, d]` | a block pinched to a ridge that runs along z | base |
| `turn: [[r, y], ...]` | anything round, from a profile, bottom to top. `soft: true` curves between the points | y = 0 |
| `roll: [[[x,y,z], ...], r]` | a rolled clay snake through those points | *centre* line |
| `ring: [R, r, arc?]` | a ring or arch standing upright | *centre* |
| `cut: [[[x, y], ...], depth]` | a shape cut from a flat sheet, facing +z | *centre* |
| `geo: aBufferGeometry` | anything else | its own origin |

Every lump also takes `color`, `rot: [x, y, z]`, `scale`, `sides` (4 makes a drum, cone or turn square), `detail`
(0.5 for small or distant things, 1.5 for a close hero) and `glow: true` (lights up at night; its `color` is how it
looks by day, so dark glass uses a dark `color`).

## Options for `model`, `scatter` and `mold`

| Option | Meaning |
|---|---|
| `wobble` | how far the surface is pushed out of true, in units. Default 3.5% of the radius. Small detailed things: 0.01 to 0.02 |
| `grain` | how tight the lumps are. Default 1.9 / radius. Raise to 4 or 5 on small things so they do not just tilt |
| `boil` | 0 for sets, 0.2 for buildings, 0.3 to 0.7 for living things |
| `seed` | change it so two similar objects differ |
| `mat` | what it is made of, when not plain clay. A name: `'knit'` (yarn: hats, scarves, jumpers), `'cotton'` (snow, cloud, fog), `'wet'` (glazed), `'water'`. Or your own: `{ rough, sheen, coat, bump }`. A low `bump` (under 0.01) stops wet things sparkling |

If an object has separate thin parts and a big wobble, the parts tear apart. Lower `wobble`.

Lumps of one `model` that overlap get a pressed, slightly darker seam and borrow a little of each other's colour: sink
each part into its neighbour by a third of a thumb or more, so they read as pressed on, not stuck on. `welds: false` turns
it off. A long ball, drum, roll or ring gets faint ridges along its length. Low `bump` (wet, glazed) also drops the dents.

## Crowds

Anything repeated more than about six times is a `scatter`: one draw, thousands of copies.

```js
const g = scatter(lumps, items, options);          // items: [{ at, rot, scale, color }]
stage.add(g, (t) => g.place((item, i) => ({ rot: [wave(t, 4, 0.03, i * 0.2), item.rot, 0] })));   // optional movement
```

`rot` is a turn in radians, or `[x, y, z]`. `scale` is a number or `[x, y, z]`. `color` multiplies the lump colours, so
paint the parts it should tint `#ffffff`. Leave out the function to keep a crowd still.

## Land

`land({ x: [x0, x1], z: [z0, z1], step, height(x, z), color(x, z), wobble, boil, mat })` presses one sheet of clay.
Use it for hills, coastlines, rivers, snow and sea. Keep it under about 250 x 250 steps. Put things on it with the
same `height` function so nothing floats.

## Faces and people

- `face({ size, gap, cheeks, sleepy })` is a face to stick on anything. It looks along +z; place it on the surface.
  Give it life with `stage.add(thing, (t) => f.tick(t))`. `f.act({ open: 0.1, mouth: 'o' })` holds an expression (`open` is
  0 shut to 1 wide; mouths are `smile`, `sad`, `flat`, `o`), and `f.act()` goes back to blinking.
- `buddy({ color, legs, hat })` is a ready small person about 1.1 units tall. Call `b.pose({ y, squash, arms })`.

Design your own characters from lumps for anything that matters: one clear silhouette, a big head or no neck, bead
eyes, stub limbs, one odd feature (a hat, a leaf, a tooth).

## Recipes

| Thing | Lumps |
|---|---|
| Tree | drum trunk, one big ball, two smaller balls off to the sides in neighbouring greens |
| Pine | drum trunk, three cones, each smaller, overlapping by a third |
| House | box, roof a little wider than the box, boxes for door and windows poking out 0.02 to 0.03 |
| Tower block | box 1 unit tall, so `scale[1]` sets its height; strips of `glow` boxes for windows |
| Car | long low box, smaller box on top, four short drums on their sides |
| Cloud or fog | 3 to 5 overlapping balls, cotton material, `boil: 0.6` |
| Wave crest | a short roll, white, half sunk in the water |
| Suspension bridge | boxes for towers and deck, rolls for cables, thin boxes for hangers |
| Boat | `cut` hull, box mast, two `cut` triangles |
| Bird | ball body, two `cut` wings in separate scatters so they can flap |
| Person far away | drum body, ball head. Nothing else |
| Flower | roll stem, flat ball centre, five small balls around it |
| Four-legged animal | one egg body, one ball head two thirds its size and overlapping it, four short drums, a roll tail. Lying down: skip the back legs, let the front ones hang off something |
| Sleepy eyes | a half-ball lid in the body colour over each eye, plus a dark roll along its lower edge. Flat, not bulging |
| Rain | a `scatter` of `turn` teardrops; each falls with `y = top - ((t * speed + phase) % 1) * top`. Keep it off the hero's face: drops there read as tears |
| Puddle | a very flat ball, wet material, with flat ovals of nearby lamp colours pressed into it |
| Ripple | a flat `ring` that grows from 0.2 to 1, then starts again |
| Steam | three small cotton balls rising, shrinking to nothing at the top. Small: big ones look like boulders |
| Sign | box board, raised letters as boxes or rolls. Short words only |

## Speed

Budget: under 3 million triangles and 150 draws (both printed by `capture.mjs`).

- Crowds dominate. Put `detail: 0.5` on every small lump in a scatter.
- `boil: 0` on big or still things also saves memory.
- On phones `stage.low` is true. Halve your crowds when it is.
