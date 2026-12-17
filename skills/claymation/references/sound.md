# Sound

Synthesised in the browser (oscillators, noise, filters): no files, no packages. Everything is laid out on film time,
loops with the film (`stage.duration`), and goes into the MP4 as an AAC track (Opus if AAC is missing).
The live page starts sound on the first click or key; the panel gets a Sound on/off button.

```js
stage.sound.ambience('rain', { level: 0.5, amount: 0.7 });   // a bed that loops with the film
stage.sound.music('sleepy', { bpm: 72, key: 'D' });         // a looping tune, written fresh from a seed
stage.sound.cue(11.9, 'drip');                              // a one-shot at 11.9 s, every time the film loops
stage.sound.shot('wide', 0.6);                              // optional: ambience and cues quieter on this shot
```

| Ambience | Options |
|---|---|
| `rain` `wind` `sea` `fire` | `amount` 0 light to 1 heavy |
| `birds` `gulls` `crickets` `city` `market` | `density` (1 is normal) |
| `room` | quiet room tone, under everything indoors |

All ambiences also take `level` (0.5), `from`, `to` and `fade` (1 s) to play only part of the film.

| Cue | Sounds like | Cue | Sounds like |
|---|---|---|---|
| `pop` | clay pulled off a finger | `whoosh` | something thrown past |
| `squish` | clay pressed | `drip` | one water drop |
| `plop` | dropped into water or a pot | `bell` | a small brass hand or shop bell |
| `boing` | a bounce, a spring | `purr` | a content creature |
| `tap` | a knock on wood | `mew` | a small creature calling |
| `footstep` | one soft clay foot | `chirp` | a small bird or critter |
| `tram` | a tram or cable car's gong: call it twice, 0.3 s apart | `buoy` | a bell buoy far out, two or three uneven knocks |

Cue options: `level` (1), `pitch` (1; 0.7 is bigger, 1.4 smaller), `pan` (-1 to 1), `every` (seconds: repeat).

| Music | Feel | Default |
|---|---|---|
| `cosy` | marimba, warm pad, plucked bass | 84 bpm, F major |
| `sleepy` | music box over a soft pad | 66 bpm, D lydian |
| `bright` | plucked strings, bouncing marimba | 112 bpm, G major |
| `curious` | staccato plucks, dorian | 96 bpm, A dorian |
| `night` | music box, deep pad, minor | 70 bpm, E minor |

Music options: `level` (0.5), `bpm`, `key` ('C' to 'B', with # or b), `scale` (major minor dorian lydian mixolydian),
`lead` (musicbox marimba pluck), `seed` (a different tune). `music(false)` stops it. The tempo is nudged a few
percent so a whole number of bars fills the film: that is what makes it loop without a seam.

- Mix: ambience 0.3 to 0.6, music 0.3 to 0.5, cues 1. A limiter keeps peaks under -1 dBFS.
- Put cues on story beats (a landing, a drip, a door): 2 to 6 per film is plenty.
- `stage.record({ sound: false })` films it silent. A scene that never calls `stage.sound` exports exactly as before.
