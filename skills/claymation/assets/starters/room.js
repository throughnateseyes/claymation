/*
SUBJECT   a cosy kitchen corner on a late afternoon: tea at the table, the cat asleep on the rug
ICONS     round table with a cloth, steaming mug, window with curtains, rug, floor lamp, pot plant, sleeping cat
HERO      the woman at the table sipping her tea
PALETTE   floor #c98b62 | walls #f3d9b8 #9ec7e8 | leaf #3fae7d | roof #d8503c | accent #f2a33c | cream #fbe3c0 | ink #3a2a4c | sky #7cc6e4
MOOD      golden, key light through the open side
SCALE     toy
SHOTS     wide (the room), tea (the hero, close), cat (low, on the rug)
LIFE      she sips every few seconds, steam rises, the cat breathes, the bird on the sill hops, the plant sways
FORMAT    1080p
Starter: edit freely. Props: references/props.md.
*/
import { tabletop } from './lib/clay-table.js';
import { model, wave, smooth } from './lib/claykit.js';
import { usePalette, tone, move, put, make, window, door, sign, table, chair, bowl, cup, bread, fruit, bush, lamp, steam, person, cat, bird } from './lib/clay-props.js';

const P = usePalette({ wall: '#f3d9b8', wood: '#c98b62' });
export const settings = { radius: 6, thumb: 0.32, lens: 26, mood: 'golden', sun: 110, duration: 10 };

export default function scene(stage) {
  // floor boards, two walls, a skirting board
  stage.add(model([...Array.from({ length: 9 }, (_, i) => ({ box: [8, 0.2, 0.7], at: [0, -0.2, -2.85 + i * 0.7], color: tone(P.wood, (i % 3) * 0.06 - 0.06) })),
    { box: [8, 3.6, 0.3], at: [0, 0, -3.1], color: P.wall }, { box: [0.3, 3.6, 6.3], at: [-4.1, 0, 0], color: '#9ec7e8' },
    { box: [8, 0.18, 0.08], at: [0, 0, -2.92], color: P.cream }, { box: [0.08, 0.18, 6.3], at: [-3.92, 0, 0], color: P.cream }], { boil: 0, wobble: 0.03 }));

  // the back wall: window with curtains, a picture, a shelf of crockery; a door on the left wall
  stage.add(make([...move(window({ w: 1.5, h: 1.2 }), [1.3, 1.15, -2.92]), ...[0.25, 2.35].map((x) => ({ box: [0.4, 1.7, 0.12], at: [x, 0.95, -2.84], color: P.roof })),
    ...move(sign({ kind: 'wall', icon: 'heart', w: 0.7, h: 0.55, color: P.accent }), [-1.6, 1.5, -2.9]), { box: [1.6, 0.08, 0.35], at: [-1.6, 1.1, -2.8], color: tone(P.wood, -0.2) },
    ...[-2.1, -1.65, -1.2].flatMap((x, i) => move(cup({ kind: i % 2 ? 'tea' : 'mug', color: [P.sky, P.accent, P.leaf][i] }), [x, 1.18, -2.8])),
    ...move(door({ w: 0.8, h: 1.55, color: P.roof }), [-3.92, 0, -0.6], Math.PI / 2)], { boil: 0.05 }));

  // the rug, the table and what is on it
  stage.add(model([{ drum: [1.5, 1.5, 0.04], scale: [1.3, 1, 1], color: P.accent }, { drum: [1.25, 1.25, 0.05], scale: [1.3, 1, 1], color: tone(P.roof, 0.2) }], { boil: 0, wobble: 0.02 })).position.set(0.6, 0, 0.6);
  put(stage, table({ w: 1.15, cloth: P.cream }), [-1.2, 0, -0.4]);
  put(stage, chair({ cushion: P.roof }), [-1.45, 0, -1.35], 0.25);
  put(stage, chair({ cushion: P.leaf }), [-0.2, 0, -0.2], -1.7);
  stage.add(make([...bowl({ fill: null, color: P.sky }), ...move(fruit(), [0.05, 0.08, 0]), ...move(fruit({ kind: 'orange' }), [-0.08, 0.07, 0.06]), ...move(fruit({ kind: 'banana' }), [0, 0.1, -0.06])])).position.set(-1.65, 0.56, -0.3);
  put(stage, bread(), [-1.45, 0.56, 0.0], 0.4, 0.8);
  put(stage, bowl({ fill: 'soup', color: P.roof }), [-0.85, 0.56, -0.55], 0, 0.8);
  stage.add(steam({ at: [-0.85, 0.72, -0.55], size: 0.4, n: 3, rise: 0.8 }));

  // corners: a plant, a floor lamp that really lights the room
  put(stage, bush({ pot: P.roof }), [-3.4, 0, -2.4], 0, 1.3);
  const fl = lamp({ kind: 'floor' }); put(stage, fl, [2.9, 0, -2.4], 0, 1.3);
  stage.lamp({ at: [2.9, fl.light[1] * 1.3, -2.4], by: 'always', power: 3, reach: 6 });

  // the hero sips her tea: her own pose plus one arm that lifts every five seconds
  const her = person({ pose: 'sit', top: P.sky, style: 'bun' }); her.position.set(-1.42, 0.32, -1.23); her.rotation.y = 0.25;
  const mug = make(cup({ color: P.leaf })); mug.position.set(0, -0.36, 0.06); mug.scale.setScalar(0.7); her.arms[1].add(mug);
  stage.add(her, (t) => { her.tick(t); const u = t % 5, sip = smooth(1, 1.5, u) * (1 - smooth(3.4, 3.9, u)); her.arms[1].rotation.x = -0.5 - sip * 1.1; mug.rotation.x = -her.arms[1].rotation.x; her.head.rotation.x = -sip * 0.15; });
  const puss = cat({ pose: 'sleep', fur: '#8f8aa8', stripes: '#6c6488' }); puss.position.set(1.1, 0.05, 0.9); puss.rotation.y = -0.6; stage.add(puss);
  const pet = bird({ color: P.accent }); pet.position.set(1.8, 1.17, -2.8); pet.rotation.y = -0.4; stage.add(pet);

  stage.shot('wide', { pos: [2.6, 3.0, 7.4], tgt: [-0.4, 0.9, -0.8], focus: [-0.4, 0.8, -0.2], to: { pos: [2.2, 2.9, 7.0] }, seconds: 5 });
  stage.shot('tea', { pos: [0.2, 1.3, 2.4], tgt: [-1.3, 0.85, -0.8], focus: [-1.35, 0.95, -1.05] });
  stage.shot('cat', { pos: [2.4, 0.5, 2.8], tgt: [1.1, 0.25, 0.9], focus: [1.15, 0.3, 1.0] });
  tabletop(stage, { clutter: 0.6 });                                   // the desk it sits on: after the shots, before the film
  stage.film([{ shot: 'wide', seconds: 4 }, { shot: 'tea', seconds: 3.5 }, { shot: 'cat', seconds: 2.5 }, { shot: 'bts', seconds: 3 }]);
}
