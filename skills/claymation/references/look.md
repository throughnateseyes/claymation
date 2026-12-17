# The look: what each ingredient does

Every ingredient has a switch. In the page, press "Take it apart". In code, `stage.set('boil', false)`. From the
command line, `capture.mjs my-scene apart` photographs the same frame with each one missing.

| Switch | What it is | Kit value | Without it |
|---|---|---|---|
| `twos` | The world updates 12 times a second, each pose held for two film frames | 12 fps | Smooth, like a video game |
| `boil` | Each object swaps between three slightly different sculpts | `boil: 0.3` of the wobble | Looks like a moving statue |
| `lumps` | Shapes pushed out of true by soft noise; a pressed seam where two lumps join, the clay flaring a little into it | `wobble`: 3.5% of the object's radius | Machine-made, vinyl toy |
| `prints` | Thumb dents that dent the outline, partial fingerprints, palm ridges along rolls, tool marks on some lumps, small cracks and crumbs, colour smears, all in world units | `bump` 0.028, size from `thumb` | Smooth plastic |
| `fuzz` | Lint at the edges, stray fibres and dust from the table, light soaking in and glowing through thin parts, soft sheen | `sheen` 0.3 | Hard edges, grey shadows |
| `colour` | Saturated blocks of clay with faint kneading streaks, pigment flecks, a smear of the neighbour's colour at joins | authored per scene | Shows the form alone: use it to check lighting |
| `lens` | Depth blur and a soft vignette | `focus: 1`, 24 to 30 degrees | Everything sharp, so it looks full-size |
| `soft` | Cast shadows and contact darkening | on | Pieces float |
| `flicker` | Lamps wander 2%, the tripod gets nudged | on | Too steady to be handmade |
| `grain` | Film grain, new every frame | 0.026 | Clean and digital |

The three that matter most, in order: **the lens, the lumps, the frame rate.** If time is short, get those right.

## Worked by hand: tools, cracks, marbling, thin clay

All of this is on by itself, quietly, and follows `thumb` like the prints. Strokes show once a thumb is about 25 pixels
on screen, stipple and cracks from about 70, and all of it fades out in wide shots. The options are in `sculpting.md`, "The finish of one lump".

- **Tool marks.** About two thirds of the lumps bigger than half a thumb carry some: a knife scrape, the grooves of a rake, a
  stippled patch or a finger drawn along. Heads (balls under two thumbs) stay clean, because a stroke across a face reads as a
  wrinkle. For a hero that should look carved, `tools: 1.6`. For something freshly rolled and smooth, `tool: false`.
- **Cracks and crumbs** sit on outside edges and beside joins, and only where they are a few pixels wide.
- **Uneven colour.** Every lump drifts slightly warm and cool. `marble` is the loud version, two clays half kneaded together:
  a planet, a toy ball, a gem, a fancy cake, one cat. Once or twice in a scene; everywhere, it fights the limited palette (law 5).
- **Light through thin clay.** Parts thinner than a third of a thumb (ears, petals, sails, leaves, awnings) glow in their own
  colour when the sun or a lamp is behind them. To use it, turn `sun` until the key light is behind the subject. A thin part stuck
  flat on a bigger one does not glow.

Phones and weak machines (the low tier) draw none of it except `marble`, and get a soft baked shadow in the joins instead. Stills and films always have it.

## Why low frame rate works

Film runs at 24 frames a second. Stop-motion animators usually move the puppet every second frame, which gives 12
poses a second. The eye reads the missing in-between poses as a hand at work. Two rules keep it from just looking slow:

- Poses must be strong. Hold a pose, then move a lot in one or two frames. Slow drifting at 12 fps looks like lag.
- Only the world steps. When someone drags the camera in the page, the camera moves smoothly.

Very fast things (a bee, a propeller) can run on ones with `fps: 24` in settings. Never mix rates in one scene.

## Symptom to fix

| It looks | Likely cause | Fix |
|---|---|---|
| Like plastic | Prints too big or invisible, too glossy, or parts that only touch (no seam forms) | Set `thumb` so the hero is 2 to 5 thumbs tall. Remove `coat` and low `rough` |
| Like smooth clumps, not much detail | The lumps are plain, or too far from the lens for the marks to show | Come closer, `tools: 1.5` on the hero, and more small parts pressed on |
| Scratched, busy | Too many tool marks on one thing | `tools: 0.5` on the model, `tool: false` on the worst lump, or another `seed` |
| Full-size, not miniature | Deep focus, low camera, thin parts | `focus: 1.3`, raise the camera, fatten every thin part |
| Too blurry | Close camera | `focus: 0.6`, and give the shot a `focus` point on the subject |
| Washed out | Pale colours plus strong light | Author colours one step darker and more saturated, or `exposure: 0.7` |
| Muddy or brown | Too many mid-tones, low sun on warm ground | Cool the ground or sea, use `morning`, add a clear accent |
| Flat | Light from behind the camera | Turn `sun` until shadows fall sideways across the ground |
| Dark, can't see faces | Back light | Turn `sun` the other way, or use `noon` or `fog` |
| Empty | Too few pieces | Add a crowd: houses, trees, rocks, grass, waves |
| Like a grid | Regular spacing | Jitter position, turn and size; mix two or three kinds; leave gaps |
| Nervous, shimmering | Everything boils | `boil: 0` on ground, buildings and anything thin |
| Sky is one flat colour | Camera looks too far down | Fine for a diorama. For a sky, lower the camera |

## Colour

Choose 6 to 9 hexes before building. A reliable split:

- **Ground**: lower saturation, mid-light. Everything else sits on it.
- **Lead family**: 3 or 4 neighbours that most pieces use.
- **Accent**: the loudest colour, on the hero and nowhere else. In the San Francisco example it is the bridge's red-orange.
- **Cool counterweight**: a sea, sky or shadow colour opposite the lead.
- **Neutrals**: ink `#2b2233`, cream `#fff0dc`, stone `#cdc3da`. Never `#000` or `#fff` on large pieces.

The kit warms and slightly lifts everything. Author a step darker and more saturated than you want to see.

## Settings

`export const settings` in `scene.js`:

| Key | Default | Meaning |
|---|---|---|
| `radius` | 8 | How far the set reaches from its centre. Shadows, haze and zoom follow it |
| `thumb` | 0.6 | Size of a thumbprint in units |
| `lens` | 28 | Degrees on the frame's short side |
| `mood` | morning | Any mood below |
| `sun` | 0 | Degrees added to the sun's direction |
| `exposure` | 0.78 | Lower is darker |
| `focus` | 1 | Lens blur: 0 is sharp, 1.5 is dreamy |
| `centre` | [0, 0, 0] | What the sun aims at |
| `haze` | 3x and 10x radius | `[near, far]` distance fade |
| `duration` | 12 | Seconds, when there is no film. A film sets its own length: the sum of its cuts |
| `fps` | 12 | Clay frames a second |
| `loader` | true | Three clay balls that hop while the set is made. `false` leaves them out |
| `batch` | true | Draws many models in one call. `false` draws them one by one, to find out if it is to blame for something |

## Night and lamps

Night is where clay looks best and where it most often goes wrong. Three things to know:

- **Glow does not light anything.** `glow` makes a lump shine; `stage.lamp({ at: [0, 1.6, 0.4], color: '#ffc46b', power: 8, reach: 4 })`
  lights its neighbours. Put one beside the hero and up to five more. Both come on at night by themselves; `by: 'always'` keeps a lamp on.
- **Keep lamps off faces.** A lamp closer than about 1.5 units to a face blows it out: move it back or drop `power` to 2 or 3.
- **Start dark.** Aim for brightness 0.25 to 0.42. If it is blown out, lower `power` before `exposure`.
- **Keep the hero warm and the world cool.** One orange thing in a blue and purple scene needs no arrow.

`glow` takes a colour (`glow: '#ff5fa0'`), so lanterns can be pink and yellow in one model.

## Moods

`dawn morning noon golden dusk night fog`. Each sets sky, sun, fill, haze and how strongly `glow` lumps shine.
`sun` in settings turns the sun for every mood: start at 0, look at the shadows, adjust by 30. `stage.mood('night')`
fades over 1.5 seconds. Inside a mood, `night` (0 to 1) is how strongly glows and lamps shine, `az` and `el` are the sun's
direction and height, `hemi` the overall fill, `keyI` the sun's strength. For a mood of your own, give `settings.mood` the
changes to a built-in one (colours are hexes):

```js
export const settings = { mood: { from: 'dusk', top: '#27337c', bot: '#e79ab0', haze: '#f0b0bd', night: 0.85, keyI: 1.7 } };   // blue hour
```

For rain or an overcast day, start from `fog` and lower the light:

```js
export const settings = { mood: { from: 'fog', top: '#7f8fae', bot: '#c9cfdc', haze: '#d6dae4', keyI: 1.2, hemi: 0.6, fillI: 0.7, night: 0.35 } };   // rainy afternoon: lamps glow a little
```

**Making rain read.** One cue is not enough; use at least three:
- Streaks, not dots: `rain` falls as streaks by default. A light sky behind pale rain hides it, so give the rain a colour
  clearly darker and bluer than the sky (`#8fb4e0` on a pale grey sky), or lighter than a dark one. Fall it in front of
  something with contrast: foliage, a dark wall, the night.
- Where it lands: splashes (on by default), `ripples` on every puddle, and puddles sitting above the floor, not in it.
- On glass: `drips` on windows and panes. Indoors, this and the light are most of the rain.
- Light and sound: the rainy mood below, lamps on, `stage.sound.ambience('rain')`, and a `drip` cue on a beat.

Colours: `top bot haze` (the sky), `sky ground` (bounce light), `key fill rim lift`. `addMood('reef', { top: '#0d4f6e' }, 'night')`
from `claykit.js` names one, so `stage.mood('reef')` can fade to it.

## Wool and cotton next to the clay

Everything is clay except two things a real set would also make from something else:

- **`mat: 'knit'`** is yarn in V stitches, for what people wear: hats, scarves, jumpers, a blanket. `person({ hat, scarf })`
  uses it already. Keep it to clothes: a whole world in wool stops reading as clay.
- **`mat: 'cotton'`** is cotton wool, for snow, cloud, smoke and steam.

Both go on a model or a scatter: `model(lumps, { mat: 'knit' })`. Stitches wrap round the model's own upright axis.
