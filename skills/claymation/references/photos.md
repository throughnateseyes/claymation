# From photos

The photos are the brief. The aim: someone who knows the place says its name.

## Read them, before the spec

- For each photo, write one line: where the camera stands, which way it looks, what is left, right and behind.
- Join the photos into one map: what sits next to what, which side the water or the road is on. A wide or aerial
  photo gives the map. A close photo gives the hero's details.
- List what a regular would miss if it were gone. Include the small loud things: a rust streak, a red roof, a blue
  window frame. These go in ICONS.
- What no photo shows (a roof's top, the back of a building): keep it plain, and say you invented it.

## Colours

`palette.mjs` measures areas, not meaning. Start from its hexes, then check each one against the photos.

- Choose the accent yourself: the hero's loudest small colour. The script may pick a field or a sign.
- Its "ground" is an average. Split it by eye into the real surfaces (sand, rock, grass).
- Its mood and light direction are guesses. Trust the shadows you can see.
- Add the small recognisable colours it misses.

## One shot per photo

Give each key photo a shot that copies it: the same side, the same height, the same things in the same places in
the frame. Start from `frame(stage, hero, { from, height, fill })` and adjust. This is the one case where placing
`stage.shot` by hand is right. Make the closest match the first cut: it is the thumbnail.

- **Looking up at something tall against the sky:** `tabletop(stage, { backdrop: 'sky' })` stands a painted sky
  shell on the desk behind the set. The default room would put a wall there.
- **A distant view** (the hero small on the horizon) does not fit on a table. Get the arrangement right (what is left
  and right of what, what is in front) and say the distance is compressed.
- A shot with a move looks different at every second. The sheet shows second 2; `still=2 --shot name` matches it.

## Compare

Before delivering, put the sheet beside the photos, each shot against its photo. Name the three biggest differences
and fix the worst. In the final report list what matches, what you simplified and what you invented.
