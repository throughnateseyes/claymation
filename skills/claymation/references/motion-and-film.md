# Motion and film

## Movement is a function of time

`stage.add(object, (t, object) => ...)` runs once per clay frame; `stage.tick((t) => ...)` does the same without an object. Work out every position from `t` alone. Never add to the last
value, and never call `Math.random()` there. The film renders frames out of order and more than once.

| Helper | Use |
|---|---|
| `wave(t, seconds, size, phase)` | rocking, bobbing, breathing |
| `hop(t, seconds, height, phase)` | `{ y, squash }`: a jump with crouch, arc and landing |
| `squash(obj, k)` | flatten (+) or stretch (-), keeping the volume |
| `popIn(obj, t, at)` | appears at time `at` with a springy overshoot |
| `track(points, closed).at(u, obj)` | drive along a path, facing forwards. `u` goes 0 to 1 |
| `smooth(a, b, t)` | 0 before `a`, 1 after `b`, eased between: use it to time story beats |
| `bump(a, b, c, d, t)` | fades in from a to b and out from c to d |
| `toss(obj, from, to, t, at, seconds, height)` | throws obj along an arc at time `at`; hidden before and after. People have `throwAt`, `reach`, `take`, `watch`, `walkTo`, `duck`, `lift`, `hold`: see `props.md` |

## Making it feel like stop-motion

- **Pose, hold, snap.** Hold 6 to 10 frames, move in 2 to 4, overshoot, settle. `beats()` in `lib/clay-acting.js` does
  this from a list of poses: see Acting in `references/props.md`. `smooth()` and `wave()` are for things that really
  glide or sway (a boat, a lantern, a camera), not for anyone who acts.
- **Anticipate.** Crouch before jumping, lean back before running.
- **Squash and stretch** on every landing.
- **Stagger.** Give every copy a different `phase`.
- **Replacement, not morphing.** Swap between two or three sculpts for mouths and flames (`visible = Math.floor(t * 6) % 2 === 0`).
- **Let the set show.** A star on a string or a cotton-wool cloud is charming. Do not hide that it is handmade.

## Flying rigs: leave the sticks in

In real stop-motion a thing in the air is held up by something, and it is painted out later. Leaving it in is the
quickest way to say "a hand made this". One line, anywhere in `scene()`:

```js
stage.rigs();                                           // a stick under everything that flies
stage.rigs({ kind: 'arm', for: [gull], shots: ['bts'] });
```

It finds the fliers itself: it runs the film once without drawing and keeps what moves and leaves the ground. A thrown
ball or a jumping dog has a stick for just the frames it is in the air. Crowds, and clouds with their own `string`, are left alone.

| Option | What it does |
|---|---|
| `kind` | `stick` a wooden skewer from below, stuck down with tack (default). `arm` a jointed steel arm from beside the set. `line` two threads from above |
| `for` | only these: objects, or `{ ob, kind, n }` to give one its own kind or two sticks. Also for things that hang still, which are not found by themselves |
| `skip` / `max` | objects to leave alone / at most this many (8) |
| `shots` | only on these shots: `['bts']` keeps the story clean and gives the trick away at the end |
| `color` | of the stick |

Also `settings.rigs`, the "Flying rigs" switch under "Take it apart" (saved with the Director's edits), and
`--set rigs=1` on any capture job, so one scene can be filmed clean and with its rigs. Off by default. A stick that
crosses a face in a close-up: `skip` that flier or leave the shot out.

## Judging movement

A still cannot show whether movement is good, and you cannot watch the video. The `motion` job is how you look:

```
node capture.mjs my-scene motion=1,5.7 --shot fight     # every clay frame of 1 second starting at 5.7 s, in one picture (up to 3 s)
```

It also prints one line per moving thing, one mark per frame: `.` still, `-` settling (a hat bobble, breathing),
`1-9` how far it moved that frame, where 9 is a quarter of its own size or more. Movement is measured on the models,
so a moving camera does not hide it. Scattered crowds (falling snow, crumbs) are left out.

```
kid B       79922--.-39  holds and moves, one big step at frame 3
kid A       ..256751...  holds and moves
snowball A  99999999999  never still
```

- **A lead who acts** should read `holds and moves`: runs of digits 2 to 5 frames long with still frames between.
  `never still` or `long glide` means it drifts like computer animation: give it beats and holds.
- **Things that travel** (a thrown ball, a car, a walker) are rightly `never still`.
- **One big step** is a quarter of its size or more in one frame: right for a throw or a hit, wrong if nothing caused it.
- In the picture, you should be able to name the pose in every frame, and two neighbours should never look the same
  unless the character is holding.

Give what you want to follow a name while building (`kid.name = 'kid A'`); the rest are listed by where they stand.

## Physics: fall, bounce, roll, splat

`lib/clay-physics.js` simulates balls once while the scene builds and plays the result back, so every frame is still a
pure function of `t`. Use it for what is hard to time by hand: a ball that lands and rolls, things knocked over,
crumbs that fly off a hit and stay where they fall. A throw that must arrive on a beat is still `toss()`.

```js
import { physics, lob, burst } from './lib/clay-physics.js';
const flight = physics([{ obj: ball, r: 0.13, at: hand, v: lob(hand, target, 0.9), from: 0.7 }], { seconds: 5, bounce: 0.3, grip: 0.9 });
const landed = flight.hits[0];                                   // { t, at, speed }: when and where it first hit
const crumbs = physics(burst(9, landed.at, { from: landed.t, speed: 0.9, up: 1.9 }), { seconds: 5 });   // burst bodies stick where they land
const bits = stage.add(scatter([{ ball: 0.05, color: '#f4f7ff', detail: 0.5 }], Array.from({ length: 9 }, () => ({ at: [0, 0.05, 0], scale: 1e-4 }))));
stage.tick((t) => { const u = t % 5; flight.play(u); bits.place((it, i) => crumbs.at(i, u)); });
stage.sound.cue(landed.t, 'tap');
```

- **Bodies:** `{ obj, r, at, v, from, bounce, stick, show }`. `from` is when it is let go; it is hidden before unless
  `show: true`. `stick: true` stays where it first lands (snow, mud, jam). Everything is a ball of radius `r`.
- **Options:** `seconds`, `floor` (a height or `(x, z) => height`), `bounce` 0 to 1, `grip` 0 to 1 (how soon rolling
  stops; snow 0.9, a table 0.4), `gravity`, `blocks: [{ at, r }, { min, max }]` for balls and boxes in the way.
- `lob(from, to, seconds)` is the throw that gets there in that time. `burst(n, at, { speed, up, push })` is a splat.
- Loop it by playing `t % seconds`. Keep it under about 60 bodies: every pair is checked.
- Balls do not pile on each other unless something holds them in; for a heap, place it by hand.

## Cameras

Do not guess coordinates. `lib/clay-cameras.js` returns finished shot specs, fitted for 16:9 and 9:16 with focus on the subject.
Call it at the end of `scene()`. A subject is an object, a list of them, `{ min, max }`, `{ at, size }` or a point.

```js
import { coverage, frame, lowHero, orbit, rack } from './lib/clay-cameras.js';
coverage(stage, { hero: cat });                                  // wide, medium, close, detail, top, orbit + a 20 s film
coverage(stage, { hero: cat, seconds: 10 });                     // the same cuts, shortened to a 10 s film
stage.shot('close', frame(stage, cat, { fill: 0.7, from: 'front-right', height: 'eye' }));   // before coverage: it keeps yours
stage.shot('hero', { ...lowHero(stage, cat), move: orbit(12), seconds: 5 });
```

| Call | Gives |
|---|---|
| `frame(stage, s, { fill, from, height, turn, aim, lens, focus })` | fill 0.6 of the frame. from: front, front-left, left, back-left, back (and -right) or degrees. height: ground, low, eye, chest, high, bird, top or degrees. Steps round things in the way |
| `aim: [right, up]` in `frame` or its `tall` | moves the subject on screen, in half-frames: `[0, -0.3]` sits it lower, so less desk shows below it; `[0.3, 0]` moves it right |
| `frame(stage, s, { from, turn: THREE.MathUtils.radToDeg(s.rotation.y) })` | `from` is measured round the world (0 = from +z), not round the subject: a subject you turned shows its side. Add its own turn to see its front |
| `establishing(stage, set?)` / `tiltShift(stage, set?)` | the whole set from high and in front / from 46 degrees, shallow focus, toy-town |
| `threeQuarter` / `eyeLevel` / `lowHero` / `topDown` / `macro` `(stage, s, opts?)` | medium from front-left / puppet's eye height / from the floor looking up / map (needs open sky) / fills the frame, longer lens |
| `overShoulder(stage, who, target, { side })` | past who's shoulder (soft) to target (sharp) |
| `coverage(stage, { hero, set?, other?, detail?, prefix?, film?, seconds? })` | the shots above, cut in order (other adds 'over'; detail picks the macro part; seconds sets the film's length) |

Moves go in `move` (one or a list); all are small by default, centred on the framed shot, and eased.

| Move | Does |
|---|---|
| `pushIn(0.1)` / `pullBack(0.3)` | creep in a share of the distance / start close and reveal |
| `orbit(16, { rise })` / `crane(0.2)` / `dolly(0.12)` | swing degrees round the subject (rise: an arc) / rise and tilt down / slide sideways |
| `follow(obj, { amount, pan })` | travel with a moving object; pan: true only turns |
| `rack(a, b, { at: [0.35, 0.65] })` | focus slides a to b while the camera holds |
| `wobble(1, { every: 0.8 })` | someone keeps nudging the tripod |

Every move takes `{ ease: 'soft' | 'linear' | 'in' | 'out' | 'snap' }`. Shots also take `lens` (degrees), `blur` (x the stage's), `roll` (degrees),
and the old `pos`, `tgt`, `focus`, `to` (a straight slow move), `tall` still work.

- **Tall frames.** `frame()` fits 16:9 and 9:16 separately. In 9:16 a group that is wider than it is tall lets itself fill
  the width, and the camera tips down until the bottom of the frame lands on the set, not past its edge. When that is
  still too small, give the tall version its own framing: `frame(stage, [a, b], { fill: 0.7, tall: { fill: 1.15, from: 'front-right', aim: [0, -0.25] } })`,
  or borrow another shot's: `{ ...frame(...), tall: overShoulder(stage, a, b).tall }`. Two people facing each other
  read best in 9:16 over one's shoulder; that `tall` brings its own `focus`, on the far face, so the near shoulder goes
  soft. Any `tall` can set `focus: [x, y, z]`. If the film will be tall, look at `sheet --size reel` as soon as the hero is built.
- Most shots hold still. A move is slow and small: under 15% of the distance, under 30 degrees.
- Cut on movement: into or out of a move, or as something in the frame moves. Wide 4 to 5 s, close 2 to 4, detail 2.
- Never two high angles or two moves in a row. End on a move and cut back to the wide, so the film loops.
- In a close-up leave a strip of the world behind the subject, soft, or it stops being a place.
- Anything that walks or drives can cross between the lens and the subject. `frame()` only avoids things that stand
  still, so check a `sheet` at several film moments and move the path, not the camera. Check tall frames too.

## Final quality

`--final [samples]` on `still`, `shots` or `clip` shoots each clay frame many times through a moving lens and lamp and
averages them: real lens blur, soft lamp shadows, clean edges. For the delivered stills and video, not while iterating.
16 samples is clean, 32 for video, 64 for close-up stills; a 4 s 1080p clip at 32 takes about three times as long.
It helps most on close-ups with depth and barely changes wide, flat-lit shots.

In code: `stage.record({ quality: 'final', samples: 32 })`, `await stage.still({ samples: 64 })`.

### Bounce light

Light bounces off the clay onto its neighbours, traced on the GPU once per clay frame: glowing lumps light what is
near them (lanterns warm the stall, a lit window spills onto the street), a red awning tints what is under it, and
undersides pick up the ground's colour. It shows most at night and under lamps; in flat daylight it is subtle.
Final renders always trace it, and it adds little time: only what moves is repacked each frame, the tracer works on
coarse stand-ins for each shape, and it times itself and traces fewer rays on a slow GPU instead of slowing down.
The live page traces a lighter version on desktop GPUs (quality high and ultra).

Strength: `settings.bounce` (default 1; 0 is off, 2 is double), the Bounce light slider in "Take it apart" (saved in
`director.json`), or `--bounce N` on one render, which wins over both. In code: `stage.setBounce(1.5)`.

## The Director

The page has a Director button: a drawer with the film as a strip of cuts and their pictures. The user can scrub,
drag a cut's right edge to retime it, drag a cut to reorder it, and for the chosen cut change its shot, length, lens
and camera move (as written, locked off, push in, pull back, orbit, crane, slide), Reframe it by dragging the camera,
split it at the playhead, add or delete cuts. Undo, redo, and "Back to the script".

Edits never change `scene.js`. They are saved as `director.json` in the project (by `serve.mjs`; a static host keeps
them in that browser) and applied over the film every time the page loads, so `check`, `storyboard`, `clip`, `cuts`
and `bundle.mjs` all use them. When a project has `director.json`, the user has directed the film by hand: read it
before changing the film in `scene.js`, and keep their cuts unless asked. Each cut is `{ shot, seconds, of }` (`of`:
which cut of the scene's own film it came from) plus whatever they changed: `pos`, `tgt`, `to`, `tall`, `lens`, `move`.
Deleting `director.json` goes back to the film in `scene.js`.

### Edit mode: the things in the set

The Edit button next to it does the same for the set (`lib/clay-edit.js`, loaded only when used). Click a thing to
choose it (Shift-click for several), then drag it along the ground, turn, resize, raise, recolour, hide, duplicate or
delete it. A click on a crowd takes one copy; a menu switches to all of it. With nothing chosen: change a colour
everywhere, the time of day, and how loud the music, ambience and sounds are. Undo, redo, "Put it back", and a Changes
list. Keys: arrows move (Shift: further), Page Up and Page Down raise and lower, `[` `]` turn, `-` `+` resize, Delete,
Ctrl+D duplicate, Ctrl+Z undo, Space play, Escape.

A thing the scene animates keeps its motion; the change is laid over each frame. Things a tick ties together (a kite
and its string, a cup in a hand) are separate things, so choose them together to move them together.

The changes are saved in `director.json` under `edits`, and every page load, capture, final film and bundle uses them:

```json
"edits": {
  "mood": "dusk", "colors": { "#7f9a55": "#e0522b" }, "sound": { "music": 0.5 },
  "things": [ { "on": { "name": "dog", "shape": "15pdbkq", "n": 51, "of": 1, "at": [-2.95, 0.05, 3.05], "box": [0.7, 1, 1] },
    "move": [1.09, 0, -0.04], "turn": 35, "size": 1.3, "colors": { "#f2e2c4": "#c86a5a" }, "hidden": true, "gone": true, "twin": 1 } ]
}
```

`on` says which thing: its name; without a name of its own, its shape, where it starts and its place in the build order.
`copy` and `copyAt` pick one of a crowd, `twin` marks a duplicate, `gone` a deleted thing. `colors` goes from the colour in
`scene.js` to the new one, shades included. Before changing `scene.js` for a user who has edits: read them, keep names as
they are, and add new things at the end. **Name everything a user may want to change** (`bike.name = 'bike'`): names are
what Edit mode shows, and a name nobody else has survives any other change to the script. An edit that no longer finds
its thing is left out, never put on something else, and is listed under Changes and as `note saved edits` by `capture.mjs`.

## Sizes

| Name | Pixels | For |
|---|---|---|
| `1080p` / `4k` | 1920x1080 / 3840x2160 | YouTube, presentations |
| `reel` | 1080x1920 | Reels, TikTok, Shorts, Stories |
| `feed` / `square` | 1080x1350 / 1080x1080 | Instagram posts |
| `scope` | 2048x858 | cinematic |

On a vertical video keep the subject out of the top 12% and bottom 20%, where the app's buttons and captions sit.

A whole tabletop set in a tall frame is mostly desk and wall, and a low camera only adds more desk. For a Reel, open on
the hero (a close or medium shot), since the first frame is the thumbnail, and keep `bts` as the one shot that shows
the desk. A set that is taller than it is wide (a tower, a tree, a stack of shelves) is the exception.

## Filming

```
node capture.mjs my-scene clip --size reel            # the whole film
node capture.mjs my-scene clip=8 --size square        # 8 seconds
node capture.mjs my-scene clip=6 --shot close         # one camera
node capture.mjs my-scene cuts --size reel --final 32 # one MP4 per cut of the film, for an editor
node capture.mjs my-scene clip=5,10 --out snowman.mp4 # 5 seconds starting at second 10, to a named file
node capture.mjs my-scene cuts --size reel --silent     # no sound track: for clips that get their own music in an edit
node capture.mjs my-scene gif=5,10 --size 1120x630 --width 560 --final 16   # a looping GIF: 5 seconds from second 10
node capture.mjs my-scene motion=1.5,10 --shot snowman  # to judge movement: every frame of 1.5 seconds, plus what moved (see Judging movement)
node capture.mjs my-scene still=0,2.5 moods           # stills
```

The MP4 is 24 frames a second with each clay frame held for two. It has sound only if the scene calls `stage.sound` (see `references/sound.md`). Before adding music or voice in an
editor, keep the project at 24 fps: converting to 30 or 60, or turning on motion smoothing, ruins the effect.

## Directing

For a film with people in it, say what each cut is for with `stage.plan([...])` and let `capture.mjs my-scene direct` hold the footage to it:
is the action seen, does it land, does anyone react, does the film play the same twice. See `references/directing.md`.

`frame(stage, who, { when: 5.9 })` frames people where they stand at that second of the film. Without it they are framed where they start.

## A 20-second story that works

| Seconds | Beat |
|---|---|
| 0 to 2 | Something is already moving. No title card, no slow fade |
| 2 to 7 | Wide: where we are |
| 7 to 14 | Close: someone wants something, or something goes wrong |
| 14 to 18 | The funny or kind way it turns out |
| 18 to 20 | Back to the opening frame, so it loops |
