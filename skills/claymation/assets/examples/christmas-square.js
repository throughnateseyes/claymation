/*
SUBJECT   a snowy village square at blue hour: a giant lit Christmas tree, and kids playing round it
ICONS     the tree with warm lights and a gold star | gabled shops with glowing windows and snowy roofs | a church spire |
          a lamp post with a wreath and red bow | a snowman in a top hat and red scarf | kids in bobble hats | snow forts |
          presents | falling snow | a cocoa stall
HERO      the tree (clip 1), then the kids (clips 2 and 3)
PALETTE   snow #e6edfd | cobble #8d93c4 | pine #1f7a55 | brick #b9523f | cream #f6efe2 | slate blue #56609a | glow #ffc46b |
          accent red #d8323c (scarves, bows, hats) | gold #f2c230 (the star and garland only)
MOOD      blue hour (a custom dusk: deeper blue sky, pink horizon, lamps on)
SCALE     toy
SHOTS     tree (orbit, focus on the tree) | fight (both kids, focus between them) | snowman (snowman and two kids) | wide | bts
LIFE      lights twinkle, snow falls, snowballs fly, string lights swing, a kid rolls a ball; faces: five kids, the snowman
STORY     1 tree     0-5 s    slow orbit round the tree, lights twinkling            wind
          2 fight    5-10 s   two kids behind snow walls trade snowballs; one hits    whoosh, squish
          3 snowman  10-15 s  the head goes on, then the carrot, then the hat         squish, pop, tap
          4 bts      15-17 s  pull back: the square is a clay set on a desk
FORMAT    reel and 1080p
*/
import { tabletop } from './lib/clay-table.js';
import { THREE, model, scatter, wave, smooth, bump, popIn, squash, rng, lerp, toss } from './lib/claykit.js';
import { physics, lob, burst } from './lib/clay-physics.js';
import { beats, jiggle } from './lib/clay-acting.js';
import { usePalette, put, tone, tree as treeProp, house, shop, lamp, lanterns, bench, stall, figure, person, crowd, steam, snow, snowman } from './lib/clay-props.js';
import { frame, establishing, orbit, pushIn, dolly, overShoulder } from './lib/clay-cameras.js';

const P = usePalette({ ground: '#dfe8fb', leaf: '#1f7a55', wood: '#7a4a35', wall: '#b9523f', roof: '#a8433a', accent: '#d8323c', cream: '#f6efe2', ink: '#2b2540', sky: '#5a6fb8', glow: '#ffc46b', skin: '#f2c7a5', stone: '#aab3d6' });
const SNOW = '#e6edfd', GOLD = '#f2c230', RED = '#d8323c', DUR = 17, COTTON = 'cotton';
// blue hour: dusk with a deeper blue sky, a pink horizon and the lamps nearly full on
const BLUEHOUR = { from: 'dusk', top: '#27337c', bot: '#e79ab0', haze: '#f0b0bd', sky: '#8f9ff2', ground: '#8d9cd6', hemi: 0.44, key: '#ffb48c', keyI: 1.7, fill: '#7d8dff', fillI: 0.95, rim: '#ff9fc0', rimI: 1.2, night: 0.85, lift: '#222a68', amb: 0.62 };
export const settings = { radius: 11, thumb: 0.42, lens: 26, mood: BLUEHOUR, duration: DUR };

export default function scene(stage) {
  const r = rng(7);

  // ---- the ground: snow, a cobbled ring round the tree, drifts
  stage.add(model([{ box: [24, 0.3, 17], at: [0, -0.3, 0], color: SNOW }, { drum: [3.5, 3.5, 0.05], at: [0, -0.02, 0], color: '#8d93c4' }, { box: [2.4, 0.05, 6], at: [0, -0.02, 5.4], color: '#8d93c4' }], { boil: 0, wobble: 0.04 }));
  const cob = []; for (let i = 0; i < 230; i++) { const a = r() * 6.283, d = 1.3 + r() * 2.1; cob.push({ at: [Math.cos(a) * d, 0.03, Math.sin(a) * d], rot: r() * 3, scale: 0.7 + r() * 0.6, color: r() < 0.5 ? '#ffffff' : '#d9dcf5' }); }
  for (let i = 0; i < 70; i++) cob.push({ at: [(r() - 0.5) * 2.1, 0.03, 3.6 + r() * 4.6], rot: r() * 3, scale: 0.7 + r() * 0.6, color: r() < 0.5 ? '#ffffff' : '#d9dcf5' });
  stage.add(scatter([{ ball: [0.17, 0.035, 0.13], color: '#a3a8d6', detail: 0.5 }], cob, { boil: 0, wobble: 0.01 }));
  const drifts = []; for (let i = 0; i < 60; i++) { const x = (r() - 0.5) * 22, z = (r() - 0.5) * 15; if (Math.hypot(x, z) < 4.2 || (Math.abs(x) < 1.6 && z > 0)) continue; drifts.push({ at: [x, 0, z], rot: r() * 3, scale: [0.8 + r() * 1.4, 0.6 + r() * 0.8, 0.8 + r() * 1.2] }); }
  stage.add(scatter([{ ball: [0.75, 0.16, 0.6], color: SNOW, detail: 1.6 }], drifts, { boil: 0, wobble: 0.03, mat: COTTON }));

  // ---- the hero: the tree. Five tiers with branch tips and snow, lights, baubles, a garland and a star
  const tiers = [[1.9, 1.7, 0.55], [1.6, 1.6, 1.35], [1.3, 1.5, 2.15], [1.0, 1.4, 2.95], [0.68, 1.3, 3.7]];   // [radius, height, base y]
  const greens = ['#1f7a55', '#1a6a4c', '#23875d', '#1a6a4c', '#23875d'];
  const onTree = (i, f, a, out = 0) => { const [R, H, y] = tiers[i], rr = R * (1 - f) + out; return [Math.cos(a) * rr, y + f * H, Math.sin(a) * rr]; };
  const treeLumps = [{ drum: [0.3, 0.26, 0.8], color: P.wood }, { drum: [0.55, 0.5, 0.32], color: '#b9523f' }];
  tiers.forEach(([R, H, y], i) => {
    treeLumps.push({ cone: [R, H], at: [0, y, 0], color: greens[i], detail: 1.3 });
    const n = 10 - i;
    for (let k = 0; k < n; k++) { const a = k / n * 6.283 + i * 0.5, c = Math.cos(a), s = Math.sin(a);
      treeLumps.push({ ball: [R * 0.24, 0.13, R * 0.17], at: [c * R * 0.92, y + 0.1, s * R * 0.92], rot: [0, -a, -0.25], color: greens[(i + k) % 5] });
      if (k % 2 === 0) treeLumps.push({ ball: [R * 0.2, 0.06, R * 0.15], at: [c * R * 0.86, y + 0.22, s * R * 0.86], rot: [0, -a, 0], color: SNOW }); }
  });
  const garland = []; for (let k = 0; k <= 80; k++) { const u = k / 80, lev = u * 4.7, i = Math.min(4, Math.floor(lev)), f = 0.2 + (lev - i) * 0.5; garland.push(onTree(i, f, u * 6.283 * 4.5, 0.03)); }
  treeLumps.push({ roll: [garland, 0.04], color: GOLD });
  const tree = model(treeLumps, { wobble: 0.035, boil: 0.25, seed: 3 }); stage.add(tree);
  const star = model([{ cut: [Array.from({ length: 10 }, (_, k) => { const a = k / 10 * 6.283 + Math.PI / 2, q = k % 2 ? 0.17 : 0.4; return [Math.cos(a) * q, Math.sin(a) * q]; }), 0.14], color: GOLD, glow: true }], { wobble: 0.01, boil: 0.3 });
  star.position.set(0, 5.22, 0); stage.add(star, (t) => { star.rotation.y = wave(t, 5, 0.5); star.scale.setScalar(1 + wave(t, 1.4, 0.06)); });
  const bulbs = [], baubles = [], bc = ['#ffd27a', '#ffc46b', '#ffe2a8', '#ffb45a'], cc = [RED, GOLD, '#4a7fd8', P.cream, RED];
  for (let i = 0; i < 5; i++) for (let k = 0; k < 46 - i * 6; k++) bulbs.push({ at: onTree(i, 0.08 + r() * 0.84, r() * 6.283, 0.02), scale: 0.8 + r() * 0.5, color: bc[k % 4], ph: r() });
  for (let i = 0; i < 5; i++) for (let k = 0; k < 9 - i; k++) baubles.push({ at: onTree(i, 0.12 + r() * 0.6, k / (9 - i) * 6.283 + i, 0.05), scale: 0.9 + r() * 0.4, color: cc[(k + i) % 5] });
  const lights = scatter([{ ball: 0.075, color: '#ffffff', glow: true, detail: 0.5 }], bulbs, { boil: 0, wobble: 0.004 });
  stage.add(lights, (t) => lights.place((it) => ({ scale: it.scale * (0.7 + 0.42 * (0.5 + 0.5 * Math.sin((t * 1.9 + it.ph * 9) * 2.1))) })));
  stage.add(scatter([{ ball: 0.11, color: '#ffffff', detail: 0.6 }], baubles, { boil: 0, wobble: 0.006, mat: { rough: 0.3, coat: 0.6, bump: 0.006 } }));
  stage.lamp({ at: [0, 1.6, 2.6], color: '#ffc46b', power: 8, reach: 8 });
  stage.lamp({ at: [-2.4, 2.8, -0.6], color: '#ffc46b', power: 5, reach: 7 });
  stage.lamp({ at: [2.4, 2.8, -0.6], color: '#ffc46b', power: 5, reach: 7 });
  const gifts = [[-1.3, 1.1, 0.5, RED, GOLD], [1.2, 1.3, 0.42, '#4a7fd8', P.cream], [0.2, 1.75, 0.36, GOLD, RED], [-0.6, 1.7, 0.3, '#23875d', P.cream], [1.75, 0.5, 0.34, RED, P.cream], [-1.8, 0.3, 0.4, P.cream, RED], [-1.2, -1.3, 0.42, '#4a7fd8', GOLD], [1.3, -1.2, 0.46, RED, P.cream]];
  stage.add(model(gifts.flatMap(([x, z, s, c, rib], i) => [{ box: [s, s * 0.8, s], at: [x, 0, z], rot: [0, i * 0.7, 0], color: c }, { box: [s * 1.04, s * 0.82, s * 0.2], at: [x, 0, z], rot: [0, i * 0.7, 0], color: rib }, { ball: s * 0.16, at: [x, s * 0.86, z], color: rib }]), { wobble: 0.015, grain: 4, boil: 0.15 }));

  // ---- the square: shops and houses with snow on the roofs, a church, lamps, pines, a cocoa stall
  const walls = ['#b9523f', '#f0d9b0', '#8fa3d8', '#c9744f', '#e8b79a', '#7f8fc8'], roofs = ['#56609a', '#a8433a', '#6a4a7a'];
  const snowy = (kind, i) => {
    if (kind === 'shop') return shop({ wall: walls[i % 6], icon: ['cup', 'star', 'heart'][i % 3], awning: i % 2 ? [RED, P.cream] : ['#23875d', P.cream], sign: i % 2 ? '#23875d' : RED, snow: SNOW, seed: i });
    const l = house({ kind, wall: walls[i % 6], roof: roofs[i % 3], shutters: i % 2 ? '#23875d' : null, snow: SNOW, seed: i });
    if (kind === 'town') l.push({ ring: [0.15, 0.055], at: [0, 1.5, 0.58], color: '#23875d' }, { ball: 0.06, at: [0, 1.34, 0.63], color: RED });   // a wreath between the windows
    return l;
  };
  [['town', -6.5], ['shop', -4.2], ['town', -1.9], ['cottage', 0.5], ['town', 2.9], ['shop', 5.2], ['town', 7.5], ['town', 9.3]].forEach(([k, x], i) => put(stage, snowy(k, i), [x, 0, -6.4], 0, 1.5));
  [['town', -3.6], ['shop', -1.0], ['cottage', 2.2]].forEach(([k, z], i) => put(stage, snowy(k, i + 3), [-10.6, 0, z], Math.PI / 2, 1.5));
  [['shop', -3.3], ['town', -0.7], ['town', 1.2], ['cottage', 3.6]].forEach(([k, z], i) => put(stage, snowy(k, i + 1), [10.6, 0, z], -Math.PI / 2, 1.5));
  // the church: hand-built, back left
  stage.add(model([{ box: [2.3, 2.3, 2.6], at: [-9.3, 0, -6.2], color: '#f0d9b0' }, { roof: [2.6, 1.3, 2.9], at: [-9.3, 2.25, -6.2], color: '#56609a' }, { roof: [2.2, 1.2, 2.95], at: [-9.3, 2.5, -6.2], color: SNOW },
    { box: [1.2, 3.5, 1.2], at: [-9.3, 0, -4.9], color: '#f6e6c4' }, { cone: [0.95, 2.0], at: [-9.3, 3.45, -4.9], sides: 4, rot: [0, 0.785, 0], color: '#56609a' }, { cone: [0.5, 0.9], at: [-9.3, 4.7, -4.9], sides: 4, rot: [0, 0.785, 0], color: SNOW }, { ball: 0.1, at: [-9.3, 5.55, -4.9], color: GOLD },
    { box: [0.36, 0.7, 0.08], at: [-9.3, 2.2, -4.29], color: '#3a3460', glow: true }, { box: [0.5, 0.9, 0.08], at: [-9.3, 0, -4.29], color: P.wood }, { drum: [0.3, 0.3, 0.06], at: [-9.3, 1.3, -4.3], rot: [Math.PI / 2, 0, 0], color: P.cream, glow: true }], { wobble: 0.03, boil: 0.1, seed: 9 }));
  // lamp posts with a wreath and a red bow
  [[-2.6, 0.9], [6.7, 0.7], [-6.6, -3.4], [6.6, -3.4]].forEach(([x, z], i) => { const l = lamp({ kind: 'post', h: 2, snow: SNOW }); l.push({ ring: [0.2, 0.07], at: [0, 1.5, 0.09], color: '#23875d' }, { ball: [0.09, 0.06, 0.05], at: [-0.07, 1.3, 0.16], color: RED }, { ball: [0.09, 0.06, 0.05], at: [0.07, 1.3, 0.16], color: RED });
    put(stage, l, [x, 0, z], i < 2 ? (i ? 0.5 : -0.5) : 0); stage.lamp({ at: [x, 2.1, z], color: '#ffc46b', power: i < 2 ? 7 : 4, reach: 5 }); });
  const pines = []; for (let i = 0; i < 26; i++) { const side = i % 3, x = side === 0 ? -11 + r() * 22 : (side === 1 ? -9.2 + r() * 1.2 : 8 + r() * 1.2), z = side === 0 ? -4.9 + r() * 0.5 : -4 + r() * 11; if (Math.abs(x) < 9.5 && z > -3) continue; pines.push({ at: [x, 0, z], rot: r() * 6, scale: 0.7 + r() * 0.7 }); }
  [[-10.6, 6.6], [-9.2, 7.6], [10.4, 6.4], [9, 7.5], [-11, 4.6], [11, 5.4]].forEach(([x, z]) => pines.push({ at: [x, 0, z], rot: r() * 6, scale: 0.8 + r() * 0.6 }));
  stage.add(crowd((s) => treeProp({ kind: 'pine', snow: SNOW, leaf: '#1f7a55', seed: s }), pines, { sway: 0.025 }));
  put(stage, stall({ goods: 'bowls', awning: [RED, P.cream], cloth: '#23875d' }), [6.6, 0, -1.6], -0.9);
  stage.add(steam({ at: [6.3, 1.0, -1.3], size: 0.7 }));
  put(stage, bench(), [-5.4, 0, -1.4], 1.0); put(stage, bench(), [5.2, 0, -2.2], -0.6);
  const tops = [RED, '#23875d', '#4a7fd8', '#c9744f', '#6a4a7a', GOLD];
  stage.add(crowd((s) => figure({ top: tops[s % 6], hair: s % 2 ? '#3a2a30' : '#7a4a35' }), [[-4.6, -4.3], [-3.9, -4.5], [-0.2, -4.6], [2.2, -4.2], [5.6, -4.4], [6.1, -4.1], [7.3, -1.0], [7.9, -2.0], [-8.4, -1.2], [-8.6, 1.4], [8.6, 0.8], [-5.8, -1.0], [4.4, -3.2], [4.9, -2.9], [5.4, -3.2]].map(([x, z], i) => ({ at: [x, 0, z], rot: i * 1.3, scale: 1.15 + (i % 3) * 0.08 })), { kinds: 5, sway: 0.02 }));
  stage.add(lanterns({ from: [-7, 3.3, -5.2], to: [0, 4.0, -0.3], n: 9, sag: 0.7, colors: [P.glow, RED, '#ffe2a8'], poles: false, seed: 2 }));
  stage.add(lanterns({ from: [0, 4.0, -0.3], to: [7, 3.3, -5.2], n: 9, sag: 0.7, colors: [P.glow, '#23875d', '#ffe2a8'], poles: false, seed: 5 }));

  // ---- the kids: the stock person with a knitted bobble hat and scarf
  const kid = (at, facing, coat, wool, style = 'none', seed = 1) => { const p = person({ top: coat, bottom: '#3a3f78', style, hair: '#5a3526', hat: 'bobble', hatColor: wool, scarf: wool, seed }); p.position.set(at[0], 0, at[1]); p.rotation.y = facing; return stage.add(p, () => {}); };
  const sb = (rad = 0.13) => model([{ ball: rad, color: '#f4f7ff' }], { wobble: 0.012, grain: 5, boil: 0.5, mat: COTTON });

  // ---- clip 2: the snowball fight (loops every 5 s)
  const A = [3.3, 1.5], B = [5.5, 3.5], dx = B[0] - A[0], dz = B[1] - A[1], dl = Math.hypot(dx, dz), ux = dx / dl, uz = dz / dl, yawAB = Math.atan2(dx, dz);
  const kA = kid(A, yawAB, RED, '#23875d', 'bob', 2), kB = kid(B, yawAB + Math.PI, '#4a7fd8', GOLD, 'none', 5); kA.name = 'kid A'; kB.name = 'kid B';
  const fort = (c, s) => model([[-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1]].map(([i, row]) => { const o = i * 0.27 + row * 0.02, bend = -0.07 * i * i; return { ball: [0.26 - row * 0.03, 0.22 - row * 0.03, 0.24 - row * 0.03], at: [c[0] + s * ux * (0.62 + bend) - uz * o, 0.14 + row * 0.27, c[1] + s * uz * (0.62 + bend) + ux * o], color: (i + row) % 2 ? SNOW : '#f4f7ff' }; }), { wobble: 0.03, boil: 0, mat: COTTON, seed: 4 + s });
  stage.add(fort(A, 1)); stage.add(fort(B, -1));
  stage.add(scatter([{ ball: 0.09, color: '#f4f7ff', detail: 0.5 }], [[-0.35, 0.1], [-0.45, -0.08], [-0.3, -0.2], [-0.4, 0.02]].flatMap(([f, s], i) => [{ at: [A[0] + ux * f - uz * (0.5 + s), 0.08 + (i === 3 ? 0.13 : 0), A[1] + uz * f + ux * (0.5 + s)] }, { at: [B[0] - ux * f + uz * (0.5 + s), 0.08 + (i === 3 ? 0.13 : 0), B[1] - uz * f - ux * (0.5 + s)] }]), { boil: 0, wobble: 0.01, mat: COTTON }));
  const b1 = stage.add(sb()), b2 = stage.add(sb()), cap = model([{ ball: [0.2, 0.1, 0.19], at: [0, 0.22, 0.03], color: '#f4f7ff' }, { ball: [0.09, 0.07, 0.08], at: [0.15, 0.13, 0.12], color: '#f4f7ff' }, { ball: [0.08, 0.1, 0.07], at: [-0.13, 0.1, 0.15], color: '#f4f7ff' }], { wobble: 0.01, grain: 5, boil: 0.5, mat: COTTON });
  kA.head.add(cap); b1.name = 'snowball A'; b2.name = 'snowball B';
  const bitsN = 9, bits = stage.add(scatter([{ ball: 0.05, color: '#f4f7ff', detail: 0.5 }], Array.from({ length: bitsN * 2 }, () => ({ at: [0, 0.05, 0], scale: 1e-4 })), { boil: 0, wobble: 0.006, mat: COTTON }));
  const hA = [A[0], 1.2, A[1]], hB = [B[0], 1.2, B[1]], miss = [B[0] + ux * 1.3, 0.1, B[1] + uz * 1.3], hitA = [A[0], 1.28, A[1]];
  // Real physics, worked out once while the set builds: A's snowball misses, lands behind B, bounces and rolls to a stop.
  // Where and when it landed comes back in flight.hits, which starts the crumbs; they fall and stay where they land.
  const flight = physics([{ obj: b1, r: 0.13, at: hA, v: lob(hA, miss, 0.9), from: 0.7 }], { seconds: 5, bounce: 0.3, grip: 0.9 });
  const landed = flight.hits[0] ?? { t: 1.6, at: miss };
  const crumbs = physics([...burst(bitsN, landed.at, { from: landed.t, speed: 0.9, up: 1.9, push: [ux * 1.3, 0, uz * 1.3], seed: 3 }),
    ...burst(bitsN, [A[0], 1.34, A[1]], { from: 3.2, speed: 1.1, up: 1.4, push: [-ux * 1.2, 0, -uz * 1.2], seed: 8 })], { seconds: 5 });
  // Pose to pose: each kid holds, then snaps to the next pose in a few frames. A hit has no wind-up (back: 0); a cheer starts with a dip.
  const actA = beats([[0, { flinch: 0, mouth: 'smile' }],
    [3.29, { flinch: 1, mouth: 'o' }, { move: 0.09, back: 0, over: 0.3, settle: 0.3 }], [3.95, { flinch: 0, mouth: 'smile' }, { move: 0.4, back: 0 }]]);
  const actB = beats([[0, { duck: 0, squash: 0, mouth: 'smile' }],
    [1.0, { duck: 1, mouth: 'o' }, { move: 0.25, back: 0.2 }], [1.78, { duck: 0, mouth: 'smile' }, { move: 0.3 }],
    [3.32, { squash: 0.2 }, { move: 0.17, back: 0, over: 0 }], [3.45, { squash: 0 }, { move: 0.13, back: 0, over: 0.5 }]]);
  stage.tick((t) => {
    const u = t % 5;
    kB.pose = u > 3.4 && u < 4.7 ? 'cheer' : 'stand';
    kA.tick(t); kB.tick(t);
    kA.throwAt(u, 0.7);                                             // A throws; it sails over B, who ducks
    kB.strike(actB(u)); kB.throwAt(u, 2.5);                         // B throws back and hits A on the hat at 3.2
    kA.strike(actA(u));
    kA.head.rotation.z = jiggle(u, 3.5, 0.3, 1.0, 2.5);            // shakes the snow off
    kA.hat.rotation.x = jiggle(u, 3.2, 0.1, 0.8, 2); kB.hat.rotation.x = jiggle(u, 1.0, 0.08, 0.6, 2) + jiggle(u, 1.78, 0.08, 0.7, 2);   // loose parts keep going after the body stops. Small, or the band slides over the eyes
    popIn(cap, u, 3.2, 0.25); if (u > 4.75) cap.scale.setScalar(Math.max(0.001, 1 - smooth(4.75, 4.95, u)));
    flight.play(u); toss(b2, hB, hitA, u, 2.5, 0.7, 0.45);
    bits.place((it, i) => crumbs.at(i, u));
  });

  // ---- clip 3: the snowman (builds over 5 s; stays built after the film's third cut)
  const S = [-4.4, 2.5], faceS = 0.785;                                  // the snowman looks toward the camera on the left
  const sm = snowman({ scarf: RED, band: RED }); sm.position.set(S[0], 0, S[1]); sm.rotation.y = -faceS; stage.add(sm, () => {});
  const cS = Math.cos(-faceS), sS = Math.sin(-faceS), rel = (x, z) => [S[0] + x * cS + z * sS, S[1] - x * sS + z * cS];
  const face = (from, to) => { const a = rel(...from), b = rel(...to); return Math.atan2(b[0] - a[0], b[1] - a[1]); };
  const pC = [0.98, 0.02], pD = [-0.98, 0.02], AIM = [0, 0.8];              // beside the snowman, turned three-quarters to the lens: what they carry is in front of its stick arms and clear of its body
  const kC = kid(rel(...pC), face(pC, AIM), '#23875d', RED, 'none', 7), kD = kid(rel(...pD), face(pD, AIM), GOLD, '#4a7fd8', 'bob', 9);
  const pE = [-7.45, -0.55], yE = 1.2 + Math.PI, kE = kid(pE, yE, '#c9744f', '#23875d', 'none', 11), roll = stage.add(sb(0.3));
  kC.name = 'kid C'; kD.name = 'kid D'; kE.name = 'kid E'; sm.name = 'snowman'; roll.name = 'rolled ball';
  // C lifts the head and tosses it at 0.8; D places the carrot (arm 0) and tosses the hat (arm 1) at 3.4. Each arm is up and settled before its toss.
  const actC = beats([[0, { lift: 0.45, squash: 0, mouth: 'smile' }], [0.5, { squash: 0.14 }, { move: 0.17, back: 0, over: 0 }],
    [0.7, { lift: 1, squash: 0 }, { move: 0.2, back: 0, over: 0.08, settle: 0.1 }], [1.6, { lift: 0 }, { move: 0.3 }],
    [3.92, { squash: 0.2 }, { move: 0.17, back: 0, over: 0 }], [4.05, { squash: 0 }, { move: 0.13, back: 0, over: 0.5 }]]);
  const actD = beats([[0, { lift: [0, 0.45], squash: 0, mouth: 'smile' }], [0.95, { mouth: 'o' }], [1.6, { mouth: 'smile' }],
    [2.1, { lift: [0.6, 0.45] }, { move: 0.3 }], [2.8, { lift: [0, 0.45] }, { move: 0.3 }],
    [3.3, { lift: [0, 1] }, { move: 0.3, over: 0.06, settle: 0.1 }], [4.0, { lift: [0, 0] }, { move: 0.25 }],
    [4.07, { squash: 0.2 }, { move: 0.17, back: 0, over: 0 }], [4.2, { squash: 0 }, { move: 0.13, back: 0, over: 0.5 }]]);
  // E shoves the big ball along in three pushes, then walks it back: holds between the shoves
  const actE = beats([[0, { x: -0.45, lean: 0.42 }], [0.8, { x: -0.15, lean: 0.55 }, { move: 0.5 }], [1.7, { x: 0.15 }, { move: 0.5 }], [2.6, { x: 0.45 }, { move: 0.5 }],
    [3.0, { lean: 0.3 }, { move: 0.3 }], [4.7, { x: -0.45, lean: 0.42 }, { move: 1.5, back: 0, over: 0 }]]);
  // Nothing floats: C carries the head on both hands and D holds the hat. Each is lifted, then tossed the last bit.
  const V = new THREE.Vector3(), HEAD = [0, 1.26, 0], HAT = [0, 0.16, 0];
  const held = (k, into, i, up) => {                                     // on a kid's hands (both, or hand i), a little further out so it clears the coat; in `into`'s own space
    const a = k.handAt(i ?? 0), b = k.handAt(i ?? 1), x = (a[0] + b[0]) / 2, z = (a[2] + b[2]) / 2, ox = x - k.position.x, oz = z - k.position.z, ol = Math.hypot(ox, oz) || 1;
    return into.worldToLocal(V.set(x + ox / ol * 0.08, (a[1] + b[1]) / 2 + up, z + oz / ol * 0.08)).toArray(); };
  const hop = (a, b, k, h) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k) + h * 4 * k * (1 - k), lerp(a[2], b[2], k)];
  const between = (a, b, u) => Math.min(1, Math.max(0, (u - a) / (b - a)));
  sm.updateWorldMatrix(true, true);
  kC.tick(0); kC.strike(actC(0.8)); const headUp = held(kC, sm, null, 0.2);   // where the head leaves C's hands
  sm.head.position.set(...HEAD); sm.head.updateWorldMatrix(true, false);
  kD.tick(0); kD.strike(actD(3.4)); const hatUp = held(kD, sm.head, 1, 0.1);   // where the hat leaves D's hand
  stage.tick((t) => {
    const u = t < 10 ? t % 5 : Math.min(5, t - 10), head = sm.head, hat = head.hat;
    kC.pose = u > 4.0 ? 'cheer' : 'stand'; kD.pose = u > 4.15 ? 'cheer' : 'stand';
    sm.tick(t); kC.tick(t); kD.tick(t); kE.tick(t);
    // the head is tossed at 0.8 and lands at 1.2; the carrot at 2.2; the face wakes at 2.6; the hat is tossed at 3.4 and lands at 3.75
    kC.strike(actC(u)); kD.strike(actD(u));
    kC.hat.rotation.x = jiggle(u, 0.7, 0.08, 0.6, 2) + jiggle(u, 4.05, 0.1, 0.8, 2.5); kD.hat.rotation.x = jiggle(u, 3.3, 0.08, 0.6, 2) + jiggle(u, 4.2, 0.1, 0.8, 2.5);
    head.scale.setScalar(1); head.position.set(...(u < 0.8 ? held(kC, sm, null, 0.2) : hop(headUp, HEAD, between(0.8, 1.2, u), 0.2)));
    squash(head, 0.22 * bump(1.16, 1.22, 1.26, 1.5, u)); if (u < 4) head.rotation.z = 0;
    popIn(head.carrot, u, 2.2, 0.3); popIn(head.eyes, u, 2.6, 0.35);
    head.updateWorldMatrix(true, false);
    const hk = between(3.4, 3.75, u);
    hat.visible = true; hat.scale.setScalar(1); hat.position.set(...(u < 3.4 ? held(kD, head, 1, 0.1) : hop(hatUp, HAT, hk, 0.18)));
    hat.rotation.set(0.35 * (1 - hk), 0, -0.12 * hk); squash(hat, 0.2 * bump(3.72, 3.76, 3.8, 4.0, u));
    // the third kid rolls a new ball back and forth
    const e = actE(t % 5), ex = e.x; kE.position.set(pE[0] + ex * Math.sin(yE), 0, pE[1] + ex * Math.cos(yE)); kE.strike({ lean: e.lean, lift: 0.4 });
    roll.position.set(kE.position.x + Math.sin(yE) * 0.55, 0.28, kE.position.z + Math.cos(yE) * 0.55); roll.rotation.set(ex / 0.3, yE, 0, 'YXZ');   // turns as far as it rolls
  });

  // ---- falling snow (the kit keeps it off the lens), cameras. No sound: the music goes on in the edit
  stage.add(snow({ x: [-12, 12], z: [-8.5, 8.5], n: 380, top: 7.5 }));
  stage.shot('tree', { ...frame(stage, [tree, star], { fill: 0.8, from: 'front', height: 'low' }), move: orbit(80, { ease: 'linear' }), seconds: 5 });
  stage.shot('fight', { ...frame(stage, [kA, kB], { fill: 0.9, from: 'front', height: 'eye' }), tall: overShoulder(stage, kB, kA, { side: 1, fill: 0.5 }).tall, move: pushIn(0.06), seconds: 5 });
  stage.shot('snowman', { ...frame(stage, [sm, kC, kD], { fill: 0.72, from: 'front-left', height: 'chest', tall: { fill: 0.94, aim: [0, -0.22] } }), move: dolly(0.06), seconds: 5 });
  stage.shot('wide', establishing(stage));
  tabletop(stage, { backdrop: 'sky', clutter: 0.6 });
  stage.film([{ shot: 'tree', seconds: 5 }, { shot: 'fight', seconds: 5 }, { shot: 'snowman', seconds: 5 }, { shot: 'bts', seconds: 2 }]);
}
