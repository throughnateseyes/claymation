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

### The finish of one lump

The kit chooses a finish for each lump from its shape and the model's `seed`. These override it, on one lump or (except `thin`) as an option of the whole model:

| Key | Meaning |
|---|---|
| `tool` | `'auto'` (the default), `'knife'` (a flat scrape with one sharp side), `'rake'` (two to four grooves side by side), `'stipple'` (dabbed with a stiff brush), `'finger'` (a broad soft stroke), or `false` for none |
| `tools` | how deep the marks are: 1 is normal, 0.5 quiet, up to 2 for a carved look, 0 for none |
| `marble` | a second clay half kneaded in: `'#fff0dc'`, or `{ color, amount, size }`. `amount` is the second clay's share (0.4), `size` the swirls in thumbs (1; 0.1 to 9). `marble: false` keeps one lump of a marbled model plain. In a `scatter` the second clay is the same for every item, whatever the item's `color` |
| `thin` | light through it from behind. Left out, the kit goes by thickness. 1 makes a thicker part glow, 0 stops a thin one |

```js
model([{ ball: 0.5, color: '#2e7d5e', marble: { color: '#f2c14e', amount: 0.3 } },      // a marbled planet
  { cut: [petal, 0.05], at: [0, 0.9, 0], color: '#ef7a9a', thin: 1 },                  // glows with the sun behind it
  { box: [1.2, 0.3, 0.8], color: '#8a5a3a', tool: 'rake', tools: 1.5 }]);              // a heavily raked base
```

Strokes run along a roll or the longest side of a block and up round things. If you use `mold` with a `clay` material of your own,
give the material `marble: true` as well, or the swirls do not show.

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
each part into its neighbour by a third of a thumb or more, so they read as pressed on, not stuck on. The clay flares a little into the join, more when both lumps are one
colour: give two parts the same `color` to make them read as one piece. `welds: false` turns it off. A long ball, drum, roll or ring gets faint ridges along its length. Low `bump` (wet, glazed) also drops the dents.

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

Terraced fields: `terraces({ out, step, rise, colors })` in `clay-props.js` returns that `height` and `color`. `out(x, z)`
is how far a point is outside the flat area (0 or less inside); fields step up by `rise` every `step`, risers are earth.
```js
const T = terraces({ out: (x, z) => -3 - z, step: 1.8 });          // flat in front, fields stepping up behind z = -3
stage.add(land({ x: [-9, 9], z: [-9, 5], step: 0.2, ...T }));      // then place things at T.height(x, z)
```

## Faces and people

- `face({ size, gap, cheeks, sleepy })` is a face to stick on anything. It looks along +z; place it on the surface.
  Give it life with `stage.add(thing, (t) => f.tick(t))`. `f.act({ open: 0.1, mouth: 'o' })` holds an expression (`open` is
  0 shut to 1 wide; mouths are `smile`, `sad`, `flat`, `o`), and `f.act()` goes back to blinking.
- `buddy({ color, legs, hat })` is a ready small person about 1.1 units tall. Call `b.pose({ y, squash, arms })`.

Design your own characters from lumps for anything that matters: one clear silhouette, a big head or no neck, bead
eyes, stub limbs, one odd feature (a hat, a leaf, a tooth).

## A character of your own

For a hero no prop covers. A `THREE.Group` holds one `model` for everything that never moves, and a child Group for
each part that does, placed where that part bends (the neck, the shoulder). Move the pivots, never the model. This one
is tested; change the lumps, keep the shape of the code.

```js
import { THREE, model, face } from './lib/claykit.js';
import { beats } from './lib/clay-acting.js';

function tortoise({ shell = '#5f8f3a', skin = '#c9b77a' } = {}) {
  const root = new THREE.Group();
  root.add(model([                                                       // the parts that never move: one model
    { dome: [0.62, 0.55], at: [0, 0.14, 0], scale: [1, 1, 1.25], color: shell },
    ...[[0, 0.66, 0.05], [-0.26, 0.56, 0.32], [0.26, 0.56, 0.32]].map((at) => ({ ball: [0.2, 0.07, 0.2], at, color: '#7aa84a' })),
    { ball: [0.66, 0.12, 0.82], at: [0, 0.16, 0], color: '#8c6b3e' },
    ...[[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, z]) => ({ drum: [0.12, 0.14, 0.2], at: [x * 0.42, 0, z * 0.48], color: skin })),
  ]));
  const neck = new THREE.Group(); neck.position.set(0, 0.24, 0.7); root.add(neck);   // the pivot: where the neck leaves the shell
  neck.add(model([{ roll: [[[0, 0, -0.1], [0, 0.06, 0.18], [0, 0.1, 0.3]], 0.11], color: skin },
    { ball: [0.2, 0.17, 0.24], at: [0, 0.12, 0.4], color: skin }]));
  const f = face({ size: 0.36, gap: 0.4, sleepy: true }); f.position.set(0, 0.2, 0.5); neck.add(f);
  root.neck = neck; root.face = f;                                       // handles for acting
  root.name = 'tortoise';                                                // so the motion check names it
  return root;
}

const pose = beats([[0, { reach: 0, chew: 0 }], [1.5, { reach: 1, chew: 0 }], [2.4, { reach: 1, chew: 1 }],
  [2.9, { reach: 1, chew: 0 }], [3.4, { reach: 1, chew: 1 }], [4.5, { reach: 0, chew: 0 }]]);
const tt = stage.add(tortoise(), (t, me) => {                            // in scene(): runs once per clay frame
  me.face.tick(t);
  const p = pose(t % 6);
  me.neck.position.z = 0.7 + p.reach * 0.18;                             // the head comes out of the shell
  me.neck.rotation.x = 0.15 + p.reach * 0.25 - p.chew * 0.12;           // dips to the food, nods as it chews
  me.face.act(p.chew > 0.5 ? { open: 0.2, mouth: 'o' } : { open: 0.35 });
});
```

The face looks along +z, so put it on the front of the head. Give a character one odd feature (a wrinkle, a leaf on the
shell, a scarf) so it is someone, not something. Check it moves in poses with `capture.mjs motion`.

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
| Glass (greenhouse, shop window) | a frame of fat rolls with most panes left open, and two or three short white rolls across a pane as highlights: that reads as glass. A solid pane (a thin box, `mat: { rough: 0.1, coat: 1 }`, pale sky tint) hides what is behind it, so use it only where nothing needs to show through |
| Old (person or animal) | a few short rolls pressed in as wrinkles, a lighter tone on the head, moss or patches on a shell, a slower nod |
| Sleepy eyes | a half-ball lid in the body colour over each eye, plus a dark roll along its lower edge. Flat, not bulging |
| Rain | use the `rain`, `ripples` and `drips` props (`props.md`). Keep it off the hero's face: drops there read as tears |
| Puddle | a very flat ball, wet material, with flat ovals of nearby lamp colours pressed into it |
| Ripple | a flat `ring` that grows from 0.2 to 1, then starts again |
| Steam | three small cotton balls rising, shrinking to nothing at the top. Small: big ones look like boulders |
| Sign | box board, raised letters as boxes or rolls. Short words only |

## Speed

Budget: under 3 million triangles and 150 draws (both printed by `capture.mjs`).

- Crowds dominate. Put `detail: 0.5` on every small lump in a scatter.
- `boil: 0` on big or still things also saves memory.
- On phones `stage.low` is true. Halve your crowds when it is.
- The kit draws many models in one call by itself (`lib/clay-batch.js`), and on weaker devices draws small far things with
  fewer triangles. Nothing to do: move, hide or recolour any model as usual. If you give a mesh a shader or a draw order of
  its own and it looks wrong, set `mesh.userData.alone = true`; `?nobatch` in the address turns the whole thing off to compare.
- Never `await` in `scene()` for something the first picture does not need: the visitor sees the loading balls until it is done.
