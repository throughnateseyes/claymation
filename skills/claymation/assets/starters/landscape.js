/*
SUBJECT   a small farm valley on a spring morning: a cottage, a river under a stone bridge, woods and a snowy peak
ICONS     cottage, stone bridge, river, pine wood, round trees, snowy mountain, clouds on strings, sun
HERO      the girl walking her dog past the cottage
PALETTE   ground #8cc46a | leaf #3fae7d | wood #a8674a | wall #f4c898 | roof #d8503c | accent #f2a33c | cream #fbe3c0 | ink #3a2a4c | water #5fb6dc
MOOD      morning
SCALE     toy
SHOTS     wide (the valley), walk (girl and dog), bridge (boat under the arch)
LIFE      trees sway, boat rocks, birds circle, clouds drift, girl and dog walk; faces: girl, dog, birds
FORMAT    1080p
Starter: edit freely. Props: references/props.md.
*/
import { tabletop } from './lib/clay-table.js';
import { model, land, wave } from './lib/claykit.js';
import { usePalette, put, crowd, spread, tree, bush, flower, rock, hill, cloud, sun, house, fence, bridge, boat, person, dog, bird } from './lib/clay-props.js';

const P = usePalette({ sky: '#5fb6dc' });
export const settings = { radius: 9, thumb: 0.45, lens: 26, mood: 'morning', duration: 12, exposure: 0.74 };

const river = (x, z) => Math.abs(z - 2.2 - Math.sin(x * 0.45) * 0.5);                   // distance from the river's middle
const height = (x, z) => -0.4 + Math.min(1, river(x, z) / 1.3) * 0.45 + Math.max(0, -z - 4) * 0.25;
const dry = (x, z) => river(x, z) > 1.6;

export default function scene(stage) {
  stage.add(land({ x: [-11, 11], z: [-9, 7], step: 0.16, height, color: (x, z) => (river(x, z) < 1.5 ? '#e2c48e' : P.ground), wobble: 0.04 }));
  stage.add(model([{ box: [22, 0.1, 16], at: [0, -0.3, -1], color: P.sky }], { boil: 0, wobble: 0.02, mat: { rough: 0.45, coat: 0.18 } }));
  put(stage, hill({ kind: 'mountain', w: 7, h: 4.2, color: '#9d8fc9', snow: P.cream }), [1.5, 0.8, -10]);
  put(stage, hill({ w: 7, h: 1.6, seed: 2 }), [-5.5, 0.9, -8]);
  put(stage, hill({ w: 6, h: 1.3, color: '#79b35c', seed: 3 }), [6, 0.9, -7.5]);
  put(stage, sun(), [-6.5, 5.6, -9]);
  const clouds = [[-3, 4.6, -5], [3.5, 5.2, -6], [7.5, 4.4, -3]].map(([x, y, z], i) => put(stage, cloud({ string: 4, seed: i }), [x, y, z], 0, 0.9));
  stage.tick((t) => clouds.forEach((c, i) => { c.position.x = [-3, 3.5, 7.5][i] + wave(t, 14, 0.3, i * 0.3); }));

  // the cottage and its garden
  put(stage, house({ shutters: P.leaf }), [-3.2, height(-3.2, -1.6), -1.6], 0.25);
  put(stage, fence({ length: 3.2 }), [-3.0, 0.05, -0.2], 0.25);
  put(stage, bush({ flowers: P.roof }), [-1.4, 0.05, -1.2]);
  stage.add(crowd((s) => flower({ seed: s, color: [P.roof, P.accent, P.cream][s % 3] }), spread({ n: 26, x: [-5.5, -0.8], z: [-0.6, 0.2], gap: 0.22, seed: 4 }), { sway: 0.08 }));

  // woods: pines on the back slope, round trees in front, rocks by the river
  stage.add(crowd((s) => tree({ kind: 'pine', seed: s }), spread({ n: 34, x: [-10, 10], z: [-7.5, -4.2], gap: 0.9, seed: 1, y: height, size: [0.9, 1.4] }), { sway: 0.03 }));
  stage.add(crowd((s) => tree({ seed: s, fruit: s % 2 ? P.roof : null }), spread({ n: 14, x: [-9, 9], z: [-3.5, 5.5], gap: 1.4, seed: 2, y: height, avoid: (x, z) => !dry(x, z) || (x > -5.5 && x < 1.6 && z > -3.5) || (z > 2.5 && Math.abs(x) < 6) }), { sway: 0.03 }));
  stage.add(crowd((s) => rock({ seed: s }), spread({ n: 12, x: [-9, 9], z: [-1, 3.6], gap: 0.8, seed: 7, y: (x, z) => height(x, z) - 0.05, size: [0.5, 1], avoid: (x, z) => river(x, z) < 0.8 || river(x, z) > 1.6 })));

  // the bridge, the boat, the birds
  const b = bridge({ span: 3.4, h: 0.85, width: 1.1 });
  put(stage, b, [0.6, -0.3, 2.33], Math.PI / 2);
  const rowing = boat({ color: P.accent, size: 0.7 }); rowing.position.set(3.4, -0.2, 2.2 + Math.sin(3.4 * 0.45) * 0.5); rowing.rotation.y = 1.4; stage.add(rowing);
  [0, 1, 2].forEach((i) => stage.add(bird({ pose: 'fly', color: [P.sky, P.accent, P.cream][i], seed: i, phase: i / 3, every: 9, path: [[-2, 3.4, -2], [2, 3.8, -3], [3, 3.6, 0], [-1, 3.2, 1]] })));

  // the hero: a girl and her dog on a loop round the garden
  const walk = [[-5.2, 0.08, 1.0], [-2.6, 0.08, 1.4], [-0.4, 0.08, 1.0], [-1.0, 0.08, 0.35], [-3, 0.08, 0.45], [-5.4, 0.08, 0.55]];
  stage.add(person({ pose: 'walk', top: P.roof, style: 'bun', path: walk, every: 12 }));
  stage.add(dog({ pose: 'walk', path: walk, every: 12, phase: 0.05 }));

  stage.shot('wide', { pos: [1, 5.6, 15.5], tgt: [0, 1.4, -1.2], focus: [-2.4, 0.6, 0.6], to: { pos: [0, 6, 14] }, seconds: 6 });
  stage.shot('walk', { pos: [-1.4, 1.3, 5.6], tgt: [-2.8, 0.5, 0.6], focus: [-2.6, 0.5, 1] });
  stage.shot('bridge', { pos: [4.6, 1.1, 6.4], tgt: [1.2, 0.4, 2.3], focus: [3.4, 0.2, 2.6] });
  tabletop(stage, { clutter: 0.6 });                                   // the desk it sits on: after the shots, before the film
  stage.film([{ shot: 'wide', seconds: 5 }, { shot: 'walk', seconds: 4 }, { shot: 'bridge', seconds: 3 }, { shot: 'bts', seconds: 3 }]);
}
