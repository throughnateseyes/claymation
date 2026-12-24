/*
STORY     new-pet: a box with a bow will not keep still. The lid goes up, on somebody's head (17.5 s)
          1 box 0-4 s   2 open 4-7 s   3 meet 7-11 s   4 friends 11-17.5 s
FORMAT    reel and 1080p
*/
import { tabletop } from './lib/clay-table.js';
import { THREE, model, lerp, clamp01 } from './lib/claykit.js';
import { snap, react } from './lib/clay-acting.js';
import { usePalette, put, make, move, window, sign, bush, lamp, dog, cat } from './lib/clay-props.js';
import { frame, pushIn } from './lib/clay-cameras.js';
import { place, stroke } from './lib/clay-duet.js';
import { character } from './lib/clay-cast.js';

/* ---------- change these ---------- */
// Somebody from the character maker: import wren from './cast/wren.js'; then  kid: wren
const WHO = { kid: character('Teo', { size: 0.8, skin: '#c98a5e', hair: '#4a2c22', style: 'curly', top: '#4a7fd8', bottom: '#8a5a42', scarf: null, voice: 'kid' }) };
const PET = { name: 'Waffles', make: () => dog({ size: 0.72, fur: '#e3b37c', ears: '#a8693f', patch: '#c98a5e' }) };          // or cat({ size: 0.72, fur: '#8d8798' })
const SAYS = { box: '*whine*', wonders: '*hmm* Who is in there?', sees: '*gasp* A puppy!', hello: '*woof* *woof*', names: 'Hello, Waffles.', end: '*aww* Best day ever.' };
const COLOURS = { wall: '#8fb7ae', floor: '#b97a56', rug: '#f0d9a8', box: '#dc4433', ribbon: '#fbf3e4' };
/* ---------------------------------- */

const DUR = 17.5, CUT = { open: 4, meet: 7, friends: 11 }, POP = 5, OFF = 6, JUMP = 11.6;
usePalette({ wall: COLOURS.wall, roof: '#dc4433', accent: '#f2b632', wood: '#8a5a42', leaf: '#4f8f63', cream: '#fbf3e4', ink: '#3a3558' });
export const settings = { radius: 5, thumb: 0.42, lens: 26, mood: 'morning', duration: DUR };

export default function scene(stage) {
  // ---- the room
  stage.add(model([...Array.from({ length: 9 }, (_, i) => ({ box: [8.4, 0.2, 0.7], at: [0, -0.2, -2.6 + i * 0.7], color: i % 2 ? COLOURS.floor : '#c3855f' })), { box: [8.4, 4.2, 0.3], at: [0, 0, -2.6], color: COLOURS.wall }, { box: [8.4, 0.2, 0.1], at: [0, 0, -2.42], color: '#fbf3e4' }], { boil: 0, wobble: 0.025 }));
  stage.add(model([{ drum: [2, 2, 0.03], color: COLOURS.rug }, { drum: [1.7, 1.7, 0.035], color: '#e3a86f' }, { drum: [1.55, 1.55, 0.04], color: COLOURS.rug }], { boil: 0, wobble: 0.015 })).position.set(0, 0, 0.3);
  stage.add(make([...move(window({ w: 1.3, h: 1.2 }), [1.5, 1.05, -2.43]), ...[0.62, 2.38].map((x) => ({ box: [0.34, 1.6, 0.12], at: [x, 0.92, -2.36], color: '#f2b632' })), ...move(sign({ kind: 'wall', icon: 'star', w: 0.62, h: 0.5 }), [-1.5, 1.4, -2.42])], { boil: 0.05 }));
  put(stage, bush({ pot: '#f2b632' }), [-3.1, 0, -1.7], 0, 1.3); put(stage, lamp({ kind: 'floor' }), [3.2, 0, -1.7], 0, 1.2);

  // ---- the box, its lid, and who is in it
  const B = [0.38, 0, 0.45], [W, H, D, w] = [0.56, 0.3, 0.52, 0.035], box = new THREE.Group(); box.name = 'the box'; stage.add(box);
  box.add(model([{ box: [W, 0.03, D], color: COLOURS.box }, ...[-1, 1].flatMap((s) => [{ box: [w, H, D], at: [s * (W - w) / 2, 0, 0], color: COLOURS.box }, { box: [W, H, w], at: [0, 0, s * (D - w) / 2], color: COLOURS.box }, { box: [0.09, H + 0.004, 0.012], at: [0, 0, s * (D / 2 + 0.002)], color: COLOURS.ribbon }])], { wobble: 0.008 }));
  const bow = [-1, 1].map((s) => ({ ball: [0.1, 0.06, 0.045], at: [s * 0.085, 0.115, 0], rot: [0, 0, s * 0.4], color: COLOURS.ribbon })), lid = stage.add(model([{ box: [W + 0.06, 0.08, D + 0.06], color: COLOURS.box }, { box: [0.09, 0.084, D + 0.066], color: COLOURS.ribbon }, ...bow, { ball: 0.045, at: [0, 0.105, 0], color: COLOURS.ribbon }], { wobble: 0.008 }));
  lid.name = 'the lid'; lid.position.set(B[0], H, B[2]);
  const kid = stage.add(WHO.kid()), pup = stage.add(PET.make()); pup.name = PET.name; pup.pose = 'sit';

  // ---- what they say
  stage.say(pup, 0.45, SAYS.box); stage.say(kid, 1.9, SAYS.wonders, { feel: 'worried' }); stage.say(kid, OFF + 0.1, SAYS.sees, { feel: 'surprised' });
  const hi = stage.say(pup, 7.5, SAYS.hello); stage.say(kid, hi.to + 0.4, SAYS.names, { feel: 'love' }); stage.say(kid, 14.2, SAYS.end, { feel: 'love' });
  // how much the box shakes: again and again, and once more before the lid goes up
  const SHAKES = [0.08, 1.4, 3.2, 4.45], shake = (t) => SHAKES.reduce((s, a) => s + (t > a && t < a + 0.5 ? Math.sin((t - a) * 26) * (1 - (t - a) / 0.5) : 0), 0);

  stage.tick((t) => {
    kid.tick(t); pup.tick(t); const q = shake(t), side = [-0.34, 0.42];
    box.position.set(B[0] + q * 0.02, Math.abs(q) * 0.035, B[2]); box.rotation.z = q * 0.07; lid.position.set(B[0], H, B[2]); lid.rotation.z = 0;
    kid.position.set(side[0], 0, side[1]); kid.rotation.y = 1.0;
    // the puppy: down in the box, up over the edge, then out on the rug
    const up = snap(t, POP, { move: 0.25, back: 0, over: 0.2 }), j = clamp01((t - JUMP) / 0.42), out = [0.5, 0, 1.08]; pup.visible = t > POP - 0.1; pup.wag = t > 7 ? 1 : 0;
    pup.position.set(lerp(B[0], out[0], j), lerp(lerp(-0.36, 0.2, up), 0, j) + Math.sin(j * Math.PI) * 0.4, lerp(B[2], out[2], j)); pup.rotation.y = lerp(-0.35, -0.15, j);
    // the lid: up on the puppy's head like a hat, then it slides off the far side
    if (t >= POP) { const f = clamp01((t - OFF) / 0.42), tall = 0.62 * pup.size + 0.02; lid.position.set(lerp(B[0], 1.32, f), Math.max(H, pup.position.y + tall) * (1 - f * f) + Math.sin(f * Math.PI) * 0.12, lerp(B[2], 0.1, f)); lid.rotation.z = lerp(0.12 + 0.05 * Math.sin(t * 9), 0, f) - Math.sin(f * Math.PI) * 0.7; }
    if (t < CUT.friends) {
      if (t < 3.9) react(kid, t, 0.3, 'surprised', { seconds: 0.9, size: 0.7 }); react(kid, t, POP + 0.1, 'surprised', { seconds: 1.8 });
      react(kid, t, 7.9, 'love', { seconds: 2.8 }); if (t > POP && t < POP + 1.8) pup.face.act({ brows: 'up', mouth: 'open', eyes: 'wide' });
      if (t < POP) { lid.position.y += Math.abs(q) * 0.05; lid.rotation.z = q * 0.09; }
      kid.watch(t < POP ? box : pup, 0.9); if (t > OFF) pup.watch(kid, 0.85);
    } else {
      const now = pup.position.clone(); pup.position.set(...out); place(pup, kid, 'stroke', { side: -1 }); kid.rotation.y -= 0.15; pup.position.copy(now);   // the kid stands where the puppy will land
      react(kid, t, 13.9, 'love', { seconds: 4, hands: false }); react(pup, t, 13.2, 'content', { seconds: 5 });
      kid.watch(pup, 0.8); if (t < 12.8) pup.watch(kid, 0.7); stroke(t, kid, pup, snap(t, 12.8, { back: 0, over: 0 }));
    }
  });

  // ---- sound, cameras, the plan
  stage.sound.music('cosy', { bpm: 96, key: 'C', lead: 'musicbox', level: 0.34 }); for (const a of SHAKES) stage.sound.cue(a, 'tap'); stage.sound.cue(POP, 'pop'); stage.sound.cue(OFF + 0.4, 'tap'); stage.sound.cue(JUMP + 0.42, 'tap');
  stage.shot('box', { ...frame(stage, [kid, box, lid], { when: 1.2, from: 6, height: 10, fill: 0.76, clear: false }) });
  stage.shot('open', { ...frame(stage, [kid.head, pup.head, lid], { when: POP + 0.6, from: 40, height: 9, fill: 0.84, clear: false }) });
  stage.shot('meet', { ...frame(stage, [kid.head, pup], { when: 8.4, from: -4, height: 7, fill: 0.84, clear: false }), move: pushIn(0.08) });
  stage.shot('friends', { ...frame(stage, [kid, pup], { when: 13.6, from: 40, height: 6, fill: 0.78, clear: false }), move: pushIn(0.12) });
  tabletop(stage, { clutter: 0.2 });
  const names = ['box', 'open', 'meet', 'friends'], at = [0, ...Object.values(CUT), DUR];
  stage.film(names.map((shot, i) => ({ shot, seconds: at[i + 1] - at[i] })));
  stage.plan([
    { who: box, does: 'shakes by itself', at: 1.6, react: kid, why: 'something is alive in there' },
    { who: pup, does: 'pops up with the lid on their head', at: POP + 0.4, react: kid, why: 'the surprise' },
    { who: kid, does: 'falls in love', at: 8.4, react: pup, why: 'they look at each other' },
    { who: kid, does: 'strokes the puppy', at: 13.4, react: pup, why: 'friends for life' },
  ]);
}
