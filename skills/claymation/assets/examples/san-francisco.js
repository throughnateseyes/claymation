// Worked example: San Francisco. Real coastline, hills and landmark positions; toy-sized landmarks.
// stage.trueScale(true) morphs every height and width to the real city's proportions.
// One unit is 400 real metres. x runs east, z runs south.
import { model, scatter, land, geo, coast, face, track, rng, wave, hop, noise, fbm, lerp, lin, smooth, clamp01, squash, THREE } from './lib/claykit.js';
import { tabletop } from './lib/clay-table.js';

export const settings = { radius: 20, centre: [0, 0, -1], thumb: 0.9, lens: 27, mood: 'golden', sun: -32, haze: [26, 74], focus: 1.15 };

const at = geo(37.785, -122.44, 400);
const P = { // the palette: bay teal, bridge vermilion, sun-bleached pastel houses, gold-green hills
  sea: '#3fa7b8', shoal: '#79cfcd', ocean: '#2f86a6', sand: '#f3d9a4', street: '#e6c9a2', park: '#7fbf6e', wood: '#4f9d74', hill: '#b7bd5c', marin: '#b5a94f',
  bridge: '#dc5230', stone: '#d8cbbb', cream: '#fff1da', bark: '#8d5f48', fog: '#f3e9e4', navy: '#34436b',
};
const HOUSES = ['#f7a8a0', '#f9cf7d', '#9ed8c0', '#a9c8ee', '#c9b3ec', '#fbe6c4', '#f2b58a', '#f4f0e6', '#e98d7d', '#b8dfa0'];

const ll = (list) => list.map(([a, b]) => at(a, b));
const CITY = ll([[37.69, -122.500], [37.72, -122.505], [37.735, -122.508], [37.760, -122.511], [37.775, -122.5135], [37.7802, -122.5145], [37.7877, -122.506], [37.788, -122.4945], [37.7905, -122.485], [37.801, -122.4795], [37.8107, -122.4772], [37.8065, -122.468], [37.8072, -122.450], [37.8060, -122.437], [37.8082, -122.428], [37.8062, -122.4225], [37.8088, -122.410], [37.8050, -122.4020], [37.7955, -122.3930], [37.788, -122.387], [37.778, -122.388], [37.770, -122.385], [37.750, -122.378], [37.735, -122.373], [37.72, -122.365], [37.705, -122.385], [37.69, -122.39]]);
const MARIN = ll([[37.8262, -122.4792], [37.833, -122.4725], [37.842, -122.474], [37.862, -122.470], [37.862, -122.56], [37.826, -122.545], [37.818, -122.530], [37.8225, -122.512], [37.8215, -122.498], [37.8268, -122.492], [37.8255, -122.484]]);
const ISLES = [[37.8267, -122.4230, 0.5], [37.8105, -122.3655, 0.75], [37.8235, -122.3705, 0.95]].map(([a, b, r]) => [...at(a, b), r]);
const HILLS = [[37.7544, -122.4477, 282, 1.15], [37.7582, -122.4571, 277, 1.0], [37.7383, -122.4541, 283, 1.5], [37.793, -122.4161, 114, 1.0], [37.8018, -122.419, 92, 0.75], [37.8024, -122.4058, 90, 0.5], [37.7925, -122.435, 113, 1.5], [37.792, -122.468, 115, 1.6], [37.778, -122.452, 130, 0.9], [37.743, -122.4142, 132, 0.9], [37.757, -122.399, 90, 1.0], [37.7683, -122.4412, 175, 0.75], [37.784, -122.503, 110, 1.2], [37.69, -122.43, 420, 4.5], [37.838, -122.496, 290, 1.9], [37.833, -122.522, 260, 1.6], [37.845, -122.482, 230, 1.3], [37.85, -122.51, 340, 2.2]]
  .map(([a, b, m, r]) => { const [x, z] = at(a, b); return [x, z, m / 400 * 2.5, r]; });
const FLAT = 1 / 2.5;                                     // hills are built 2.5x too tall; true scale squashes them back
const hills = (x, z) => HILLS.reduce((h, [a, b, m, r]) => Math.max(h, m * Math.exp(-((x - a) ** 2 + (z - b) ** 2) / (2 * r * r) * 1.6)), 0);
const shore = (x, z) => {
  let d = Math.max(coast(CITY, x, z), coast(MARIN, x, z));
  for (const [a, b, r] of ISLES) d = Math.max(d, r - Math.hypot(x - a, (z - b) * 1.5));
  return d;
};
const ground = (x, z) => { const d = shore(x, z), e = smooth(-0.2, 0.3, d); return lerp(-0.4, 0.2, e) + hills(x, z) * smooth(0.05, 1.0, d); };
const box = (la, lo, lb, lob) => { const a = at(la, lo), b = at(lb, lob); return (x, z) => x > Math.min(a[0], b[0]) && x < Math.max(a[0], b[0]) && z > Math.min(a[1], b[1]) && z < Math.max(a[1], b[1]); };
const ggPark = box(37.7640, -122.512, 37.7748, -122.4535), presidio = box(37.7885, -122.4485, 37.812, -122.4785), [ax, az] = [0.75, 2.35], [dx, dz] = at(37.7596, -122.4269);
const park = (x, z) => ggPark(x, z) || presidio(x, z) || Math.hypot(x - ax, z - az) < 1.0 || Math.hypot(x - dx, z - dz) < 0.5;

export default function scene(stage) {
  const r = rng(11), pick = (a) => a[Math.floor(r() * a.length)];
  const placed = [], crowds = [];                         // everything that changes when the scale changes
  let real = 0, from = 0, to = 0, since = -9;
  stage.trueScale = (on) => { from = real; to = on ? 1 : 0; since = stage.t; };
  const vy = () => lerp(1, FLAT, real);
  let last = 0, resize = () => {};
  stage.tick((t) => { real = lerp(from, to, smooth(0, 1, lin(since, since + 1.4, t))); if (real !== last) { last = real; resize(); } });   // first, so everything else this frame sees the new scale
  // put(object, x, z, { yaw, lift, real }): real is the true size as a fraction of the toy size
  const put = (ob, x, z, o = {}) => { placed.push({ ob, x, z, h: o.sea ? 0 : ground(x, z), lift: o.lift ?? 0, real: [].concat(o.real ?? 0.3) }); ob.rotation.y = o.yaw ?? 0; stage.add(ob, o.tick); return ob; };
  const putAt = (ob, lat, lon, o) => put(ob, ...at(lat, lon), o);
  const crowd = (lumps, items, realSize, opts) => { const g = scatter(lumps, items, opts); items.forEach((i) => { i.h = i.at[1]; }); crowds.push({ g, realSize }); stage.add(g); return g; };

  /* ---------- sea and land ---------- */
  stage.add(land({ x: [-58, 50], z: [-40, 62], step: 0.75, boil: 0.07, seed: 5, height: (x, z) => fbm(x * 0.35, 0, z * 0.8, 9) * 0.22 - 0.14,
    color: (x, z) => { const d = Math.hypot(x, z) < 34 ? shore(x, z) : -9; return new THREE.Color(P.sea).lerp(new THREE.Color(P.ocean), clamp01((-x - 8) / 14)).lerp(new THREE.Color(P.shoal), smooth(-2.2, -0.2, d) * 0.75); }, mat: { rough: 0.45, coat: 0.18 } }));
  const gold = new THREE.Color(P.marin), tmp = new THREE.Color();
  const terrain = stage.add(land({ x: [-27, 17], z: [-20, 27], step: stage.low ? 0.24 : 0.16, wobble: 0.05, height: ground,
    color: (x, z) => {
      const d = shore(x, z), h = hills(x, z), n = noise(x * 0.9, 0, z * 0.9, 4);
      if (z < -10.6 && x < -5) return tmp.set(n > 0.5 ? '#a8a94d' : P.marin).lerp(gold, 0.4);
      if (x < -14.9 && d < 0.42 && z > -1) return tmp.set(P.sand);
      if (d < 0.14) return tmp.set(x < -6 ? '#c9a877' : P.stone);
      if (park(x, z) || z > 16.6) return tmp.set(n > 0.55 ? '#8cc878' : P.park);
      if (h > 0.95) return tmp.set(n > 0.5 ? P.hill : '#a5b85e');
      return tmp.set(P.street).offsetHSL(0, 0, (n - 0.5) * 0.06);
    } }));

  /* ---------- houses, street by street ---------- */
  const keepOut = [];                                     // [x, z, radius]: room around landmarks
  const clear = (lat, lon, rad) => keepOut.push([...at(lat, lon), rad]);
  keepOut.push([0.75, 2.35, 1.15], [-0.4, 2.7, 0.7], [0.9, 3.4, 0.8], [1.7, 3.8, 0.5], [1.75, 1.9, 0.55], [1.8, 2.6, 0.55], [1.9, 3.2, 0.5]); clear(37.7596, -122.4269, 0.55); clear(37.7793, -122.4193, 0.7); clear(37.7552, -122.4528, 0.9); clear(37.7544, -122.4477, 0.8); clear(37.8024, -122.4058, 0.5); clear(37.8029, -122.4484, 0.7); clear(37.7955, -122.3937, 0.5); clear(37.8087, -122.4098, 0.4);
  const downtown = (x, z) => x > 6.6 && x < 11 && z > -3.9 && z < 0.4;
  const homes = [];
  for (let row = -13; row < 34; row++) for (let col = -38; col < 38; col++) {
    const u = col * 0.42 + (Math.floor(col / 5) * 0.2), w = row * 0.62, t = -0.15;
    const x = u * Math.cos(t) - w * Math.sin(t) - 0.4, z = u * Math.sin(t) + w * Math.cos(t);
    const d = coast(CITY, x, z);
    if (d < 0.32 || z > 17 || park(x, z) || downtown(x, z) || hills(x, z) > 1.2 || keepOut.some(([a, b, q]) => Math.hypot(x - a, z - b) < q) || r() < 0.06) continue;
    if (stage.low && (row + col) % 2) continue;
    const s = 0.85 + r() * 0.3;
    homes.push({ at: [x + (r() - 0.5) * 0.06, ground(x, z) - 0.03, z + (r() - 0.5) * 0.05], rot: Math.PI - t + (row % 2 ? Math.PI : 0) + (r() - 0.5) * 0.08, scale: [s, s * (0.8 + r() * 0.5), s], color: pick(HOUSES) });
  }
  crowd([
    { box: [0.34, 0.4, 0.36], color: '#ffffff', detail: 0.5 }, { box: [0.18, 0.3, 0.1], at: [-0.04, 0.02, 0.19], color: '#ffffff', detail: 0.5 },
    { box: [0.38, 0.06, 0.42], at: [0, 0.39, 0], color: '#fffaf0', detail: 0.5 }, { box: [0.1, 0.12, 0.03], at: [-0.04, 0.17, 0.235], color: '#5b5470', glow: '#ffb54d', detail: 0.5 },
    { box: [0.06, 0.15, 0.03], at: [0.12, 0.02, 0.185], color: '#6b4a58', detail: 0.5 }, { box: [0.1, 0.12, 0.03], at: [0, 0.17, -0.185], color: '#5b5470', glow: '#ffb54d', detail: 0.5 },
  ], homes.filter((_, i) => i % 3), [0.8, 0.09, 0.8], { wobble: 0.016, grain: 4, boil: 0 });
  crowd([
    { box: [0.34, 0.36, 0.36], color: '#ffffff', detail: 0.5 }, { roof: [0.4, 0.2, 0.4], at: [0, 0.35, 0], color: '#a8676a', detail: 0.5 },
    { box: [0.09, 0.11, 0.03], at: [-0.08, 0.18, 0.18], color: '#5b5470', glow: '#ffb54d', detail: 0.5 }, { box: [0.09, 0.11, 0.03], at: [0.08, 0.18, 0.18], color: '#5b5470', glow: '#ffb54d', detail: 0.5 },
    { box: [0.08, 0.15, 0.03], at: [0.08, 0, 0.18], color: '#6b4a58', detail: 0.5 }, { box: [0.1, 0.11, 0.03], at: [0, 0.18, -0.18], color: '#5b5470', glow: '#ffb54d', detail: 0.5 },
  ], homes.filter((_, i) => i % 3 === 0), [0.8, 0.09, 0.8], { wobble: 0.016, grain: 4, boil: 0, seed: 6 });

  /* ---------- downtown ---------- */
  const towers = [];
  for (let i = -5; i <= 5; i++) for (let j = -5; j <= 4; j++) {
    const x = 8.9 + i * 0.4 + (r() - 0.5) * 0.08, z = -1.7 + j * 0.42 + (r() - 0.5) * 0.08, d = coast(CITY, x, z), mid = Math.exp(-((x - 9) ** 2 + (z + 1.7) ** 2) / 2.2);
    if (d < 0.3 || [[8.18, -2.83], [9.48, -1.33], [10.2, -2.9]].some(([a, b]) => Math.hypot(x - a, z - b) < 0.5)) continue;
    towers.push({ at: [x, ground(x, z) - 0.03, z], rot: -0.15 + Math.round(r() * 3) * Math.PI / 2, scale: [0.85 + r() * 0.25, 0.4 + mid * (0.7 + r() * 0.75), 0.85 + r() * 0.25], color: pick(['#f6e3cb', '#e9b9a4', '#a8bfdd', '#d9cfe6', '#f3c98f', '#b4d4cc', '#f2efe8', '#d88f7e']) });
  }
  const panes = [0.16, 0.36, 0.56, 0.76].flatMap((y) => [-0.09, 0.09].flatMap((x) => [{ box: [0.1, 0.1, 0.02], at: [x, y, 0.17] }, { box: [0.1, 0.1, 0.02], at: [x, y, -0.17] }, { box: [0.02, 0.1, 0.1], at: [0.17, y, x] }, { box: [0.02, 0.1, 0.1], at: [-0.17, y, x] }])).map((p) => ({ ...p, detail: 0.5, color: '#f5d897', glow: '#ffbe55' }));
  crowd([{ box: [0.34, 1, 0.34], round: 0.05, color: '#ffffff' }, { box: [0.26, 0.06, 0.26], at: [0, 0.99, 0], color: '#ffffff', detail: 0.5 }, ...panes], towers, [0.45, 0.33, 0.45], { wobble: 0.022, grain: 2.2, boil: 0.15 });
  clear(37.7898, -122.3969, 0.3);
  putAt(model([ // the pyramid
    { turn: [[0, 0], [0.42, 0.02], [0.41, 0.1], [0.3, 0.6], [0.2, 1.1], [0.05, 1.95], [0, 2]], sides: 4, color: '#f7efe1' }, { cone: [0.05, 0.5], at: [0, 1.8, 0], color: '#d8d2cc' },
    { box: [0.08, 0.6, 0.3], at: [0, 0.75, 0], color: '#f7efe1' }, ...[0.3, 0.55, 0.8, 1.05, 1.3].map((y) => ({ turn: [[0, 0], [0.425 - y * 0.2, 0], [0.415 - y * 0.2, 0.05], [0, 0.06]], at: [0, y, 0], sides: 4, color: '#bcae9f' })),
  ], { wobble: 0.02, boil: 0.2 }), 37.7952, -122.4028, { yaw: 0.6, real: [0.3, 0.29, 0.3] });
  putAt(model([ // the tall rounded one
    { turn: [[0, 0], [0.26, 0.01], [0.27, 0.2], [0.27, 1.4], [0.23, 1.9], [0.15, 2.25], [0, 2.4]], color: '#c9d8e8', sides: 22 },
    ...[0.3, 0.55, 0.8, 1.05, 1.3, 1.55, 1.8, 2.0].map((y) => ({ ring: [0.272 - Math.max(0, y - 1.35) * 0.1, 0.016], at: [0, y, 0], rot: [Math.PI / 2, 0, 0], color: '#f4f6f8' })), { ball: 0.1, at: [0, 2.32, 0], color: '#ffe2a0', glow: '#ffd27a' },
  ], { wobble: 0.02, boil: 0.2 }), 37.7898, -122.3969, { real: [0.22, 0.34, 0.22] });
  putAt(model([ // the ferry clock tower
    { box: [1.1, 0.26, 0.28], color: '#ece0cc' }, { box: [0.24, 0.85, 0.24], color: '#f3e8d5' }, { box: [0.19, 0.22, 0.19], at: [0, 0.85, 0], color: '#ece0cc' }, { dome: [0.1, 0.16], at: [0, 1.06, 0], color: '#b9a998' },
    { drum: [0.075, 0.075, 0.03], at: [0, 0.7, 0.115], rot: [Math.PI / 2, 0, 0], color: '#fffaf0' }, { box: [0.014, 0.06, 0.02], at: [0, 0.7, 0.14], color: '#3b3346' }, ...[-0.42, -0.28, 0.28, 0.42].map((x) => ({ box: [0.08, 0.13, 0.03], at: [x, 0.04, 0.14], color: '#7b6c78' })),
  ], { wobble: 0.015, boil: 0.2 }), 37.7955, -122.3940, { yaw: 2.2, real: [0.5, 0.16, 0.4] });
  putAt(model([{ drum: [0.16, 0.14, 0.8], color: '#f5ead8' }, { drum: [0.17, 0.17, 0.09], at: [0, 0.76, 0], color: '#e6d6bd' }, ...[0, 1, 2, 3, 4, 5].map((i) => ({ box: [0.04, 0.12, 0.02], at: [Math.cos(i * 1.05) * 0.145, 0.6, Math.sin(i * 1.05) * 0.145], rot: [0, 1.57 - i * 1.05, 0], color: '#8d7f86' }))], { wobble: 0.012, boil: 0.2 }), 37.8024, -122.4058, { real: [0.25, 0.2, 0.25] });
  putAt(model([ // city hall
    { box: [0.95, 0.3, 0.5], color: '#efe6d8' }, { box: [0.42, 0.14, 0.42], at: [0, 0.3, 0], color: '#e5d9c7' }, { drum: [0.2, 0.19, 0.2], at: [0, 0.43, 0], color: '#f2eadd' }, { dome: [0.21, 0.26], at: [0, 0.62, 0], color: '#8fa9a2' }, { cone: [0.05, 0.26], at: [0, 0.85, 0], color: '#f2c14e' },
    ...[-0.36, -0.24, -0.12, 0.12, 0.24, 0.36].map((x) => ({ drum: [0.03, 0.03, 0.28], at: [x, 0, -0.27], color: '#fff8ec' })),
  ], { wobble: 0.014, boil: 0.2 }), 37.7793, -122.4193, { yaw: -0.15, real: [0.5, 0.22, 0.4] });
  putAt(model([ // the rotunda on the lagoon
    { drum: [0.7, 0.68, 0.06], at: [0, -0.02, -0.5], color: '#6fc3c9' }, ...Array.from({ length: 8 }, (_, i) => ({ drum: [0.065, 0.055, 0.5], at: [Math.cos(i * 0.785) * 0.33, 0, Math.sin(i * 0.785) * 0.33], color: '#dd9f7b' })), { drum: [0.42, 0.42, 0.1], at: [0, 0.48, 0], color: '#e3ab88' }, { dome: [0.36, 0.34], at: [0, 0.57, 0], color: '#e8bd8f' },
    ...[-0.85, -0.62, 0.62, 0.85].map((x) => ({ drum: [0.05, 0.045, 0.4], at: [x, 0, 0.12], color: '#dd9f7b' })), { box: [0.36, 0.07, 0.14], at: [-0.73, 0.4, 0.12], color: '#e3ab88' }, { box: [0.36, 0.07, 0.14], at: [0.73, 0.4, 0.12], color: '#e3ab88' },
  ], { wobble: 0.016, boil: 0.2 }), 37.8029, -122.4484, { yaw: -0.3, real: [0.22, 0.13, 0.22] });
  putAt(model([ // the three-pronged mast
    ...[0, 1, 2].flatMap((i) => { const a = i * 2.094 + 0.5, c = Math.cos(a), s = Math.sin(a); return [{ roll: [[[c * 0.34, 0, s * 0.34], [c * 0.16, 0.9, s * 0.16], [c * 0.12, 1.25, s * 0.12], [c * 0.19, 1.6, s * 0.19]], 0.04], color: '#e0623f' }, { roll: [[[c * 0.19, 1.6, s * 0.19], [c * 0.19, 2.2, s * 0.19]], 0.026], color: '#fbf3e6' }]; }),
    { ring: [0.2, 0.03], at: [0, 0.65, 0], rot: [1.57, 0, 0], color: '#fbf3e6' }, { ring: [0.14, 0.03], at: [0, 1.2, 0], rot: [1.57, 0, 0], color: '#fbf3e6' }, { ring: [0.19, 0.035], at: [0, 1.6, 0], rot: [1.57, 0, 0], color: '#e0623f' },
  ], { wobble: 0.012, boil: 0.2 }), 37.7552, -122.4528, { real: [0.28, 0.34, 0.28] });
  const mill = putAt(model([{ drum: [0.24, 0.16, 0.6], color: '#7a5a4a' }, { dome: [0.18, 0.18], at: [0, 0.58, 0], color: '#5f8f6a' }], { wobble: 0.015 }), 37.7705, -122.5090, { real: 0.18 });
  const sails = model([0, 1, 2, 3].map((i) => ({ box: [0.1, 0.5, 0.025], at: [Math.cos(i * 1.571 + 1.571) * 0.03, Math.sin(i * 1.571 + 1.571) * 0.03, 0], rot: [0, 0, i * 1.571], color: '#fff3df' })), { wobble: 0.01 });
  sails.position.set(-0.05, 0.6, -0.22); sails.rotation.y = 0.4; mill.add(sails);
  stage.tick((t) => { sails.rotation.z = t * 0.9; });

  /* ---------- the painted row ---------- */
  ['#f6c667', '#8fc7d9', '#f29c8f', '#a8d5a2', '#c8a8e0', '#f7dcb0'].forEach((color, i) => {
    const trim = '#fff8ea', dark = '#5d5170', h = 0.46 + (i % 2) * 0.04;
    put(model([
      { box: [0.3, h, 0.34], color }, { roof: [0.335, 0.25, 0.36], at: [0, h - 0.01, 0], color: ['#6c6f93', '#8a5a5a', '#4f7a7a'][i % 3] }, { box: [0.15, h * 0.8, 0.09], at: [-0.055, 0, 0.18], color }, { cone: [0.115, 0.16], at: [-0.055, h * 0.79, 0.18], sides: 8, color: ['#6c6f93', '#8a5a5a', '#4f7a7a'][i % 3] },
      { box: [0.33, 0.03, 0.04], at: [0, h - 0.03, 0.17], color: trim }, { box: [0.18, 0.022, 0.12], at: [-0.055, 0.2, 0.18], color: trim }, { box: [0.06, 0.09, 0.02], at: [-0.055, 0.07, 0.225], color: '#ffe2a0', glow: true }, { box: [0.06, 0.1, 0.02], at: [-0.055, 0.25, 0.225], color: '#ffe2a0', glow: true },
      { ball: [0.035, 0.035, 0.015], at: [0, h + 0.09, 0.175], color: trim }, { box: [0.075, 0.16, 0.02], at: [0.085, 0.05, 0.17], color: dark }, { box: [0.1, 0.05, 0.1], at: [0.085, 0, 0.21], color: '#d9c9b8' }, { box: [0.1, 0.025, 0.05], at: [0.085, 0.045, 0.19], color: '#d9c9b8' },
    ], { wobble: 0.01, grain: 5, seed: i + 2, boil: 0.5 }), 1.62 + i * 0.045, 1.55 + i * 0.35, { yaw: -Math.PI / 2 - 0.13, real: 0.1 });
  });

  /* ---------- the bridge ---------- */
  const [sx, sz] = at(37.8143, -122.4776), [nx, nz] = at(37.8254, -122.4793), half = Math.hypot(nx - sx, nz - sz) / 2, steel = P.bridge, dark = '#c8432a';
  const cable = (x) => { const a = Math.abs(x); return a < half ? 0.86 + 1.66 * (a / half) ** 2 : lerp(2.52, 0.8, lin(half, half + 1.15, a)); };
  const lumps = [{ box: [half * 2 + 2.5, 0.1, 0.44], at: [0, 0.68, 0], color: dark, round: 0.03 }, { box: [half * 2 + 2.5, 0.03, 0.34], at: [0, 0.77, 0], color: '#6b5f6b', detail: 0.5 }];
  for (const s of [-1, 1]) {
    lumps.push({ box: [0.5, 0.3, 0.8], at: [half * s, -0.1, 0], color: P.stone }, { box: [0.3, 1.0, 0.4], at: [(half + 1.15) * s, -0.2, 0], color: P.stone });
    for (const k of [-1, 1]) lumps.push({ box: [0.2, 1.3, 0.13], at: [half * s, 0.1, 0.25 * k], color: steel }, { box: [0.16, 1.15, 0.11], at: [half * s, 1.38, 0.25 * k], color: steel });
    for (const [y, h] of [[0.4, 0.1], [1.1, 0.12], [1.5, 0.11], [1.9, 0.1], [2.3, 0.12]]) lumps.push({ box: [0.12, h, 0.5], at: [half * s, y, 0], color: steel });
  }
  for (const k of [-1, 1]) {
    const pts = []; for (let i = -22; i <= 22; i++) { const x = i / 22 * (half + 1.15); pts.push([x, cable(x), 0.25 * k]); }
    lumps.push({ roll: [pts, 0.034], color: steel, detail: 0.7 });
    for (let i = -14; i <= 14; i++) { const x = i * 0.18; if (Math.abs(Math.abs(x) - half) < 0.12) continue; const y = cable(x) - 0.74; if (y > 0.06) lumps.push({ box: [0.016, y, 0.016], at: [x, 0.74, 0.25 * k], color: steel, detail: 0.5 }); }
  }
  const bridge = put(model(lumps, { wobble: 0.016, grain: 1.6, boil: 0.25 }), (sx + nx) / 2, (sz + nz) / 2, { sea: true, yaw: Math.atan2(-(sz - nz), sx - nx), real: [1, 0.22, 0.35] });
  const cars = scatter([{ box: [0.13, 0.06, 0.08], color: '#ffffff', detail: 0.5 }, { box: [0.075, 0.05, 0.07], at: [0, 0.05, 0], color: '#fff6e6', detail: 0.5 }], Array.from({ length: 12 }, (_, i) => ({ at: [0, 0, 0], u: i / 12, color: pick(['#ffd36b', '#8fdcbf', '#ff9eb1', '#8ccaf7', '#fff0dc']) })), { wobble: 0.006, grain: 8 });
  bridge.add(cars);
  stage.tick((t) => cars.place((c, i) => { const side = i % 2 ? 1 : -1, u = (c.u + t * 0.035) % 1, len = half * 2 + 2.3; return { at: [(u - 0.5) * len * side, 0.8, 0.09 * side] }; }));
  // the bay bridge, smaller, behind downtown
  const [bx, bz] = at(37.7885, -122.387), [yx, yz] = at(37.808, -122.366), bl = Math.hypot(yx - bx, yz - bz), bay = [{ box: [bl, 0.07, 0.24], at: [0, 0.42, 0], color: '#aab2c0' }];
  [-0.36, -0.12, 0.12, 0.36].forEach((u) => { for (const k of [-1, 1]) bay.push({ box: [0.09, 1.1, 0.06], at: [u * bl, 0, 0.14 * k], color: '#b9c0cc' }); for (const y of [0.65, 0.95]) bay.push({ box: [0.06, 0.06, 0.3], at: [u * bl, y, 0], color: '#b9c0cc' }); });
  for (const k of [-1, 1]) { const pts = []; for (let i = 0; i <= 36; i++) { const u = i / 36 - 0.5, p = ((u + 0.36) / 0.24 % 1 + 1) % 1; pts.push([u * bl, Math.abs(u) > 0.36 ? lerp(1.08, 0.48, (Math.abs(u) - 0.36) / 0.14) : 0.5 + 0.58 * (2 * p - 1) ** 2, 0.14 * k]); } bay.push({ roll: [pts, 0.024], color: '#c4cad4', detail: 0.6 }); }
  put(model(bay, { wobble: 0.012, grain: 1.6, boil: 0.15 }), (bx + yx) / 2, (bz + yz) / 2, { sea: true, yaw: Math.atan2(-(yz - bz), yx - bx), real: [1, 0.36, 0.4] });

  /* ---------- island lighthouse, trees ---------- */
  put(model([{ box: [0.5, 0.2, 0.2], at: [-0.05, 0, 0], color: '#e8dcc6' }, { box: [0.22, 0.14, 0.18], at: [-0.1, 0.19, 0], color: '#d9cab2' }, { drum: [0.05, 0.04, 0.4], at: [0.28, 0, 0.02], color: '#fbf5ea' }, { ball: 0.045, at: [0.28, 0.43, 0.02], color: '#ffd98a', glow: '#ffcf70' }], { wobble: 0.012, boil: 0.2 }), ISLES[0][0], ISLES[0][1], { yaw: 0.5, real: 0.3 });
  const trees = [];
  for (let i = 0; i < 1500 && trees.length < (stage.low ? 120 : 260); i++) {
    const x = lerp(-15.4, 4, r()), z = lerp(-8, 5.6, r()), d = coast(CITY, x, z);
    if (d < 0.35 || !park(x, z) || (Math.hypot(x - ax, z - az) < 1.15 && (x > 0.1 || z > 2.2)) || trees.some((q) => Math.hypot(q.at[0] - x, q.at[2] - z) < 0.26)) continue;
    const s = 0.5 + r() * 0.55; trees.push({ at: [x, ground(x, z) - 0.02, z], rot: r() * 6, scale: s, color: pick(['#ffffff', '#f2ffd9', '#dff3e2', '#fff2c9']) });
  }
  for (let i = 0; i < 34; i++) { const x = lerp(-17, -7, r()), z = lerp(-17, -12.6, r()); if (coast(MARIN, x, z) > 0.4) trees.push({ at: [x, ground(x, z) - 0.02, z], rot: r() * 6, scale: 0.4 + r() * 0.35, color: '#e9efc2' }); }
  crowd([{ drum: [0.05, 0.04, 0.22], color: P.bark, sides: 8 }, { ball: [0.24, 0.2, 0.24], at: [0, 0.34, 0], color: '#5aa66f', detail: 0.5 }, { ball: [0.15, 0.13, 0.15], at: [0.13, 0.27, 0.08], color: '#6bb67a', detail: 0.45 }, { ball: [0.14, 0.12, 0.14], at: [-0.12, 0.29, -0.06], color: '#4f9a68', detail: 0.45 }], trees, 0.16, { wobble: 0.03, grain: 3, boil: 0.4 });

  /* ---------- what moves ---------- */
  // a cable car on the hill
  const car = model([{ box: [0.2, 0.1, 0.42], at: [0, 0.04, 0], color: '#8f2f33' }, { box: [0.19, 0.12, 0.38], at: [0, 0.13, 0], color: '#f3dfb4' }, { box: [0.22, 0.04, 0.46], at: [0, 0.25, 0], color: '#34436b' }, ...[-0.12, 0, 0.12].flatMap((z) => [-1, 1].map((k) => ({ box: [0.02, 0.08, 0.07], at: [0.095 * k, 0.15, z], color: '#ffe2a0', glow: true })))], { wobble: 0.01, grain: 5, boil: 0.6 });
  const line = Array.from({ length: 9 }, (_, i) => { const [x, z] = at(lerp(37.8055, 37.7865, i / 8), lerp(-122.4205, -122.4085, i / 8)); return [x, z]; });
  stage.add(car, (t) => { const u = 0.5 - 0.5 * Math.cos(t * 0.35), i = Math.min(7, Math.floor(u * 8)), f = u * 8 - i, x = lerp(line[i][0], line[i + 1][0], f), z = lerp(line[i][1], line[i + 1][1], f), e = 0.2;
    car.position.set(x, ground(x, z) * vy() + 0.34 * (1 - real), z); car.rotation.set(Math.atan2(ground(x, z - e) - ground(x, z + e), 2 * e) * 0.8, 0.2, 0); car.scale.setScalar(lerp(1.15, 0.2, real)); });
  // boats
  const boats = Array.from({ length: 9 }, (_, i) => ({ at: [0, 0, 0], x: [-4, 1.5, 6.2, -2, 4.6, 9.5, -6.2, 12.6, 0.2][i], z: [-11, -9.2, -8.3, -13.8, -13, -9.8, -15.6, -5.4, -7.4][i], d: i % 2 ? 1 : -1, color: pick(['#ffffff', '#fff0c8', '#ffd9d0']) }));
  const fleet = scatter([{ cut: [[[-0.3, 0.1], [0.36, 0.12], [0.2, -0.06], [-0.2, -0.06]], 0.2], color: '#d66a4e' }, { box: [0.03, 0.75, 0.03], at: [0.02, 0.05, 0], color: P.bark, detail: 0.5 }, { cut: [[[0.06, 0.18], [0.06, 0.8], [0.4, 0.2]], 0.04], color: '#ffffff' }, { cut: [[[-0.02, 0.18], [-0.02, 0.68], [-0.28, 0.2]], 0.04], color: '#fff1d8' }], boats, { wobble: 0.015, grain: 4 });
  stage.add(fleet, (t) => fleet.place((b, i) => ({ at: [b.x + wave(t, 34, 1.6, i * 0.17), 0.1 + wave(t, 2.2, 0.03, i * 0.3), b.z + wave(t, 41, 0.5, i * 0.4)], rot: [wave(t, 2.8, 0.07, i * 0.2), b.d > 0 ? 0.3 : Math.PI - 0.3, wave(t, 2.4, 0.06, i * 0.4)], scale: lerp(0.95, 0.1, real) })));
  // gulls: two wings that flap on twos
  const gulls = Array.from({ length: 11 }, (_, i) => ({ at: [0, 0, 0], i }));
  const wings = [-1, 1].map((k) => stage.add(scatter([{ cut: [[[0, 0], [0.24 * k, 0.05], [0.4 * k, 0], [0.22 * k, -0.06]], 0.05], rot: [-1.57, 0, 0], color: '#fffaf2' }, ...(k > 0 ? [{ ball: [0.05, 0.045, 0.13], color: '#ffffff', detail: 0.5 }, { cone: [0.02, 0.06], at: [0, 0, 0.11], rot: [1.57, 0, 0], color: '#f2a73b', sides: 6 }] : [])], gulls, { wobble: 0.008, grain: 6 })));
  stage.tick((t) => wings.forEach((g, w) => g.place(({ i }) => {
    const a = t * (0.32 + (i % 3) * 0.05) + i * 1.3, R = 1.6 + (i % 4) * 0.8, c = i < 7 ? [-7.6, -9] : [7.5, -6], k = w ? 1 : -1;
    return { at: [c[0] + Math.cos(a) * R, 2.2 + (i % 5) * 0.35 + wave(t, 3, 0.15, i * 0.2), c[1] + Math.sin(a) * R * 0.7], rot: [0, -a, wave(t, 0.75, 0.55, i * 0.13) * k], scale: lerp(0.85, 0.02, real) };
  })));
  // sea lions on the pier
  const lions = [0, 1, 2, 3].map((i) => { const s = model([{ ball: [0.1, 0.08, 0.2], at: [0, 0.08, 0], color: '#8a6a58' }, { ball: [0.07, 0.09, 0.08], at: [0, 0.19, 0.13], color: '#9a7863' }, { ball: [0.03, 0.025, 0.03], at: [0, 0.19, 0.2], color: '#3b2f36' }], { wobble: 0.012 }); return s; });
  const pier = putAt(model([{ box: [0.9, 0.08, 0.5], color: '#b58a66' }, { drum: [0.05, 0.05, 0.4], at: [-0.35, -0.3, 0.15], color: P.bark }, { drum: [0.05, 0.05, 0.4], at: [0.35, -0.3, 0.15], color: P.bark }], { wobble: 0.012 }), 37.8102, -122.4098, { sea: true, lift: 0.14, real: 0.2 });
  lions.forEach((s, i) => { s.position.set(-0.3 + i * 0.2, 0.07, 0.02 + (i % 2) * 0.12); s.rotation.y = Math.PI + (i - 1.5) * 0.4; pier.add(s); stage.tick((t) => { const h = hop(t, 1.7, 0.1, i * 0.27); s.position.y = 0.07 + h.y; squash(s, h.squash); }); });

  // fog: cotton-soft lumps rolling in from the ocean, under the bridge and over the hills
  const puffs = Array.from({ length: stage.low ? 70 : 130 }, () => ({ at: [0, 0, 0], u: r(), z: r() < 0.3 ? lerp(-11.2, -8.2, r()) : lerp(-7.5, 11, r()), y: r(), s: 0.55 + r() * 0.85, p: r() }));
  const fog = scatter([{ ball: [0.8, 0.5, 0.65], color: P.fog, detail: 0.8 }, { ball: [0.5, 0.38, 0.5], at: [0.6, -0.05, 0.15], color: '#ffffff', detail: 0.7 }, { ball: [0.46, 0.34, 0.45], at: [-0.6, -0.08, 0.1], color: P.fog, detail: 0.7 }], puffs, { wobble: 0.09, grain: 1.6, boil: 0.7, mat: { rough: 1, sheen: 0.9, bump: 0.008, coat: 0 } });
  stage.add(fog, (t) => fog.place((f) => {
    const u = (f.u + t * 0.011) % 1, gate = f.z < -8, x = lerp(-27, gate ? -3.5 : f.z > 4.5 ? lerp(-8, -3.4, f.p) : lerp(-13.4, -11, f.p), u), g = Math.max(0, ground(x, f.z)) * vy();
    const own = smooth(1.5, 2.4, Math.hypot(x + 11.6, (f.z + 7.4) * 1.1)), k = smooth(0, 0.12, u) * (1 - smooth(gate ? 0.68 : 0.82, 1, u)) * f.s * own * (gate ? 0.72 : 1);
    return { at: [x, g + 0.08 + f.y * (gate ? 0.15 : 0.35), f.z + wave(t, 9, 0.2, f.p)], rot: f.p * 6, scale: Math.max(0.001, k * lerp(1, 0.75, real)) };
  }));
  // the fog has a face
  const fogface = new THREE.Group();
  fogface.add(model([{ ball: [1.15, 0.82, 0.9], color: P.fog, detail: 1.6 }, { ball: [0.72, 0.55, 0.7], at: [1.1, -0.2, -0.05], color: '#ffffff', detail: 1.3 }, { ball: [0.66, 0.5, 0.65], at: [-1.1, -0.22, 0], color: '#ffffff', detail: 1.3 }, { ball: [0.6, 0.5, 0.55], at: [0.5, 0.45, -0.2], color: '#ffffff', detail: 1.2 }, { ball: [0.5, 0.42, 0.5], at: [-0.55, 0.42, -0.2], color: P.fog, detail: 1.2 }], { wobble: 0.1, grain: 1.5, boil: 0.5, mat: { rough: 1, sheen: 0.9, bump: 0.01, coat: 0 } }));
  const f = face({ size: 0.95, gap: 0.36, cheeks: '#ffb9ae', sleepy: true }); f.position.set(0, 0.06, 0.87); f.rotation.x = -0.12; fogface.add(f);
  stage.add(fogface, (t) => { f.tick(t); const k = wave(t, 4, 0.04); fogface.position.set(-11.6 + wave(t, 11, 0.35), 0.85 + wave(t, 4, 0.08), -7.4 + wave(t, 13, 0.2)); fogface.rotation.y = -2.45 + wave(t, 9, 0.08); squash(fogface, k); fogface.scale.multiplyScalar(lerp(0.95, 0.55, real)); });

  /* ---------- toy scale and true scale ---------- */
  resize = () => {
    terrain.scale.y = vy();
    for (const p of placed) { const q = p.real; p.ob.scale.set(lerp(1, q[0], real), lerp(1, q[1] ?? q[0], real), lerp(1, q[2] ?? q[0], real)); p.ob.position.set(p.x, p.h * vy() + p.lift * lerp(1, 0.3, real), p.z); }
    for (const { g, realSize } of crowds) { const q = [].concat(realSize); g.place((i) => { const s = [].concat(i.scale); return { at: [i.at[0], i.h * vy(), i.at[2]], scale: [s[0] * lerp(1, q[0], real), (s[1] ?? s[0]) * lerp(1, q[1] ?? q[0], real), (s[2] ?? s[0]) * lerp(1, q[2] ?? q[0], real)] }; }); }
  };
    resize();

  /* ---------- cameras ---------- */
  stage.shot('the-bay', { pos: [-17.5, 8.6, -23.5], tgt: [-1.4, 0.2, -4], focus: [-5, 1, -8], to: { pos: [-15.2, 7.8, -22.8] }, seconds: 6, tall: { pos: [-20.5, 9.5, -18], tgt: [-3.5, 0.2, -6.0], back: 1.1 } });
  stage.shot('the-bridge', { pos: [-14.2, 2.3, -14.6], tgt: [-8.0, 1.15, -9.0], focus: [-8.5, 1.3, -10], to: { pos: [-13.0, 1.7, -13.9] }, seconds: 4 });
  stage.shot('downtown', { pos: [12.6, 3.3, -11.2], tgt: [8.4, 0.95, -2.6], focus: [8.6, 1.1, -2.6], to: { pos: [10.8, 2.8, -10.8] }, seconds: 4 });
  stage.shot('painted-row', { pos: [-1.5, 1.25, 3.75], tgt: [2.0, 0.92, 2.05], focus: [1.6, 0.8, 2.4], to: { pos: [-1.0, 1.1, 3.55] }, seconds: 4 });
  stage.shot('the-fog', { pos: [-17.2, 2.2, -13.6], tgt: [-11.2, 0.95, -7.2], focus: [-11.9, 0.9, -8], to: { pos: [-16.4, 2.0, -13.0] }, seconds: 4 });
  // the desk it sits on (after the shots: it reads them). The film ends by pulling back to show it.
  tabletop(stage, { clutter: 0.7 });
  const bts = stage.shots.bts;
  stage.shot('reveal', { ...bts, pos: bts.to.pos, to: { pos: bts.pos }, seconds: 4 });
  stage.film([{ shot: 'the-bay', seconds: 5 }, { shot: 'the-bridge', seconds: 4 }, { shot: 'downtown', seconds: 4 }, { shot: 'painted-row', seconds: 3.5 }, { shot: 'the-fog', seconds: 3.5 }, { shot: 'reveal', seconds: 4 }]);
  stage.sound.ambience('sea', { level: 0.45 });
  stage.sound.ambience('gulls', { level: 0.3 });
  stage.sound.music('bright', { level: 0.4 });
  stage.sound.shot('reveal', 0.4);
}
