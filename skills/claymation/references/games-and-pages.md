# Games, pages and other uses

The same scene can be a film, a page or a game. Keep `scene.js` and change what drives it.

## Games

- Keep the game's rules running every animation frame, and let the clay **show** them 12 times a second. Input stays
  instant; the picture steps. Read input in normal event listeners, update your own state with
  `requestAnimationFrame`, and place objects from that state in `stage.tick`.
- Give every input a same-frame answer: a squash, a pop, a face change. That hides the low frame rate.
- `stage.use('shot')` sets a fixed camera, which suits most clay games: one-screen puzzlers, tiny town builders,
  catch-the-thing, hide-and-seek in a busy diorama, pinball, golf, a fishing toy.
- Avoid fast precision platformers and shooters. They need 60 poses a second.
- A game breaks the "pure function of `t`" rule, so its clips cannot be re-filmed exactly. Record a screen capture.
- Make an original game, or one in a familiar genre. Do not rebuild an existing game or its characters.

## Pages

- **Scroll story:** turn off playing, then on each scroll set `stage.seek(progress * stage.duration)`.
- **Hero banner:** one shot, `stage.film` of 6 to 8 seconds, controls removed. Offer an MP4 for phones.
- **Product shot:** model the product large, everything else as simple set dressing. `thumb` small, `focus: 0.7`, so the
  product stays crisp. Keep real label text out of the clay; overlay it in HTML.
- **Map or explainer:** a place scene with one shot per point and a button for each.
- Respect `prefers-reduced-motion`: the kit turns off stepping, boil and flicker by itself.

## The live page: walk inside, frame shapes

The page every project gets (`index.html` plus `panel(stage)`) already has these; call them yourself in a page of your own.

- **Walk inside.** `stage.walk()` puts the viewer on the set at puppet height (`settings.eye`, 0.82) with a wider lens
  and focus on whatever is straight ahead. W A S D or the arrows move, drag looks, Shift runs, and the panel adds a
  round pad for thumbs (`stage.pad(x, y)`). Solid models stop you and the edge of the set holds you in; scatters and
  weather do not. `stage.walk([x, z])` starts somewhere particular. Leave walkable gaps of 0.8 between things at
  street level if the scene is meant to be walked: an alley narrower than that is a wall.
- **Drag to look.** `stage.free()` orbits from wherever the camera is.
- **Frame shape.** `stage.shape('phone')` letterboxes the page to 9:16; also `wide` 16:9, `square`, `feed` 4:5 and
  `window`. Shots use their `tall` framing in a tall shape, and Save video films the shape on screen. `?shape=phone`
  or `settings.shape` sets it from the start.

## Working with other tools

- **Video editors:** film each shot as its own clip (`clip=6 --shot name`), edit at 24 fps.
- **AI video models:** a still from `capture.mjs` makes a strong first frame, since the composition and design are
  already decided. Ask for "stop-motion clay animation, 12 frames a second, locked camera" or it will smooth it out.
- **Blender:** good for a hero character with a skeleton. Export GLB, load its geometry and pass it as a `geo` lump.
- **Real clay:** a `--set colour=0` still is a useful sculpting guide.

## Moving an existing three.js project to clay

Import only what you need: `sculpt(geometry)` for the lumps, `clay(hex)` for the surface, and update the scene 12 times
a second. The lens comes from `createStage`.

## Slow machines and phones

| Tier | What it drops | Picked for |
|---|---|---|
| `low` | soft contact shadow, glow, edge smoothing; under 0.9 MP | touch screens, software GPUs, 2 GB or 2 cores, `?low` |
| `medium` | half-size soft shadow, 2x smoothing, 2048 shadows; under 2.1 MP | Intel, Mali, Adreno, Apple, under 8 GB |
| `high` | nothing: the look as designed | other GPUs (a timed first frame can move it one step) |
| `ultra` | adds 8x smoothing, 24 AO samples | only when asked |

Force one with `?quality=low` or `settings.quality`. If frames keep missing 1/24 s the picture shrinks a notch (to about half, never back up); `settings.adapt: false` stops that. Drawing stops while the tab is hidden or the canvas is off screen. Films and `capture.mjs` stills are always made at `high` or better. Tell someone with a slow machine: add `?quality=low` to the link, or offer the MP4. `stage.dispose()` frees the GPU before swapping scenes. `node scripts/bench.mjs <project>` prints the cost of each tier.
