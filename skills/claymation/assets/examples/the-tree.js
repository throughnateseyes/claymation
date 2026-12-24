/*
SUBJECT   a kid and their nana carry a Christmas tree home, and the lights will not come on until the dog sits on the switch
ICONS     a tied-up pine with a red bow | two lines of footprints | a big red switch | baubles and a gold star | a cottage with a lit window | a dog
HERO      Pip and Nana, then the tree
PALETTE   snow #dfe6fb | shade of the snow #a9b6e2 | wall #d98a5b | roof #56609a | pine #23755a | kid's red #dc4433 | gran's plum #7a5aa8 | gold #f2c230 | glow #ffc46b
MOOD      blue hour, so the tree has something to light
SCALE     toy
STORY     two people want a tree that shines, but the lights are dead, so it takes the dog
          1 carry   0-4.4 s      the tree goes home between them, prints behind
          2 pop     4.4-8 s      Nana pulls the bow and it springs open
          3 five    8-10.6 s     dressed: hands up
          4 click   10.6-14 s    Pip pushes the switch. Nothing
          5 sit     14-16 s      Biscuit sits on it
          6 lights  16-19.2 s    from the bottom up to the star
          7 hug     19.2-24 s    what it was for
FORMAT    reel and 1080p
Shows: carry() with footprints, babble voices (stage.say) and people who listen, react(), loose braids and scarf, a sculpt swapped for another on a beat, light as the punchline.
*/
import { tabletop } from './lib/clay-table.js';
import { THREE, model, scatter, rng, lerp, smooth, clamp01, addMood } from './lib/claykit.js';
import { beats, snap, react } from './lib/clay-acting.js';
import { usePalette, put, tree, house, fence, lamp, crowd, spread, snow, dog } from './lib/clay-props.js';
import { frame, establishing, pushIn, pullBack, follow } from './lib/clay-cameras.js';
import { place, pass, hug, highFive, carry, carrySpots } from './lib/clay-duet.js';
import { footprints } from './lib/clay-marks.js';
import { character } from './lib/clay-cast.js';

usePalette({ leaf: '#23755a', wood: '#8a5a42', roof: '#56609a', wall: '#d98a5b', cream: '#fbf3e4', glow: '#ffc46b', ink: '#3a3558' });
addMood('bluehour', { top: '#1f2c74', bot: '#c98bb0', haze: '#8d80c4', sky: '#8f98e6', ground: '#6f68a8', hemi: 0.36, key: '#c9b2f0', keyI: 1.0, fill: '#7f8bf0', fillI: 0.6, night: 0.95 }, 'dusk');
const SNOW = '#dfe6fb', RED = '#dc4433', GOLD = '#f2c230', PINE = '#23755a', DUR = 24;
const CUT = { pop: 4.5, five: 8, click: 10.75, sit: 14, lights: 16, hug: 19.25 }, POP = 6.25, ON = 15.25;

const pip = character('Pip', { size: 0.72, skin: '#f2c7a5', hair: '#5a3422', style: 'braids', top: RED, bottom: '#3a4a86', scarf: '#f2b632', gait: 'bouncy', voice: 'kid' });
const nana = character('Nana', { size: 1, skin: '#eeb995', hair: '#ece0d4', style: 'bun', top: '#7a5aa8', bottom: '#453f6b', scarf: '#5aa79a', glasses: true, gait: 'shuffle', voice: 'old' });

export const settings = { radius: 7, thumb: 0.42, lens: 26, mood: 'bluehour', duration: DUR };

export default function scene(stage) {
  const r = rng(9);
  // ---- the yard
  stage.add(model([{ box: [15, 0.3, 11], at: [0, -0.3, 0], color: SNOW }], { boil: 0, wobble: 0.025 }));
  const clear = (x, z) => z > -1.5 && z < 3.6 && Math.abs(x) < 5.2;
  stage.add(scatter([{ ball: [0.7, 0.15, 0.55], color: SNOW, detail: 1.4 }], spread({ n: 46, x: [-7, 7], z: [-5, 5], gap: 0.5, seed: 6 }).filter((p) => !clear(p.at[0], p.at[2])), { boil: 0, wobble: 0.03 }));
  put(stage, house({ kind: 'cottage', wall: '#d98a5b', roof: '#56609a', shutters: PINE, snow: SNOW, seed: 3 }), [2.9, 0, -3], -0.3, 1.75);
  stage.lamp({ at: [2.4, 1.1, -1.4], power: 5, reach: 4 });
  put(stage, lamp({ kind: 'post', h: 1.9, snow: SNOW }), [-2.3, 0, -2]);
  put(stage, fence({ length: 3.2, color: '#fbf3e4' }), [-4.4, 0, -2.3]);
  stage.add(crowd((s) => tree({ kind: 'pine', snow: SNOW, leaf: PINE, seed: s }), [[-5.8, -3.6, 1.3], [-4.4, -4, 1], [-2.9, -4.1, 1.25], [-1.2, -4.3, 1.05], [5.4, -3, 1.3], [6.2, -1.4, 1.05], [-6.4, -1.4, 1.1], [6.3, 1.4, 1.2]].map(([x, z, k]) => ({ at: [x, 0, z], rot: r() * 6, scale: k })), { sway: 0.02 }));

  // ---- the tree, three times: tied up (lying, then standing in its tub), and open
  const H = 1.62, greens = [PINE, '#1d644d', '#2b8566'];
  const tied = [{ drum: [0.08, 0.07, 0.42], color: '#8a5a42' },
    ...[[0.2, 0.58, 0.26], [0.235, 0.6, 0.48], [0.2, 0.6, 0.78], [0.14, 0.56, H - 0.56]].map(([w, h, y], i) => ({ cone: [w, h], at: [0, y, 0], color: greens[i % 3] })),
    ...[0.51, 0.82, 1.12].map((y, i) => { const w = [0.222, 0.185, 0.13][i]; return { roll: [Array.from({ length: 14 }, (_, k) => [Math.cos(k / 14 * 6.283) * w, y + Math.sin(k / 14 * 6.283) * 0.03, Math.sin(k / 14 * 6.283) * w]), 0.022, true], color: RED }; })];
  const bow = (at, s = 1) => [{ ball: [0.085 * s, 0.055 * s, 0.03 * s], at: [at[0] - 0.08 * s, at[1], at[2]], rot: [0, 0, -0.35], color: RED }, { ball: [0.085 * s, 0.055 * s, 0.03 * s], at: [at[0] + 0.08 * s, at[1], at[2]], rot: [0, 0, 0.35], color: RED }, { ball: 0.034 * s, at, color: RED },
    { roll: [[[at[0], at[1], at[2]], [at[0] - 0.05 * s, at[1] - 0.1 * s, at[2] + 0.01], [at[0] - 0.07 * s, at[1] - 0.19 * s, at[2]]], 0.017 * s], color: RED }, { roll: [[[at[0], at[1], at[2]], [at[0] + 0.05 * s, at[1] - 0.1 * s, at[2] + 0.01], [at[0] + 0.08 * s, at[1] - 0.17 * s, at[2]]], 0.017 * s], color: RED }];
  const load = new THREE.Group(), lying = model([...tied, ...bow([0, 0.82, 0.23])], { wobble: 0.015, seed: 2 });
  lying.rotation.z = Math.PI / 2; lying.position.set(H / 2, 0.25, 0); load.add(lying); load.position.set(-3.1, 0, 1.35); load.name = 'the tree'; stage.add(load);

  const T = new THREE.Group(); T.position.set(0, 0, -0.35); T.name = 'the tree'; stage.add(T);
  T.add(model([{ drum: [0.27, 0.22, 0.3], color: '#c8553d' }, { drum: [0.285, 0.285, 0.05], at: [0, 0.26, 0], color: '#e0a13c' }, { ball: [0.24, 0.06, 0.24], at: [0, 0.29, 0], color: SNOW }], { wobble: 0.012 }));
  const shut = model(tied, { wobble: 0.015, seed: 2 }), open = new THREE.Group(); shut.position.y = open.position.y = 0.24; T.add(shut, open);
  const tiers = [[0.7, 0.72, 0.18], [0.57, 0.66, 0.55], [0.44, 0.58, 0.9], [0.29, 0.5, 1.22]], top = 1.72;
  const on = (i, f, a, out = 0) => { const [R, h, y] = tiers[i], q = R * (1 - f) + out; return [Math.cos(a) * q, y + f * h, Math.sin(a) * q]; };
  open.add(model([{ drum: [0.08, 0.07, 0.3], color: '#8a5a42' }, ...tiers.flatMap(([R, h, y], i) => [{ cone: [R, h], at: [0, y, 0], color: greens[i % 3], detail: 1.2 },
    ...Array.from({ length: 9 - i }, (_, k) => { const a = k / (9 - i) * 6.283 + i * 0.5; return { ball: [R * 0.24, 0.055, R * 0.17], at: [Math.cos(a) * R * 0.9, y + 0.04, Math.sin(a) * R * 0.9], rot: [0, -a, -0.25], color: greens[(i + k) % 3] }; })])], { wobble: 0.02, seed: 3 }));
  const dressed = new THREE.Group(), cc = [RED, GOLD, '#4a7fd8', '#fbf3e4']; open.add(dressed);
  dressed.add(scatter([{ ball: 0.052, color: '#ffffff', detail: 0.7 }], tiers.flatMap((_, i) => Array.from({ length: 8 - i }, (_, k) => ({ at: on(i, 0.16 + r() * 0.3, k / (8 - i) * 6.283 + i * 0.7, 0.03), scale: 0.85 + r() * 0.4, color: cc[(k + i) % 4] }))), { boil: 0, wobble: 0.004, mat: { rough: 0.3, coat: 0.6, bump: 0.006 } }));
  const spots = tiers.flatMap((_, i) => Array.from({ length: 24 - i * 4 }, (_, k) => ({ at: on(i, 0.06 + r() * 0.62, k / (24 - i * 4) * 6.283 + r() * 0.2, 0.012), scale: 0.85 + r() * 0.4, ph: r() })));
  dressed.add(scatter([{ ball: 0.024, color: '#8d86a8', detail: 0.5 }], spots.map(({ at, scale }) => ({ at, scale })), { boil: 0, wobble: 0.002 }));      // the bulbs, off
  const bulbs = scatter([{ ball: 0.04, color: '#ffffff', glow: true, detail: 0.5 }], spots.map((s, i) => ({ ...s, color: ['#ffd27a', '#ffb45a', '#ffe2a8', '#ff9a6b'][i % 4] })), { boil: 0, wobble: 0.002 }); dressed.add(bulbs);
  const starOf = (glow, color) => model([{ cut: [Array.from({ length: 10 }, (_, k) => { const a = k / 10 * 6.283 + Math.PI / 2, q = k % 2 ? 0.075 : 0.17; return [Math.cos(a) * q, Math.sin(a) * q]; }), 0.07], color, glow }], { wobble: 0.005 });
  const dull = starOf(false, '#d9ab35'), bright = starOf(true, '#ffd75e'); dull.position.y = bright.position.y = top + 0.12; dressed.add(dull, bright);
  const lit = [[0.05, 1.5, 1.35, 3, 5], [-0.95, 1.7, 0.5, 1.5, 3.6], [1.0, 1.9, 0.5, 1.5, 3.6]].map(([x, y, z, power, reach]) => stage.lamp({ at: [x, y, z], power, reach })), warm = lit.map((l) => l.color.clone());
  // how far up the tree the light has come: 0 the tub, 1 the star
  const glow = (t, h) => smooth(0, 0.17, t - ON - h * 2.1);

  // ---- snow shaken off when it springs open
  const flakes = Array.from({ length: 46 }, () => { const a = r() * 6.283, v = 0.9 + r() * 1.5; return { at: [0, 0, 0], from: [Math.cos(a) * 0.2, 0.5 + r() * 1.2, Math.sin(a) * 0.2 - 0.35], v: [Math.cos(a) * v, 0.8 + r() * 1.6, Math.sin(a) * v], scale: 0.6 + r() }; });
  const burst = scatter([{ ball: 0.035, color: '#f6f9ff', detail: 0.5 }], flakes, { boil: 0, wobble: 0.004 });
  stage.add(burst, (t) => { const u = t - POP; burst.place((f) => { const y = f.from[1] + f.v[1] * u - 3.4 * u * u; return { scale: u > 0 && u < 2 && y > 0 ? f.scale : 1e-4, at: [f.from[0] + f.v[0] * u, Math.max(0, y), f.from[2] + f.v[2] * u] }; }); });

  // ---- the switch, with its flex running back to the tree
  const S = [-0.14, 0, 0.98], flex = new THREE.Group(); stage.add(flex);                 // it comes out once the tree is dressed
  flex.add(model([{ box: [0.36, 0.09, 0.3], at: S, color: '#fbf3e4' }, { roll: [[[S[0] + 0.14, 0.03, S[2] - 0.06], [0.3, 0.02, 0.8], [0.22, 0.02, 0.4], [0.1, 0.03, -0.1]], 0.018], color: '#3a3558' }], { wobble: 0.008 }));
  const knob = model([{ drum: [0.115, 0.1, 0.07], color: RED }], { wobble: 0.006 }); knob.name = 'the button'; flex.name = 'the switch'; knob.position.set(S[0], 0.085, S[2]); flex.add(knob);

  // ---- who
  const kid = stage.add(pip()), gran = stage.add(nana()), pup = stage.add(dog({ pose: 'sit', size: 0.8 })); pup.name = 'Biscuit';
  const PATH = [[-3.1, 1.35], [0.5, 1.35]], WALK = [-0.4, 5], spot = carrySpots(kid, gran, load, PATH), far = PATH[1][0] - PATH[0][0];
  kid.position.set(...spot.a.at); gran.position.set(...spot.b.at);
  for (const [p, s] of [[kid, spot.a.at], [gran, spot.b.at]]) stage.add(footprints(p, { path: [s, [s[0] + far, s[1], s[2]]], from: WALK[0], to: WALK[1], color: '#c3cdee', rim: '#e6ecfd', seconds: [-9, CUT.pop] }));
  const ribbon = stage.add(model(bow([0, 0, 0], 1.25), { wobble: 0.006 })); const BOW = ribbon.position.set(0, 1.0, -0.08).clone(); ribbon.name = 'the bow'; const TAIL = [0.085, -0.17, 0.005];

  // ---- what they say
  stage.say(kid, 0.9, '*giggle* It tickles!', { feel: 'delighted' });
  stage.say(gran, 4.75, 'Ready?', { feel: 'sly' });
  stage.say(kid, POP + 0.12, '*gasp* Whoa!', { feel: 'surprised' });
  stage.say(kid, 9.3, '*yay*', { feel: 'delighted' });
  stage.say(kid, 12.55, "*aww* It's broken.", { feel: 'sad' });
  stage.say(pup, ON + 0.17, '*woof*', {});
  stage.say(gran, 17.0, '*ooh*', { feel: 'awe', heard: false });                          // all eyes stay on the tree
  const merry = stage.say(kid, 19.6, 'Merry Christmas, Nana.', { feel: 'delighted' });
  const HUG = Math.ceil((merry.to + 0.2) * 12) / 12;

  // ---- the acting
  const NX = 0.86;
  const k = beats([[0, { hold: 0, back: 0, press: 0, low: 0, lean: 0, brows: 'rest', mouth: 'smile' }], [CUT.pop, { hold: 1, lean: 0.12 }, { move: 0.1 }], [POP, { hold: 0, back: 1, lean: -0.3, brows: 'up', mouth: 'open' }, { move: 0.17, back: 0 }], [POP + 0.9, { lean: 0, mouth: 'grin' }],
    [CUT.click, { low: 1, press: 0.25, brows: 'rest', mouth: 'grin' }, { move: 0.1 }], [11.5, { press: 1 }, { move: 0.17, back: 0.3 }], [11.75, { press: 0.3 }, { move: 0.17 }], [12.0, { press: 1, mouth: 'flat' }, { move: 0.17, back: 0.3 }], [12.3, { press: 0, low: 0, brows: 'worried', mouth: 'sad' }, { move: 0.35 }],
    [ON + 0.4, { brows: 'up', mouth: 'open' }, { move: 0.17 }]]);
  const g = beats([[0, { lean: 0, brows: 'rest', mouth: 'smile' }], [POP - 0.12, { lean: -0.16, mouth: 'grin' }, { move: 0.17 }], [POP + 0.8, { lean: 0 }], [CUT.click, { mouth: 'smile', brows: 'up' }], [12.2, { mouth: 'flat', brows: 'worried' }], [ON + 0.6, { mouth: 'open', brows: 'up' }], [18, { mouth: 'smile' }]]);
  const p = beats([[0, { on: 0 }], [ON - 0.3, { on: 1 }, { move: 0.33, back: 0.35, over: 0 }]]);
  const stand = (o, x, z, yaw) => { o.position.set(x, 0, z); o.rotation.y = yaw; };
  stage.tick((t) => {
    const K = k(t), G = g(t), D = p(t), opened = snap(t, POP, { move: 0.3, back: 0, over: 0.3 });
    kid.tick(t); gran.tick(t); pup.tick(t);
    load.visible = t < CUT.pop; T.visible = !load.visible; shut.visible = t < POP; open.visible = !shut.visible; dressed.visible = t >= CUT.five; ribbon.visible = t >= CUT.pop && t < CUT.five;
    if (t >= POP) { const w = lerp(0.36, 1, opened); open.scale.set(w, lerp(1.12, 1, opened), w); }
    pup.wag = t > 18.2 ? 1 : 0; stand(pup, -1.6, 0.3, 0.7); pup.visible = t >= CUT.sit; flex.visible = t >= CUT.click; load.position.set(PATH[0][0], 0, PATH[0][1]); ribbon.position.copy(BOW); open.scale.set(1, 1, 1);
    knob.position.y = 0.085 - 0.03 * (t < CUT.sit ? K.press * (t > 11.4 && t < 12.3 ? 1 : 0) : t < CUT.hug ? clamp01(D.on) : 1);
    if (t < CUT.pop) {
      carry(t, kid, gran, load, { path: PATH, at: -2, until: 7, walk: WALK, height: 0.58 });
      kid.watch([gran.position.x - 0.6, 1.1, 2.6], 0.8);
    } else if (t < CUT.five) {
      stand(gran, NX, 0.12, -0.95); stand(kid, lerp(-0.44, -0.9, K.back), lerp(-0.1, 0.02, K.back), lerp(2.08, 1.35, K.back));
      const up = t - POP; if (up > 0 && up < 0.42) kid.body.position.y += Math.sin(up / 0.42 * Math.PI) * 0.16;
      kid.strike({ lean: K.lean, brows: K.brows, mouth: K.mouth, lift: 0.75 * K.back * (1 - smooth(POP + 0.9, POP + 1.3, t)) }); gran.strike({ lean: G.lean, mouth: G.mouth });
      react(kid, t, POP + 0.95, 'awe', { seconds: 3 }); react(gran, t, POP + 0.75, 'proud', { seconds: 3, hands: false });
      kid.reach(shut, K.hold, 'both', { high: 0.24 });
      pass(t, ribbon, [{ who: gran, at: 5.55, hand: 0, by: TAIL, hold: [0.3, 0.86, 0.3] }], { eyes: false });
      if (t < POP) { gran.watch(t < 5.35 ? kid : ribbon); kid.watch(t < 5.6 ? gran : ribbon); } else { kid.watch([0, 1.5, -0.35], 0.9); gran.watch(t < POP + 0.9 ? [0, 1.4, -0.35] : kid, 0.9); }
    } else if (t < CUT.click) {
      gran.position.set(0.36, 0, 0.55); gran.rotation.y = -Math.PI / 2; place(gran, kid, 'five');
      if (t < 8.75) { kid.rotation.y -= 0.7; gran.rotation.y += 0.5; const n = [0, 1.3, -0.3]; kid.watch(n, 0.8); gran.watch(n, 0.8); }
      kid.strike({ mouth: 'grin' }); gran.strike({ mouth: 'grin' });
      highFive(t, gran, kid, 9.25, { hand: 1 });
      const joy = smooth(9.95, 10.12, t); if (joy > 0) { kid.rotation.y -= 0.9 * joy; gran.rotation.y += 0.7 * joy; kid.strike({ lift: 0.95 * joy, up: Math.abs(Math.sin((t - 9.95) * 9)) * 0.13 * joy, hands: 'open', mouth: 'open' }); gran.strike({ mouth: 'open' }); gran.watch(kid, joy); }   // and a dance about it
    } else if (t < CUT.hug) {
      const gone = t >= CUT.sit;
      stand(gran, 0.76, 0.32, -0.4); stand(kid, gone ? -0.76 : S[0] - 0.04, gone ? 0.42 : S[2] - 0.42, gone ? 0.45 : 0.3);
      kid.body.position.y -= 0.17 * K.low; kid.strike({ lean: 0.3 * K.low, brows: K.brows, mouth: K.mouth }); gran.strike({ brows: G.brows, mouth: G.mouth });
      react(kid, t, 12.4, 'sad', { seconds: 1.8 }); react(kid, t, 16.35, 'awe', { seconds: 4 }); react(gran, t, 17.0, 'love', { seconds: 4 });
      if (K.low > 0.05) { kid.reach(knob, K.low, 0, { from: 'top', off: 0.1 * (1 - K.press) }); kid.watch(knob, K.low * 0.42); }
      const look = [0, t < ON ? 1.1 : lerp(0.6, 1.9, clamp01((t - ON) / 2.2)), -0.2]; if (t > 12.2) kid.watch(look, 0.85); gran.watch(t > 12.6 && t < ON ? kid : look, 0.75);
      if (gone && t < ON) kid.watch(gran, 0.8);
      const x0 = 0.42, u = D.on; stand(pup, lerp(x0, S[0], u), S[2] + 0.04, lerp(-0.55, 0.05, clamp01(u))); pup.position.y = Math.sin(clamp01(u) * Math.PI) * 0.2 + 0.1 * clamp01(u);
      if (t < ON - 0.3) pup.watch(t < CUT.sit + 0.45 ? kid.head : knob, 0.9); else if (t < ON + 0.3) pup.face.act({ brows: 'up', mouth: 'open' }); else if (t < CUT.lights) react(pup, t, ON + 0.3, 'proud', { seconds: 2 }); else pup.watch([0, 1.4, -0.35], 0.8);
    } else {
      gran.position.set(0.92, 0, 0.5); gran.rotation.y = -Math.PI / 2; place(gran, kid, 'hug'); const h = snap(t, HUG, { move: 0.42, back: 0, over: 0.06 });
      if (t < HUG) { kid.rotation.y -= 0.6; gran.rotation.y += 0.5; kid.watch(gran, 0.9); gran.watch(kid, 0.9); }
      kid.strike({ mouth: 'grin' }); gran.strike({ mouth: 'smile' }); react(gran, t, 20.1, 'love', { seconds: HUG - 20.6 }); if (t < HUG) gran.watch(kid, 0.9);
      stand(pup, S[0], S[2] + 0.04, 0.35); pup.position.y = 0.1; pup.watch(kid, 0.6); if (t > HUG + 0.7) pup.face.act({ lids: 'shut', mouth: 'grin' });
      hug(gran, kid, h, { side: -1 });
    }
    bulbs.place((s) => ({ scale: Math.max(1e-4, s.scale * glow(t, s.at[1] / top * 0.9) * (0.86 + 0.26 * Math.sin(t * 3.1 + s.ph * 20))) }));
    const star = glow(t, 1); bright.visible = star > 0.3; dull.visible = !bright.visible; bright.scale.setScalar(1 + 0.5 * star * Math.exp(-(t - ON - 2.1) * 5) + 0.04 * Math.sin(t * 4));
    lit.forEach((l, i) => l.color.copy(warm[i]).multiplyScalar(smooth(i ? 0.7 : 0, i ? 2 : 0.8, t - ON)));
  });

  // ---- weather, sound, cameras, the plan
  stage.add(snow({ x: [-7, 7], z: [-5, 5], n: 210, top: 5, size: 0.62 }));
  stage.sound.ambience('wind', { level: 0.22, amount: 0.2 }); stage.sound.music('cosy', { bpm: 84, key: 'F', lead: 'musicbox', level: 0.36 });
  stage.sound.cue(POP, 'boing'); stage.sound.cue(POP + 0.05, 'whoosh'); stage.sound.cue(9.25, 'pop'); stage.sound.cue(11.55, 'tap'); stage.sound.cue(12.05, 'tap'); stage.sound.cue(ON, 'squish'); stage.sound.cue(ON + 2.1, 'bell');
  const two = [gran, kid];
  stage.shot('carry', { ...frame(stage, [kid, load, gran], { when: 2.2, from: 20, height: 8, fill: 0.84, clear: false, tall: { from: 14, height: 5, fill: 0.99, aim: [0, -0.08] } }), move: follow(load) });
  stage.shot('pop', { ...frame(stage, [T, kid, gran], { when: POP + 0.6, from: 4, height: 7, fill: 0.86, clear: false, tall: { height: 4, aim: [0, -0.16] } }) });
  stage.shot('five', { ...frame(stage, two, { when: 9.25, from: -6, height: 7, fill: 0.78, clear: false }) });
  stage.shot('click', { ...frame(stage, [kid, knob, gran.head], { when: 11.5, from: 24, height: 8, fill: 0.9, clear: false }), tall: frame(stage, [kid, knob], { when: 11.5, from: 34, height: 10, fill: 0.74, clear: false }).tall });   // upright there is only room for Pip
  stage.shot('sit', { ...frame(stage, [pup, knob], { when: ON + 0.2, from: 32, height: 3, fill: 0.74, clear: false, tall: { from: 16, height: 4, fill: 0.62 } }) });
  stage.shot('lights', { ...frame(stage, [T, kid, gran, pup], { when: 17.4, from: 0, height: 6, fill: 0.9, clear: false }), move: pullBack(0.12) });
  stage.shot('hug', { ...frame(stage, [gran, kid, pup], { when: HUG + 0.6, from: -16, height: 6, fill: 0.84, clear: false }), move: pushIn(0.12) });
  stage.shot('wide', establishing(stage));
  tabletop(stage, { backdrop: 'sky', clutter: 0.15 });
  const names = ['carry', 'pop', 'five', 'click', 'sit', 'lights', 'hug'], at = [0, ...Object.values(CUT), DUR];
  stage.film(names.map((shot, i) => ({ shot, seconds: at[i + 1] - at[i] })));
  stage.plan([
    { who: two, does: 'carry the tree home', at: 1.5, eye: load, why: 'they want a tree' },
    { who: gran, does: 'pulls the bow, tree springs open', at: POP, react: kid, eye: T, why: 'the first surprise' },
    { who: two, does: 'high five', at: 9.25, why: 'they think they are done' },
    { who: kid, does: 'pushes the switch, nothing happens', at: 11.6, eye: flex, why: 'the trouble' },
    { who: pup, does: 'sits on the switch', at: ON, why: 'the turn, by accident' },
    { who: T, does: 'lights up to the star', at: 17.3, react: gran, why: 'the wish comes true' },
    { who: two, does: 'hug', at: HUG + 0.35, why: 'what it was all for' },
  ]);
}
