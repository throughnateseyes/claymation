# Changes

## 0.7.0 (2026-12-12)

**Rain that reads**
- `rain` falls as streaks by default (`streak: 1` brings back round beads), with a little crown splash where each drop
  lands (`splash: false` to turn it off). Streaks cast no shadows.
- New `ripples`: rings spreading on a puddle or pond.
- New `drips`: water beads running down a window in stops and starts.
- `references/look.md` has "Making rain read": streaks with contrast against the sky, splashes, ripples, drips on
  glass, light and sound. `props.md` warns that paving hides a puddle placed at 0.

## 0.6.1 (2026-12-12)

From two tests where a fresh Sonnet agent built a scene the gallery does not cover (a tortoise in a greenhouse):

- **Errors say where.** A syntax error in `scene.js` now prints the file, line and column.
- **A character of your own.** `references/sculpting.md` has a tested recipe for a hero no prop covers: a Group, one
  model for the still parts, pivots for the moving ones, a face, and pose-to-pose acting. Recipes for glass and for
  making a character look old.
- **What is not in the kit.** `references/props.md` says plainly that names outside the table do not exist, lists the
  living animals, and points to the recipe.
- **Cameras.** `frame()`'s `from` is measured round the world, not the subject; the docs say so and show how to add
  the subject's own turn. `aim`'s axes and signs are spelled out.
- **Rain mood.** `references/look.md` has a rainy-afternoon mood to copy.
- **Reels.** A tall film opens on the hero: a whole tabletop set in a tall frame is mostly desk.
- `stage.tick()` is documented, and the hands-off path no longer waits for a plan to be approved.

## 0.6.0 (2026-12-11)

**A quality bar for the agent**
- `references/gallery.md`: six finished scenes (ramen shop, night market, bookshop, lighthouse from photos, San
  Francisco, Christmas square), each with what was asked, why it works and what it still lacks. The skill now opens
  the closest one before sculpting and judges its own sheet against it.

**Acting**
- `lib/clay-acting.js`: pose-to-pose acting. `beats()` holds a pose, then snaps to the next in a few frames with an
  overshoot and a settle; `person.strike()` applies a pose. `jiggle()` for loose parts after a stop.
- `capture.mjs motion`: every clay frame of a second side by side, and a line per moving thing showing its holds and
  moves. The agent judges movement without watching video.

**Scripts that fail kindly**
- A typo or a missing export in `scene.js` is reported in about 3 seconds, not after a 90-second wait.
- A wrong `--size`, an unknown job or a missing folder gives a plain message and the fix.
- `serve.mjs` takes the next free port when its port is taken, so two live pages can run at once.
- Chrome is found in more places: per-user installs on Windows, `google-chrome-stable`, Snap Chromium and Edge on
  Linux, Edge and Chromium on macOS. `CHROME` still overrides.
- Headless Chrome profiles are removed after every run. Earlier versions left one in the temp folder each time; the
  scripts now clear those once they are a day old.
- The Chrome plumbing for `capture`, `bench` and `palette` lives in one place, `scripts/chrome.mjs`.

**Fixes**
- `palette.mjs` never picked a sky colour: a comment had swallowed part of the line.
- The template and starters set a `duration` that their own film overrode. They no longer do, and
  `coverage(stage, { hero, seconds })` now sets the film's length.
- `stage.record({ quality: 'final', samples })` takes its options normally.
- The README lists every library file and example, and says how to run the demo from a fresh clone.

## 0.5.0 (2026-12-11)

- A live demo on GitHub Pages: the Christmas square, to walk around in a browser.
- `capture.mjs gif`: looping GIFs for a README or a message.
- The live page's controls fit on one row, with a More menu on small screens.

## 0.4.0 (2026-12-11)

- People who act: knitted hats and scarves, throw, duck, lift, hold and toss.
- Snow that falls and settles, a snowman and gifts.
- `lib/clay-physics.js`: throws, bounces, rolls and splats, simulated once so every take films the same.
- Tall framing for vertical video, and the live page opens by default after the first look.
- Walk inside the set at puppet height, and a frame-shape menu (wide, phone, square).
- `--silent` films without a sound track.
- The Christmas square example, with clips cut for vertical and wide.

## 0.3.1 (2026-12-11)

- The storyboard step: up to three questions, a plan in words, and a storyboard picture before the final render.
- Reference photos to a scene: a photos guide, a palette reader and a painted sky backdrop.
- Clear install, requirements and plan-cost notes in the README.

## 0.2.0

- The first public version: the clay kit, about 40 props, the tabletop, cameras, sound, the final render, and the
  San Francisco and night market examples.
