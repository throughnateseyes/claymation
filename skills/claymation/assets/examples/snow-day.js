/*
SUBJECT   a kid brings their gran a mug of cocoa through the snow, and gets a bun and a hug for it
ICONS     footprints across fresh snow | a green mug | a round bun with bites out of it | a cottage with a lit window | a tree stump for a table | a snowman | a dog
HERO      the kid and the gran. The mug is what the eye follows
PALETTE   snow #eaf0fd | shade of the snow #b9c6e6 | wall #d98a5b | roof #56609a | pine #2f7a5c | kid's red #dc4433 | gran's plum #7a5aa8 | mug green #2f9e74
MOOD      golden: low warm sun, long blue shadows
SCALE     toy
STORY     someone cold wants something warm, but it is on the far side of the snow, so a kid carries it there
          1 walk   0-4.2 s      the kid hurries over with the mug; a print is left at every step
          2 give   4.2-7.8 s    gran takes it. Both hold it for a moment
          3 sip    7.8-10.8 s   she drinks; the kid waits for the verdict
          4 bun    10.8-14.2 s  three bites and the bun is gone
          5 hug    14.2-18.6 s  mug down, arms round
FORMAT    reel and 1080p
Shows: two people acting together (clay-duet.js), a character kept in one piece (clay-cast.js), prints and bites (clay-marks.js), and a plan the film is checked against (stage.plan).
*/
import { tabletop } from './lib/clay-table.js';
import { model, scatter, rng, lerp, smooth } from './lib/claykit.js';
import { beats } from './lib/clay-acting.js';
import { usePalette, put, make, tree, house, fence, lamp, crowd, spread, snowman, snow, dog, cup, bread, steam } from './lib/clay-props.js';
import { frame, establishing, pushIn, follow } from './lib/clay-cameras.js';
import { arrive, pass, hug } from './lib/clay-duet.js';
import { footprints, eaten } from './lib/clay-marks.js';
import { character } from './lib/clay-cast.js';

usePalette({ leaf: '#2f7a5c', wood: '#8a5a42', roof: '#56609a', wall: '#d98a5b', cream: '#fbf3e4', glow: '#ffc46b', ink: '#3a3558' });
const SNOW = '#eaf0fd', DUR = 18.6;

// In a project of your own these two live in cast/pip.js and cast/nana.js: node scripts/cast.mjs save <project> pip
const pip = character('Pip', { size: 0.72, skin: '#f2c7a5', hair: '#5a3422', style: 'braids', top: '#dc4433', bottom: '#3a4a86', scarf: '#f2b632', gait: 'bouncy' });
const nana = character('Nana', { size: 1, skin: '#eeb995', hair: '#ece0d4', style: 'bun', top: '#7a5aa8', bottom: '#453f6b', glasses: true, gait: 'shuffle' });

export const settings = { radius: 7, thumb: 0.42, lens: 26, mood: 'golden', duration: DUR };

export default function scene(stage) {
  const r = rng(4);
  // ---- the yard: fresh snow, drifts at the edges, a cottage with its lamp on
  stage.add(model([{ box: [15, 0.3, 11], at: [0, -0.3, 0], color: SNOW }], { boil: 0, wobble: 0.025 }));
  const clear = (x, z) => z > -1.3 && z < 3.4 && Math.abs(x) < 5;
  stage.add(scatter([{ ball: [0.7, 0.15, 0.55], color: SNOW, detail: 1.4 }], spread({ n: 46, x: [-7, 7], z: [-5, 5], gap: 0.5, seed: 6 }).filter((p) => !clear(p.at[0], p.at[2])), { boil: 0, wobble: 0.03 }));
  put(stage, house({ kind: 'cottage', wall: '#d98a5b', roof: '#56609a', shutters: '#2f7a5c', snow: SNOW, seed: 3 }), [2.5, 0, -3], -0.25, 1.75);
  stage.lamp({ at: [2.2, 1.1, -1.5], power: 5, reach: 4 });
  put(stage, lamp({ kind: 'post', h: 1.9, snow: SNOW }), [-0.9, 0, -2.2]);
  put(stage, fence({ length: 3.4, color: '#fbf3e4' }), [-3.4, 0, -2.5]);
  stage.add(crowd((s) => tree({ kind: 'pine', snow: SNOW, leaf: '#2f7a5c', seed: s }), [[-5.6, -3.6, 1.3], [-4.3, -4, 1], [-2.4, -4.1, 1.25], [-0.6, -4.2, 1.05], [5.2, -3.2, 1.3], [6.2, -1.6, 1.05], [-6.3, -1.6, 1.1], [6.3, 1.4, 1.2], [-6.5, 1.9, 0.9]].map(([x, z, k]) => ({ at: [x, 0, z], rot: r() * 6, scale: k })), { sway: 0.02 }));
  const sm = stage.add(snowman({ size: 0.85 })); sm.position.set(-2.6, 0, -1.5); sm.rotation.y = 0.5;

  // ---- the two of them, and the stump they use as a table
  const gran = stage.add(nana()), kid = stage.add(pip()), pup = stage.add(dog({ pose: 'sit', size: 0.8 }));
  gran.position.set(1.2, 0, 0.6); gran.rotation.y = -Math.PI / 2; pup.position.set(-0.2, 0, -0.35); pup.rotation.y = 0.5; pup.name = 'Biscuit';
  const way = arrive(gran, kid, 'give', [-3.3, 2.1]), end = way[way.length - 1], ARRIVE = 4.1, near = arrive(gran, kid, 'hug', [end[0], end[2]]);   // near: one more step in, for the hug
  stage.add(footprints(kid, { path: way, from: 0, to: ARRIVE, color: '#b3c1e4' }));
  const top = 0.36, st = [(gran.position.x + end[0]) / 2 - 0.06, 0, 0.2];
  stage.add(model([{ drum: [0.23, 0.27, top], at: st, color: '#8a5a42' }, { drum: [0.2, 0.2, 0.03], at: [st[0], top - 0.012, st[2]], color: '#e3b98a' }, { ball: [0.36, 0.06, 0.34], at: [st[0], 0, st[2]], color: SNOW }], { wobble: 0.012 }));
  const mug = stage.add(make(cup({ color: '#2f9e74' }))), bun = stage.add(eaten(bread({ kind: 'bun', size: 1.15 }), 2, { side: -1 })); mug.name = 'the mug'; bun.name = 'the bun';
  mug.position.set(st[0] + 0.11, top + 0.02, st[2] + 0.03); bun.position.set(st[0] - 0.09, top + 0.02, st[2] + 0.05);
  const hot = steam({ at: [0, 0.12, 0], size: 0.35 }); mug.add(hot); stage.tick((t) => hot.tick?.(t));

  // ---- the acting: a pose, a hold, the next pose
  const she = beats([[0, { sip: 0, hug: 0, mouth: 'smile', brows: 'rest', lean: 0 }], [2.2, { lean: 0.08, mouth: 'open', brows: 'up' }], [4.6, { mouth: 'smile' }],
    [8.9, { sip: 1, lean: -0.08 }, { move: 0.4 }], [9.9, { sip: 0, lean: 0.05, mouth: 'grin' }, { move: 0.3 }], [12.4, { mouth: 'open' }], [13.2, { mouth: 'grin' }], [15.9, { hug: 1, lean: 0 }, { move: 0.4 }]]);
  const they = beats([[0, { bite: 0, hop: 0, mouth: 'smile' }], [5.9, { mouth: 'grin' }], [8.3, { mouth: 'closed' }], [11.0, { mouth: 'grin', hop: 1 }, { move: 0.17, back: 0.3 }], [11.25, { hop: 0 }, { move: 0.17, back: 0 }],
    [11.95, { bite: 1, mouth: 'open' }, { move: 0.25 }], [12.35, { bite: 0, mouth: 'closed' }, { move: 0.25 }], [12.7, { bite: 1, mouth: 'open' }, { move: 0.25 }], [13.05, { bite: 0, mouth: 'closed' }, { move: 0.25 }], [13.4, { bite: 1, mouth: 'open' }, { move: 0.25 }], [13.75, { bite: 0, mouth: 'grin' }, { move: 0.25 }]]);
  stage.tick((t) => {
    const g = she(t), k = they(t), mix = (a, b, u) => a.map((v, i) => lerp(v, b[i], u));
    gran.tick(t); kid.tick(t); pup.tick(t);
    kid.walkTo(t, way, 0, ARRIVE); if (t < 15) { kid.turnTo(t, 1.2, 4.3, 0.5); if (t > 10.8) { kid.rotation.y = 0.5; kid.turnTo(t, 1.2, 14.3, 0.5); } gran.turnTo(t, -1.2, 4.6, 0.5); } else { gran.rotation.y = -1.2; gran.turnTo(t, -Math.PI / 2, 15, 0.5); if (t < 15.45) { kid.rotation.y = 1.2; kid.turnTo(t, Math.PI / 2, 15, 0.4); } else kid.walkTo(t, near, 15.45, 15.95); }   // turned a little to the lens while they talk, square on for the hug
    gran.strike({ lean: g.lean, mouth: g.mouth, brows: g.brows }); kid.strike({ lift: 0, mouth: k.mouth, squash: -0.06 * k.hop }); kid.body.position.y += 0.07 * k.hop;
    if (t < 5) gran.watch(kid);
    // things move first, then whoever looks at them
    pass(t, mug, [{ who: kid, hand: 'both', hold: [0, 0.6, 0.36] }, { who: gran, at: 5.9, hand: 0, hold: mix([0.12, 0.55, 0.31], [0.03, 0.87, 0.31], g.sip) }, { at: 14.9, to: [st[0] + 0.11, top + 0.02, st[2] + 0.03] }]);
    if (t < 4.9) kid.watch(t % 2 < 0.7 ? mug : gran, smooth(0, 0.2, t));
    if (g.sip > 0.5) gran.face.act({ lids: 'shut', mouth: 'round' });
    if (t > 7.6 && t < 11.2) kid.watch(gran);
    kid.take(t, bun, { at: 11.5, until: 13.9, hand: 1, palm: [1, -0.7, 0.1], hold: mix([0.1, 0.62, 0.34], [0.1, 0.83, 0.31], k.bite) }); if (t >= 10.9 && t < 14.6) gran.watch(kid, 1);
    pup.watch(t < 11 || t > 13.7 ? kid : bun, 1); if (t > 12.1 && t < 13.65) pup.face.act({ mouth: 'open', brows: 'up' }); if (t > 13.65 && t < 15.6) pup.face.act({ mouth: 'sad', brows: 'up' });
    bun.eat(t, [12.33, 13.08]); bun.visible = t < 13.65;
    if (t > 14.2) { gran.watch(t < 15.1 ? mug : kid, 1 - g.hug); kid.watch(gran, 1 - g.hug); }
    hug(gran, kid, g.hug, { side: -1 });
  });

  // ---- weather, cameras, the plan
  stage.add(snow({ x: [-7, 7], z: [-5, 5], n: 170, top: 5 }));
  const two = [gran, kid];
  stage.shot('walk', { ...frame(stage, [kid, mug], { when: 2.4, from: 48, height: 9, fill: 0.56, clear: false }), move: follow(kid), seconds: 4.2 });
  stage.shot('give', { ...frame(stage, two, { when: 5.9, from: 'front', height: 7, fill: 0.86, clear: false }), seconds: 3.6 });
  stage.shot('sip', { ...frame(stage, gran.head, { when: 9.1, from: -48, height: 5, fill: 0.5 }), seconds: 3 });
  stage.shot('bun', { ...frame(stage, [kid.head, pup.head, bun], { when: 12.3, from: 6, height: 7, fill: 0.52, clear: false, tall: { fill: 0.72, aim: [-0.34, 0] } }), seconds: 3.4 });
  stage.shot('hug', { ...frame(stage, two, { when: 16.2, from: -14, height: 7, fill: 0.78, clear: false }), move: pushIn(0.12), seconds: 4.4 });
  stage.shot('wide', establishing(stage));
  tabletop(stage, { backdrop: 'sky', clutter: 0.15 });
  stage.film([{ shot: 'walk', seconds: 4.2 }, { shot: 'give', seconds: 3.6 }, { shot: 'sip', seconds: 3 }, { shot: 'bun', seconds: 3.4 }, { shot: 'hug', seconds: 4.4 }]);
  stage.plan([
    { who: kid, does: 'hurries over with the mug', at: 2, eye: mug, why: 'someone wants to give something' },
    { who: gran, does: 'takes the mug', at: 5.9, react: kid, eye: mug, why: 'the gift arrives' },
    { who: gran, does: 'takes a sip', at: 9.1, eye: mug, why: 'was it worth the walk?' },
    { who: kid, does: 'bites the bun', at: 12.3, react: pup, eye: bun, why: 'the reward, and the joke' },
    { who: [gran, kid], does: 'hug', at: 16.1, why: 'what it was all for' },
  ]);
}
