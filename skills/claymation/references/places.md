# Real places, and building to scale

"Make a clay scene of San Francisco" works when someone who lives there smiles. That takes three things: the right
icons, in roughly the right positions, plus one joke only locals get.

## 1. List the icons

Write 6 to 10, most recognisable first. Mix kinds:

- **Skyline**: the two or three building shapes people draw.
- **Ground**: coast, river, hills, grid, the colour of the dirt.
- **Ordinary houses**: what most streets look like. This is most of the frame and sets the colour.
- **Transport**: the tram, taxi, ferry or bike people picture.
- **Nature and weather**: the trees, the fog, the light.
- **Animals and people**: the pigeons, the sea lions.
- **The local joke**: the thing locals complain about or love. Give it a face.

San Francisco: suspension bridge, pastel row houses, the pyramid and the tall rounded tower, hills with the mast, the
park, sailboats, the cable car, sea lions, and the fog (which got the face).

Check facts you are not sure of (a search, or the user's photos). Wrong landmarks are worse than missing ones.

## 2. Put them where they really are

`geo(lat, lon, metres)` turns coordinates into scene units. `x` is east, `z` is south, and one unit is that many metres.

```js
const at = geo(37.785, -122.44, 400);           // the middle of the scene; 1 unit = 400 m
const [x, z] = at(37.8199, -122.4783);          // a landmark
const coastline = [[37.80, -122.51], ...].map(([a, b]) => at(a, b));
const d = coast(coastline, x, z);               // + on land, - at sea: use it for height and colour
```

| Subject | Metres per unit | Set radius |
|---|---|---|
| A room or shop | 0.5 | 6 |
| A street corner | 4 | 8 |
| A neighbourhood | 40 | 12 |
| A city | 300 to 500 | 20 |
| An island or region | 2000 | 20 |

20 to 30 points is plenty for a coastline. Hills are `[lat, lon, height in metres, width]` blended with `exp(-d*d)`.

## 3. Toy scale or true scale

**Toy (the default).** Real positions, made-up sizes. Landmarks 3 to 5 times too tall, hills 2 to 3 times, one house
standing in for a block, cars the size of buses. This is how souvenirs and memories work. Use it unless asked.

**True.** Everything at one ratio. Cities turn out startlingly flat: at 400 m to a unit, a 300 m tower is 0.75 units
and a house is 0.02. Use it when the user says "to scale", for education, or for a model of a real building or site.
Work at a smaller metres-per-unit (4 to 40) so things stay visible, and write real heights:

```js
const M = at.units;                              // metres to units
model([{ box: [M(40), M(260), M(40)] }])
```

Never fake it quietly. If you enlarge some things in a "to scale" scene, say which.

**Both.** The San Francisco example morphs between them with `stage.trueScale(true)`. Each landmark keeps a toy size and
its true size as a fraction, and a tick blends the two. People enjoy this more than either one alone.

## 4. Shots for a place

1. **The postcard**: high three-quarter view, hero landmark large in the foreground, city behind.
2. **The landmark**: low and close, so it towers.
3. **The street**: eye level among ordinary houses, skyline soft behind.
4. **The local joke**, close enough to see its face.

For the postcard, pick the side where the hero is nearest the camera and the skyline does not hide behind it. Work out
roughly where each icon falls in frame before placing the camera.
