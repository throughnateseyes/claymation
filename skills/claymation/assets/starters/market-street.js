/*
SUBJECT   an evening street market: two rows of stalls, lanterns overhead, shoppers strolling
ICONS     striped awnings, crates of fruit, lanterns on strings, steaming buns, street lamps, the fishmonger's sign
HERO      the stallholder waving from the bun stall, her dog wagging beside her
PALETTE   ground #b88a7a | street #8d6a8a | leaf #2fa08a | wood #8a4c5c | wall #f0c49a | roof #e0507c | accent #f2a33c | cream #fbe3c0 | glow #ffc46b
MOOD      dusk
SCALE     toy
SHOTS     wide (down the street), buns (the stallholder, close), crowd (low between the stalls)
LIFE      shoppers walk both ways, lanterns swing, steam rises, the dog wags, a bird pecks; faces: stallholder, dog, shoppers
FORMAT    1080p
Starter: edit freely. Props: references/props.md.
*/
import { tabletop } from './lib/clay-table.js';
import { model, wave } from './lib/claykit.js';
import { usePalette, tone, put, crowd, stall, sign, house, lamp, lanterns, steam, person, dog, cat, bird, figure, crate } from './lib/clay-props.js';

const P = usePalette({ leaf: '#2fa08a', wood: '#8a4c5c', wall: '#f0c49a', roof: '#e0507c' });
export const settings = { radius: 8, thumb: 0.38, lens: 26, mood: 'dusk', duration: 12 };

export default function scene(stage) {
  // the table, a cobbled street running away from the camera, and the houses at the end
  stage.add(model([{ box: [24, 0.3, 24], at: [0, -0.3, -2], color: '#b88a7a' }, { box: [3.2, 0.05, 20], at: [0, -0.02, -2], color: '#8d6a8a' },
    ...Array.from({ length: 40 }, (_, i) => ({ ball: [0.32, 0.05, 0.22], at: [((i % 4) - 1.5) * 0.75, 0.03, 5 - Math.floor(i / 4) * 1.4 + (i % 2) * 0.5], color: tone('#8d6a8a', (i % 3) * 0.08) }))], { boil: 0, wobble: 0.04 }));
  [-4.5, -2.4, 0, 2.4, 4.5].forEach((x, i) => put(stage, house({ kind: 'town', wall: ['#f0c49a', '#9ec7e8', '#c9a2e0'][i % 3], roof: [P.roof, P.leaf, P.accent][i % 3], seed: i }), [x, 0, -10], 0, 1.6));

  // stalls on both sides, facing the street
  const goods = ['fruit', 'buns', 'bowls', 'fruit', 'bowls', 'fruit'], aw = [[P.roof, P.cream], [P.leaf, P.cream], [P.accent, P.cream]];
  [-1, 1].forEach((side) => [2.5, -0.8, -4.1].forEach((z, i) => put(stage, stall({ goods: goods[i + (side > 0 ? 3 : 0)], awning: aw[(i + (side > 0)) % 3], cloth: aw[(i + 1) % 3][0], seed: i * 2 + side }), [side * 2.9, 0, z], -side * Math.PI / 2)));
  put(stage, sign({ icon: 'fish', color: P.leaf }), [3.2, 2.45, -0.8], -Math.PI / 2);
  [[-2.1, 3.6], [2.0, 3.8], [-1.8, -2.4]].forEach(([x, z], i) => put(stage, crate({ fill: [P.accent, P.roof, P.leaf][i], seed: i }), [x, 0, z], i));
  stage.add(steam({ at: [-2.9, 1.25, -0.8], size: 0.8 }));

  // lanterns across the street, lamps along it
  [3.6, 0.9, -2.4, -5.6].forEach((z, i) => stage.add(lanterns({ from: [-2.3, 2.9, z], to: [2.3, 2.9, z], n: 5, sag: 0.4, poles: false, seed: i, colors: [P.glow, P.roof] })));
  [[-1.85, 4.4], [1.85, -5.5]].forEach(([x, z]) => { const l = lamp({ kind: 'post', h: 1.6 }); put(stage, l, [x, 0, z]); stage.lamp({ at: [x, 1.8, z], power: 5, reach: 6 }); });
  stage.lamp({ at: [0, 2.6, 1], color: '#ffb066', power: 6, reach: 8 });

  // the hero and her dog behind the bun stall; shoppers strolling both ways
  const keeper = person({ pose: 'wave', top: P.leaf, style: 'bun' }); keeper.position.set(-2.2, 0, -2.3); keeper.rotation.y = 0.6; stage.add(keeper);
  const pup = dog({ pose: 'wag' }); pup.position.set(-1.7, 0, -1.6); pup.rotation.y = 0.6; stage.add(pup);
  const puss = cat({ pose: 'sleep', fur: '#8f8aa8', stripes: '#6c6488' }); puss.position.set(2.0, 0, 1.4); puss.rotation.y = -0.6; stage.add(puss);
  const pigeon = bird({ color: '#b9a4c0' }); pigeon.position.set(0.8, 0, 2.8); stage.add(pigeon);
  [[-0.6, 0.6, P.roof, 'curly'], [0.7, 0.55, P.accent, 'cap'], [0.2, 0.3, '#7a5ba8', 'bob']].forEach(([x, ph, top, style], i) =>
    stage.add(person({ pose: 'walk', top, style, seed: i, path: i % 2 ? [[x, 0, -9], [x, 0, 6]] : [[x, 0, 6], [x, 0, -9]], every: 16, phase: ph })));
  const far = Array.from({ length: 8 }, (_, i) => ({ at: [(i % 2 ? 0.7 : -0.7) + (i % 4) * 0.1, 0, -6 - i * 0.5], rot: i % 2 ? Math.PI : 0, ph: i / 8, scale: 0.9 }));
  const folk = crowd((s, k) => figure({ top: [P.leaf, P.roof, P.accent, '#7a5ba8'][k] }), far, { kinds: 4 });
  stage.add(folk, (t) => folk.place((it) => ({ at: [it.at[0], Math.abs(wave(t, 1, 0.05, it.ph)), it.at[2] + wave(t, 10, 0.8, it.ph)], rot: [0, it.rot, wave(t, 1, 0.05, it.ph)] })));

  stage.shot('wide', { pos: [0.6, 4.2, 11.5], tgt: [0, 1.2, -1.5], focus: [-2.4, 1, -0.6], to: { pos: [0.3, 4.1, 10.8] }, seconds: 6 });
  stage.shot('buns', { pos: [0.6, 1.3, 1.2], tgt: [-2.4, 0.8, -1.6], focus: [-2.1, 0.8, -2.1] });
  stage.shot('crowd', { pos: [1.2, 0.7, 6.4], tgt: [0, 0.8, 0], focus: [0.2, 0.7, 2.5] });
  tabletop(stage, { clutter: 0.6 });                                   // the desk it sits on: after the shots, before the film
  stage.film([{ shot: 'wide', seconds: 5 }, { shot: 'buns', seconds: 4 }, { shot: 'crowd', seconds: 3 }, { shot: 'bts', seconds: 3 }]);
}
