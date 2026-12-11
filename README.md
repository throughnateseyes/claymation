# Claymation

An agent skill that builds any scene in clay. Give your agent a sentence or some photos and it sculpts a small
stop-motion world on a desk: one you can look around, film, or turn into a game.

![A clay island on a desk](gallery/tabletop.jpg)

| | | |
|---|---|---|
| ![San Francisco](gallery/san-francisco.jpg) | ![Night market](gallery/night-market.jpg) | ![Ramen shop](gallery/ramen-shop.jpg) |
| A whole city, toy scale or true scale | A rainy night with one tired cat | Made by an agent that had only the sentence |

## Install

```
npx skills add throughnateseyes/claymation
```

Or copy `skills/claymation` into your agent's skills folder (for Claude Code: `~/.claude/skills/`).

Scenes run in any browser with WebGL2. Filming from the command line needs Node 22+ and Chrome or Edge. There is
nothing to `npm install`, no render farm and no paid API: everything is drawn on your own machine.

## Try saying

- "Make a clay scene of San Francisco."
- "Here are five photos of our café. Build it in clay and give me a 10-second Reel."
- "A clay night market in the rain, with one very tired cat."
- "Turn this story into a 20-second claymation with three shots."
- "A one-screen clay fishing game for my phone."
- "Same scene, but pull back at the end to show the desk it was made on, and add rain sounds."

## From photos

Hand over photos of a real place and the agent rebuilds it by hand in clay: it reads the layout, the colours and the
camera angle from them. It is a likeness, not a copy.

| The photo | The clay |
|---|---|
| ![Pigeon Point Lighthouse, California](gallery/lighthouse-photo.jpg) | ![The same lighthouse in clay](gallery/lighthouse-clay.jpg) |

Built by an agent from three photos and no other information. Photo: NOAA, public domain, via Wikimedia Commons.

## What comes out

| You ask for | You get |
|---|---|
| A scene | A page you drag around, with cameras, time of day and "Take it apart" switches |
| A film | An MP4 at 16:9, vertical Reel, square or 4K, with synthesised sound, cut from several camera angles |
| Stills | Photographic stills with real lens blur |
| Something to share | One HTML file with the whole scene inside |
| A model | A .glb for Blender or a game engine |
| A game or web page | The same clay, driven by your own code |

## How a session goes

1. You describe the scene, or hand over photos.
2. The agent asks up to three quick questions (the star, the mood, where it will be posted), then shows you a
   storyboard in words.
3. It sculpts the hero first and photographs it, then fills the world from about 40 ready-made props.
4. It frames the cameras automatically, puts the set on a desk, and checks one contact sheet of every shot.
5. It shows you a storyboard picture of the film, cut by cut. You change what you like.
6. It renders the final film, the page or both, and says what it could not check.

In two tests, an agent took six to ten minutes per scene.

![A storyboard: the film cut by cut](gallery/storyboard.jpg)

## What is inside

| Path | What it is |
|---|---|
| `SKILL.md` | The laws of the look, the spec to fill in, and the workflow. Always read |
| `references/` | Props, photos, look, sculpting, tabletop, sound, real places, motion and film, games and pages. Read when needed |
| `assets/lib/claykit.js` | The clay: material, sculpting, lighting, lens, 12 fps clock, quality levels, video export |
| `assets/lib/clay-props.js` | About 40 ready-made props: trees, houses, stalls, people, animals, vehicles, food |
| `assets/lib/clay-table.js` | Puts the set on a real desk in a real room, with the maker's mess and a behind-the-scenes shot |
| `assets/lib/clay-cameras.js` | Auto-framing, named angles, camera moves, and a whole film in one call |
| `assets/lib/clay-sound.js` | Synthesised ambience, clay sound effects and music, mixed into the video |
| `assets/lib/clay-final.js` | Slow, photographic export: real lens blur and soft lamp shadows |
| `assets/lib/clay-export.js` | Saves the scene as a .glb 3D model |
| `assets/lib/clay-panel.js` | The on-page controls, including "Take it apart" |
| `assets/template/`, `assets/starters/` | A starter page, a small worked scene, and four scenes to start from |
| `assets/examples/` | San Francisco (toy scale and true scale) and a rainy night market with a sleepy cat |
| `scripts/` | `new` starts a project, `capture` photographs, films and exports, `palette` reads colours from photos, `bench` measures speed, `serve` previews, `bundle` makes one file |


## The demo

`node demo/build.mjs` rebuilds `demo/san-francisco.html`, a single file you can open in a browser.

![Every prop in the kit](gallery/props.jpg)

## Credit

The packaging idea (laws, a spec, references read on demand, a fixed harness with one replaceable scene file) follows
the [papercraft](https://github.com/xikhar/papercraft) skill. The code, the writing and the look are new.

Scenes load [three.js](https://threejs.org) and [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) from a CDN. Both
are MIT licensed.

## Licence

MIT. See [LICENSE](LICENSE).
