/*
SUBJECT   a rainy night market climbing a hill, where one very tired cat minds a dumpling stall
ICONS     striped awnings, lanterns on strings, rain, umbrellas, steaming dumpling baskets, wet cobbles, neon fish sign, the cat
HERO      the ginger cat, melted over its counter
PALETTE   ground #3b4488 | lead #54409a #7a3f8f #2a7f93 | awnings #d63f7c #1f9e98 + cream #f3d7a8 | lamps #ffbf57 | wood #7b4355 | accent #ee7422 (cat only)
MOOD      night, rainy (custom "market")
SCALE     toy
SHOTS     wide (whole hill), close (cat's face), drip (awning edge above the cat)
LIFE      rain, ripples, lanterns swinging, steam, umbrella people; the cat nods, yawns, drops off and is woken by a drip
FORMAT    reel, 16 s, loops
*/
import { model, scatter, rng, wave, smooth, lerp, MOODS, THREE } from './lib/claykit.js';
import { tabletop } from './lib/clay-table.js';

const C = (h) => new THREE.Color(h);
MOODS.market = { ...MOODS.night, top: C('#10134a'), bot: C('#32297c'), haze: C('#57449c'), sky: C('#7d86e6'), ground: C('#5a3f7c'),
  hemi: 0.4, key: C('#9fb0ff'), keyI: 1.2, night: 0.8, az: -50, el: 48, fill: C('#8a6cf0'), fillI: 0.6, rim: C('#ff8fd0'), rimI: 1.1, amb: 0.5 };

const LEN = 16;                                                   // the story and every loop repeat after this many seconds
export const settings = { radius: 8, thumb: 0.36, lens: 26, mood: 'market', duration: LEN, exposure: 0.74, focus: 1.25, centre: [0, 2, -2] };

const GINGER = '#ee7422', STRIPE = '#93380f', CREAM = '#ffe0b4', WOOD = '#7b4355', DARKWOOD = '#57304a', PINK = '#d63f7c', TEAL = '#1f9e98';
const WET = { rough: 0.4, coat: 0.35, bump: 0.012 };

// value at time t from [[time, value], ...], eased
const keys = (t, ks) => {
  if (t <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) if (t < ks[i][0]) return lerp(ks[i - 1][1], ks[i][1], smooth(ks[i - 1][0], ks[i][0], t));
  return ks[ks.length - 1][1];
};

const bead = (R, h) => Array.from({ length: 13 }, (_, i) => { const a = i / 12 * Math.PI; return [R * Math.sin(a) * Math.cos(a / 2), -Math.cos(a) * h]; });   // a fat teardrop

/* ---------- the cat ---------- */
function cat() {
  const root = new THREE.Group(), opts = { wobble: 0.03, grain: 3, boil: 0.5, seed: 6 };
  const onBack = (x, a) => { const k = Math.sqrt(Math.max(0, 1 - ((x + 0.25) / 0.97) ** 2)); return [x, 0.42 + 0.51 * k * Math.cos(a), 0.57 * k * Math.sin(a)]; };
  const stripe = (x) => ({ roll: [[-0.4, 0, 0.4, 0.8, 1.15].map((a) => onBack(x, a)), 0.045], color: STRIPE });
  const body = model([
    { ball: [0.97, 0.51, 0.57], at: [-0.25, 0.42, 0], color: GINGER },
    { ball: [0.5, 0.48, 0.54], at: [-0.98, 0.42, 0.02], color: GINGER },
    ...[-0.95, -0.65, -0.35, -0.05].map(stripe),
    { ball: [0.32, 0.17, 0.2], at: [-1.02, 0.17, 0.5], color: GINGER },
    { ball: [0.16, 0.13, 0.15], at: [-0.72, 0.13, 0.6], color: CREAM },
    { roll: [[[0.3, 0.3, 0.2], [0.26, 0.24, 0.6], [0.2, -0.05, 0.82], [0.18, -0.36, 0.82]], 0.14], color: GINGER },
    { ball: [0.18, 0.16, 0.17], at: [0.18, -0.46, 0.84], color: CREAM }, ...[-0.055, 0.055].map((dx) => ({ roll: [[[0.18 + dx, -0.48, 1.0], [0.18 + dx, -0.58, 0.95]], 0.017], color: '#b5745a' })),
    { roll: [[[1.2, 0.3, 0.2], [1.28, 0.24, 0.6], [1.32, 0.0, 0.82], [1.33, -0.18, 0.82]], 0.14], color: GINGER },
    { ball: [0.18, 0.16, 0.17], at: [1.33, -0.28, 0.84], color: CREAM }, ...[-0.055, 0.055].map((dx) => ({ roll: [[[1.33 + dx, -0.3, 1.0], [1.33 + dx, -0.4, 0.95]], 0.017], color: '#b5745a' })),
  ], opts);
  root.add(body);

  const tail = new THREE.Group(); tail.position.set(-1.3, 0.4, 0.2);
  tail.add(model([
    { roll: [[[0, 0, 0], [-0.22, 0.02, 0.3], [-0.22, -0.2, 0.66], [-0.16, -0.75, 0.72], [-0.02, -1.0, 0.74]], 0.13], color: GINGER },
    { ball: [0.16, 0.17, 0.16], at: [0.02, -1.02, 0.74], color: CREAM },
    { ring: [0.104, 0.05], at: [-0.17, -0.7, 0.715], rot: [1.5, 0.15, 0], color: STRIPE }, { ring: [0.104, 0.05], at: [-0.215, -0.42, 0.69], rot: [1.5, 0.1, 0], color: STRIPE },
  ], opts));
  root.add(tail);

  const head = new THREE.Group(); root.add(head);
  const sides = (f) => [-1, 1].flatMap(f);
  head.add(model([
    { ball: [0.66, 0.52, 0.5], color: GINGER, detail: 1.4 },
    ...sides((s) => [
      { ball: [0.2, 0.17, 0.22], at: [0.5 * s, -0.18, 0.08], color: GINGER },
      { ball: [0.21, 0.155, 0.18], at: [0.13 * s, -0.21, 0.41], color: CREAM },
      { roll: [[[0.17 * s, 0.31, 0.39], [0.15 * s, 0.42, 0.28], [0.12 * s, 0.5, 0.1]], 0.04], color: STRIPE },
      { roll: [[[0.47 * s, 0.0, 0.36], [0.57 * s, 0.02, 0.26], [0.64 * s, 0.04, 0.1]], 0.04], color: STRIPE },
      { roll: [[[0.28 * s, -0.17, 0.52], [0.55 * s, -0.22, 0.52], [0.82 * s, -0.36, 0.42]], 0.02], color: CREAM },
      { roll: [[[0.28 * s, -0.23, 0.5], [0.5 * s, -0.33, 0.5], [0.7 * s, -0.5, 0.42]], 0.02], color: CREAM },
    ]),
    { roll: [[[0, 0.28, 0.44], [0, 0.42, 0.3], [0, 0.51, 0.1]], 0.045], color: STRIPE },
    { ball: [0.2, 0.11, 0.15], at: [0, -0.36, 0.36], color: CREAM },
    { ball: [0.09, 0.065, 0.07], at: [0, -0.08, 0.56], color: '#e0567c' },
  ], { wobble: 0.022, grain: 3, boil: 0.5, seed: 11 }));
  const ears = [-1, 1].map((s) => {
    const e = new THREE.Group(); e.position.set(0.4 * s, 0.27, -0.02);
    e.add(model([{ turn: [[0, 0], [0.22, 0], [0.24, 0.08], [0.18, 0.26], [0.09, 0.43], [0.04, 0.48], [0, 0.49]], scale: [1, 1, 0.6], color: GINGER }, { turn: [[0, 0.05], [0.13, 0.06], [0.14, 0.12], [0.1, 0.25], [0.04, 0.38], [0, 0.4]], scale: [1, 1, 0.5], at: [0, 0.03, 0.09], color: '#d9547a' }], { wobble: 0.02, grain: 3, boil: 0.4, seed: 3 }));
    head.add(e); return e;
  });
  const eyes = [-1, 1].map((s) => {
    const e = new THREE.Group(); e.position.set(0.28 * s, 0.12, 0.35); e.rotation.y = 0.28 * s;
    const ball = model([{ ball: 0.165, color: '#fff1d8' }], { mat: { rough: 0.3, coat: 0.6 }, wobble: 0.004, boil: 0 }); e.add(ball);
    const pupil = model([{ ball: [0.1, 0.115, 0.055], color: '#2b2233' }, { ball: 0.022, at: [0.035, 0.05, 0.034], color: CREAM }], { mat: { rough: 0.2, coat: 1, sheen: 0 }, wobble: 0.004, boil: 0 });
    pupil.position.z = 0.15; e.add(pupil);
    const lid = new THREE.Group(); lid.add(model([{ dome: [0.214, 0.214], color: '#cf5c18' }, { roll: [[-1.35, -0.7, 0, 0.7, 1.35].map((a) => [Math.sin(a) * 0.21, 0.005, Math.cos(a) * 0.21]), 0.024], color: '#3a1a30' }], { wobble: 0.01, grain: 4, boil: 0.4, seed: 2 })); e.add(lid);
    e.add(model([{ roll: [[[-0.16, -0.14, 0.07], [0, -0.215, 0.1], [0.16, -0.14, 0.07]], 0.032], color: '#b0485a' }, { roll: [[[-0.12, -0.23, 0.07], [0, -0.275, 0.1], [0.12, -0.23, 0.07]], 0.022], color: '#b0485a' }], { wobble: 0.006, boil: 0.4 }));
    head.add(e); return { lid, pupil, ball, s };
  });
  const shut = model([{ roll: [[[-0.15, -0.26, 0.55], [-0.08, -0.3, 0.57], [0, -0.22, 0.58], [0.08, -0.3, 0.57], [0.15, -0.26, 0.55]], 0.022], color: '#6b2a40' }], { wobble: 0.006 });
  head.add(shut);
  const yawn = new THREE.Group(); yawn.position.set(0, -0.2, 0.47);
  yawn.add(model([{ ball: [0.2, 0.25, 0.14], at: [0, -0.1, 0.05], color: '#5c1c3a' }, { ball: [0.11, 0.1, 0.08], at: [0, -0.22, 0.13], color: '#f0708c' },
    { cone: [0.035, 0.1], at: [-0.1, 0.08, 0.16], rot: [Math.PI, 0, 0], color: CREAM }, { cone: [0.035, 0.1], at: [0.1, 0.08, 0.16], rot: [Math.PI, 0, 0], color: CREAM }], { wobble: 0.01 }));
  head.add(yawn);
  const bubble = model([{ ball: 0.22, at: [0.12, -0.14, 0.1], color: '#8fd2ff' }, { ball: [0.05, 0.04, 0.02], at: [0.19, -0.05, 0.285], color: '#f4fbff' }], { mat: { rough: 0.15, coat: 1 }, wobble: 0.012, boil: 0.6 });
  bubble.position.set(0.06, -0.12, 0.56); head.add(bubble);

  const tick = (time) => {
    const t = ((time % LEN) + LEN) % LEN, breath = wave(t, 4, 1);
    const lift = keys(t, [[0, 0], [1.2, 0], [1.6, 0.75], [2.3, 0.7], [3.0, 0.1], [3.15, 0.55], [4.2, 0.6], [5, 0.75], [5.4, 1.25], [6.9, 1.2], [7.6, 0.8], [8.3, 0.55], [8.55, 0], [12.25, 0], [12.4, 1.35], [13.5, 1.25], [13.9, 0.9], [14.6, 0.7], [15.1, 0.5], [15.3, 0], [16, 0]]);
    const pitch = keys(t, [[0, 0.1], [1.2, 0.1], [1.6, -0.1], [2.3, 0], [3.0, 0.3], [3.15, 0], [4.2, 0.1], [5, 0.15], [5.4, -0.3], [6.9, -0.28], [7.6, 0.1], [8.3, 0.28], [8.55, 0.08], [12.25, 0.08], [12.4, -0.2], [13.5, -0.25], [13.9, 0.1], [15.1, 0.3], [15.3, 0.1], [16, 0.1]]);
    const tilt = keys(t, [[0, -0.2], [1.2, -0.2], [1.6, 0.05], [2.3, 0], [3, -0.14], [3.15, 0.04], [5, -0.08], [5.4, 0.06], [6.9, 0.1], [8.3, -0.12], [8.55, -0.22], [12.25, -0.22], [12.4, 0.06], [13.9, 0], [15.1, -0.1], [15.3, -0.2], [16, -0.2]]);
    const lidAt = keys(t, [[0, 1.35], [1.3, 1.35], [1.6, 0.35], [2.3, 0.55], [3, 1.35], [3.15, 0.3], [4.4, 0.5], [5, 0.8], [5.4, 1.4], [6.9, 1.4], [7.4, 0.45], [7.9, 0.7], [8.4, 1.4], [12.25, 1.4], [12.34, -1], [13.3, -1], [13.5, 0.2], [14.1, 0.25], [14.9, 0.9], [15.2, 1.4], [16, 1.35]]);
    const yawning = keys(t, [[0, 0], [5.0, 0], [5.4, 1], [6.8, 0.95], [7.1, 0], [16, 0]]);
    const perk = keys(t, [[0, 0], [5, 0], [5.4, -0.25], [6.9, -0.2], [7.3, 0], [12.25, 0], [12.35, 1], [13.4, 1], [14, 0.1], [16, 0]]);
    const bub = t > 8.8 && t < 12.2 ? smooth(8.8, 10.2, t) * (0.72 + wave(t - 9.2, 1.8, 0.28)) : t < 1.3 ? (0.55 + wave(t + 0.3, 1.8, 0.2)) * (1 - smooth(1.1, 1.3, t)) : t > 15.4 ? smooth(15.4, 16, t) * 0.7 : 0;
    const slam = Math.max(smooth(8.46, 8.55, t) * (1 - smooth(8.6, 9, t)), smooth(15.2, 15.3, t) * (1 - smooth(15.35, 15.7, t)));
    head.position.set(0.74, 0.46 + lift * 0.3 + (lift < 0.05 ? breath * 0.02 : 0) - slam * 0.05, 0.4);
    head.rotation.set(pitch, 0.06, tilt);
    head.scale.set(1 + slam * 0.1, 1 - slam * 0.16 + yawning * 0.05, 1);
    body.scale.set(1, 1 + breath * 0.035, 1);
    tail.rotation.set(0, 0, wave(t, 4, 0.07) + (t % 8 > 6.6 && t % 8 < 7 ? 0.22 : 0));
    ears.forEach((e, i) => { const s = i ? 1 : -1; e.rotation.set(0.1, 0, -s * lerp(0.85, 0.2, perk) + (i && t % 4 > 3.5 && t % 4 < 3.7 ? -0.25 : 0)); });
    eyes.forEach(({ lid, pupil, ball, s }) => {
      const shutEye = lidAt > 1.0;
      lid.rotation.set(Math.min(lidAt, 0.95), 0, s * (shutEye ? 0.1 : lidAt < -0.3 ? -0.4 : -0.2));
      ball.visible = pupil.visible = !shutEye;
      const up = keys(t, [[0, -0.02], [12.3, 0], [12.7, 0], [12.85, 0.07], [13.5, 0.07], [13.8, -0.02]]);
      pupil.position.y = up; pupil.scale.setScalar(t > 12.25 && t < 13.4 ? 0.7 : 1); pupil.position.z = lidAt < -0.3 ? 0.148 - Math.abs(up) * 0.3 : 0.134;
    });
    yawn.visible = yawning > 0.1; shut.visible = !yawn.visible; yawn.scale.set(0.75 + yawning * 0.3, Math.max(0.05, yawning * 1.15), 1);
    bubble.visible = bub > 0.04; bubble.scale.setScalar(Math.max(0.01, bub));
  };
  return { root, tick };
}

/* ---------- market pieces ---------- */
function awning(w, d, y, z, c1, c2, n = 8, tilt = 0.28) {
  const L = [], sw = w / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + sw * (i + 0.5), color = i % 2 ? c1 : c2;
    L.push({ box: [sw * 1.08, 0.13, d], at: [x, y, z], rot: [tilt, 0, 0], color });
    L.push({ ball: [sw * 0.52, 0.17, 0.08], detail: n > 6 ? 1.4 : 0.7, at: [x, y - Math.sin(tilt) * d / 2 - 0.03, z + Math.cos(tilt) * d / 2], color });
  }
  return L;
}
function sideStall(c1, c2, goods, seed) {
  const r = rng(seed), L = [
    { box: [2.5, 0.85, 1.1], color: WOOD }, { box: [2.7, 0.14, 1.3], at: [0, 0.82, 0], color: DARKWOOD },
    ...[-1.2, 1.2].flatMap((x) => [-0.5, 0.5].map((z) => ({ drum: [0.08, 0.07, z > 0 ? 2.15 : 2.3], at: [x, 0, z], color: DARKWOOD, detail: 0.6 }))),
    ...awning(3, 1.8, 2.3, 0.1, c1, c2, 6),
    { box: [2.3, 0.5, 0.06], at: [0, 0.2, 0.58], color: c1 },
  ];
  for (let k = 0; k < 3; k++) {
    const cx = -0.8 + k * 0.8;
    L.push({ box: [0.7, 0.16, 0.7], at: [cx, 0.95, 0.15], color: '#a5664e' });
    for (let i = 0; i < 9; i++) L.push({ ball: 0.13 + r() * 0.04, at: [cx - 0.2 + (i % 3) * 0.2, 1.16 + (i === 4 ? 0.14 : 0), -0.05 + Math.floor(i / 3) * 0.2], color: goods[k % goods.length], detail: 0.5 });
  }
  return model(L, { wobble: 0.04, grain: 1.6, boil: 0, seed });
}

export default function scene(stage) {
  const r = rng(21), pick = (a) => a[Math.floor(r() * a.length)];

  /* ground and the hill: three wet stone steps */
  stage.add(model([{ box: [30, 1, 16], at: [0, -1, 3.5], color: '#343b78' }], { wobble: 0.05, boil: 0, mat: WET }));
  const T1 = 1.5, T2 = 3.1;
  stage.add(model([
    { box: [26, T1, 5], at: [0, 0, -4.4], color: '#443f8a' }, { box: [26, T2, 10], at: [0, 0, -10.6], color: '#4a3c8c' },
    ...[0, 1, 2, 3].map((i) => ({ box: [1.5, 0.36 * (i + 1), 0.5], at: [2.75, 0, -0.25 - i * 0.42], color: '#6a62b4' })),
    ...[0, 1, 2, 3].map((i) => ({ box: [1.5, T1 + 0.38 * (i + 1), 0.5], at: [-2.2, 0, -4.2 - i * 0.42], color: '#6a62b4' })),
  ], { wobble: 0.06, grain: 0.8, boil: 0, mat: WET }));
  const cob = [], cobCol = ['#4a549c', '#3f4a90', '#5a5aa8', '#4b4590', '#386090'];
  for (let z = -1.5; z < 7; z += 0.4) for (let x = -6.5; x < 6.5; x += 0.5) cob.push({ at: [x + (r() - 0.5) * 0.2 + (Math.round(z / 0.4) % 2) * 0.25, -0.02, z + (r() - 0.5) * 0.12], rot: r() * 6, scale: [0.85 + r() * 0.35, 0.8 + r() * 0.5, 0.85 + r() * 0.3], color: pick(cobCol) });
  for (const [y, z] of [[T1, -2.0], [T1, -2.5], [T2, -5.7], [T2, -6.2]]) for (let x = -7; x < 7; x += 0.55) cob.push({ at: [x + (r() - 0.5) * 0.1, y, z], rot: r() * 0.3, scale: 1.05 + r() * 0.3, color: pick(cobCol) });
  stage.add(scatter([{ ball: [0.22, 0.085, 0.18], color: '#ffffff', detail: 0.6 }], cob, { wobble: 0.02, boil: 0, mat: { rough: 0.42, coat: 0.35, bump: 0.016 } }));

  /* puddles, each holding a little smear of lamplight */
  const pud = [[-1.1, 3.0, 1.0, 0.5], [1.5, 2.5, 0.8, 0.4], [0.9, 4.4, 1.1, 0.5], [-2.2, 1.6, 0.7, 0.4], [-1.8, 5.0, 0.8, 0.4]];
  stage.add(model(pud.map(([x, z, a, b]) => ({ ball: [a, 0.05, b], at: [x, 0.06, z], color: '#27357c' })), { wobble: 0.03, boil: 0, mat: { rough: 0.16, coat: 0.9, bump: 0.002 } }));
  const smear = model(pud.flatMap(([x, z, a]) => [{ ball: [a * 0.17, 0.02, 0.1], at: [x + 0.1, 0.112, z - 0.12], color: '#f0a04a' }, { ball: [a * 0.12, 0.02, 0.07], at: [x - a * 0.35, 0.112, z + 0.05], color: '#e0507c' }, { ball: [a * 0.1, 0.02, 0.05], at: [x + a * 0.45, 0.112, z + 0.06], color: '#f0a04a' }]), { wobble: 0.012, boil: 0.6 });
  stage.add(smear, (t) => { smear.position.x = wave(t, 2, 0.02); });
  const rings = scatter([{ ring: [0.2, 0.026], rot: [Math.PI / 2, 0, 0], color: '#9db4ff', detail: 0.5 }], Array.from({ length: 34 }, (_, i) => {
    const p = pud[i % 5], on = i < 15;
    return { at: on ? [p[0] + (r() - 0.5) * p[2], 0.11, p[1] + (r() - 0.5) * p[3]] : [(r() - 0.5) * 7, 0.09, 1.6 + r() * 4], ph: r(), every: LEN / (10 + Math.floor(r() * 7)) };
  }), { wobble: 0.008, boil: 0 });
  stage.add(rings, (t) => rings.place((it) => { const u = (t / it.every + it.ph) % 1; return { scale: u < 0.6 ? 0.25 + u * 1.7 : 0.001 }; }));

  /* the hero stall */
  const planks = Array.from({ length: 9 }, (_, i) => ({ box: [0.37, 0.98, 0.1], at: [-1.52 + i * 0.38, 0.02, 0.98], color: i % 2 ? '#8a4c5c' : WOOD }));
  stage.add(model([
    { box: [3.4, 1.0, 1.25], at: [0, 0, 0.35], color: DARKWOOD }, ...planks,
    { box: [3.75, 0.15, 1.5], at: [0, 0.99, 0.4], color: '#a86250', round: 0.06 },
    ...[-1.66, 1.66].flatMap((x) => [{ drum: [0.1, 0.09, 3.0], at: [x, 0, 0.95], color: DARKWOOD }, { drum: [0.1, 0.09, 3.1], at: [x, 0, -0.2], color: DARKWOOD }]),
    { roll: [[[-1.8, 2.72, 1.2], [1.8, 2.72, 1.2]], 0.06], color: DARKWOOD },
    { box: [3.4, 2.1, 0.12], at: [0, 1.1, -0.28], color: '#6b3468' },                                        // back cloth, so the cat reads
    ...[-1.1, 0, 1.1].map((x) => ({ cut: [[[-0.5, 0.3], [0.5, 0.33], [0.52, -0.22], [0.38, -0.33], [0.22, -0.22], [0.1, -0.35], [-0.06, -0.23], [-0.2, -0.34], [-0.34, -0.22], [-0.5, -0.32]], 0.07], at: [x, 0.6, 1.07], color: x ? TEAL : PINK })),
    ...awning(4.1, 2.35, 3.05, 0.5, PINK, '#f3d7a8', 8),
    { drum: [0.06, 0.06, 0.8], at: [-0.7, 3.1, 0.4], color: DARKWOOD }, { drum: [0.06, 0.06, 0.8], at: [0.6, 3.1, 0.4], color: DARKWOOD },
  ], { wobble: 0.055, grain: 1.5, boil: 0, seed: 5 }));
  // bowls and a teapot on the back shelf
  stage.add(model([
    { box: [3.0, 0.1, 0.4], at: [0, 1.95, -0.1], color: '#a86250' },
    ...[-1.2, -0.85, -0.5, 0.4, 0.75].map((x, i) => ({ drum: [0.1, 0.16, 0.17], at: [x, 2.04, -0.05], color: ['#f3d7a8', TEAL, '#8d6ad0', '#f3d7a8', PINK][i] })),
    { drum: [0.2, 0.17, 0.26], at: [1.2, 2.04, -0.05], color: '#2f86b0' }, { ball: 0.05, at: [1.2, 2.34, -0.05], color: CREAM }, { roll: [[[1.02, 2.12, 0], [0.92, 2.2, 0.02], [0.88, 2.3, 0.02]], 0.04], color: '#2f86b0' },
  ], { wobble: 0.015, grain: 3, boil: 0 }));
  // dumpling baskets
  stage.add(model([0, 1, 2].flatMap((i) => [
    { drum: [0.38, 0.38, 0.24], at: [1.28 + (i === 1 ? 0.03 : 0), 1.13 + i * 0.25, 0.35], color: '#d9a45c' }, { ring: [0.375, 0.035], at: [1.28, 1.35 + i * 0.25, 0.35], rot: [Math.PI / 2, 0, 0], color: '#a9713c' },
  ]).concat([[0, 0.12], [-0.17, -0.08], [0.17, -0.08]].map(([x, z]) => ({ turn: [[0, 0], [0.15, 0.02], [0.16, 0.1], [0.06, 0.2], [0.03, 0.24], [0, 0.24]], at: [1.28 + x, 1.84, 0.35 + z], color: '#f6e3c4' }))), { wobble: 0.015, grain: 3, boil: 0.1 }));
  const steam = scatter([{ ball: 0.16, color: '#e6dcff' }, { ball: 0.12, at: [0.14, 0.05, 0], color: '#e6dcff' }, { ball: 0.1, at: [-0.12, 0.06, 0.04], color: '#e6dcff' }], Array.from({ length: 4 }, (_, i) => ({ at: [1.28, 2.1, 0.35], ph: i / 4 })), { wobble: 0.02, grain: 5, boil: 0.8, mat: { rough: 1, sheen: 0.9, bump: 0.008 } });
  stage.add(steam, (t) => steam.place((it) => { const u = (t / 4 + it.ph) % 1; return { at: [1.28 + Math.sin(u * 5 + it.ph * 9) * 0.1, 2.05 + u * 0.85, 0.4], scale: Math.sin(u * Math.PI) ** 0.7 * 0.62 + 0.001, rot: u * 3 }; }));

  // the neon fish on the roof
  const fish = model([
    { cut: [[...Array.from({ length: 13 }, (_, i) => { const a = Math.PI - i / 12 * 2.7; return [-0.2 + Math.cos(a) * 0.72, Math.sin(a) * 0.4]; }), [0.8, 0.36], [0.95, 0.3], [0.82, 0], [0.95, -0.3], [0.8, -0.36], ...Array.from({ length: 12 }, (_, i) => { const a = Math.PI + (12 - i) / 12 * 2.7; return [-0.2 + Math.cos(a) * 0.72, Math.sin(a) * 0.38]; })], 0.22], color: '#17857f', glow: '#0fb0a4' },
  ], { wobble: 0.03, boil: 0.2 });
  fish.add(model([{ ball: [0.09, 0.1, 0.05], at: [-0.52, 0.1, 0.12], color: '#2b2233' }, { roll: [[[-0.3, 0.26, 0.12], [-0.2, 0, 0.14], [-0.3, -0.22, 0.12]], 0.035], color: '#0c4a55' }, ...[[0.05, 0.12], [0.05, -0.12], [0.28, 0]].map(([x, y]) => ({ roll: [[[x, y + 0.09, 0.12], [x + 0.07, y, 0.13], [x, y - 0.09, 0.12]], 0.025], color: '#0c4a55' })), { roll: [[[-0.82, -0.08, 0.11], [-0.7, -0.14, 0.12], [-0.58, -0.1, 0.12]], 0.025], color: '#0c4a55' }], { wobble: 0.01 }));
  fish.position.set(-0.05, 4.15, 0.45); stage.add(fish, (t) => { fish.rotation.z = wave(t, 4, 0.04); });

  // the cat
  const c = cat(); c.root.position.set(-0.28, 1.14, 0.46); c.root.scale.setScalar(0.88); stage.add(c.root, c.tick);

  // the drip that wakes it, and what is left of the bubble
  const drip = model([{ turn: bead(0.16, 0.17), color: '#8fc4ff' }], { mat: { rough: 0.15, coat: 1 }, wobble: 0.006, boil: 0.4 });
  stage.add(drip, (time) => {
    const t = time % LEN, grow = smooth(9.6, 11.8, t), fall = t > 11.9 ? (t - 11.9) / 0.3 : 0;
    drip.visible = t > 9.6 && fall < 1; drip.scale.setScalar(0.1 + grow * 0.9); drip.scale.y *= 1 + fall * 0.4;
    drip.position.set(0.42, lerp(2.56, 1.6, Math.min(1, fall) ** 2), 1.62 - Math.min(1, fall) * 0.2);
  });
  const splat = scatter([{ ball: [0.05, 0.07, 0.05], color: '#9fdcff', detail: 0.6 }], Array.from({ length: 11 }, (_, i) => ({ at: [0, 0, 0], a: i / 11 * 6.28 + (i % 3) * 0.2, k: i % 2 ? 1.15 : 0.65 })), { mat: { rough: 0.2, coat: 1 }, boil: 0 });
  stage.add(splat, (time) => { const t = time % LEN, u = (t - 12.2) / 0.3; splat.visible = u > 0 && u < 1; if (splat.visible) splat.place((it) => ({ at: [0.52 + Math.cos(it.a) * it.k * (0.22 + u * 0.45), 1.35 + Math.sin(it.a) * it.k * (0.22 + u * 0.45) - u * u * 0.2, 1.5], scale: 1.2 - u * 0.6, rot: [0, 0, it.a] })); });

  /* other stalls, up the hill */
  const GOODS = [['#2f9c9a', '#c43d78', '#8fb04a'], ['#8d6ad0', '#8fb04a', '#f3d7a8'], ['#c43d78', '#f3d7a8', '#2f9c9a']];
  [[-3.7, 0, -0.3, 0.45, TEAL, '#f3d7a8'], [4.0, 0, 0.6, -0.5, '#6a4fc4', '#f3d7a8'],
    [-2.9, T1, -3.1, 0.2, '#7a4fd0', '#f0a8c8'], [2.7, T1, -3.3, -0.2, TEAL, '#f3d7a8'], [0.0, T1, -3.5, 0, '#3d62c0', '#f3d7a8'], [-6, T1, -3.3, 0.2, PINK, '#f3d7a8'], [6, T1, -3.3, -0.2, '#7a4fd0', '#f0a8c8'],
    [-3.6, T2, -7.1, 0.2, PINK, '#f3d7a8'], [0.6, T2, -7.2, 0, TEAL, '#f3d7a8'], [3.8, T2, -7, -0.2, '#7a4fd0', '#f0a8c8']].forEach(([x, y, z, a, c1, c2], i) => {
    const s = sideStall(c1, c2, GOODS[i % 3], 30 + i); s.position.set(x, y, z); s.rotation.y = a; stage.add(s);
  });

  /* the town behind */
  const town = ['#4a3f9c', '#6a3f90', '#33589c', '#573a86', '#7a4590', '#3c4c9c', '#553f96'], warm = [], cool = [];
  [[-7.4, 2.4, 4.0], [-5.1, 2.0, 3.0], [-3.0, 2.0, 4.4], [-0.9, 1.9, 3.3], [1.2, 2.1, 4.9], [3.4, 2.0, 3.5], [5.5, 2.1, 4.4], [7.8, 2.4, 3.4]].forEach(([x, w, h], i) => {
    const z = -9.6 - (i % 2) * 0.6;
    const b = model([{ box: [w, h, 1.8], color: town[i % 7] }, i % 3 === 0 ? { box: [w * 1.12, 0.25, 2], at: [0, h, 0], color: town[(i + 2) % 7] } : { roof: [w * 1.2, 0.9, 2.1], at: [0, h - 0.05, 0], color: i % 2 ? '#2a7f93' : '#9c3f80' },
      ...(i % 3 === 0 ? [{ drum: [0.3, 0.3, 0.5], at: [0.4, h + 0.2, 0], color: '#8a4c5c' }, { cone: [0.4, 0.3], at: [0.4, h + 0.7, 0], color: WOOD }] : [])], { wobble: 0.08, grain: 1, boil: 0, seed: 60 + i });
    b.position.set(x, T2, z); stage.add(b);
    for (let wy = 0.9; wy < h - 0.5; wy += 0.85) for (const wx of [-0.28, 0.28]) if (r() < 0.8) (r() < 0.75 ? warm : cool).push({ at: [x + wx * w, T2 + wy, z + 0.92], scale: 0.85 + r() * 0.3, rot: (r() - 0.5) * 0.06 });
  });
  stage.add(scatter([{ box: [0.4, 0.5, 0.12], color: '#e8a850', glow: '#ff9d3c', detail: 0.5 }], warm, { wobble: 0.02, boil: 0 }));
  stage.add(scatter([{ box: [0.4, 0.5, 0.12], color: '#d0508c', glow: '#f0508c', detail: 0.5 }], cool, { wobble: 0.02, boil: 0 }));

  /* lanterns on strings */
  const lant = [[], [], []], cords = [], poles = [];
  const string = (x0, y0, x1, y1, z, sag, n) => {
    const at = (u) => [lerp(x0, x1, u), lerp(y0, y1, u) - Math.sin(u * Math.PI) * sag, z];
    cords.push({ roll: [Array.from({ length: 9 }, (_, i) => at(i / 8)), 0.03], color: '#3a2a5c' });
    for (let i = 0; i < n; i++) lant[i % 3].push({ at: at((i + 0.5) / n), ph: r(), scale: 0.85 + r() * 0.3 });
    poles.push({ drum: [0.1, 0.08, y0 + 0.2], at: [x0, 0, z], color: DARKWOOD }, { drum: [0.1, 0.08, y1 + 0.2], at: [x1, 0, z], color: DARKWOOD });
  };
  string(-4.6, 5.0, 4.6, 5.2, -1.3, 0.55, 9);
  string(-5.4, 6.3, 5.4, 6.1, -4.9, 0.7, 10);
  string(-6.4, 7.9, 6.4, 8.1, -8.0, 0.9, 11);
  lant[0].push({ at: [-1.15, 2.74, 1.25], ph: 0.1, scale: 1.05 }); lant[2].push({ at: [1.72, 2.74, 1.3], ph: 0.6, scale: 1.0 });
  stage.add(model([...cords, ...poles], { wobble: 0.02, grain: 1, boil: 0 }));
  [['#ffc46a', '#ffa53a'], ['#e8558a', '#ff4d86'], ['#ffd98a', '#ffc04d']].forEach(([col, glow], k) => {
    const g = scatter([
      { ball: [0.23, 0.25, 0.23], at: [0, -0.45, 0], color: col, glow }, ...[[-0.36, 0.215], [-0.47, 0.228], [-0.58, 0.195]].map(([y, R]) => ({ ring: [R, 0.014], at: [0, y, 0], rot: [1.57, 0, 0], color: '#a8452f', detail: 0.6 })),
      { drum: [0.11, 0.11, 0.08], at: [0, -0.22, 0], color: '#8a2f5a', detail: 0.6 }, { drum: [0.11, 0.11, 0.08], at: [0, -0.7, 0], color: '#8a2f5a', detail: 0.6 },
      { roll: [[[0, 0, 0], [0, -0.2, 0]], 0.025], color: '#3a2a5c' }, { roll: [[[0, -0.7, 0], [0, -0.88, 0]], 0.04], color: '#8a2f5a' },
    ], lant[k], { wobble: 0.015, grain: 3, boil: 0.3 });
    stage.add(g, (t) => g.place((it) => ({ rot: [wave(t, 4, 0.06, it.ph), 0, wave(t, LEN / 5, 0.13, it.ph)] })));
  });

  /* people under umbrellas. Nobody else gets a face: the cat is the only one we know */
  const UMB = ['#d63f7c', '#1f9e98', '#f3d7a8', '#8d6ad0', '#3f7fd0', '#d63f7c', '#1f9e98', '#f3d7a8'];
  const folk = [[T1, -2.25, 1, 0], [T1, -2.2, -1, 0.35], [T1, -2.4, 1, 0.55], [T2, -5.9, -1, 0.1], [T2, -5.95, 1, 0.45], [T2, -6.1, -1, 0.7], [0, -0.95, 1, 0.85], [T1, -2.3, -1, 0.8]]
    .map(([y, z, d, ph], i) => ({ at: [0, y, z], d, ph, color: UMB[i], scale: 0.95 + r() * 0.2 }));
  const queue = [[-2.45, 0, 1.0, 0.5], [2.45, 0, 0.55, -0.6], [3.1, 0, 1.4, -0.9], [-3.3, 0, 1.5, 0.9]].map(([x, y, z, a], i) => ({ at: [x, y, z], rot: a, ph: i * 0.23, scale: 1.05 + (i % 2) * 0.1, color: ['#1f9e98', '#d63f7c', '#8d6ad0', '#f3d7a8'][i], q: true }));
  folk.push(...queue);
  const bodies = scatter([{ drum: [0.25, 0.16, 0.72], at: [0, 0.06, 0], color: '#ffffff', detail: 0.7 }], folk.map((f, i) => ({ ...f, color: ['#5a4ab0', '#7a3f8f', '#2f6f9c', '#a0567c'][i % 4] })), { wobble: 0.02, boil: 0.4 });
  const heads = scatter([{ ball: 0.22, at: [0, 0.92, 0], color: '#e8a884', detail: 0.8 }, { dome: [0.235, 0.2], at: [0, 0.95, -0.03], color: '#4a2f5c', detail: 0.7 }, { ball: 0.075, at: [0.26, 0.5, 0.2], color: '#e8a884', detail: 0.6 }], folk.map(({ color, ...f }) => f), { wobble: 0.02, boil: 0.4 });
  stage.add(heads);
  const brollies = scatter([{ dome: [0.62, 0.34], at: [0, 1.22, 0], color: '#ffffff' }, ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ ball: [0.17, 0.09, 0.17], at: [Math.cos(i * 0.785) * 0.5, 1.22, Math.sin(i * 0.785) * 0.5], color: i % 2 ? '#ffffff' : '#e0d4ea', detail: 0.5 })), { ball: 0.06, at: [0, 1.58, 0], color: '#ffffff', detail: 0.5 }, { roll: [[[0.26, 0.5, 0.2], [0.1, 1.25, 0.1]], 0.03], color: '#8a6a7a', detail: 0.5 }], folk, { wobble: 0.025, boil: 0.4, mat: { rough: 0.4, coat: 0.3 } });
  const walk = (t) => (it) => {
    if (it.q) return { rot: [wave(t, 4, 0.04, it.ph), it.rot, wave(t, 2, 0.06, it.ph)] };
    const u = (t / LEN + it.ph) % 1, x = (u * 15 - 7.5) * it.d;
    return { at: [x, it.at[1] + Math.abs(wave(t, 1, 0.06, it.ph * 3)), it.at[2]], rot: [0, it.d * 1.57, wave(t, 1, 0.07, it.ph * 3)] };
  };
  stage.add(bodies, (t) => { const w = walk(t); bodies.place(w); heads.place(w); brollies.place(w); });
  stage.add(brollies);

  /* cotton rain clouds, hung on strings */
  const cl = [[-3.6, 7.6, -4.6, 1.15], [-0.9, 8.1, -5.4, 1.0], [1.7, 7.7, -4.6, 1.25], [4.3, 8.0, -5.2, 1.0], [-6.2, 8.0, -5.2, 1.1], [6.6, 7.7, -4.8, 1.1]];
  const clouds = scatter([{ ball: [0.8, 0.5, 0.5], color: '#6f66b8' }, { ball: [0.55, 0.45, 0.45], at: [-0.75, -0.08, 0], color: '#665cae' }, { ball: [0.5, 0.42, 0.45], at: [0.75, -0.05, 0.05], color: '#7a70c0' }, { ball: [0.45, 0.4, 0.4], at: [0.2, 0.35, 0], color: '#8279c8' }, { roll: [[[0, 0.3, 0], [0, 6, 0]], 0.02], color: '#8279c8' }],
    cl.map(([x, y, z, s]) => ({ at: [x, y, z], scale: s, rot: (r() - 0.5) * 0.4 })), { wobble: 0.07, grain: 3, boil: 0.6, mat: { rough: 1, sheen: 0.9, bump: 0.008 } });
  stage.add(clouds, (t) => clouds.place((it, i) => ({ at: [it.at[0] + wave(t, 16, 0.2, i * 0.3), it.at[1] + wave(t, 8, 0.05, i * 0.2), it.at[2]] })));

  /* rain */
  const drops = [];
  while (drops.length < 230) {
    const x = (r() - 0.5) * 11, z = -7 + r() * 11.5, roof = Math.abs(x) < 2.2 && z > -0.8 && z < 1.9;
    if (Math.abs(x) < 1.7 && z > 1.6) continue;                        // thin it out between the lens and the cat
    drops.push({ at: [x, 0, z], low: roof ? 3.5 : z < -5.6 ? T2 : z < -2 ? T1 : 0, ph: r(), every: LEN / (10 + Math.floor(r() * 4)), scale: 0.8 + r() * 0.5 });
  }
  for (let i = 0; i < 30; i++) { const x = -2 + i * 0.138 + r() * 0.06; if (x > -0.45 && x < 1.1) continue;   /* drops over the face read as tears */ drops.push({ at: [x, 0, 1.72 + r() * 0.35], low: 0.05, top: 2.6, ph: r(), every: LEN / (9 + Math.floor(r() * 6)), scale: 0.5 + r() * 0.2 }); }
  const rain = scatter([{ turn: bead(0.06, 0.19), color: '#9db8ff', detail: 0.45 }], drops, { wobble: 0.004, boil: 0, mat: { rough: 0.25, coat: 0.8 } });
  stage.add(rain, (t) => rain.place((it) => { const u = (t / it.every + it.ph) % 1, y = it.top ? lerp(it.top, it.low, Math.min(1, u * 1.7) ** 1.6) : lerp(8.6, it.low, u); return { at: [it.top ? it.at[0] : it.at[0] - y * 0.06 + 0.2, y, it.at[2]], rot: [0, 0, it.top ? 0 : -0.06], scale: it.top && u * 1.7 > 0.98 ? 0.001 : it.scale }; }));

  /* foreground clutter */
  stage.add(model([
    { box: [0.9, 0.5, 0.7], at: [-2.35, 0, 2.2], rot: [0, 0.3, 0], color: '#8a4c5c' },
    ...[0, 1, 2].map((i) => ({ ball: [0.32, 0.11, 0.14], at: [-2.5 + i * 0.17, 0.56, 2.1 + (i % 2) * 0.16], rot: [0, 0.6 - i * 0.3, 0.1], color: ['#5fa8c8', '#8fc0d8', '#4a8fb8'][i] })),
    ...[0, 1, 2].map((i) => ({ cut: [[[0, 0], [0.16, 0.12], [0.16, -0.12]], 0.06], at: [-2.2 + i * 0.17, 0.6, 1.95 + (i % 2) * 0.16], color: '#4a8fb8' })),
    { drum: [0.28, 0.36, 0.5], at: [2.0, 0, 1.9], color: TEAL }, { ring: [0.35, 0.035], at: [2.0, 0.5, 1.9], rot: [1.57, 0, 0], color: '#14605e' }, { drum: [0.31, 0.31, 0.03], at: [2.0, 0.44, 1.9], color: '#6f9cff' },
    { drum: [0.3, 0.3, 0.1], at: [0.95, 0.42, 2.5], color: '#c43d78' }, { drum: [0.07, 0.07, 0.45], at: [0.78, 0, 2.6], color: DARKWOOD }, { drum: [0.07, 0.07, 0.45], at: [1.12, 0, 2.6], color: DARKWOOD }, { drum: [0.07, 0.07, 0.45], at: [0.95, 0, 2.3], color: DARKWOOD },
  ], { wobble: 0.025, grain: 2.4, boil: 0 }));

  /* lamps */
  const lamp = (col, I, x, y, z, reach) => { const l = new THREE.PointLight(col, I, reach); l.position.set(x, y, z); stage.add(l); return l; };
  const heroLamp = lamp('#ffac5c', 6, 1.9, 2.1, 2.0, 7);
  stage.tick((t) => { heroLamp.intensity = 6.5 * (1 + wave(t, 1.6, 0.05) + wave(t, 4, 0.04)); });
  lamp('#ffb066', 2.2, -1.1, 2.3, 1.0, 4); lamp('#ffb066', 3, 0.4, 2.4, 4.2, 6);
  lamp('#ff5c9c', 6, -3, 3.2, 0.4, 8); lamp('#ffa850', 6, 3.0, 3.4, 0.2, 8);
  lamp('#ffa850', 8, -1.5, 5.6, -3.6, 9); lamp('#ff70b0', 8, 2.2, 7.2, -5.4, 9);

  /* shots */
  const tall = (pos, tgt, to) => ({ pos, tgt, back: 1 });
  stage.shot('wide', { pos: [0.8, 4.4, 13], tgt: [0, 2.6, 0], focus: [0.4, 1.6, 0.9], to: { pos: [0.4, 4.2, 12.2] }, seconds: 4, tall: tall([0.7, 4.3, 13.4], [0, 2.95, 0]) });
  stage.shot('close', { pos: [1.5, 2.4, 6.2], tgt: [0.1, 1.6, 0.5], focus: [0.4, 1.6, 1.2], seconds: 6, tall: tall([1.0, 2.2, 5.7], [0.28, 1.62, 0.5]) });
  stage.shot('drip', { pos: [-0.8, 1.7, 5.0], tgt: [0.35, 2.1, 1], focus: [0.4, 1.8, 1.4], seconds: 2, tall: tall([-0.8, 1.9, 5.3], [0.36, 1.9, 1]) });
  stage.shot('wake', { pos: [1.0, 2.0, 4.9], tgt: [0.3, 1.7, 0.5], focus: [0.4, 1.7, 1.2], seconds: 4, tall: tall([0.75, 1.95, 4.9], [0.34, 1.6, 0.5]) });
  /* the desk it sits on (after the shots: it reads them), then the film, which opens on the desk. Still 16 s, so the story loops. */
  tabletop(stage, { clutter: 0.7 });
  stage.film([{ shot: 'bts', seconds: 2 }, { shot: 'wide', seconds: 2 }, { shot: 'close', seconds: 6 }, { shot: 'drip', seconds: 2.5 }, { shot: 'wake', seconds: 3.5 }]);

  /* sound */
  stage.sound.ambience('rain', { level: 0.6, amount: 0.6 });
  stage.sound.ambience('market', { level: 0.25 });
  stage.sound.music('sleepy', { bpm: 72, level: 0.45 });
  stage.sound.cue(11.9, 'drip');
  stage.sound.cue(12.6, 'pop');
  stage.sound.shot('bts', 0.45); stage.sound.shot('wide', 0.6);
}
