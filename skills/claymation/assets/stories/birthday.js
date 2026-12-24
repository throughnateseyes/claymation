/*
STORY     birthday: a cake comes in with its candles lit, a wish is made, the candles go out, everybody cheers (18 s)
          1 bring 0-4 s   2 cake 4-7.5 s   3 wish 7.5-11.5 s   4 cheer 11.5-14.5 s   5 hug 14.5-18 s
FORMAT    reel and 1080p
*/
import { tabletop } from './lib/clay-table.js';
import { THREE, model, scatter, rng, smooth, clamp01, addMood } from './lib/claykit.js';
import { beats, snap, react } from './lib/clay-acting.js';
import { usePalette, put, make, move, window, sign, bush, lamp, gift } from './lib/clay-props.js';
import { frame, pushIn } from './lib/clay-cameras.js';
import { place, arrive, pass, hug } from './lib/clay-duet.js';
import { character } from './lib/clay-cast.js';

/* ---------- change these ---------- */
// Somebody from the character maker: import wren from './cast/wren.js'; then  star: wren
const WHO = {
  star: character('Dot', { size: 0.8, skin: '#8d5a3c', hair: '#2c2026', style: 'afro', top: '#f2b632', bottom: '#3a4a86', voice: 'kid' }),
  baker: character('Papa', { size: 0.98, skin: '#8d5a3c', hair: '#2c2026', style: 'crop', top: '#5aa79a', bottom: '#453f6b', glasses: true, voice: 'deep' }),
};
const CANDLES = 6;                                                       // how old they are, 1 to 9
const SAYS = { arrives: '*hmm* Happy birthday!', sees: '*gasp* For me?', wish: '*mmm*', cheer: '*yay* You did it!', thanks: 'Thank you, Papa.' };
const COLOURS = { wall: '#e9a58c', floor: '#b97a56', rug: '#f0d08a', icing: '#fbf3e4', cake: '#d9739a', candle: ['#4a7fd8', '#f2b632', '#5aa79a'], paper: ['#dc4433', '#f2b632', '#5aa79a', '#4a7fd8', '#d9739a'] };
/* ---------------------------------- */

const DUR = 18, CUT = { cake: 4, wish: 7.5, cheer: 11.5, hug: 14.5 }, DOWN = 4.75, BLOW = 10.25;
usePalette({ wall: COLOURS.wall, roof: '#dc4433', accent: '#f2b632', wood: '#8a5a42', leaf: '#4f8f63', cream: '#fbf3e4', ink: '#3a3558' });
addMood('evening', { hemi: 0.42, keyI: 1.9, fillI: 0.7, night: 0.8 }, 'dusk');
export const settings = { radius: 5, thumb: 0.42, lens: 26, mood: 'evening', duration: DUR };

export default function scene(stage) {
  const r = rng(5);
  // ---- the room
  stage.add(model([...Array.from({ length: 9 }, (_, i) => ({ box: [8.4, 0.2, 0.7], at: [0, -0.2, -2.6 + i * 0.7], color: i % 2 ? COLOURS.floor : '#c3855f' })), { box: [8.4, 4.4, 0.3], at: [0, 0, -2.6], color: COLOURS.wall }, { box: [8.4, 0.2, 0.1], at: [0, 0, -2.42], color: '#fbf3e4' }], { boil: 0, wobble: 0.025 }));
  stage.add(model([{ drum: [1.9, 1.9, 0.03], color: COLOURS.rug }], { boil: 0, wobble: 0.015 })).position.set(0, 0, 0.3);
  stage.add(make([...move(window({ w: 1.1, h: 1.1 }), [-1.7, 1.05, -2.43]), ...move(sign({ kind: 'wall', icon: 'heart', w: 0.62, h: 0.5 }), [1.75, 1.35, -2.42])], { boil: 0.05 }));
  put(stage, bush({ pot: '#5aa79a' }), [-3, 0, -1.7], 0, 1.2); const fl = lamp({ kind: 'floor' }); put(stage, fl, [3, 0, -1.6], 0, 1.25); stage.lamp({ at: [3, fl.light[1] * 1.25, -1.6], by: 'always', power: 2.5, reach: 5 });
  put(stage, gift({ color: '#4a7fd8' }), [2.05, 0, -0.9], 0.4, 1.1); put(stage, gift({ color: '#dc4433', seed: 2 }), [2.5, 0, -0.45], -0.3, 0.8);
  // paper flags along the wall
  const flags = Array.from({ length: 13 }, (_, i) => { const x = -3.4 + i * 0.57, y = 2.55 - Math.sin((i % 6.5) / 6.5 * Math.PI) * 0.22; return { cut: [[[-0.17, 0], [0.17, 0], [0, -0.34]], 0.03], at: [x, y, -2.38], color: COLOURS.paper[i % 5] }; });
  stage.add(model(flags, { wobble: 0.008, boil: 0.2 }));

  // ---- the table, and the cake with its candles
  const kid = stage.add(WHO.star()), dad = stage.add(WHO.baker());
  const T = [0, 0, 0.55], top = 0.36 * Math.max(0.6, Math.min(1.15, kid.size / 0.76)),   // a table their size
     plate = [0.12, top + 0.02, T[2]];
  stage.add(model([{ drum: [0.44, 0.44, 0.06], at: [T[0], top - 0.05, T[2]], color: '#8fb7ae' }, { drum: [0.1, 0.16, top - 0.05], at: T, color: '#8a5a42' }], { wobble: 0.01 })).name = 'the table';
  const cake = new THREE.Group(); cake.name = 'the cake'; stage.add(cake);
  cake.add(model([{ drum: [0.27, 0.27, 0.025], color: '#5aa79a' }, { drum: [0.21, 0.21, 0.15], at: [0, 0.02, 0], color: COLOURS.cake }, { drum: [0.215, 0.215, 0.045], at: [0, 0.155, 0], color: COLOURS.icing }, ...Array.from({ length: 12 }, (_, i) => ({ ball: [0.04, 0.045, 0.04], at: [Math.cos(i / 12 * 6.283) * 0.195, 0.165, Math.sin(i / 12 * 6.283) * 0.195], color: COLOURS.icing }))], { wobble: 0.008 }));
  const n = Math.max(1, Math.min(9, CANDLES)), flames = Array.from({ length: n }, (_, i) => {
    const a = i / n * 6.283 + 0.5, R = n === 1 ? 0 : 0.115, at = [Math.cos(a) * R, 0.2, Math.sin(a) * R]; cake.add(model([{ drum: [0.016, 0.016, 0.1], at, color: COLOURS.candle[i % COLOURS.candle.length] }], { wobble: 0.002 }));
    const f = model([{ cone: [0.022, 0.065], at: [0, -0.02, 0], color: '#ffd27a', glow: true }], { wobble: 0.004 }); f.position.set(at[0], 0.335, at[2]); cake.add(f); return f;
  });
  const shine = stage.lamp({ at: [0, 0.9, 0.7], by: 'always', power: 1.1, reach: 3.2 }), warm = shine.color.clone();
  // paper bits when it is done
  const bits = scatter([{ box: [0.05, 0.012, 0.035], color: '#ffffff' }], Array.from({ length: 90 }, (_, i) => { const a = r() * 6.283, v = 0.5 + r() * 1.3; return { at: [0, 0, 0], v: [Math.cos(a) * v, 2.6 + r() * 1.7, Math.sin(a) * v * 0.7], spin: r() * 9, color: COLOURS.paper[i % 5] }; }), { boil: 0, wobble: 0.002 });
  stage.add(bits, (t) => { const u = t - BLOW - 1.3; bits.place((b) => { const slow = 1 - Math.exp(-u * 1.6), y = 0.7 + b.v[1] * slow * 0.62 - 0.42 * u * u * 0.6; return { scale: u > 0 && y > 0.03 ? 1 : 1e-4, at: [b.v[0] * slow, Math.max(0.03, y), 0.3 + b.v[2] * slow], rot: [u * b.spin, b.spin, u * 3] }; }); });

  // ---- who
  const K = [0, 0, -0.12];
  kid.position.set(...K); const S = [0.76, 0.42], way = [[2.7, 0.8], [1.6, 0.6], S], ARRIVE = 3.5;
  stage.say(dad, 1.4, SAYS.arrives, { feel: 'delighted' }); stage.say(kid, 5.35, SAYS.sees, { feel: 'awe' }); stage.say(kid, 8.6, SAYS.wish, { feel: 'content', heard: false });
  stage.say(dad, BLOW + 1.4, SAYS.cheer, { feel: 'delighted' }); const last = stage.say(kid, CUT.hug + 0.15, SAYS.thanks, { feel: 'love' }), HUG = Math.ceil((last.to + 0.15) * 12) / 12;
  const k = beats([[0, { lean: 0, blow: 0 }], [4.35, { lean: 0 }], [9.75, { lean: -0.12, blow: 0 }, { move: 0.4 }], [BLOW, { lean: 0.26, blow: 1 }, { move: 0.17, back: 0 }], [BLOW + 0.75, { lean: 0, blow: 0 }]]);
  stage.tick((t) => {
    const p = k(t); kid.tick(t); dad.tick(t); kid.position.set(...K); kid.rotation.y = 0;
    if (t < CUT.hug) {
      dad.walkTo(t, way, 0, ARRIVE); dad.turnTo(t, -0.9, DOWN + 0.6, 0.45); kid.strike({ lean: p.lean }); dad.strike({ lean: 0.3 * snap(t, DOWN - 0.45, { move: 0.35, back: 0, over: 0 }) * (1 - snap(t, DOWN + 0.35, { move: 0.3, back: 0, over: 0 })) });
      if (t < 1.2) kid.position.y = 0.09 * Math.abs(Math.sin(t * Math.PI / 0.4));                          // cannot wait
      if (t < CUT.cake) react(kid, t, 1.8, 'surprised', { seconds: 1.4 });
      react(kid, t, 5.2, 'awe', { seconds: 2 });
      if (t > CUT.wish && t < 9.6) kid.strike({ feel: 'content', place: ['clasp', 'clasp'], reach: snap(t, 8.0) }); else if (t >= 9.6 && t < BLOW + 0.8) kid.strike({ mouth: t < BLOW - 0.1 ? 'closed' : 'o', cheeks: 'puff', brows: 'up', eyes: 1 });
      react(kid, t, BLOW + 1.1, 'delighted', { seconds: 2.6 }); react(dad, t, BLOW + 1.35, 'delighted', { seconds: 2.4 });
      pass(t, cake, [{ who: dad, hand: 'both', hold: [0, 0.56, 0.4] }, { at: DOWN, to: plate }], { eyes: false });
      if (t < DOWN) dad.watch(t < 3 ? cake : kid, 0.7); else if (t < BLOW + 1) dad.watch(t < CUT.wish ? kid : cake, 0.8);
      if (t > 0.9 && t < 5) kid.watch(cake); else if (t < BLOW + 0.9) kid.watch(cake, t > 8 && t < 9.6 ? 0.25 : 0.8);
    } else {
      cake.position.set(...plate); dad.position.set(1.05, 0, -0.1); dad.rotation.y = -Math.PI / 2; place(dad, kid, 'hug'); const h = snap(t, HUG, { move: 0.42, back: 0, over: 0.06 });
      if (t < HUG) { kid.rotation.y -= 0.5; dad.rotation.y += 0.5; kid.watch(dad, 0.9); dad.watch(kid, 0.9); } hug(dad, kid, h, { side: -1 });
    }
    flames.forEach((f, i) => { const out = BLOW + 0.1 + i * 0.06, s = t < out ? 0.9 + 0.2 * Math.sin(t * 21 + i * 2.4) : 0; f.visible = s > 0; f.scale.set(1, s || 1, 1); f.rotation.x = -0.9 * smooth(out - 0.2, out, t); });
    shine.position.set(cake.position.x, cake.position.y + 0.55, cake.position.z + 0.1); shine.color.copy(warm).multiplyScalar((0.94 + 0.06 * Math.sin(t * 17)) * (1 - clamp01((t - BLOW - 0.1) / 0.4)));
  });

  // ---- sound, cameras, the plan
  stage.sound.music('cosy', { bpm: 92, key: 'G', lead: 'musicbox', level: 0.36 }); stage.sound.cue(DOWN, 'tap'); stage.sound.cue(BLOW, 'whoosh'); stage.sound.cue(BLOW + 1.3, 'pop'); stage.sound.cue(BLOW + 1.35, 'bell');
  const two = [kid, dad];
  stage.shot('bring', { ...frame(stage, [kid, dad, cake], { when: 2.2, from: -50, height: 7, fill: 0.84, clear: false }) });
  stage.shot('cake', { ...frame(stage, [kid.head, dad.head, cake], { when: 5.6, from: -24, height: 9, fill: 0.76, clear: false }) });
  stage.shot('wish', { ...frame(stage, [kid.head, cake], { when: 8.6, from: -54, height: 12, fill: 0.66, clear: false, tall: { fill: 0.82 } }), move: pushIn(0.1) });
  stage.shot('cheer', { ...frame(stage, two, { when: 12.6, from: -24, height: 6, fill: 0.76, clear: false }) });
  stage.shot('hug', { ...frame(stage, two, { when: HUG + 0.6, from: 4, height: 6, fill: 0.78, clear: false }), move: pushIn(0.12) });
  tabletop(stage, { clutter: 0.2 });
  const names = ['bring', 'cake', 'wish', 'cheer', 'hug'], at = [0, ...Object.values(CUT), DUR];
  stage.film(names.map((shot, i) => ({ shot, seconds: at[i + 1] - at[i] })));
  stage.plan([
    { who: dad, does: 'brings the cake', at: 2.6, react: kid, eye: cake, why: 'something is coming' },
    { who: dad, does: 'puts the cake down', at: DOWN, react: kid, eye: cake, why: 'it is for them' },
    { who: kid, does: 'blows the candles out', at: BLOW + 0.1, eye: cake, why: 'the wish' },
    { who: two, does: 'cheer', at: BLOW + 1.9, why: 'it worked' },
    { who: two, does: 'hug', at: HUG + 0.35, why: 'what the day was for' },
  ]);
}
