---
name: claymation
description: >-
  Builds 3D scenes, short films, games and interactive pages in one handmade claymation style, from a prompt ("make a
  clay scene of San Francisco") or from reference photos: lumpy hand-pressed clay, fingerprints, 12-frames-a-second
  stop-motion, soft fuzzy edges, bright colour and a macro lens that makes everything look tabletop-small. Runs in the
  browser with three.js and films itself to MP4 at any size (16:9, vertical Reel, square, 4K). Use whenever something
  should look or move like clay, claymation, plasticine, stop-motion, a clay diorama or a miniature handmade world, or
  when the user names a place, story or product and wants it "in clay". Not for pottery, ceramics or real clay craft.
compatibility: Needs a browser with WebGL2 (three.js r160 loads from a CDN). The scripts need Node 22+ and Chrome, Edge or Chromium (set CHROME to its path if it is not found), and nothing else.
metadata:
  version: "0.13.0"
---

# Claymation

One style, any subject: a tabletop clay set, photographed one frame at a time. The prompt and the references decide
the world. This skill decides how it is made, lit, moved and filmed.

`<this skill>` below means the folder this file is in. You write one file, `scene.js`. The kit in `lib/` handles the clay, props, light, lens, cameras, clock, sound and video.
Do not read the kit's source (`assets/lib/`, copied into each project as `lib/`): the references list everything in it. The brief
always wins over the defaults here.

## The laws: what makes it read as clay

Break one on purpose if the brief asks. Break one by accident and the scene turns into plastic 3D.

1. **Low frame rate, on purpose.** The world moves at 12 frames a second: film runs at 24 and the animator shoots each
   pose twice ("on twos"). 60 looks like a video game. The kit does this; never animate with your own timer.
2. **Boil.** Hands re-touch the clay between photos, so surfaces shiver slightly. Only what an animator would touch
   boils: characters, vehicles, clouds, trees. Ground and buildings get `boil: 0` to `0.25`.
3. **Nothing is straight or perfect.** Every shape is pushed out of true and every edge is fat and round. Thin parts
   are clay rolls, never wires. If it could not be made with fingers, change it. Press parts into each other by a
   third of a thumb: overlapping lumps of one model get a pressed, darker seam. Parts that only touch look stuck on.
4. **A thumbprint is one size everywhere.** Prints are measured in world units, so a thumbprint on a tower and on a
   pebble match. This tells the eye how small the set is. Set `thumb` so a hero object is 2 to 5 thumbs tall.
5. **Bright, limited colour.** Coloured clay comes in blocks: 6 to 9 colours per scene, one lead, one loud accent kept
   for the hero. No black, pure white or grey: use ink, cream and stone. Derive the palette from the subject.
6. **Fuzz.** Clay picks up lint and lets light in a little. Edges glow softly and shadows stay coloured. Keep the
   kit's `sheen`; never add gloss except on eyes, water and wet things (recipe in `references/sculpting.md`).
7. **A macro lens.** Long lens (24 to 30 degrees), one sharp band, the rest soft. This is most of the "tiny world"
   feeling. Focus on the hero, not the middle of the frame.
8. **One warm key from the side, cool fill.** 45 to 70 degrees off the camera. Frontal light flattens the lumps.
9. **Full and cosy.** 100 or more pieces in a wide shot. Repeated props go in crowds that vary in size, turn and
   colour. Bare ground reads as unfinished.
10. **Caricature, then scale.** Exaggerate what people remember (a bridge 4x too tall) and shrink what they do not.
    True proportions only when asked: see `references/places.md`.
11. **Something is alive in every shot.** At least three loops on different timings (a boat rocks, a gull flaps, fog
    rolls), and usually one thing with a face.

## Workflow

### 1. Read the brief and the references

With photos, read `references/photos.md`. Look at every reference image. Note what it gives: palette, shapes, what is most recognisable, light, mood. A photo
gives subject and colours; a clay still or a model photo can also set the finish. Rebuild what you see in clay; never
paste the image in. For a real place, read `references/places.md` first. For a named living artist, film or game, take
the craft (thumbprints, big heads, warm light) and design your own characters and sets.

No photos, but the subject is something real a stranger could check (a place, a landmark, a breed, a vehicle, a
dish, a kind of building)? Find some before the spec. Memory gets the icons roughly right and the layout and colours wrong:

```
node <this skill>/scripts/refs.mjs my-scene "dolores park san francisco" "dolores park skyline view"   # one numbered contact sheet
node <this skill>/scripts/refs.mjs my-scene --keep 3,7                                                 # saved to refs/, with credits
```

Two to four plain searches: the common name, then the view you need ("aerial", "street", "interior"). Look at
`refs/found/sheet.jpg` and keep 2 to 4: one wide view that gives the layout, then close ones for the hero and its
colours. Then treat them like the user's photos (`references/photos.md`), and say in the report that you found them.
If you have your own web or image search, use it as well. Skip this for invented subjects, and for the user's own
place, pet or product: a stranger's photo is not theirs (ask them instead, step 2). Never sculpt a real person
from a photo; people in it give only crowd size, clothes and colours.

### 2. Ask, then write the spec and the storyboard

**Hands-off** means the user said "just make it", or nobody can answer (a scheduled run, or you are a subagent).
Hands-off: ask nothing and wait for nothing, here or in step 7. Pick everything, default to a 12 to 16 second
`1080p` film, and list what you picked in your final report.

Otherwise ask up to three questions in ONE message before building. Give each two to four suggested answers, your
pick first. Skip any the brief already answers; if it answers all three, go straight to the plan below.

- **The star:** who or what the eye follows, and the one thing that happens to it.
- **The mood:** time of day and weather.
- **Where it goes:** a Reel, a wide film, a page to explore or a game, and how long. A brief almost never says, so
  ask this one even when it answers the other two. With no answer, make the wide film and a Reel: "post it" means a
  phone.

When the subject is the user's own place, product, person or pet, add one line to that message asking for photos.
If photos arrive, go back to step 1. If there are none, invent it and say it will not look like theirs.

Then write the spec at the top of `scene.js` as a comment. It stops the scene drifting.

```
SUBJECT   what it is, in one line
ICONS     6 to 10 things someone would name if asked to draw it, most important first
HERO      the one thing the eye lands on
PALETTE   6 to 9 hexes: ground, lead family, accent (hero only), sky mood
MOOD      dawn | morning | noon | golden | dusk | night | fog
SCALE     toy (default) | true
SHOTS     one wide, then 2 to 4 close, each with a subject and a focus point (a Reel opens on the hero instead)
LIFE      3 or more loops, and who has a face
CAST      every living thing the brief names, with a count: "people 40+, dogs 10+". The check prints the real count
STORY     for a film, one line per cut, 3 to 6 cuts: shot, what we see, seconds, sound
FORMAT    1080p | reel | square | feed | 4k | interactive
```

Then show the plan in plain words, no hexes or code: a short list of what you picked (subject, star, colours,
mood, format) and, for a film, the STORY lines as a table. Build when they agree. Hands-off: skip the plan and build;
list your picks in the final report instead.

### 3. Start a project

```
node <this skill>/scripts/new.mjs my-scene --from market-street   # or city-block, room, landscape; omit for a tiny island
node <this skill>/scripts/palette.mjs photo1.jpg photo2.jpg        # if there are reference photos: clay hexes with roles
```

A small moment between two characters (a birthday, a new pet, a friend cheering someone up)? Start from a finished film and change it, which is
quicker and better than an empty stage:

```
node <this skill>/scripts/new.mjs my-scene --story birthday        # or new-pet, cheer-up: 17 to 18 s, planned, lit, voiced and checked in both shapes
```

Who is in it, what they say and the colours are in one block at the top of its `scene.js`. Swap in somebody from the shelf, then make it this brief's own:
another room, another present, another ending. Run `direct` and `hands` again after changing sizes or places.

This copies the kit, a page and a worked `scene.js` to edit. Leave `lib/` and `index.html` alone.

Read `references/props.md` before sculpting anything: about 40 ready clay props (trees, houses, shops, stalls, lamps,
people, cats, dogs, cars, food) at one line each. Sculpt by hand only the hero and what no prop covers.

### 4. Build the hero first, then look

First open the one or two pictures in `references/gallery.md` closest to the brief: finished scenes with what was
asked and why they work. Aim for their density, colour count and hero size, not their subject.

Build the hero object and ground, set one shot, and photograph it before adding anything else:

```
node <this skill>/scripts/capture.mjs my-scene still --size 960x540
```

Open the JPEG and look at it. Fix the hero's silhouette now; it is much slower later. If the film will be tall, add
`--size reel` from this first look on: a frame that works wide can be mostly floor when tall. `references/sculpting.md` has
the lump recipes and the full kit list.

**Then open it live, once.** Start the page in the background and leave it running:

```
node <this skill>/scripts/serve.mjs my-scene        # prints http://localhost:5180
```

If you can show a browser to the user (a preview or browser tool), open that address there; if not, give them the
link. Tell them in one line that it is the real scene: they can switch cameras, walk inside it, pick a wide or phone
frame, change the time of day, and refresh to see your latest work. Use your app's own way of running a server if it has one. Hands-off: skip this.

### 5. Fill the world, add life, set the shots

Big shapes, then crowds, then details near the camera only. `references/motion-and-film.md` covers movement, cameras
and films.

- **Hero first, even from a starter.** Photograph the hero alone before filling the world.
- **Cameras: never guess coordinates.** `import { coverage, frame } from './lib/clay-cameras.js'` and call
  `coverage(stage, { hero, seconds: 14 })` at the end of `scene()` for six framed shots and a 14-second film. Adjust with
  `frame(stage, obj, { fill, from, height })` and the named angles and moves.
- **The table.** Unless the world should feel endless, end `scene()` with `tabletop(stage, { clutter: 0.6 })` from
  `lib/clay-table.js`: the set gets an edge, a real desk, a soft room and the shots `bts` and `desk-level`.
  A film that opens or ends on `bts` is what makes people believe it was made by hand. See `references/tabletop.md`.
- **People who do things.** `person({ hat: 'bobble', scarf })` (knitted), then `throwAt`, `duck`, `lift`, `hold` and
  `toss()`: see Acting in `references/props.md`. Snow, a snowman and gifts are props too.
- **Hands and eyes.** Hands find the real surface and close on it: give them the thing, never a point near it. `kid.take(t, mug, { at, until })` picks a thing up and puts it down, `reach` touches, `watch` looks, `walkTo` arrives.
  Use them instead of arm angles, and have bystanders `watch` whoever acts: see "Reach, take, look, arrive" in `references/props.md`.
- **Two people, one thing.** `pass` (hand it over), `hug`, `highFive`, `holdHands`, `carry` in `lib/clay-duet.js`; `place` and `arrive` stand people where they can
  reach each other. See "Two people, one thing" in `references/props.md`.
- **Characters worth keeping.** `node <this skill>/scripts/cast.mjs list` shows who the user has saved: use them when the brief names them. Build a new lead in its own
  `cast/<name>.js`, and offer to save it when they like it. If the user wants to design one themselves, start `cast.mjs make` in the background and give
  them its link: face, clothes, walk and voice on a page, then Save. Give each lead a `gait` and two `habits`.
- **Marks.** Footprints as each foot lands, bites out of a bun, a dent in a cushion: `lib/clay-marks.js`.
- **Pose to pose.** Anyone who acts holds a pose, then gets to the next in a few frames. Write the poses as a list
  with `beats()` from `lib/clay-acting.js` and apply them with `person.strike()`; never ease a character from one
  value to another with `smooth()` or `wave()`, which looks computer-made. See Acting in `references/props.md`.
- **Faces.** Mouths, brows and lids are swapped like a puppet's: `p.face.act({ feel: 'worried' })`, and
  `react(kid, t, 5, 'awe')` moves the whole body with it. Fifteen feelings; people near a speaker listen by themselves.
  `mouth: talk(t - 2, 'So this is Paris!')` moves the mouth to the words. See Faces in `references/props.md`.
- **Voices.** `stage.say(kid, 2.5, '*giggle* Is that for me?', { feel: 'delighted' })` speaks in babble, with the mouth and the nods. At most one short
  line a cut. See Speaking aloud in `references/props.md`; voices and noises are in `references/sound.md`. Never ask the user for recordings.
- **Loose ends.** Braids, scarf ends, bobbles and dog ears swing by themselves. Give a lead one, and moments where they stop short.
- **Other materials.** Real puppet sets are not all clay. Felt, wool, wire, paper, card and cloth are in
  `lib/clay-craft.js`: a felt hat or a paper flag beside the clay makes both look more real. Two or three pieces a scene.
- **Not everyone bald, not everyone alike.** Choose `style` (hair) and `skin` for each person separately. Never cycle two
  lists of the same length together: the same skin always gets the same hair. `none` is a choice, not a default.
- **Name what a user may want to change:** `cafe.name = 'café'`. The kit's props name themselves; what you sculpt does not,
  and the page's Edit button then calls it "Piece 34".
- **Physics.** Things that fall, bounce, roll or splat: `physics()` in `lib/clay-physics.js` works the motion out once
  and plays it back, so it still films exactly. See Physics in `references/motion-and-film.md`.
- **Nothing flush.** Two surfaces at the same depth flicker. Sink a part a third of a thumb into its neighbour or
  stand it clearly proud: a scarf is a fat roll round the neck, never a band the size of the body.
- **Close means real.** Anyone in the near half of a shot is a `person()` or animal prop, with arms and a face, doing
  something. Armless stand-ins (`figure`, your own seated lumps) only where they are smaller than a thumb on screen.
- **Buildings in crowds get real colours.** Four or more: sand, slate, terracotta, ochre, steel, not pastels, which read
  as white in warm light. Vary their widths as well as heights, and colour each roof from its own wall.
- **Flying rigs (optional).** `stage.rigs()` leaves in the sticks that hold up whatever flies, as if nobody painted them
  out. Off by default; offer it when something flies. See "Flying rigs" in `references/motion-and-film.md`.
- **Sound (optional).** `stage.sound.ambience('rain')`, `stage.sound.music('sleepy')`, `stage.sound.cue(11.9, 'drip')`.
  It loops with the film and goes into the MP4. Names are in `references/sound.md`.

`assets/examples/san-francisco.js` (a real city), `night-market.js` (a night scene with a character who acts) and
`christmas-square.js` (snow, people who throw, carry and build, physics, clips cut for vertical and wide) are
20 to 30 KB each, and `snow-day.js` and `the-tree.js` (two people acting together, planned and checked films, the second with voices) are 9 to 16 KB: search them for a technique, do not read them whole, do not copy them.

### 6. Judge it

```
node <this skill>/scripts/capture.mjs my-scene check --json           # after each edit: numbers and page errors, no pictures
node <this skill>/scripts/capture.mjs my-scene sheet                  # to judge: ONE labelled image of every shot + 4 film moments
node <this skill>/scripts/capture.mjs my-scene sheet --size reel      # if it will be filmed tall
node <this skill>/scripts/capture.mjs my-scene motion=1,5.7 --shot fight   # to judge movement: every clay frame of 1 second from 5.7 s, side by side
node <this skill>/scripts/capture.mjs my-scene compare=refs/a.jpg@wide     # with photos: each photo beside its shot (references/photos.md)
node <this skill>/scripts/capture.mjs my-scene turnaround                  # each piece you sculpted, from four sides and beside the kit's person and dog
node <this skill>/scripts/capture.mjs my-scene hands                       # anyone holding or touching anything: a close-up of every hold. Always look at it before a final render
node <this skill>/scripts/capture.mjs my-scene direct --size reel            # a film with people: every cut held to its plan, with a better camera where one is needed (below)
node <this skill>/scripts/capture.mjs my-scene review                      # a second opinion from someone who has not seen the scene (below)
```

`check`, `sheet` and `storyboard` also print two kinds of line. `cast` counts everyone with a face by kind (`14 dogs,
49 people`): hold it against CAST and every creature the brief names. `note` lines name what a stranger would spot:
a head cut by the top of the frame (fix it unless it is soft, far behind the subject), a big face sliced at the side, a set that is mostly near-white, a
washed-out frame, a big sharp face with its back to the lens. A soft shoulder well in front of the focus (an over-the-shoulder) is left out on purpose.

They also check what one look at the sheet misses:

- **Every clay frame of the film:** a cut's subject (what you passed to `frame()`, else the thing at the focus)
  hidden behind something nearer the lens, with what hides it and when: `cut 3 horns: "monk left" is up to 70%
  hidden from 11.2 to 11.6 s, by "dancer 4": it passes in front`. Something that walks through for a third of a
  second never shows on a sheet; this is where it turns up. A thing standing in front for the whole cut is only
  named past 55%: below that it is layering.
- **The set:** characters and placed models floating or sunk, two characters inside each other, rolls and rods too
  thin for clay, black, pure white or grey clay, and, if the spec has a PALETTE line, clay far from it.

Each note is a lead to look at, not a verdict: a crowd running off the side of a wide is fine. Fix every `hidden`,
`floating`, `sunk` and `inside each other` unless you meant it. Name things so the notes can: `kid.name = 'kid A'`.

**Anything you sculpted by hand** (a character, a vehicle, the hero), run `turnaround` once and look at it: each
piece alone from the front, side, back and other side, then beside the kit's own person and dog. Fix a hollow or
flat back, a face or arm on the wrong side, parts floating free, and a size, eye or finish that does not match the
kit. It is how a new character ends up as consistent as the ready-made ones.

Look at the sheet, not at a pile of stills, next to the closest picture in `references/gallery.md`. Ask, in this order:

- Can a stranger name the subject in two seconds?
- Does it look photographed and tabletop-small? If not, check the laws in order.
- Is anything floating, sunk, clipped by the frame, poking through something else, or hiding the hero?
- Is one area bare, or the same prop repeated in a visible grid?
- Would the first frame make someone stop? It is the thumbnail.
- With photos: does each photo's shot match its photo? Run `compare`, name the three biggest differences, fix the worst.
- Does the place read from its ground? A hill must fall away in the first shot; a street must run into the distance.
- Is every living thing the brief names there, more than once, near enough to see? Hold the `cast` line against it.
- For each piece of action, on its `motion` sheet: can you name the pose in every frame? Does the lead hold still
  between moves, and does each move take 2 to 5 frames? The job also prints one line per moving thing, such as
  `kid A  ..256751...  holds and moves` (`.` still, `-` settling, `1-9` how far it moved). A lead that reads
  `never still` or `long glide` needs holds. Name what you want to follow first: `kid.name = 'kid A'`.

**Direct it.** For a film where somebody does something, read `references/directing.md`, write one line a cut with `stage.plan([...])` (who acts, what, at which
second, who reacts), and run `direct` at the size it will be posted. It photographs each action before, on and after, and prints `OK`, or `FIX` with what is wrong: the actor
hidden, small or turned away, nothing happening at the moment planned, nobody reacting, a cut too soon, a jump, something left over on the second play. `TRY` is a camera
it has already tested. Fix every `FIX` without asking, up to three rounds, then look at the picture yourself.

**A second opinion, before the storyboard.** You are the worst judge of what you built: you know what it is meant to
be. `review` saves the opening frame, a sheet labelled only 1, 2, 3, and `review.md`, a prompt for a stranger. If you
can start a subagent, give it only that file's path and nothing about the brief; otherwise ask the user to look. If
its WHAT IT IS does not match your SUBJECT, or STAR is not your HERO, the scene does not read yet: fix that first,
then the worst line it scored under 4. Hands-off, you still run it if you can start a subagent.

The script also prints numbers. Day scenes usually sit at brightness 0.5 to 0.72, saturation 0.25 to 0.45, 4 or more
hue families, under 2% blown, under 3 million triangles. Night scenes sit at brightness 0.25 to 0.42. With the desk in frame, saturation
and hue families read lower: judge those on a close shot. The numbers catch accidents; they do not prove it looks good.
Do up to three rounds, worst problem first. `references/look.md` maps each symptom to its fix.

### 7. Show the storyboard, then deliver

```
node <this skill>/scripts/capture.mjs my-scene storyboard=3 --size reel   # ONE labelled picture: three frames per cut (start, middle, end), plus the cut list
```

For any video, send the user this picture (the image itself, not a path) before the slow render. Change what they
ask for (a cut's order, length or angle, the mood, the hero's pose) and send it again. Render `--final` when they
say go. Hands-off: render straight away.

- **Clips for an editor:** `capture.mjs my-scene cuts --size reel --final 32` writes one MP4 per cut. Add `--silent` when
  the user will put their own music on it: the built-in sound is synthesized and reads as a placeholder next to a real track.
- **A loop for a README or a message:** `capture.mjs my-scene gif=5,10 --size 1120x630 --width 560 --final 16` writes a
  looping GIF (5 seconds from second 10), for places where video does not play by itself. About 1 MB a second at 560 wide.
- **Video:** `node <this skill>/scripts/capture.mjs my-scene clip --size reel --final 32` (`--final` is the slow, photographic
  quality: real lens blur, soft lamp shadows, and light traced as it bounces between the clay. Use it for the deliverable only: it takes several times as long as the film runs.)
- **Always, the scene itself:** `node <this skill>/scripts/bundle.mjs my-scene my-scene.html` packs it into one file that
  opens in any browser (three.js still loads from the web). Hand it over with whatever else was asked, film included,
  and say the live page from step 4 is still open. The page has cameras, Walk inside, Drag to look, frame shape (wide,
  phone, square), time of day, "Take it apart" switches with a Bounce light slider, Save video in the shape on screen,
  the Director (a timeline drawer where the user retimes, reorders and reframes the cuts) and Edit: click anything in the
  set to move, turn, resize, recolour, copy or delete it. Tell the user about both: they need no agent and no tokens.
  Press H to hide the controls.
  Their edits land in `my-scene/director.json` and every render uses them; read it before changing the film (see
  `references/motion-and-film.md`, "The Director" and "Edit mode").
- **To put it online:** copy the project folder, or that one file, to any static host.
- **3D model:** `node <this skill>/scripts/capture.mjs my-scene glb` writes a .glb for Blender or a game engine (shape,
  colours and cameras; the clay finish stays in the kit).

The page picks a quality level for the viewer's device (`?quality=low|medium|high|ultra` forces one); films and stills
are always full quality.

Then say what you built, where the page is, what you simplified, anything you could not check, and whether the film has sound.

## One rule for code

Every movement must be a pure function of `t`: no `Math.random()`, no adding to last frame's value. That is what lets
the capture script film any moment exactly. Use `rng(seed)` for randomness while building.

## Read when you need it

| File | When |
|---|---|
| `references/gallery.md` | Before sculpting and when judging: seven finished scenes, what was asked, why they work |
| `references/look.md` | The frame looks like plastic, flat, washed out or full-size; a mood of your own; knitted clothes, cotton snow |
| `references/photos.md` | There are reference photos, given or found: reading them, colours, a shot per photo, comparing |
| `references/props.md` | Always, before sculpting: the ready-made props and their options, faces and talking, felt, wool, paper and wire |
| `references/sculpting.md` | Building the hero or anything no prop covers: lump types, recipes, crowds, speed |
| `references/tabletop.md` | Putting the set on a real desk: bases, surfaces, backdrops, the `bts` shot |
| `references/sound.md` | Adding voices, ambience, cues or music |
| `references/places.md` | A real city, landmark or address, or anything "to scale" |
| `references/motion-and-film.md` | Characters, cameras, films, vertical video, physics |
| `references/directing.md` | Any film where someone does something: planning the cuts, `direct`, fixing what it finds |
| `references/games-and-pages.md` | A game, a scroll story, a web page, a product shot; the live page's walk mode and frame shapes |
