/*
SUBJECT   one busy city block on a golden afternoon: shops and flats along a street, traffic going round
ICONS     corner shop with striped awning, terraced houses, tower blocks, street trees, lamps, a bus, cars, a bench
HERO      the waving shopkeeper in the shop door
PALETTE   ground #cfc2d8 | road #6c6488 | leaf #3fae7d | wood #a8674a | wall #f4c898 | roof #d8503c | accent #f2a33c | cream #fbe3c0 | sky #7cc6e4
MOOD      golden
SCALE     toy
SHOTS     wide (the whole block), shop (shopkeeper and cat), street (low, traffic passing)
LIFE      cars and a bus loop, a walker, birds, trees sway; faces: shopkeeper, walker, cat, pigeon
FORMAT    1080p
Starter: edit freely. Props: references/props.md.
*/
import { tabletop } from './lib/clay-table.js';
import { model, wave } from './lib/claykit.js';
import { usePalette, put, crowd, spread, tree, bush, house, shop, tower, lamp, bench, sign, car, van, person, cat, bird, cloud } from './lib/clay-props.js';

const P = usePalette({ stone: '#b9a4c0' });
export const settings = { radius: 9, thumb: 0.42, lens: 26, mood: 'golden', duration: 12 };

export default function scene(stage) {
  // the table, the pavement and the road
  stage.add(model([{ box: [26, 0.3, 18], at: [0, -0.3, 0], color: '#cfc2d8' }, { box: [24, 0.06, 2.8], at: [0, -0.02, 2.4], color: '#6c6488' },
    ...Array.from({ length: 12 }, (_, i) => ({ box: [0.8, 0.02, 0.14], at: [-11 + i * 2, 0.03, 2.4], color: P.cream }))], { boil: 0, wobble: 0.03 }));
  stage.add(model([{ box: [24, 0.14, 0.2], at: [0, 0, 0.92], color: '#e6dcef' }, { box: [24, 0.14, 0.2], at: [0, 0, 3.88], color: '#e6dcef' }], { boil: 0, wobble: 0.02 }));

  // the street front, left to right, then towers behind
  const row = [['town', -7.4, '#9ec7e8'], ['town', -6.1, '#f4c898'], ['cottage', -4.2, '#f2b8c0'], ['shop', -1.4], ['town', 0.95, '#b8dca0'], ['town', 2.25, '#f4c898'], ['town', 3.55, '#9ec7e8'], ['shop', 5.9]];
  row.forEach(([k, x, wall], i) => put(stage, k === 'shop' ? shop({ icon: i ? 'heart' : 'cup', awning: i ? [P.leaf, P.cream] : [P.roof, P.cream], seed: i }) : house({ kind: k, wall, roof: [P.roof, '#7a5ba8', P.accent][i % 3], seed: i }), [x, 0, -0.35]));
  [[-6.5, 7], [-2.8, 9], [1.4, 8], [4.8, 10], [8.4, 7]].forEach(([x, f], i) => put(stage, tower({ floors: f, wall: ['#b9a4c0', '#9ec7e8', '#e8b49a'][i % 3], seed: i }), [x, 0, -3.4]));
  put(stage, house({ kind: 'cottage', wall: '#f2b8c0' }), [8.6, 0, -0.35]);

  // street furniture: trees in a crowd, lamps, a bench, a bus stop sign
  stage.add(crowd((s) => tree({ seed: s, kind: s % 2 ? 'round' : 'tall' }), [-8.5, -5.2, -2.8, 0.2, 3.0, 7.3].map((x, i) => ({ at: [x, 0.07, 0.62], rot: i, scale: 0.85 })), { sway: 0.03 }));
  [-6.8, -0.1, 4.5].forEach((x) => { const l = lamp(); put(stage, l, [x, 0.07, 0.75], -Math.PI / 2); stage.lamp({ at: [x, l.light[1], 0.75 + l.light[0]] }); });
  put(stage, bench(), [1.8, 0.07, 0.5]);
  put(stage, sign({ icon: 'arrow', w: 0.5, h: 0.32, color: P.accent }), [-3.3, 0.07, 0.6], 0.2);
  put(stage, bush({ pot: P.roof }), [-2.2, 0.07, 0.3], 0, 0.6);

  // life: traffic loops the road, a walker loops the pavement
  const lane = [[-14, 1.75], [14, 1.75], [14, 3.1], [-14, 3.1]];
  stage.add(van({ kind: 'bus', color: P.accent, path: lane, every: 16 }));
  [P.roof, P.sky, '#7a5ba8'].forEach((c, i) => stage.add(car({ color: c, path: lane, every: 16, phase: 0.22 + i * 0.27, seed: i })));
  stage.add(person({ pose: 'walk', top: P.leaf, style: 'cap', path: [[-12, 0.07, 0.45], [12, 0.07, 0.45], [12, 0.07, 0.25], [-12, 0.07, 0.25]], every: 40, phase: 0.45 }));
  const keeper = person({ pose: 'wave', top: P.sky, style: 'curly' }); keeper.position.set(-0.8, 0.07, 0.5); stage.add(keeper);
  const puss = cat({ pose: 'sit', size: 0.9 }); puss.position.set(-1.9, 0.07, 0.55); puss.rotation.y = 0.5; stage.add(puss);
  const sitter = person({ pose: 'sit', top: P.roof, style: 'bob', seed: 3 }); sitter.position.set(2.1, 0.4, 0.55); stage.add(sitter);
  const pigeon = bird({ color: '#b9a4c0' }); pigeon.position.set(1.0, 0.07, 0.65); pigeon.rotation.y = -0.6; stage.add(pigeon);
  [0, 1].forEach((i) => stage.add(bird({ pose: 'fly', color: P.cream, seed: i, phase: i / 2, path: [[-4, 4.6, -1], [2, 5.2, -2], [5, 4.8, 1], [-1, 4.4, 2]] })));
  const clouds = [[-5, 6.4, -6], [3, 7, -7]].map(([x, y, z], i) => put(stage, cloud({ seed: i }), [x, y, z], 0, 1.2));
  stage.tick((t) => clouds.forEach((c, i) => { c.position.x = [-5, 3][i] + wave(t, 12, 0.4, i * 0.5); }));

  stage.shot('wide', { pos: [0.5, 5.2, 15.5], tgt: [0, 1.7, 0], focus: [-0.8, 1, 0.5], to: { pos: [-0.5, 5.2, 15] }, seconds: 6 });
  stage.shot('shop', { pos: [0.9, 1.3, 5.2], tgt: [-1.1, 0.8, 0.3], focus: [-0.8, 0.9, 0.5] });
  stage.shot('street', { pos: [5.5, 0.6, 6.5], tgt: [0, 0.7, 2.2], focus: [2.5, 0.5, 2.4] });
  tabletop(stage, { clutter: 0.6 });                                   // the desk it sits on: after the shots, before the film
  stage.film([{ shot: 'wide', seconds: 5 }, { shot: 'shop', seconds: 3.5 }, { shot: 'street', seconds: 3.5 }, { shot: 'bts', seconds: 3 }]);
}
