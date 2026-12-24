# Claymation

An agent skill that builds any scene in clay. Give your agent a sentence or some photos and it sculpts a small
stop-motion world on a desk: one you can look around, film, or turn into a game.

![Two clay kids finish a snowman in a snowy square](gallery/christmas-snowman.gif)

**[Walk around inside this scene](https://throughnateseyes.github.io/claymation/)** in your browser: switch cameras, pick "Walk inside", or change the time of day. Nothing to install.

![A clay island on a desk](gallery/tabletop.jpg)

| | | | |
|---|---|---|---|
| ![San Francisco](gallery/san-francisco.jpg) | ![Night market](gallery/night-market.jpg) | ![Ramen shop](gallery/ramen-shop.jpg) | ![Bookshop](gallery/bookshop.jpg) |
| A whole city, toy scale or true scale | A rainy night with one tired cat | Made by an agent that had only the sentence | Made by the smaller Sonnet model |

Every picture and film on this page is a real render from the skill, made by an agent. None is a mockup or concept art.

## Watch the films

Each was made by an agent from a sentence or a few pictures. All have sound except the Christmas square and the snow day, which are
silent so you can put your own music on it.

- The Tree, a kid and their nana bring home a Christmas tree that will not light up (24 s, with voices): [vertical](https://github.com/throughnateseyes/claymation/releases/download/v0.13.0/the-tree-vertical.mp4), [wide](https://github.com/throughnateseyes/claymation/releases/download/v0.13.0/the-tree-wide.mp4)
- Snow day, a kid brings their grandmother cocoa (18 s): [vertical](https://github.com/throughnateseyes/claymation/releases/download/v0.12.0/snow-day-vertical.mp4), [wide](https://github.com/throughnateseyes/claymation/releases/download/v0.12.0/snow-day-wide.mp4)
- Christmas square, from three reference pictures (17 s): [vertical](https://github.com/throughnateseyes/claymation/releases/download/v0.4.0/christmas-square-vertical.mp4), [wide](https://github.com/throughnateseyes/claymation/releases/download/v0.4.0/christmas-square-wide.mp4)
- [Night market](https://github.com/throughnateseyes/claymation/releases/download/v0.3.1/night-market.mp4) (16 s, vertical)
- [Ramen shop](https://github.com/throughnateseyes/claymation/releases/download/v0.3.1/ramen-shop.mp4) (17 s, vertical)
- [Lighthouse, from photos](https://github.com/throughnateseyes/claymation/releases/download/v0.3.1/lighthouse.mp4) (12 s, vertical)
- [Bookshop](https://github.com/throughnateseyes/claymation/releases/download/v0.3.1/bookshop.mp4) (10 s, vertical)
- [San Francisco](https://github.com/throughnateseyes/claymation/releases/download/v0.3.1/san-francisco.mp4) (24 s, wide)
- [Starter island](https://github.com/throughnateseyes/claymation/releases/download/v0.3.1/starter-island.mp4) (wide)

All of them, and the Christmas clips cut by cut, are on the [releases page](https://github.com/throughnateseyes/claymation/releases).

## Install

One line, from your project folder:

```
npx skills add throughnateseyes/claymation
```

It asks which agent you use and whether to install for this project or for all of them. To skip the questions:
`npx skills add throughnateseyes/claymation -a claude-code -y`

Or hand your agent the link and let it do the install:

> Install the skill from https://github.com/throughnateseyes/claymation, then make me a clay scene of a duck pond.

Or by hand: copy the `skills/claymation` folder into `~/.claude/skills/` (every project) or `.claude/skills/` (one
project). Other agents that read skill folders work the same way.

## What you need

- **An agent that can run commands on your computer**, such as Claude Code. All testing so far was in Claude Code.
- **Node 22 or newer**, and **Chrome, Edge or Chromium**. Most computers with a coding agent already have both. If the
  scripts cannot find the browser, set `CHROME` to its path.
- **An internet connection** the first time a scene opens: it loads three.js from a CDN.

There is nothing else to install: no `npm install`, no Python, no ffmpeg, no render farm, no paid API. Scenes are
drawn by your own graphics card, in a browser.

In the claude.ai chat apps you can upload the skill as a ZIP, but that is untested, and the filming scripts need
Chrome on a real computer.

## Use it

Ask in plain words. The skill loads itself when you mention clay, claymation or stop-motion.

1. **You say** "make a clay scene of our street in the rain, as a 10-second Reel", with photos if you have them.
2. **It asks** up to three quick questions and shows you a storyboard in words. Say "just make it" to skip this.
3. **It builds**, checks its own work in pictures, and shows you a storyboard picture of every cut.
4. **You get** a folder with the scene, a page to look around, and the film as an MP4.

After that, the page is yours and costs nothing to use: drag to look around, change the time of day, take the
clay look apart, press **Edit** and click anything to move, resize, recolour or delete it, and press **Save video** or
**Save 3D model** as often as you like. Your changes are saved with the scene.

## How much of your plan it uses

Be ready for this: **a scene is a big job for an agent.** It writes a few hundred lines of sculpture and looks at
its own pictures several times.

| Test scene | Model | Tokens | Time |
|---|---|---|---|
| Ramen shop, from one sentence | Opus class | about 140,000 | 6 minutes |
| Lighthouse, from three photos | Opus class | about 195,000 | 12 minutes |
| Bookshop with a sleeping cat, from one sentence | Sonnet | about 130,000 | 5 minutes |

Anthropic does not publish how tokens turn into plan usage, so we cannot give you a percentage. On a $20 Pro plan,
expect one scene to take a real share of a 5-hour session. Run `/usage` before and after your first scene to see
your own number.

To spend less:

- **Start small.** "A clay scene of X" (a page to look around) costs less than a film with a story.
- **Say "just make it".** It skips the questions and the approval stops.
- **Ask for changes, not rebuilds.** "Make it night" or "swap the cat for a dog" is a small edit.
- **Use the page.** Looking around, changing the light and saving videos from the page use no tokens at all.
- **Use a smaller model.** Sonnet built the bookshop above without help, and smaller models use up a plan more slowly.
- **Use a starter.** "Start from the market-street starter" gives the agent a finished scene to edit.

## Try saying

- "Make a clay scene of San Francisco."
- "Here are five photos of our café. Build it in clay and give me a 10-second Reel."
- "A clay night market in the rain, with one very tired cat."
- "Turn this story into a 20-second claymation with three shots."
- "A one-screen clay fishing game for my phone."
- "Same scene, but pull back at the end to show the desk it was made on, and add rain sounds."

## Things that act, and things that fall

People can wear knitted hats and scarves, walk in, look at things, pick them up, throw, duck, lift and hold. Two of them can hand something
over, hug, high five, hold hands or carry a box together, and they leave footprints in the snow. Snow falls and settles on roofs. A small physics
step works out throws, bounces and splats once, so they film the same every time. Before the final render you get a
storyboard with three frames per cut, so you can see the action, not only the framing. As soon as the hero is built the
agent opens the scene as a live page: switch cameras, drag to look around, walk inside the set at puppet height, pick a
wide, phone or square frame, change the time of day. At the end you also get it as one HTML file that opens in any browser:

![storyboard](gallery/storyboard-action.jpg)

Characters act pose to pose, the way a clay animator works: hold, wind up, snap to the next pose, overshoot, settle.
The agent cannot watch a video, so it checks movement on a motion sheet: every frame of a second side by side, plus a
line for each moving thing showing which frames it held and how far it moved.

![motion sheet](gallery/motion-sheet.jpg)

For a film with a story, the agent first writes down who does what in each cut and who reacts. Then it checks the footage against that plan, before, on
and after each action, and fixes what does not read: a face turned away, a mug hidden behind an arm, a hug that is cut too soon.

![A child brings their grandmother cocoa through the snow, shot by shot](gallery/director.jpg)

## Voices

Clay people talk in babble. Write what they mean ("Is that for me?") and they say it in a made-up language, with the mouth, the nods and the feeling
to match, plus giggles, gasps and yawns. Dogs bark their lines. It is all made on your computer: no recordings, no uploads, no paid service. You also get a
subtitle file next to the film.

## Characters you keep

Like someone in a scene? Say "save them". Their face, clothes, colours, walk, voice and habits go on a shelf on your computer (`~/.claymation/cast`), and "put Pip in a bakery" works in
any later project.

Or make one yourself. Ask for the character maker and a page opens with a clay person on a turntable: pick the hair, clothes, glasses, walk and voice, try the
feelings, press Save, and they are ready for any film.

## Start from a story

Three short films come ready to change: a birthday, a new puppy in a box, and a friend who cheers someone up. "Make the birthday one, but it is Wren and their
grandad, and the cake is green" is a small job for your agent, not a whole film.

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
| A scene | A page you drag around, with cameras, time of day, "Take it apart" switches, a Director to retime and reframe the film, and Edit to move, recolour or delete anything in the set |
| A film | An MP4 at 16:9, vertical Reel, square or 4K, with synthesised sound, cut from several camera angles |
| Stills | Photographic stills with real lens blur |
| Something to share | One HTML file with the whole scene inside |
| A model | A .glb for Blender or a game engine |
| A game or web page | The same clay, driven by your own code |

![A storyboard: the film cut by cut](gallery/storyboard.jpg)

## What is inside

| Path | What it is |
|---|---|
| `SKILL.md` | The laws of the look, the spec to fill in, and the workflow. Always read |
| `references/` | A gallery of finished scenes, props, photos, look, sculpting, tabletop, sound, real places, motion and film, directing, games and pages. Read when needed |
| `assets/lib/claykit.js` | The clay: material, sculpting, lighting, lens, 12 fps clock, quality levels, video export |
| `assets/lib/clay-props.js` | About 40 ready-made props: trees, houses, stalls, people, animals, vehicles, food |
| `assets/lib/clay-table.js` | Puts the set on a real desk in a real room, with the maker's mess and a behind-the-scenes shot |
| `assets/lib/clay-cameras.js` | Auto-framing, named angles, camera moves, and a whole film in one call |
| `assets/lib/clay-sound.js` | Synthesised ambience, clay sound effects and music, mixed into the video |
| `assets/lib/clay-final.js` | Slow, photographic export: real lens blur and soft lamp shadows |
| `assets/lib/clay-bounce.js` | Bounce light, ray traced on the GPU under the clay shader: always in final renders, live on desktop GPUs |
| `assets/lib/clay-export.js` | Saves the scene as a .glb 3D model |
| `assets/lib/clay-panel.js` | The on-page controls, including "Take it apart" and the Bounce light slider |
| `assets/lib/clay-director.js` | The Director: a timeline drawer to retime, reorder and reframe the film's cuts, saved as director.json |
| `assets/lib/clay-edit.js` | Edit mode: click a thing in the set to move, turn, resize, recolour, copy or delete it |
| `assets/lib/clay-craft.js` | The other materials of a puppet set: felt, wool, wire, paper, card, cloth |
| `assets/lib/clay-rigs.js` | Flying rigs: the sticks and threads that hold things up, left in if you ask |
| `assets/lib/clay-batch.js` | Draws many models in one go, so scenes run on weaker machines |
| `assets/lib/clay-acting.js` | Pose-to-pose acting: hold, wind up, snap, overshoot, settle, whole-body reactions, listening, and mouths that follow the words |
| `assets/lib/clay-body.js` | The armature inside people and animals: elbows that bend to reach, feet that stay planted, eyes that follow |
| `assets/lib/clay-grip.js` | Hands with fingers that find the real surface of a thing and close on it |
| `assets/lib/clay-duet.js` | Two people doing one thing: hand over, hug, high five, hold hands, carry |
| `assets/lib/clay-marks.js` | Footprints, bites and dents |
| `assets/lib/clay-voice.js` | Babble: a made-up language with real feelings in it, giggles and barks included, made from the line itself |
| `assets/lib/clay-swing.js` | Braids, scarf ends, bobbles and dog ears that come along a moment late |
| `assets/lib/clay-cast.js` | A character in one file, the same in every scene |
| `assets/lib/clay-physics.js` | Throws, bounces, rolls and splats, worked out once so every take films the same |
| `assets/lib/clay-gif.js` | Looping GIFs for a README or a message |
| `assets/template/`, `assets/starters/` | A starter page, a small worked scene, and four scenes to start from |
| `assets/stories/` | Three finished short films with the people, lines and colours at the top to change |
| `assets/maker/` | The character maker page |
| `assets/examples/` | San Francisco (toy scale and true scale), a rainy night market with a sleepy cat, the Christmas square, a snow day with a kid and their grandmother, and a Christmas tree that needs the dog to turn it on |
| `assets/gallery/` | Finished scenes with the prompt that made each one: the quality bar the agent aims for |
| `scripts/` | `new` starts a project, `capture` photographs, films, makes GIFs and checks movement, direction and every hand that holds something, `cast` makes and keeps characters, `palette` reads colours from photos, `bench` measures speed, `serve` previews, `bundle` makes one file |


## The demo

`demo/san-francisco.html` is one file you can open in any browser. `node demo/build.mjs` rebuilds it from the skill's
own files, and copies the kit into `demo/` so `node skills/claymation/scripts/serve.mjs demo` serves it live too.
`docs/index.html` is the Christmas example packed with `bundle.mjs`, with a title and a link back here added; it is
what the live link above serves.

![Every prop in the kit](gallery/props.jpg)

## Changes

See [CHANGELOG.md](CHANGELOG.md).

## Credit

The packaging idea (laws, a spec, references read on demand, a fixed harness with one replaceable scene file) follows
the [papercraft](https://github.com/xikhar/papercraft) skill. The code, the writing and the look are new.

Scenes load [three.js](https://threejs.org) and [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) from a CDN, and final
renders load [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) to trace bounce light. All are MIT licensed.

## Licence

MIT. See [LICENSE](LICENSE).
