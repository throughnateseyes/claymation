# Motion and film

## Movement is a function of time

`stage.add(object, (t) => ...)` runs once per clay frame. Work out every position from `t` alone. Never add to the last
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

## Making it feel like stop-motion

- **Pose, hold, snap.** Hold 6 to 10 frames, move in 2 or 3, overshoot, settle.
- **Anticipate.** Crouch before jumping, lean back before running.
- **Squash and stretch** on every landing.
- **Stagger.** Give every copy a different `phase`.
- **Replacement, not morphing.** Swap between two or three sculpts for mouths and flames (`visible = Math.floor(t * 6) % 2 === 0`).
- **Let the set show.** A star on a string or a cotton-wool cloud is charming. Do not hide that it is handmade.

## Cameras

Do not guess coordinates. `lib/clay-cameras.js` returns finished shot specs, fitted for 16:9 and 9:16 with focus on the subject.
Call it at the end of `scene()`. A subject is an object, a list of them, `{ min, max }`, `{ at, size }` or a point.

```js
import { coverage, frame, lowHero, orbit, rack } from './lib/clay-cameras.js';
coverage(stage, { hero: cat });                                  // wide, medium, close, detail, top, orbit + a 20 s film
stage.shot('close', frame(stage, cat, { fill: 0.7, from: 'front-right', height: 'eye' }));   // before coverage: it keeps yours
stage.shot('hero', { ...lowHero(stage, cat), move: orbit(12), seconds: 5 });
```

| Call | Gives |
|---|---|
| `frame(stage, s, { fill, from, height, turn, aim, lens, focus })` | fill 0.6 of the frame. from: front, front-left, left, back-left, back (and -right) or degrees. height: ground, low, eye, chest, high, bird, top or degrees. Steps round things in the way |
| `establishing(stage, set?)` / `tiltShift(stage, set?)` | the whole set from high and in front / from 46 degrees, shallow focus, toy-town |
| `threeQuarter` / `eyeLevel` / `lowHero` / `topDown` / `macro` `(stage, s, opts?)` | medium from front-left / puppet's eye height / from the floor looking up / map (needs open sky) / fills the frame, longer lens |
| `overShoulder(stage, who, target, { side })` | past who's shoulder (soft) to target (sharp) |
| `coverage(stage, { hero, set?, other?, detail?, prefix?, film? })` | the shots above, cut in order (other adds 'over'; detail picks the macro part) |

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

## Sizes

| Name | Pixels | For |
|---|---|---|
| `1080p` / `4k` | 1920x1080 / 3840x2160 | YouTube, presentations |
| `reel` | 1080x1920 | Reels, TikTok, Shorts, Stories |
| `feed` / `square` | 1080x1350 / 1080x1080 | Instagram posts |
| `scope` | 2048x858 | cinematic |

On a vertical video keep the subject out of the top 12% and bottom 20%, where the app's buttons and captions sit.

## Filming

```
node capture.mjs my-scene clip --size reel            # the whole film
node capture.mjs my-scene clip=8 --size square        # 8 seconds
node capture.mjs my-scene clip=6 --shot close         # one camera
node capture.mjs my-scene still=0,2.5 moods           # stills
```

The MP4 is 24 frames a second with each clay frame held for two. It has sound only if the scene calls `stage.sound` (see `references/sound.md`). Before adding music or voice in an
editor, keep the project at 24 fps: converting to 30 or 60, or turning on motion smoothing, ruins the effect.

## A 20-second story that works

| Seconds | Beat |
|---|---|
| 0 to 2 | Something is already moving. No title card, no slow fade |
| 2 to 7 | Wide: where we are |
| 7 to 14 | Close: someone wants something, or something goes wrong |
| 14 to 18 | The funny or kind way it turns out |
| 18 to 20 | Back to the opening frame, so it loops |
