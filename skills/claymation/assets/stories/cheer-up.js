/*
STORY     cheer-up: somebody is having a bad day in the park. A friend turns up with something behind their back (17 s)
          1 alone 0-4 s   2 friend 4-8 s   3 gives 8-12 s   4 hug 12-17 s
FORMAT    reel and 1080p
*/
import { tabletop } from './lib/clay-table.js';
import { model, scatter, rng } from './lib/claykit.js';
import { snap, react } from './lib/clay-acting.js';
import { usePalette, put, make, tree, bush, bench, fence, crowd, spread, flower, cloud, lamp } from './lib/clay-props.js';
import { frame, pushIn } from './lib/clay-cameras.js';
import { place, arrive, pass, hug } from './lib/clay-duet.js';
import { character } from './lib/clay-cast.js';

/* ---------- change these ---------- */
// Somebody from the character maker: import wren from './cast/wren.js'; then  friend: wren
const WHO = {
  blue: character('Otis', { size: 0.92, skin: '#eeb995', hair: '#b5703a', style: 'bob', top: '#56609a', bottom: '#3a3558', scarf: '#8d8798', voice: 'grown' }),
  friend: character('Juno', { size: 0.88, skin: '#6b4129', hair: '#2c2026', style: 'ponytail', top: '#e0702b', bottom: '#3f6f63', hatColor: '#f2b632', gait: 'bouncy', voice: 'kid' }),
};
const PRESENT = { name: 'the flower', make: () => flower({ kind: 'daisy', size: 1, color: '#fbf3e4', centre: '#f2b632', leaf: '#5f8a4a' }), by: [0, 0.12, 0] };   // by: where it is held, in its own space
const SAYS = { alone: '*sigh*', calls: '*hmm* There you are!', gives: 'This is for you.', touched: '*aww* For me?', thanks: 'Thank you.' };
const COLOURS = { grass: '#a9b46a', path: '#e6cfa8', leaves: ['#d8702f', '#e8a23a', '#c4492f'], bench: '#8a5a42' };
/* ---------------------------------- */

const DUR = 17, CUT = { friend: 4, gives: 8, hug: 12 }, ARRIVE = 6.2, GIVE = 9.4;
usePalette({ leaf: COLOURS.leaves[0], wood: COLOURS.bench, roof: '#c4492f', accent: '#f2b632', cream: '#fbf3e4', ground: COLOURS.grass, ink: '#3a3558' });
export const settings = { radius: 7, thumb: 0.42, lens: 26, mood: 'golden', duration: DUR };

export default function scene(stage) {
  const r = rng(7);
  // ---- the park in autumn
  stage.add(model([{ box: [15, 0.3, 11], at: [0, -0.3, 0], color: COLOURS.grass }, { box: [15, 0.03, 1.9], at: [0, -0.012, 0.75], color: COLOURS.path }], { boil: 0, wobble: 0.025 }));
  stage.add(crowd((s) => tree({ leaf: COLOURS.leaves[s % 3], seed: s }), [[-5.4, -3, 1.4], [-3.4, -3.8, 1.2], [-1.2, -3.4, 1.45], [1.5, -3.9, 1.25], [3.6, -3.1, 1.5], [5.8, -3.6, 1.2], [-6.4, -0.8, 1.1], [6.5, -0.9, 1.2]].map(([x, z, k]) => ({ at: [x, 0, z], rot: r() * 6, scale: k })), { sway: 0.02 }));
  put(stage, bench({ w: 1.5 }), [-0.75, 0, -0.75]); put(stage, lamp({ kind: 'post', h: 1.9 }), [1.7, 0, -1.1]); put(stage, fence({ length: 5 }), [0.4, 0, -2.2]);
  put(stage, bush({ leaf: '#6f8a4a' }), [-3, 0, -1.2], 0, 1.2); put(stage, bush({ leaf: '#6f8a4a', seed: 3 }), [3.6, 0, -1.3], 1, 1.1);
  stage.add(scatter([{ ball: [0.075, 0.014, 0.05], color: '#ffffff', detail: 0.6 }], spread({ n: 130, x: [-6.5, 6.5], z: [-2.6, 4.6], gap: 0.22, seed: 4 }).map((p, i) => ({ at: [p.at[0], 0.02, p.at[2]], rot: r() * 6, scale: 0.8 + r() * 0.6, color: COLOURS.leaves[i % 3] })), { boil: 0, wobble: 0.004 }));
  // leaves that fall, one at a time
  const fall = Array.from({ length: 16 }, (_, i) => ({ at: [0, 0, 0], x: -4 + r() * 8, z: -1.8 + r() * 2.6, ph: r() * 5, color: COLOURS.leaves[i % 3] })), leaves = scatter([{ ball: [0.07, 0.014, 0.045], color: '#ffffff', detail: 0.6 }], fall, { boil: 0, wobble: 0.004 });
  stage.add(leaves, (t) => leaves.place((l) => { const u = ((t + l.ph) % 5) / 5; return { at: [l.x + Math.sin(u * 12 + l.ph) * 0.25, 2.5 * (1 - u) + 0.03, l.z], rot: [Math.sin(u * 14) * 0.6, u * 7, Math.cos(u * 11) * 0.5], scale: u < 0.04 ? 1e-4 : 1 }; }));

  // ---- the two of them
  const sad = stage.add(WHO.blue()), pal = stage.add(WHO.friend()), gift = stage.add(make(PRESENT.make())); gift.name = PRESENT.name;
  sad.position.set(0.5, 0, 0.75); sad.rotation.y = -Math.PI / 2; const slow = [[1.05, 0.85], [0.5, 0.75]], way = arrive(sad, pal, 'give', [-3.1, 1.1]), end = way[way.length - 1];
  stage.say(sad, 1.3, SAYS.alone, { feel: 'sad' }); stage.say(pal, 5.3, SAYS.calls, { feel: 'delighted' }); stage.say(pal, 8.2, SAYS.gives, { feel: 'shy' }); stage.say(sad, GIVE + 0.55, SAYS.touched, { feel: 'awe' });
  const last = stage.say(sad, CUT.hug + 0.2, SAYS.thanks, { feel: 'love' }), HUG = Math.ceil((last.to + 0.15) * 12) / 12;
  const behind = [-0.02, 0.44, -0.3], show = [0.05, 0.62, 0.36];
  stage.tick((t) => {
    sad.tick(t); pal.tick(t); sad.position.set(0.5, 0, 0.75);
    if (t < CUT.hug) {
      gift.rotation.set(0, 0, 0);
      const s = snap(t, 8.5, { move: 0.33, back: 0, over: 0 }), has = t >= GIVE;                                                  // out from behind their back
      sad.walkTo(t, slow, 0, 1.4); sad.turnTo(t, -0.45, 1.4, 0.4); sad.turnTo(t, -1.15, 5.9, 0.6); pal.walkTo(t, way, 3.5, ARRIVE); pal.turnTo(t, 1.05, ARRIVE + 0.5, 0.4); pal.visible = t > CUT.friend - 0.6;
      if (t < CUT.friend + 1) sad.strike({ feel: 'sad', lean: 0.12, nod: 0.16 }); else if (t < 8.4) sad.strike({ brows: 'worried', mouth: 'closed' });
      react(sad, t, 8.6, 'surprised', { seconds: 0.8, size: 0.6, hands: false }); react(sad, t, GIVE + 0.7, 'love', { seconds: 3, hands: false }); react(pal, t, GIVE + 0.9, 'proud', { seconds: 3, hands: false });
      pass(t, gift, [{ who: pal, hand: 1, by: PRESENT.by, hold: behind.map((v, i) => v + (show[i] - v) * s) }, { who: sad, at: GIVE, by: PRESENT.by, hold: [0.08, 0.62, 0.32] }], { eyes: false }); gift.visible = pal.visible;
      if (t < 5.4) sad.watch([0.1, 0, 1.6], 0.5); else if (t < 8.4) sad.watch(pal, 0.85); else sad.watch(t < GIVE + 1.6 ? gift : pal, 0.8);
      pal.watch(sad, 0.8);
    } else {
      sad.rotation.y = -Math.PI / 2; place(sad, pal, 'hug'); const h = snap(t, HUG, { move: 0.42, back: 0, over: 0.06 }); gift.visible = true; gift.position.set(-0.45, 0.4, -0.62); gift.rotation.set(0, 0.4, Math.PI / 2);   // it waits on the bench
      if (t < HUG) { pal.rotation.y -= 0.5; sad.rotation.y += 0.5; pal.watch(sad, 0.9); sad.watch(pal, 0.9); } pal.strike({ mouth: 'grin' }); hug(sad, pal, h, { side: -1 });
    }
  });
  for (const [x, y, z, s] of [[-3.6, 3.4, -4.2, 0.9], [2.6, 3.8, -4.4, 1.1]]) put(stage, cloud({ size: s }), [x, y, z]);

  // ---- sound, cameras, the plan
  stage.sound.ambience('wind', { level: 0.16, amount: 0.2 }); stage.sound.music('cosy', { bpm: 80, key: 'D', lead: 'musicbox', level: 0.34 }); stage.sound.cue(8.5, 'whoosh'); stage.sound.cue(GIVE + 0.1, 'bell');
  const two = [pal, sad];
  stage.shot('alone', { ...frame(stage, sad, { when: 1.8, from: -20, height: 6, fill: 0.56, clear: false, tall: { fill: 0.66 } }), move: pushIn(0.1) });
  stage.shot('friend', { ...frame(stage, two, { when: 5.7, from: 12, height: 7, fill: 0.74, clear: false }) });
  stage.shot('gives', { ...frame(stage, [pal.head, sad.head, gift], { when: GIVE, from: -16, height: 5, fill: 0.8, clear: false }) });
  stage.shot('hug', { ...frame(stage, two, { when: HUG + 0.6, from: 12, height: 6, fill: 0.78, clear: false }), move: pushIn(0.12) });
  tabletop(stage, { backdrop: 'sky', clutter: 0.15 });
  const names = ['alone', 'friend', 'gives', 'hug'], at = [0, ...Object.values(CUT), DUR];
  stage.film(names.map((shot, i) => ({ shot, seconds: at[i + 1] - at[i] })));
  stage.plan([
    { who: sad, does: 'sighs', at: 1.7, why: 'we see that something is wrong' },
    { who: pal, does: 'comes over, hiding something', at: 5.8, react: sad, why: 'someone noticed' },
    { who: pal, does: 'gives the flower', at: GIVE, react: sad, eye: gift, why: 'a small thing' },
    { who: two, does: 'hug', at: HUG + 0.35, why: 'and it helped' },
  ]);
}
