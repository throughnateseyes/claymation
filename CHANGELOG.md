# Changes

## 0.13.0 (2026-12-24)

Clay people find their voices, and loose things swing.
- `stage.say(kid, 2.5, 'Is that for me?', { feel: 'delighted' })`: babble, a made-up language worked out from the line's own mouths. Questions rise, cross
  lines growl, sleepy ones drag. Nine voices, three styles, eight feelings and 23 noises such as `*giggle*` and `*whine*`. No recordings and no services.
- The head nods on the strong syllables, music drops under a line, and a character's `voice` is saved with them in the cast.
- `clip` writes an `.srt` with the lines. `check` says when two people talk at once or the film ends in the middle of a line.
- Braids, ponytails, long hair, locs, scarf ends, hat bobbles and dog ears lag, swing past and settle. `loose()` in `clay-swing.js` does it for a part of your own.
- Fixed: in outdoor scenes a grey slab (the window sill of the maker's room) could show through the painted sky.
- **Hands that hold things.** New `clay-grip.js`: people have a palm, a thumb and fingers, wrists that bend, and grips found on the thing's real surface. `reach`,
  `take`, `pass`, `carry`, `hug`, `highFive`, `pat` and `stroke` all use it. New: `by` (a handle, the tail of a bow), `from`, `high`, `off`, and `hands` on `strike`.
- `carry` tilts the load when one of the two is smaller, clasps a slim end and holds a wide one from under.
- New: `capture.mjs hands` measures every hold through the whole film and photographs each one close up. `check`, `sheet` and `direct` report a hand that is off what it holds.
- Sitting dogs and cats are their own sculpt, with haunches and front legs that belong to them, and a tail that wags (`dog.wag = 1`).
- Fixed: the painted sky of outdoor scenes had visible bands in tall frames.
- Hair goes down the back of the head to the neck. Footprints are the shape of a boot.
- **A character maker.** `cast.mjs make` opens a page with a clay person on a turntable: pick the body, hair, clothes, face, walk, habits and voice, try every
  feeling, and save them to your cast for any film. Works on a phone. `make --out file.html` packs it into one file.
- **Livelier faces.** Nine new feelings (sad, hopeful, awe, proud, shy, love, content, determined, yuck), cheeks that push up, puff and flush, shiny eyes, and real
  blinks with a lid. `react()` plays a feeling with the whole body. People and pets near a speaker look, nod and tilt their heads by themselves.
- **Story starters.** `new.mjs my-film --story birthday`, `new-pet` or `cheer-up` gives a finished 17 to 18 second film with the people, lines and colours at the top to change.
- `strike({ place: ['hips', 'hips'] })` puts hands on hips, cheeks, chin, chest and more by name.
- In a hug between two people of the same size, each holds the other's sides instead of reaching past what the arm can do.
- New example `the-tree.js`: Pip and Nana carry a Christmas tree home, and it takes the dog to turn it on.

## 0.12.0 (2026-12-23)
**Two people, one thing**
- New: `clay-duet.js`. Hand something over, hug, high five, hold hands, pat a shoulder, stroke a dog, carry a box together. It works out where each must stand
  from their sizes, so a child and a grandparent meet in the middle.
- People have a walk (`gait`) and small `habits` of their own. New: `turnTo`, walking backwards, and `palm` on `take`.
- The festival `dancer` has elbows and hands: it can `reach` and `watch`, and holds its drum up.

**A director**
- New: `stage.plan([...])` says who acts, what and when in each cut, and who reacts. `capture.mjs direct` photographs every action before, on and after,
  lists what does not work and suggests a camera it has tested. It also plays the film twice and names anything that ends up somewhere else.
- `frame()` takes `when`: people are framed where they stand at that second.

**A cast you keep**
- New: `cast.mjs` saves a character (look, clothes, walk, habits, own colours) on a shelf outside the skill and adds it to any project.

**Marks**
- New: `clay-marks.js`. Footprints and paw prints that appear as each foot lands, bites out of food, dents in cushions.
- New example: `snow-day.js`, a kid, a grandmother, a mug and a bun.

**People with elbows, planted feet and eyes that follow**
- New: `clay-body.js`, the armature inside people and animals. Arms have an elbow and a mitten hand with a thumb; legs have a knee and an ankle.
- New on `person()`: `reach` (a palm goes to a point or a thing), `take` (pick it up, carry it, put it down), `watch` (eyes first, then the
  head) and `walkTo` (walk in, stop, act). `watch` works on cats and dogs too. New `strike` channel: `elbows`.
- Feet stay where they land. Steps match the speed of the walk, and a fast one becomes a run. Measured on test walks, a planted foot now slides
  0.02 to 0.23 units a second, where it slid 1.0 to 2.6; paws under 0.2, where they slid 1.0 to 3.0.
- Knees bend when a body dips, leans or squashes. A ducking person crouches; before, they sank through the floor.
- Idle people glance from one thing to another and hold, instead of slowly swaying their heads. A wave comes from the forearm.
- `check` says when a hand stops short of what it reaches for.
- The `room` starter's tea drinker now picks up her mug, sips with her eyes shut and puts it back. The `market-street` walkers walk; they used to race.
- `feltSleeve` takes `part: 'upper'` or `'fore'`, so a coat sleeve bends. Something added to `.arms[1]` by hand now sits on the upper arm: use `hold()`.

## 0.11.0 (2026-12-17)
**Change the scene yourself**
- New: Edit mode, a button on the page. Click anything in the set to move, turn, resize, recolour, hide, copy or delete it, or
  change one colour everywhere, the time of day and the sound levels. Undo, redo and a list of changes. Saved in
  `director.json`, so films, stills and the single file use the edits. No agent and no tokens needed.

**Much faster to open, lighter to run**
- The first picture comes in 2 to 3 seconds where it took 6 to 10 (four scenes, one desktop with an RTX 5070, fresh browser).
  Shaders are made side by side before the first frame, and the sculpting is quicker. Three clay balls hop while you wait.
- 2 to 6 times fewer draw calls: models that share a material are drawn together (`clay-batch.js`). On low and medium quality,
  small far things also use fewer triangles and the lens blur is cheaper. Not yet tried on a real phone.
- A page that stays slow now drops a quality level by itself, with no stall. Stills from a low-quality page are full quality.

**The clay looks more worked**
- Knife shaving, rake lines, wire cuts, ragged seams, small cracks where clay dries first, and light through thin clay.
  `marble` half-mixes two colours. Lump options `tool`, `tools`, `marble` and `thin`. Hands and noses are rounder.
- New: `clay-craft.js`, the other materials of a puppet set: felt, wool, fluff, wire, paper, card and cloth, with ready pieces
  (`feltHat`, `knitScarf`, `wireGlasses`, `bunting`, `tableCloth`).

**People**
- Faces swap mouths, brows and lids like a real stop-motion puppet: 17 mouths, six whole feelings, and `talk()` moves the mouth to the words.
- Seven more hairstyles: crop, afro, coils, locs, braids, ponytail and long.

**Flying, sound and fixes**
- New: flying rigs. `stage.rigs()`, the "Flying rigs" switch on the page, or `--set rigs=1` leaves in the sticks, steel arms
  or threads that hold up whatever flies. It finds the fliers by itself, so a thrown ball gets a stick for just the frames it
  is in the air. Off by default; adds two or three draw calls.
- Bells sound struck, not synthesised: out-of-tune overtones that die at their own speed, a shimmer, the clapper, and no two
  strikes alike. `bell` is redone, `tram` (a cable car's gong) and `buoy` are new, and the music box is now a plucked steel tooth.
- Fix: cheeks and tongues took their colour from the roof, so a scene with blue roofs had blue cheeks. They have their own
  palette role now, `blush`.
- Fix: every character blinked in the same frame, and an expression set with `strike()` showed its eyes one frame late.
- Fix: `--final` renders of night scenes could come out black, or as a small picture in a black frame, on some headless
  GPUs. One sample that overflowed to not-a-number blackened the whole average and stayed for the next frame. Such
  samples are now dropped, bright ones capped, and the first sample never reads the old buffer. Found on the Times
  Square and Shibuya desk shots.

## 0.10.0 (2026-12-13)
The agent checks its own work more like a stranger would.
- `check`, `sheet` and `storyboard` now go through every clay frame of the film and say when a cut's subject is hidden
  behind something nearer the lens, by what and when. A walker crossing the hero for a third of a second never shows on a
  sheet; now it is a note. `frame()` and `overShoulder()` remember what they framed, so the note knows the subject.
- The same jobs check the set: characters and placed models floating or sunk, two characters inside each other, rolls and
  rods too thin for clay, black, pure white or grey clay, and clay far from the spec's PALETTE. A big sharp face with its
  back to the lens is a note too.
- `turnaround`: each piece sculpted by hand, alone from four sides, then beside the kit's own person and dog, with heights.
- `review`: the opening frame, a sheet labelled 1, 2, 3 and a prompt for a fresh agent that has not seen the brief. SKILL.md
  says to run it before the storyboard and to fix the scene first if the stranger cannot name the subject.
- New props from the temple festival: `dancer`, `horn`, `prayerWheel`, `prayerFlags`, `flagPole`, `house({ kind: 'farm' })`
  and `terraces()` for stepped fields. Pictured in `assets/gallery/props-festival.jpg`.
- Tuned on the four example scenes, so real scenes do not drown in false alarms: things standing in front for a whole cut count only past 55%
  hidden, flat slabs pressed onto walls are not "thin", cotton (snow, cloud, fog) may be white, and the desk shots are skipped.
- The live demo runs on this version.

## 0.9.0 (2026-12-13)

An agent no longer needs the user's photos to get a real place right.

- `refs.mjs` finds reference photos when the user gave none: it searches Wikimedia Commons and Openverse (no key),
  makes one numbered contact sheet with source and license on each, and `--keep 3,7` saves the chosen ones to `refs/`
  with a `CREDITS.md`, ready for `palette.mjs` and `compare`. Step 1 of SKILL.md says when to use it (anything real
  a stranger could check) and when not to (invented subjects, the user's own place, pet or product).
- Tested by building a Himalayan temple-fortress festival from found photos alone. That run fixed three things:
  Openverse copies of Commons photos (which often fail to load) are skipped, kept photos are named by title so a
  second search cannot overwrite one, and a search that finds nothing says to try plainer words.
- The live demo runs on this version.

## 0.8.1 (2026-12-12)

From building a Dolores Park scene (a hillside of people and dogs, the city behind) and asking what a stranger would
notice before posting it:

**Checks that catch what a stranger would notice**
- `check`, `sheet` and `storyboard` print a `cast` line: everyone with a face, by kind (`14 dogs, 49 people`), to
  hold against the brief. `person`, `dog`, `cat` and `snowman` tag their kind in `userData.kind`.
- They also print `note` lines: a head cut by the top of the frame, a big face sliced at the side, a set that is
  mostly near-white (measured without the sky), a washed-out frame. The same note on several frames prints once.
  Crowds running off the side of a wide, and a soft shoulder in front of the focus (an over-the-shoulder), are left out.
- New job `compare=photo.jpg@shot,...`: each reference photo beside the shot that should match it, in one picture,
  with the brightness and saturation of both.

**Lessons in the instructions**
- `SKILL.md`: always ask where the film will be posted (with no answer, make the wide film and a Reel); a CAST line
  in the spec; anyone near the lens is a real `person()` or animal with arms and a face; crowds of buildings get real
  colours, not pastels; read the cast and notes when judging; the place must read from its ground.
- `references/photos.md`: keep photos in `refs/`; shoot ground that falls away from on the slope; use `compare`.

**Fixes the new checks found**
- The `room` starter's `cat` shot cut off the head of the person behind; it now shows her whole head.
- The Christmas square demo: kid E, rolling a snowball, was sliced by the left edge of the snowman shot. The kid now
  plays further along the square, clear of that shot in both 16:9 and 9:16, and the ball turns as far as it rolls.
- A `tall` framing can set its own `focus`, and `overShoulder()`'s tall framing focuses on the far face, so the near
  shoulder goes soft in a Reel (it used to keep the wide shot's focus).

## 0.8.0 (2026-12-12)

**The Director**
- A Director button on every page opens a timeline drawer: the film as a strip of cuts with their pictures, a
  playhead to scrub, and for the chosen cut its shot, length, lens and camera move. Drag a cut's edge to retime it,
  drag a cut to reorder, Reframe a cut by dragging the camera, split, add, delete. Undo, redo, back to the script.
- Edits are saved as `director.json` beside the scene (`serve.mjs` writes it; a static host keeps it in that browser)
  and applied over `scene.js`'s film on every load, so captures, storyboards and `bundle.mjs` use them.

**Bounce light**
- Final renders trace light bouncing between the clay on the GPU: lanterns warm what is near them, an awning tints
  what is under it, undersides pick up the ground. It replaces the old even "ground" fill in those renders.
- Fast enough to leave on: only moving pieces are repacked each frame, the tracer uses coarse stand-ins for each
  shape and reads the key's shadow map instead of tracing shadow rays, and it times itself and traces less on a slow
  GPU. A 6 s night-market Reel at `--final 16` takes about 22 s to render, against about 16 s without bounce.
- The live page shows it on desktop GPUs, with a Bounce light slider in "Take it apart" (saved with the Director's
  edits). `settings.bounce`, `stage.setBounce()` and `capture.mjs --bounce N` set it too.

**Fixes**
- Final renders: the key light's soft shadow now moves with each sample (it was drawn once, so shadows stayed hard).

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
