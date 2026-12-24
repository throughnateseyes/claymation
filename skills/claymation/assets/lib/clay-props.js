// clay-props.js: ready-made clay props, built only on claykit's public API. Catalogue and costs: references/props.md.
// Static props return a lumps array: base at y 0, front facing +z, toy scale (a person is 1.1 tall, a door 0.65).
//   put(stage, house(), [x, 0, z], turn)   one object      crowd((seed) => tree({ seed }), items)   many, one draw each kind
// Living props return a Group with .tick(t) (stage.add runs it) and a .pose you may change. All pure functions of t.
import { model, scatter, face, rng, wave, lerp, smooth, clamp01, THREE } from './claykit.js';
import { beats, snap } from './clay-acting.js';
import { VOICES } from './clay-voice.js';
import { loose } from './clay-swing.js';
import { bend, restArm, plant, restLegs, route, strideOf, stride, foot, gaze, glance, spot, middle } from './clay-body.js';
import { hand as handOf, restHand, shape as handShape, contact, grasp, palmAt, gaps } from './clay-grip.js';
import { shareCraftPalette, feltHat, feltCoat, feltSleeve, knitScarf, knitHat, wireGlasses } from './clay-craft.js';

/* ---------- palette: every prop's default colours come from these roles ---------- */
export const PALETTE = { ground: '#8cc46a', leaf: '#3fae7d', wood: '#a8674a', wall: '#f4c898', roof: '#d8503c', accent: '#f2a33c',
  cream: '#fbe3c0', ink: '#3a2a4c', sky: '#7cc6e4', glow: '#ffc46b', skin: '#eaa984', stone: '#b9a4c0', blush: '#ea9f94' };   // blush: cheeks and tongues
const P = { ...PALETTE }; shareCraftPalette(P);
// usePalette({ leaf: '#..', roof: '#..' }): set the roles once at the top of a scene; later props default to them.
export function usePalette(p = {}) { Object.assign(P, PALETTE, p); return P; }
// withPalette(colours, make): build something in its own colours, whatever the scene's palette is, then put the scene's back. A cast member keeps its look this way.
export function withPalette(p, make) { const keep = { ...P }; Object.assign(P, PALETTE, p); try { return make(); } finally { Object.keys(P).forEach((k) => delete P[k]); Object.assign(P, keep); } }
// tone('#rrggbb', k): k > 0 mixes toward white, k < 0 darkens. Shades of one block of clay, not new colours.
export function tone(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)).toString(16).padStart(2, '0')).join('');
}

/* ---------- helpers ---------- */
const SNOW = '#eef3ff', snowOf = (v) => (v === true ? SNOW : v);            // snow: true on a prop is this off-white; or pass a colour
const V = (a) => new THREE.Vector3(...a), Y = new THREE.Vector3(0, 1, 0);
// move(lumps, at, turn, k): shift, turn (about y) and grow a lumps list, so props can be combined into one model.
export function move(lumps, at = [0, 0, 0], turn = 0, k = 1) {
  const q = new THREE.Quaternion().setFromAxisAngle(Y, turn), e = new THREE.Euler(), q2 = new THREE.Quaternion();
  const out = lumps.map((p) => ({
    ...p, at: V(p.at ?? [0, 0, 0]).multiplyScalar(k).applyQuaternion(q).add(V(at)).toArray(),
    rot: turn ? e.setFromQuaternion(q2.setFromEuler(e.set(...(p.rot ?? [0, 0, 0]))).premultiply(q)).toArray().slice(0, 3) : p.rot,
    scale: k === 1 ? p.scale : [].concat(p.scale ?? 1).map((v) => v * k),
  }));
  out.opts = lumps.opts; return out;
}
// small lumps get fewer points: a bead does not need 700 triangles
const lite = (l, k = 1) => l.map((p) => { if (p.detail != null) return p; const s = Math.max(...[].concat(p.ball ?? p.drum ?? p.cone ?? p.dome ?? [9])) * Math.max(...[].concat(p.scale ?? 1)) * k; return s < 0.13 ? { ...p, detail: s < 0.035 ? 0.4 : s < 0.06 ? 0.6 : 0.85 } : p; });
const M = (l, o) => model(lite(l), o);
function done(l, size = 1, o = {}, prop) {
  const out = lite(size === 1 ? l : move(l, [0, 0, 0], 0, size));
  out.opts = prop ? { ...o, prop } : { ...o };   // prop: what it is, so the page's editor can call it by name
  if (o.wobble != null) out.opts.wobble = o.wobble * size;
  if (o.grain != null) out.opts.grain = o.grain / size;
  return out;
}
// the same for a list without its own finish, or a finished thing that moves
const named = (x, prop) => { if (Array.isArray(x)) x.opts = { ...x.opts, prop }; else x.userData.prop = prop; return x; };
// make(lumps, opts): a model with the prop's own wobble/boil. put(stage, lumps, at, turn, scale): make, place, add.
export const make = (lumps, o = {}) => M(lumps, { ...lumps.opts, ...o });
export function put(stage, lumps, at = [0, 0, 0], turn = 0, scale = 1, o) {
  if (!Array.isArray(lumps)) throw new Error('put() takes a list of lumps (a prop\'s result or your own array), not a finished model: for a model use stage.add(m)');
  const m = make(lumps, o); if (lumps.hung) m.userData.hung = true; m.position.set(...at); m.rotation.y = turn; m.scale.setScalar(scale); stage.add(m); return m;
}
// crowd(fn, items, { kinds, seed, sway, detail }): fn(seed, k) returns lumps; `kinds` variants share the items.
// sway: radians of breeze (trees, grass, flowers). The group has .place(fn) like a scatter, with global item indexes.
export function crowd(fn, items, { kinds = 3, seed = 1, sway = 0, detail = 0.6, ...o } = {}) {
  const g = new THREE.Group(), subs = [];
  kinds = Math.max(1, Math.min(kinds, items.length));
  for (let k = 0; k < kinds; k++) {
    const idx = items.map((_, i) => i).filter((i) => i % kinds === k), l = fn(seed + k * 17, k);
    const s = scatter(l.map((p) => ({ ...p, detail: (p.detail ?? 1) * detail })), idx.map((i) => items[i]), { ...l.opts, seed: seed + k, ...o });
    s.idx = idx; subs.push(s); g.add(s);
  }
  g.place = (f) => { subs.forEach((s) => s.place(f && ((it, j) => f(it, s.idx[j])))); return g; };
  if (sway) g.tick = (t) => g.place((it, i) => (Array.isArray(it.rot) ? {} : { rot: [wave(t, 4, sway, i * 0.37), it.rot ?? 0, wave(t, 5.3, sway * 0.7, i * 0.21)] }));
  return g;
}
// spread({ n, x: [x0, x1], z: [z0, z1], gap, seed, y, size: [min, max], avoid(x, z) }): random items that keep `gap` apart.
export function spread({ n = 20, x = [-4, 4], z = [-4, 4], gap = 0.6, seed = 1, y = 0, size = [0.8, 1.2], avoid } = {}) {
  const r = rng(seed), out = [];
  for (let k = 0; out.length < n && k < n * 40; k++) {
    const px = lerp(x[0], x[1], r()), pz = lerp(z[0], z[1], r());
    if (avoid?.(px, pz) || out.some((o) => Math.hypot(o.at[0] - px, o.at[2] - pz) < gap)) continue;
    out.push({ at: [px, typeof y === 'function' ? y(px, pz) : y, pz], rot: r() * 6.28, scale: lerp(size[0], size[1], r()) });
  }
  return out;
}
// drive along [[x, z] or [x, y, z], ...]: returns (t) => distance travelled, and moves `root` (pure in t).
function mover(root, path, every, phase, closed = true) {
  if (!path) return null;
  const R = route(path, closed), go = (t) => { const s = go.far(t), h = R.at(s); root.position.copy(h.p); root.rotation.y = h.yaw; return s; };
  go.route = R; go.far = (t) => { const v = t / every + phase; return (closed ? v : ((v % 1) + 1) % 1) * R.len; };
  return go;
}
const sides = (f) => [-1, 1].flatMap(f);

/* ---------- nature ---------- */
// tree: kind round | pine | tall | palm. About 1.7 tall. fruit: a colour for little fruit in the leaves.
export function tree({ kind = 'round', size = 1, leaf = P.leaf, trunk = P.wood, fruit = null, snow = false, seed = 1 } = {}) {
  const r = rng(seed), j = (a) => (r() - 0.5) * a, L = [tone(leaf, -0.16), leaf, tone(leaf, 0.16)];
  let l;
  if (kind === 'pine') l = [{ drum: [0.13, 0.1, 0.45], color: trunk }, ...[0, 1, 2].map((i) => ({ cone: [0.62 - i * 0.15, 0.74 - i * 0.1], at: [j(0.06), 0.3 + i * 0.36, j(0.06)], rot: [j(0.12), 0, j(0.12)], color: L[i] }))];
  else if (kind === 'tall') l = [{ drum: [0.12, 0.09, 0.6], color: trunk }, { ball: [0.36, 0.74, 0.36], at: [j(0.06), 1.28, 0], color: L[1] },
    { ball: [0.26, 0.5, 0.26], at: [0.17, 1.0 + j(0.1), 0.1], color: L[0] }, { ball: [0.22, 0.42, 0.22], at: [-0.15, 1.05 + j(0.1), -0.08], color: L[2] }];
  else if (kind === 'palm') {
    const top = [0.28 + j(0.1), 1.6, j(0.1)];
    l = [{ roll: [[[0, 0, 0], [0.06, 0.6, 0], [0.18, 1.15, 0], top], 0.09], color: trunk }, { drum: [0.17, 0.12, 0.14], color: trunk },
      ...[0.35, 0.75, 1.15].map((y) => ({ ball: [0.11, 0.05, 0.11], at: [y * y * 0.14, y, 0], color: tone(trunk, -0.15) })),
      ...Array.from({ length: 7 }, (_, i) => { const a = i / 7 * 6.28 + r(); return { ball: [0.46, 0.07, 0.15], at: [top[0] + Math.cos(a) * 0.38, top[1] - 0.06, top[2] + Math.sin(a) * 0.38], rot: [0, -a, -0.5], color: L[i % 3] }; }),
      ...[0, 1, 2].map((i) => ({ ball: 0.085, at: [top[0] + Math.cos(i * 2.1) * 0.1, top[1] - 0.12, top[2] + Math.sin(i * 2.1) * 0.1], color: tone(trunk, -0.3) }))];
  } else l = [{ drum: [0.14, 0.1, 0.75], color: trunk }, { roll: [[[0, 0.5, 0], [0.2, 0.72, 0.03]], 0.05], color: trunk },
    { ball: [0.56, 0.5, 0.54], at: [j(0.08), 1.22, j(0.08)], color: L[1] }, { ball: 0.36, at: [-0.42, 1.0 + j(0.1), 0.1], color: L[0] },
    { ball: 0.34, at: [0.42, 1.02 + j(0.1), 0.05], color: L[2] }, { ball: 0.3, at: [0.05, 1.02, 0.36], color: L[2] }, { ball: 0.3, at: [0.05, 1.5, -0.1], color: L[0] }];
  if (fruit && kind !== 'pine') for (let i = 0; i < 7; i++) { const a = i * 1.9 + r(), e = 0.2 + r() * 0.5; l.push({ ball: 0.075, at: [Math.cos(a) * Math.cos(e) * 0.55, 1.22 + Math.sin(e) * 0.5, Math.sin(a) * Math.cos(e) * 0.54], color: fruit }); }
  if (snow) { const c = snowOf(snow); l.push(...(kind === 'pine' ? [{ cone: [0.2, 0.3], at: [0, 1.44, 0], color: c }, { ball: [0.22, 0.06, 0.16], at: [0.3, 0.52, 0.2], color: c }, { ball: [0.2, 0.06, 0.15], at: [-0.25, 0.9, -0.12], color: c }, { ball: [0.2, 0.06, 0.15], at: [-0.2, 0.47, -0.35], color: c }, { ball: [0.16, 0.05, 0.12], at: [0.12, 1.18, 0.16], color: c }]
    : kind === 'palm' ? [] : [{ ball: [0.36, 0.11, 0.34], at: [0, kind === 'tall' ? 1.96 : 1.68, 0], color: c }, { ball: [0.2, 0.07, 0.18], at: [-0.38, 1.3, 0.1], color: c }])); }
  return done(l, size, { wobble: 0.03, boil: 0.3, seed }, 'tree');
}
// bush: a heap of leafy balls, about 0.6 tall. flowers: colour of dots; pot: colour of a pot under it.
export function bush({ size = 1, leaf = P.leaf, flowers = null, pot = null, seed = 1 } = {}) {
  const r = rng(seed), L = [tone(leaf, -0.12), leaf, tone(leaf, 0.14)], y0 = pot ? 0.36 : 0;
  const l = [[0, 0.24, 0, 0.32], [-0.27, 0.16, 0.05, 0.22], [0.28, 0.15, 0.02, 0.24], [0.05, 0.18, 0.22, 0.2], [0.02, 0.38, -0.08, 0.22]]
    .map(([x, y, z, s], i) => ({ ball: [s * (1 + (r() - 0.5) * 0.3), s * 0.9, s], at: [x * (pot ? 0.8 : 1), y + y0, z], color: L[i % 3] }));
  if (pot) l.push({ drum: [0.22, 0.3, 0.36], color: pot }, { drum: [0.33, 0.33, 0.08], at: [0, 0.32, 0], color: tone(pot, -0.12) });
  if (flowers) for (let i = 0; i < 8; i++) { const a = i * 2.4 + r(), e = 0.15 + r() * 0.9; l.push({ ball: [0.06, 0.06, 0.045], at: [Math.cos(a) * Math.cos(e) * 0.32, 0.24 + y0 + Math.sin(e) * 0.29, Math.sin(a) * Math.cos(e) * 0.32], color: flowers }); }
  return done(l, size, { wobble: 0.025, grain: 4, boil: 0.35, seed }, 'bush');
}
// flower: kind daisy | tulip, about 0.4 tall, head tipped toward +z.
export function flower({ kind = 'daisy', size = 1, color = P.roof, centre = P.accent, leaf = P.leaf, seed = 1 } = {}) {
  const r = rng(seed), h = 0.32 + r() * 0.08, top = [(r() - 0.5) * 0.06, h, 0], tilt = 0.7, n = [0, Math.cos(tilt), Math.sin(tilt)], v = [0, -Math.sin(tilt), Math.cos(tilt)];
  const l = [{ roll: [[[0, 0, 0], [0.01, h * 0.5, 0], top], 0.026], color: tone(leaf, -0.1) }, { ball: [0.1, 0.03, 0.05], at: [0.08, h * 0.3, 0], rot: [0, 0, 0.5], color: leaf }, { ball: [0.08, 0.03, 0.045], at: [-0.06, h * 0.45, 0], rot: [0, 0, -0.5], color: leaf }];
  if (kind === 'tulip') l.push(...[0, 1, 2].map((i) => ({ ball: [0.06, 0.1, 0.06], at: [top[0] + Math.cos(i * 2.09) * 0.03, h + 0.07, Math.sin(i * 2.09) * 0.03], rot: [Math.sin(i * 2.09) * 0.3, 0, -Math.cos(i * 2.09) * 0.3], color })));
  else l.push(...Array.from({ length: 7 }, (_, i) => { const a = i / 7 * 6.28; return { ball: [0.05, 0.02, 0.05], at: [top[0] + Math.cos(a) * 0.065, top[1] + Math.sin(a) * v[1] * 0.065, Math.sin(a) * v[2] * 0.065], rot: [tilt, 0, 0], color }; }),
    { ball: [0.04, 0.03, 0.04], at: [top[0] + n[0] * 0.02, top[1] + n[1] * 0.02, n[2] * 0.02], rot: [tilt, 0, 0], color: centre });
  return done(l, size, { wobble: 0.008, grain: 8, boil: 0.4, seed }, 'flower');
}
// grass: a tuft of fat blades, about 0.3 tall.
export function grass({ size = 1, color = P.leaf, n = 6, seed = 1 } = {}) {
  const r = rng(seed), l = Array.from({ length: n }, (_, i) => {
    const a = i / n * 6.28 + r(), k = 0.6 + r() * 0.5, lean = 0.25 + r() * 0.3;
    return { cone: [0.055, 0.32 * k], at: [Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05], rot: [Math.sin(a) * lean, 0, -Math.cos(a) * lean], color: tone(color, (r() - 0.5) * 0.3) };
  });
  return done(l, size, { wobble: 0.008, grain: 8, boil: 0.4, seed }, 'grass');
}
// rock: one to three squashed stones.
export function rock({ size = 1, color = P.stone, n = 2, seed = 1 } = {}) {
  const r = rng(seed), l = [{ ball: [0.32 + r() * 0.1, 0.22 + r() * 0.08, 0.28], at: [0, 0.1, 0], rot: [0, r() * 3, (r() - 0.5) * 0.3], color }];
  for (let i = 1; i < n; i++) l.push({ ball: [0.16 + r() * 0.06, 0.13, 0.15], at: [(r() - 0.5) * 0.7, 0.05, 0.2 + r() * 0.1], rot: [0, r() * 3, 0], color: tone(color, (r() - 0.5) * 0.25) });
  return done(l, size, { wobble: 0.045, grain: 3, boil: 0, seed }, 'rock');
}
// hill: kind hill | mountain. w wide, h tall; snow: colour of a cap (mountain).
export function hill({ kind = 'hill', w = 4, h = 1.4, color = P.ground, snow = null, seed = 1 } = {}) {
  const l = kind === 'mountain'
    ? [{ cone: [w / 2, h], color }, { cone: [w * 0.3, h * 0.6], at: [w * 0.18, 0, w * 0.1], color: tone(color, 0.12) }, ...(snow ? [{ cone: [w * 0.24, h * 0.36], at: [0, h * 0.66, 0], color: snow }] : [])]
    : [{ dome: [w / 2, h], scale: [1, 1, 0.8], color }, { dome: [w * 0.3, h * 0.62], at: [w * 0.3, 0, w * 0.12], color: tone(color, 0.12) }, { dome: [w * 0.24, h * 0.5], at: [-w * 0.32, 0, w * 0.12], color: tone(color, -0.1) }];
  return done(l, 1, { wobble: w * 0.018, boil: 0, seed }, 'hill');
}
// cloud: centred on its `at`, about 2 wide. string: height of a hanging thread above it.
export function cloud({ size = 1, color = tone(P.cream, 0.45), string = 0, seed = 1 } = {}) {
  const r = rng(seed), l = [{ ball: [0.75, 0.48, 0.5], color }, { ball: [0.5, 0.42, 0.42], at: [-0.7, -0.08, 0.05], color: tone(color, -0.06) },
    { ball: [0.48, 0.4, 0.42], at: [0.72, -0.06, 0], color }, { ball: [0.42, 0.38, 0.38], at: [0.18 + (r() - 0.5) * 0.4, 0.32, 0.05], color: tone(color, 0.1) }];
  if (string) l.push({ roll: [[[0, 0.2, 0], [0, string, 0]], 0.02], color: tone(color, -0.25) });
  return Object.assign(done(l, size, { wobble: 0.06, grain: 3, boil: 0.6, seed, mat: { rough: 1, sheen: 0.9, bump: 0.008 } }, 'cloud'), { hung: !!string });   // hung: it already has its string, so no stick
}
// sun: kind sun | moon, centred, facing +z, about 1.4 across. The moon glows at night.
export function sun({ kind = 'sun', size = 1, color = kind === 'moon' ? P.cream : P.accent } = {}) {
  let l;
  if (kind === 'moon') {
    const out = Array.from({ length: 13 }, (_, i) => { const a = (0.3 + i / 12 * 1.4) * Math.PI; return [Math.cos(a) * 0.5, Math.sin(a) * 0.5]; });
    const inn = Array.from({ length: 11 }, (_, i) => { const a = (1.572 - i / 10 * 1.144) * Math.PI; return [0.2 + Math.cos(a) * 0.42, Math.sin(a) * 0.42]; });
    l = [{ cut: [[...out, ...inn], 0.2], color, glow: tone(color, 0.2) }];
  } else l = [{ ball: [0.48, 0.48, 0.26], color }, ...Array.from({ length: 10 }, (_, i) => { const a = i / 10 * 6.283; return { cone: [0.11, 0.24], at: [Math.cos(a) * 0.56, Math.sin(a) * 0.56, 0], rot: [0, 0, a - Math.PI / 2], scale: [1, 1, 0.55], color: tone(color, 0.15) }; })];
  return done(l, size, { wobble: 0.02, boil: 0.3 }, 'sun');
}

/* ---------- buildings and street ---------- */
// door and window: flat pieces facing +z, base at y 0, to stick on a wall (move(window(), [x, y, wallZ])).
export function door({ w = 0.36, h = 0.62, color = P.wood, frame = P.cream, arch = false } = {}) {
  return named([{ box: [w + 0.1, h + 0.05, 0.06], at: [0, 0, -0.01], color: frame }, { box: [w, h, 0.1], color }, { ball: 0.04, at: [w * 0.3, h * 0.46, 0.06], color: P.accent },
    ...(arch ? [{ ball: [w / 2 + 0.05, w / 2 + 0.05, 0.03], at: [0, h, -0.01], color: frame }, { ball: [w / 2, w / 2, 0.05], at: [0, h, 0], color }] : [])], 'door');
}
export function window({ w = 0.34, h = 0.38, frame = P.cream, glass = tone(P.sky, -0.3), glow = P.glow, shutters = null, bars = true } = {}) {
  const l = [{ box: [w + 0.09, h + 0.09, 0.06], at: [0, -0.045, -0.01], color: frame }, { box: [w, h, 0.08], color: glass, glow }, { box: [w + 0.16, 0.06, 0.13], at: [0, -0.07, 0.03], color: frame }];
  if (bars) l.push({ box: [0.045, h, 0.1], color: frame }, { box: [w, 0.045, 0.1], at: [0, h / 2 - 0.022, 0], color: frame });
  if (shutters) l.push(...sides((s) => [{ box: [w * 0.5, h + 0.04, 0.05], at: [s * (w * 0.75 + 0.06), -0.02, 0], color: shutters }]));
  return named(l, 'window');
}
function awning(w, y, z, d, c1, c2, n, tilt = 0.42) {
  const sw = w / n, l = [];
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + sw * (i + 0.5), c = i % 2 ? c2 : c1;
    l.push({ box: [sw + 0.01, 0.07, d], at: [x, y - Math.sin(tilt) * d / 2, z + Math.cos(tilt) * d / 2], rot: [tilt, 0, 0], color: c, round: 0.03 },
      { ball: [sw * 0.5, 0.1, 0.06], at: [x, y - Math.sin(tilt) * d - 0.05, z + Math.cos(tilt) * d], color: c });
  }
  return l;
}
const ICON = {
  star: () => Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + i * Math.PI / 5, R = i % 2 ? 0.075 : 0.17; return [Math.cos(a) * R, Math.sin(a) * R]; }),
  heart: () => Array.from({ length: 22 }, (_, i) => { const a = i / 22 * 6.283; return [0.0095 * 16 * Math.sin(a) ** 3, 0.0095 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) + 0.02]; }),
  fish: () => [...Array.from({ length: 12 }, (_, i) => { const a = 0.5 + i / 11 * (2 * Math.PI - 1); return [-0.04 + Math.cos(a) * 0.15, Math.sin(a) * 0.09]; }), [0.21, -0.09], [0.21, 0.09]],
  cup: () => [[-0.13, 0.11], [0.13, 0.11], [0.1, -0.11], [-0.1, -0.11]],
  arrow: () => [[-0.17, 0.045], [0.04, 0.045], [0.04, 0.12], [0.18, 0], [0.04, -0.12], [0.04, -0.045], [-0.17, -0.045]],
};
// sign: kind post | hang | wall; icon star | heart | fish | cup | arrow | null. hang: origin at the top of the bar, it hangs below.
export function sign({ kind = 'post', w = 0.8, h = 0.45, color = P.accent, board = P.cream, icon = 'star', post = P.wood, size = 1 } = {}) {
  const f = [{ box: [w + 0.07, h + 0.07, 0.06], at: [0, -0.035, -0.02], color }, { box: [w, h, 0.1], color: board, round: 0.04 },
    ...(icon ? [{ cut: [ICON[icon](), 0.06], at: [0, h / 2, 0.055], scale: h / 0.45, color }, ...(icon === 'fish' ? [{ ball: 0.03, at: [-0.12 * h / 0.45, h / 2 + 0.02, 0.09], color: board }] : [])] : [])];
  let l;
  if (kind === 'hang') l = [{ roll: [[[-w / 2 - 0.15, 0, 0], [w / 2 + 0.15, 0, 0]], 0.04], color: post }, ...sides((s) => [{ roll: [[[s * w * 0.35, 0, 0], [s * w * 0.35, -0.22, 0]], 0.022], color: post }]), ...move(f, [0, -0.22 - h, 0])];
  else if (kind === 'wall') l = f;
  else l = [...sides((s) => [{ drum: [0.05, 0.045, 0.72 + h], at: [s * w * 0.36, 0, -0.07], color: post }]), ...move(f, [0, 0.7, 0])];
  return done(l, size, { wobble: 0.008, grain: 6, boil: 0.1 }, 'sign');
}
// house: kind cottage | town | hut | farm. Windows glow at night.
// farm: a Himalayan farmhouse, 2.25 tall: white ground floor, timber upper floor with painted windows, a shingle roof lifted on posts, stones on it.
export function house({ kind = 'cottage', size = 1, wall = P.wall, roof = kind === 'farm' ? tone(P.stone, -0.3) : P.roof, door: dc = P.wood, trim = P.cream, shutters = null, glow = P.glow, snow = false, seed = 1 } = {}) {
  const r = rng(seed), win = (x, y, z, turn = 0, o) => move(window({ frame: trim, glow: r() < 0.8 && glow, shutters, ...o }), [x, y, z], turn), l = [];
  if (kind === 'farm') {
    const W = 1.7, D = 1.2, G = 0.9, U = 0.62, RY = G + U + 0.3, RW = D + 0.75, RH = 0.42, red = tone(P.roof, -0.4), glass = tone(P.ink, 0.06);
    // a painted window: frame, dark pane (lit at night), a mullion, a lintel wider than the frame
    const pane = (x, y, z, w, h, frame, lintel, turn = 0, lit = false) => move([{ box: [w + 0.12, h + 0.12, 0.08], at: [0, -0.06, 0], color: frame }, { box: [w, h, 0.1], at: [0, 0, 0.01], color: glass, ...(lit && glow ? { glow } : {}) },
      { box: [0.05, h, 0.12], at: [0, 0, 0.015], color: frame }, { box: [w + 0.3, 0.09, 0.14], at: [0, h + 0.06, 0], color: lintel }], [x, y, z], turn);
    l.push({ box: [W, G, D], color: wall }, { box: [W + 0.04, 0.08, D + 0.04], at: [0, G - 0.06, 0], color: red }, { box: [W - 0.04, U, D - 0.04], at: [0, G, 0], color: dc },
      ...move(door({ color: dc, frame: red, w: 0.3, h: 0.56 }), [0, 0, D / 2]), ...sides((s) => pane(s * 0.47, 0.32, D / 2, 0.2, 0.26, red, P.accent)),
      ...[-0.5, 0, 0.5].flatMap((x) => pane(x, G + 0.12, D / 2 - 0.02, 0.24, 0.34, P.accent, P.roof, 0, r() < 0.7)),
      ...sides((s) => pane(s * (W / 2 - 0.02), G + 0.12, 0, 0.24, 0.34, P.accent, P.roof, s * Math.PI / 2, r() < 0.7)),
      ...sides((s) => sides((t) => [{ box: [0.1, RY - G - U + 0.04, 0.1], at: [s * (W / 2 - 0.1), G + U - 0.02, t * (D / 2 - 0.1)], color: dc }])),
      { roof: [RW, RH, W + 0.6], at: [0, RY, 0], rot: [0, Math.PI / 2, 0], color: roof });
    for (let k = -2; k <= 2; k++) { const z = 0.3 * ((k + seed) % 2 ? 1 : -1), f = (1 - Math.abs(z) / (RW / 2)) / 0.9; l.push({ ball: [0.09, 0.065, 0.085], at: [k * 0.42 + (r() - 0.5) * 0.08, RY + f * RH + 0.02, z], color: tone(P.stone, (r() - 0.5) * 0.2) }); }
  } else if (kind === 'hut') l.push({ drum: [0.78, 0.72, 0.95], color: wall }, { cone: [1.02, 0.95], at: [0, 0.84, 0], color: roof }, { ball: 0.09, at: [0, 1.8, 0], color: tone(roof, -0.2) },
    ...move(door({ color: dc, frame: trim, arch: true, h: 0.45 }), [0, 0, 0.74]), ...win(0.52, 0.4, 0.54, 0.77, { shutters: null }), ...win(-0.52, 0.4, 0.54, -0.77, { shutters: null }));
  else if (kind === 'town') {
    const W = 1.15, H = 2.3, D = 1.1;
    l.push({ box: [W, H, D], color: wall }, { box: [W + 0.16, 0.18, D + 0.16], at: [0, H - 0.04, 0], color: roof }, { box: [W + 0.06, 0.1, D + 0.06], at: [0, 0.84, 0], color: trim },
      ...move(door({ color: dc, frame: trim }), [-0.24, 0, D / 2]), ...win(0.26, 0.24, D / 2), ...[1.05, 1.65].flatMap((y) => [...win(-0.27, y, D / 2), ...win(0.27, y, D / 2)]),
      ...win(0, 1.1, W / 2, Math.PI / 2), { box: [0.22, 0.32, 0.22], at: [0.32, H + 0.1, -0.2], color: tone(roof, -0.15) });
  } else {
    const W = 1.6, H = 1.15, D = 1.35;
    l.push({ box: [W, H, D], color: wall }, { roof: [W + 0.32, 0.88, D + 0.3], at: [0, H - 0.05, 0], color: roof }, { box: [0.26, 0.55, 0.26], at: [0.42, H + 0.25, -0.25], color: tone(wall, -0.25) },
      ...move(door({ color: dc, frame: trim }), [0, 0, D / 2]), ...win(-0.5, 0.36, D / 2), ...win(0.5, 0.36, D / 2), ...win(0, H + 0.08, (D + 0.3) / 2, 0, { w: 0.26, h: 0.26, bars: false, shutters: null }),
      ...win(W / 2, 0.36, 0, Math.PI / 2), { box: [W + 0.06, 0.08, D + 0.06], color: tone(wall, -0.2) });
  }
  if (snow) { const c = snowOf(snow); l.push(...(kind === 'hut' ? [{ cone: [0.66, 0.62], at: [0, 1.24, 0], color: c }]
    : kind === 'farm' ? [{ roof: [0.98, 0.2, 2.26], at: [0, 2.08, 0], rot: [0, Math.PI / 2, 0], color: c }]
    : kind === 'town' ? [{ box: [1.36, 0.16, 1.3], at: [0, 2.42, 0], color: c }, { ball: [0.3, 0.12, 0.16], at: [-0.3, 2.42, 0.62], color: c }, { ball: [0.24, 0.1, 0.14], at: [0.34, 2.4, 0.62], color: c }]
    : [{ roof: [1.7, 0.84, 1.72], at: [0, 1.24, 0], color: c }])); }
  return done(l, size, { wobble: 0.02, grain: 2, boil: 0.15, seed }, 'house');
}
// shop: a corner shop with a striped awning, a big window and a sign with an icon.
export function shop({ size = 1, wall = P.wall, awning: aw = [P.roof, P.cream], sign: sc = P.accent, icon = 'cup', trim = P.cream, glow = P.glow, snow = false, seed = 1 } = {}) {
  const W = 2, H = 2.35, D = 1.3, l = [{ box: [W, H, D], color: wall }, { box: [W + 0.14, 0.2, D + 0.14], at: [0, H - 0.04, 0], color: tone(wall, -0.22) }, { box: [W + 0.06, 0.12, D + 0.06], color: tone(wall, -0.22) },
    ...move(door({ color: P.wood, frame: trim, h: 0.85, w: 0.42 }), [0.6, 0, D / 2]),
    { box: [0.98, 0.8, 0.06], at: [-0.36, 0.2, D / 2 - 0.01], color: trim }, { box: [0.86, 0.68, 0.09], at: [-0.36, 0.26, D / 2], color: tone(P.sky, -0.3), glow }, { box: [0.06, 0.68, 0.11], at: [-0.36, 0.26, D / 2], color: trim },
    ...awning(W + 0.1, 1.68, D / 2, 0.55, aw[0], aw[1], 6), ...move(sign({ kind: 'wall', w: 1.2, h: 0.36, color: sc, board: trim, icon }), [0, 1.8, D / 2])];
  if (snow) { const c = snowOf(snow); l.push({ box: [2.2, 0.16, 1.5], at: [0, 2.5, 0], color: c }, { ball: [0.4, 0.13, 0.18], at: [0.5, 2.5, 0.72], color: c }, { ball: [0.3, 0.1, 0.16], at: [-0.6, 2.48, 0.72], color: c }); }
  return done(l, size, { wobble: 0.02, grain: 2, boil: 0.15, seed }, 'shop');
}
// tower: a block of flats `floors` high (0.5 a floor) with lit windows on the front and the +x side.
export function tower({ floors = 6, w = 1.5, d = 1.4, size = 1, wall = P.stone, trim = P.cream, roof = P.roof, glow = P.glow, seed = 1 } = {}) {
  const r = rng(seed), fh = 0.5, H = floors * fh + 0.35, glass = tone(P.sky, -0.35);
  const l = [{ box: [w, H, d], color: wall }, { box: [w + 0.12, 0.16, d + 0.12], at: [0, H - 0.03, 0], color: trim }, { box: [w + 0.06, 0.32, d + 0.06], color: tone(wall, -0.18) },
    ...move(door({ color: roof, frame: trim, h: 0.5, w: 0.34 }), [0, 0, d / 2]), { drum: [0.24, 0.24, 0.34], at: [w * 0.22, H + 0.1, -d * 0.15], color: roof }, { cone: [0.29, 0.16], at: [w * 0.22, H + 0.43, -d * 0.15], color: tone(roof, -0.2) }];
  for (let f = 0; f < floors; f++) for (const side of [0, 1]) {
    const span = side ? d : w, n = Math.max(2, Math.round(span / 0.45));
    for (let i = 0; i < n; i++) {
      const p = (i + 0.5) / n * span - span / 2, lit = r() < 0.7 && glow;
      l.push(side ? { box: [0.08, 0.28, 0.24], at: [w / 2, 0.5 + f * fh, p], color: glass, glow: lit, detail: 0.6 } : { box: [0.24, 0.28, 0.08], at: [p, 0.5 + f * fh, d / 2], color: glass, glow: lit, detail: 0.6 });
    }
  }
  return done(l, size, { wobble: 0.02, grain: 1.6, boil: 0.1, seed }, 'tower');
}
// crate: an open box heaped with fruit (fill colour), 0.5 wide.
export function crate({ fill = P.roof, wood = P.wood, w = 0.5, seed = 1 } = {}) {
  const r = rng(seed), l = [{ box: [w, 0.2, 0.36], color: wood }, ...[0.06, 0.14].map((y) => ({ box: [w + 0.02, 0.025, 0.38], at: [0, y, 0], color: tone(wood, -0.2) }))];
  for (let i = 0; i < 9; i++) l.push({ ball: 0.075 + r() * 0.015, at: [((i % 3) - 1) * w * 0.3 + (r() - 0.5) * 0.04, 0.22 + (i === 4 ? 0.07 : 0.02), (Math.floor(i / 3) - 1) * 0.1], color: tone(fill, (r() - 0.5) * 0.2) });
  return named(l, 'crate');
}
// stall: a market stall with posts, a striped awning and goods on the counter: fruit | bowls | buns | null.
export function stall({ w = 2.2, size = 1, awning: aw = [P.roof, P.cream], wood = P.wood, cloth = P.accent, goods = 'fruit', seed = 1 } = {}) {
  const D = 0.9, top = 0.82, edge = Array.from({ length: 9 }, (_, i) => [w * 0.44 - i * w * 0.11, -0.22 - (i % 2) * 0.08]);
  const l = [{ box: [w, 0.74, D], color: tone(wood, -0.2) }, { box: [w + 0.2, 0.1, D + 0.2], at: [0, 0.72, 0], color: wood, round: 0.04 },
    { cut: [[[-w * 0.44, 0.2], [w * 0.44, 0.2], ...edge], 0.06], at: [0, 0.48, D / 2 + 0.03], color: cloth },
    ...sides((s) => [{ drum: [0.065, 0.055, 2.12], at: [s * (w / 2 + 0.02), 0, D / 2], color: wood }, { drum: [0.065, 0.055, 2.4], at: [s * (w / 2 + 0.02), 0, -D / 2], color: wood }]),
    ...awning(w + 0.4, 2.42, -D / 2 - 0.12, D + 0.75, aw[0], aw[1], 7, 0.28)];
  if (goods === 'fruit') l.push(...[P.roof, P.accent, P.leaf].flatMap((c, i) => move(crate({ fill: c, wood, w: w * 0.26, seed: seed + i }), [(i - 1) * w * 0.31, top, 0.05])));
  if (goods === 'bowls') l.push(...[-2, -1, 0, 1, 2].flatMap((i) => move(bowl({ color: [P.sky, P.cream, P.roof][(i + 2) % 3], fill: i % 2 ? 'rice' : 'noodles' }), [i * w * 0.18, top, 0.1])));
  if (goods === 'buns') l.push(...[-1, 1].flatMap((s) => [0, 1].flatMap((k) => [{ drum: [0.3, 0.3, 0.18], at: [s * w * 0.25, top + k * 0.19, 0.05], color: tone(wood, 0.35) }, { ring: [0.3, 0.03], at: [s * w * 0.25, top + 0.17 + k * 0.19, 0.05], rot: [Math.PI / 2, 0, 0], color: wood }])),
    ...[[0, 0.1], [-0.13, -0.06], [0.13, -0.06]].flatMap(([x, z]) => sides((s) => move(bread({ kind: 'bun' }), [s * w * 0.25 + x, top + 0.38, 0.05 + z]))));
  return done(l, size, { wobble: 0.02, grain: 2.4, boil: 0.1, seed }, 'stall');
}
// lamp: kind street | post | floor. lumps.light is where to put stage.lamp({ at }) for real light.
export function lamp({ kind = 'street', h = 2, size = 1, color = P.ink, light = P.glow, snow = false } = {}) {
  const bulb = tone(light, 0.4);
  let l, at;
  if (kind === 'floor') { at = [0, 1.25, 0]; l = [{ drum: [0.2, 0.22, 0.06], color }, { drum: [0.05, 0.05, 1.2], color }, { drum: [0.3, 0.17, 0.3], at: [0, 1.1, 0], color: P.cream, glow: light }]; }
  else if (kind === 'post') { at = [0, h + 0.15, 0]; l = [{ drum: [0.16, 0.13, 0.2], color }, { drum: [0.07, 0.06, h], color }, { box: [0.28, 0.32, 0.28], at: [0, h, 0], color: bulb, glow: light }, { cone: [0.26, 0.2], at: [0, h + 0.3, 0], sides: 4, rot: [0, 0.785, 0], color }, { ball: 0.06, at: [0, h + 0.52, 0], color }]; }
  else { at = [0.42, h - 0.12, 0]; l = [{ drum: [0.17, 0.13, 0.22], color }, { drum: [0.075, 0.06, h], color }, { roll: [[[0, h - 0.05, 0], [0.12, h + 0.14, 0], [0.32, h + 0.14, 0], [0.42, h + 0.02, 0]], 0.05], color },
    { dome: [0.18, 0.13], at: [0.42, h - 0.06, 0], color }, { ball: 0.12, at: [0.42, h - 0.1, 0], color: bulb, glow: light }]; }
  if (snow && kind !== 'floor') l.push(kind === 'post' ? { dome: [0.2, 0.1], at: [0, h + 0.48, 0], color: snowOf(snow) } : { dome: [0.17, 0.08], at: [0.42, h + 0.05, 0], color: snowOf(snow) });
  const out = done(l, size, { wobble: 0.01, grain: 4, boil: 0.1 }, 'lamp');
  out.light = at.map((v) => v * size);
  return out;
}
// fence: kind picket | rail, `length` along x, centred.
export function fence({ length = 3, kind = 'picket', color = P.cream, size = 1, seed = 1 } = {}) {
  const r = rng(seed), l = [];
  if (kind === 'rail') {
    const n = Math.max(2, Math.round(length / 0.7) + 1), xs = Array.from({ length: n }, (_, i) => -length / 2 + i * length / (n - 1));
    xs.forEach((x) => l.push({ drum: [0.075, 0.065, 0.56], at: [x, 0, 0], rot: [(r() - 0.5) * 0.1, 0, (r() - 0.5) * 0.1], color }));
    [0.2, 0.42].forEach((y) => l.push({ roll: [xs.map((x, i) => [x, y - (i % 2) * 0.02, 0.06]), 0.045], color: tone(color, -0.1) }));
  } else {
    const n = Math.max(2, Math.round(length / 0.22));
    for (let i = 0; i < n; i++) { const x = -length / 2 + (i + 0.5) * length / n, hh = 0.46 + (r() - 0.5) * 0.06; l.push({ box: [0.14, hh, 0.07], at: [x, 0, 0.04], rot: [0, 0, (r() - 0.5) * 0.08], color }, { ball: [0.07, 0.07, 0.035], at: [x, hh, 0.04], color }); }
    [0.13, 0.34].forEach((y) => l.push({ box: [length, 0.07, 0.06], at: [0, y, -0.03], color: tone(color, -0.12) }));
  }
  return done(l, size, { wobble: 0.01, grain: 4, boil: 0.1, seed }, 'fence');
}
// bench: seat 0.33 high, w long. A sitting person goes at [x, 0.33, z + 0.05].
export function bench({ w = 1.2, color = P.wood, legs = P.ink, size = 1 } = {}) {
  const l = [...[-0.12, 0, 0.12].map((z) => ({ box: [w, 0.05, 0.11], at: [0, 0.28, z], color })), ...[0.44, 0.6].map((y) => ({ box: [w, 0.1, 0.05], at: [0, y, -0.21], rot: [-0.12, 0, 0], color })),
    ...sides((s) => [{ box: [0.08, 0.28, 0.36], at: [s * (w / 2 - 0.14), 0, 0], color: legs }, { box: [0.07, 0.42, 0.06], at: [s * (w / 2 - 0.14), 0.28, -0.2], color: legs }])];
  return done(l, size, { wobble: 0.008, grain: 5, boil: 0.1 }, 'bench');
}
// chair: seat 0.32 high, faces +z. table: kind round | square, top 0.55 high, with `chairs` around it.
export function chair({ color = P.wood, cushion = null, size = 1 } = {}) {
  const l = [{ box: [0.38, 0.06, 0.36], at: [0, 0.26, 0], color }, ...sides((s) => [{ drum: [0.045, 0.04, 0.27], at: [s * 0.14, 0, 0.13], color }, { drum: [0.045, 0.04, 0.27], at: [s * 0.14, 0, -0.13], color }, { box: [0.06, 0.42, 0.06], at: [s * 0.14, 0.3, -0.15], color }]),
    { box: [0.36, 0.15, 0.06], at: [0, 0.54, -0.15], color }, ...(cushion ? [{ ball: [0.17, 0.04, 0.16], at: [0, 0.33, 0.01], color: cushion }] : [])];
  return done(l, size, { wobble: 0.008, grain: 6, boil: 0.1 }, 'chair');
}
export function table({ kind = 'round', w = 0.9, chairs = 0, color = P.wood, cloth = null, chairColor = color, size = 1 } = {}) {
  const l = kind === 'round' ? [{ drum: [w / 2, w / 2, 0.07], at: [0, 0.48, 0], color }, { drum: [0.06, 0.06, 0.5], color }, { drum: [0.25, 0.2, 0.06], color }]
    : [{ box: [w, 0.07, w * 0.75], at: [0, 0.48, 0], color }, ...sides((s) => [-1, 1].map((t) => ({ drum: [0.05, 0.045, 0.5], at: [s * (w / 2 - 0.08), 0, t * (w * 0.375 - 0.08)], color })))];
  if (cloth) l.push(kind === 'round' ? { drum: [w / 2 + 0.05, w / 2 + 0.03, 0.2], at: [0, 0.36, 0], color: cloth } : { box: [w + 0.06, 0.18, w * 0.75 + 0.06], at: [0, 0.38, 0], color: cloth });
  for (let i = 0; i < chairs; i++) { const a = i / chairs * 6.283, R = w / 2 + 0.3; l.push(...move(chair({ color: chairColor }), [Math.sin(a) * R, 0, Math.cos(a) * R], a + Math.PI)); }
  return done(l, size, { wobble: 0.01, grain: 5, boil: 0.1 }, 'table');
}
// bridge: an arched stone bridge running along x, `span` long. lumps.deck(x) is the height of its path at x.
export function bridge({ span = 3, width = 1.2, h = 0.9, color = P.stone, rail = tone(color, 0.15), size = 1 } = {}) {
  const L = span, R = Math.min(L * 0.22, h * 0.68), deck = (x) => h * 0.6 + h * 0.4 * (1 - (2 * x / L) ** 2), s = new THREE.Shape();
  s.moveTo(-L / 2, 0); s.lineTo(-R, 0);
  for (let i = 1; i <= 16; i++) { const a = Math.PI - i / 16 * Math.PI; s.lineTo(R * Math.cos(a), R * Math.sin(a)); }
  s.lineTo(L / 2, 0);
  for (let i = 0; i <= 16; i++) { const x = L / 2 - i / 16 * L; s.lineTo(x, deck(x)); }
  const g = new THREE.ExtrudeGeometry(s, { depth: width - 0.12, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2, curveSegments: 4 }); g.translate(0, 0, -(width - 0.12) / 2);
  const xs = Array.from({ length: 9 }, (_, i) => -L / 2 + 0.1 + i / 8 * (L - 0.2));
  const l = [{ geo: g, color }, ...Array.from({ length: 9 }, (_, i) => { const a = Math.PI - i / 8 * Math.PI; return { box: [0.2, 0.22, width + 0.08], at: [R * Math.cos(a), R * Math.sin(a), 0], rot: [0, 0, a - Math.PI / 2], color: tone(color, i % 2 ? 0.1 : -0.06) }; }),
    ...sides((z) => [{ roll: [xs.map((x) => [x, deck(x) + 0.1, z * (width / 2 - 0.02)]), 0.08], color: rail }])];
  const out = done(l, size, { wobble: 0.02, grain: 2, boil: 0 }, 'bridge');
  out.deck = (x) => deck(x / size) * size + 0.06 * size;
  return out;
}

/* ---------- food and small things ---------- */
// bowl: fill noodles | rice | soup | null. About 0.44 across.
export function bowl({ color = P.sky, fill = 'noodles', size = 1, seed = 1 } = {}) {
  const r = rng(seed), l = [{ turn: [[0, 0], [0.1, 0], [0.12, 0.02], [0.19, 0.08], [0.22, 0.15], [0.2, 0.165], [0.12, 0.14], [0, 0.13]], color }];
  if (fill === 'noodles') l.push({ ball: [0.19, 0.05, 0.19], at: [0, 0.14, 0], color: P.cream }, ...[0, 1, 2].map((i) => ({ roll: [Array.from({ length: 5 }, (_, k) => [Math.cos(i * 2 + k) * 0.1 * (k / 4), 0.18, Math.sin(i * 2 + k) * 0.1 * (k / 4) + (i - 1) * 0.04]), 0.02], color: tone(P.cream, -0.08) })), { ball: [0.04, 0.02, 0.04], at: [0.07, 0.19, 0.05], color: P.leaf }, { ball: [0.05, 0.025, 0.05], at: [-0.07, 0.19, -0.03], color: P.accent });
  if (fill === 'rice') l.push({ dome: [0.18, 0.12], at: [0, 0.12, 0], color: tone(P.cream, 0.4) });
  if (fill === 'soup') l.push({ ball: [0.19, 0.03, 0.19], at: [0, 0.15, 0], color: P.accent }, ...[0, 1, 2].map(() => ({ ball: 0.03, at: [(r() - 0.5) * 0.2, 0.17, (r() - 0.5) * 0.2], color: P.leaf })));
  return done(l, size, { wobble: 0.006, grain: 9, boil: 0.1 }, 'bowl');
}
// cup: kind mug | tea. About 0.25 tall.
export function cup({ kind = 'mug', color = P.roof, drink = tone(P.wood, -0.3), size = 1 } = {}) {
  const l = kind === 'tea' ? [{ drum: [0.07, 0.1, 0.12], color }, { drum: [0.088, 0.088, 0.02], at: [0, 0.105, 0], color: drink }]
    : [{ drum: [0.1, 0.11, 0.22], color }, { ring: [0.06, 0.025], at: [0.12, 0.11, 0], color }, { drum: [0.09, 0.09, 0.02], at: [0, 0.2, 0], color: drink }];
  return done(l, size, { wobble: 0.005, grain: 10, boil: 0.1 }, 'cup');
}
// bread: kind loaf | bun | baguette.
export function bread({ kind = 'loaf', color = tone(P.accent, -0.1), size = 1 } = {}) {
  const crust = tone(color, 0.35);
  const l = kind === 'bun' ? [{ dome: [0.1, 0.08], color }, { ball: [0.03, 0.01, 0.03], at: [0, 0.08, 0], color: crust }]
    : kind === 'baguette' ? [{ ball: [0.34, 0.06, 0.07], at: [0, 0.055, 0], color }, ...[-0.2, -0.07, 0.07, 0.2].map((x) => ({ roll: [[[x - 0.04, 0.11, -0.025], [x + 0.04, 0.11, 0.025]], 0.014], color: crust }))]
      : [{ ball: [0.2, 0.12, 0.13], at: [0, 0.1, 0], color }, ...[-0.09, 0, 0.09].map((x) => ({ roll: [[[x - 0.03, 0.2, -0.07], [x + 0.03, 0.215, 0.07]], 0.018], color: crust }))];
  return done(l, size, { wobble: 0.006, grain: 9, boil: 0.1 }, 'bread');
}
// fruit: kind apple | orange | pear | banana | grapes.
export function fruit({ kind = 'apple', color, size = 1 } = {}) {
  const c = color ?? { apple: P.roof, orange: P.accent, pear: tone(P.leaf, 0.35), banana: tone(P.accent, 0.4), grapes: tone(P.ink, 0.25) }[kind];
  const stem = { roll: [[[0, 0.15, 0], [0.01, 0.2, 0]], 0.012], color: P.wood }, l = [];
  if (kind === 'pear') l.push({ turn: [[0, 0], [0.07, 0.01], [0.085, 0.06], [0.06, 0.12], [0.035, 0.17], [0, 0.19]], soft: true, color: c }, { ...stem, roll: [[[0, 0.17, 0], [0.01, 0.23, 0]], 0.012] });
  else if (kind === 'banana') l.push({ roll: [[[-0.14, 0.12, 0], [-0.08, 0.05, 0], [0.08, 0.05, 0], [0.14, 0.12, 0]], 0.048], color: c }, { ball: 0.024, at: [0.15, 0.135, 0], color: P.wood });
  else if (kind === 'grapes') for (let i = 0; i < 10; i++) { const row = Math.floor(Math.sqrt(i * 2)), y = 0.18 - row * 0.04; l.push({ ball: 0.035, at: [Math.cos(i * 2.4) * (0.02 + row * 0.012), y, Math.sin(i * 2.4) * (0.02 + row * 0.012)], color: tone(c, (i % 3) * 0.06) }); }
  else l.push({ ball: [0.08, 0.075, 0.08], at: [0, 0.075, 0], color: c }, ...(kind === 'apple' ? [stem, { ball: [0.04, 0.01, 0.02], at: [0.035, 0.17, 0], rot: [0, 0, 0.4], color: P.leaf }] : [{ ball: 0.014, at: [0, 0.15, 0], color: P.leaf }]));
  return done(l, size, { wobble: 0.004, grain: 12, boil: 0.1 }, 'fruit');
}
// puddle: a wet oval with smears of nearby lamp colours (glints).
export function puddle({ w = 1, d = 0.55, color = tone(P.sky, -0.45), glints = [P.glow, P.roof], seed = 1 } = {}) {
  const r = rng(seed), l = [{ ball: [w / 2, 0.025, d / 2], at: [0, 0.02, 0], color }, ...glints.map((c, i) => ({ ball: [w * (0.08 + r() * 0.06), 0.012, d * 0.08], at: [(r() - 0.5) * w * 0.5, 0.04, (r() - 0.5) * d * 0.4], color: c }))];
  return done(l, 1, { wobble: 0.015, boil: 0.2, seed, mat: { rough: 0.16, coat: 0.9, bump: 0.002 } }, 'puddle');
}
// figure: a far-away person for crowds (body, head, hair; optional umbrella colour). About 1 tall.
export function figure({ top = P.roof, skin = P.skin, hair = tone(P.wood, -0.3), umbrella = null, size = 1 } = {}) {
  const l = [{ drum: [0.24, 0.15, 0.64], at: [0, 0.04, 0], color: top }, { ball: 0.2, at: [0, 0.82, 0], color: skin }, { dome: [0.215, 0.17], at: [0, 0.85, -0.03], rot: [-0.3, 0, 0], color: hair }, { ball: 0.07, at: [0.22, 0.44, 0.1], color: skin }];
  if (umbrella) l.push({ dome: [0.46, 0.26], at: [0, 1.18, 0], color: umbrella }, ...Array.from({ length: 8 }, (_, i) => ({ ball: [0.12, 0.07, 0.12], at: [Math.cos(i * 0.785) * 0.38, 1.19, Math.sin(i * 0.785) * 0.38], color: i % 2 ? umbrella : tone(umbrella, 0.25) })), { roll: [[[0.22, 0.46, 0.1], [0.08, 1.2, 0.04]], 0.03], color: P.ink });
  return done(l, size, { wobble: 0.015, grain: 4, boil: 0.4 }, 'figure');
}

/* ---------- living things: each returns a Group with .tick(t) and .pose ---------- */
// How someone walks. stride: longer or shorter steps. swing: the arms. bounce, sway, lean: the body, in units and radians.
export const GAITS = { stroll: {}, bouncy: { bounce: 0.06, swing: 1.35, stride: 0.95 }, shuffle: { stride: 0.55, swing: 0.35, lean: 0.12 }, march: { swing: 1.7, lean: -0.05, stride: 1.05 }, tiptoe: { stride: 0.6, swing: 0.2, lean: 0.16, bounce: 0.03 },
  waddle: { sway: 0.15, stride: 0.65, swing: 0.6 }, strut: { lean: -0.1, sway: 0.06, swing: 1.5, stride: 1.1 } };
// Where hands go on their own body, for strike({ place }): [out to the side, up, front].
export const PLACES = { hips: [0.33, 0.42, 0.1], cheeks: [0.2, 0.93, 0.2], mouth: [0.05, 0.84, 0.29], chin: [0.05, 0.8, 0.27], chest: [0.05, 0.64, 0.28], clasp: [0.045, 0.72, 0.3], hands: [0.05, 0.47, 0.31], belly: [0.11, 0.48, 0.3], ears: [0.29, 0.98, 0.04], behind: [0.12, 0.42, -0.28] };
// What someone does while nothing happens. hands: [arm 0, arm 1], each [x, y, z] in the body's space or null.
export const HABITS = {
  glasses: { seconds: 1.2, pose: (t) => ({ hands: [null, [0.13, 0.98 + (Math.floor(t * 6) % 2) * 0.015, 0.27]], nod: -0.08 }) },                    // pushes them up
  scratch: { seconds: 1.6, pose: (t) => ({ hands: [[-0.2, 1.17 + (Math.floor(t * 6) % 2) * 0.03, 0.02], null], tilt: 0.14, look: 0.25, face: { brows: 'up', mouth: 'closed' } }) },
  hips: { seconds: 2.4, pose: () => ({ hands: [[-0.29, 0.44, 0.08], [0.29, 0.44, 0.08]], lean: -0.06 }) },
  rub: { seconds: 1.8, pose: (t) => { const w = (Math.floor(t * 6) % 2) * 0.03; return { hands: [[-0.035, 0.56 + w, 0.3], [0.035, 0.59 - w, 0.3]], lean: 0.05, face: { mouth: 'grin' } }; } },
  yawn: { seconds: 1.8, pose: () => ({ hands: [[-0.06, 0.88, 0.3], null], nod: -0.16, lean: -0.05, face: { mouth: 'round', lids: 'shut' } }) },
  bounce: { seconds: 1.4, pose: (t) => ({ up: Math.abs(Math.sin(t * Math.PI * 2.5)) * 0.04, face: { feel: 'delighted' } }) },
  tilt: { seconds: 1.6, pose: () => ({ tilt: 0.24, look: 0.12 }) },
  chin: { seconds: 2.2, pose: () => ({ hands: [null, [0.07, 0.82, 0.25]], nod: 0.06, look: -0.2, face: { mouth: 'closed', brows: 'up' } }) },              // thinking
  chest: { seconds: 1.8, pose: () => ({ hands: [null, [-0.02, 0.64, 0.28]], tilt: 0.12, face: { lids: 'half' } }) },                                      // hand on heart
};
// person: pose stand | wave | walk | sit | cheer | sleep. style bob | bun | curly | crop | afro | coils | locs | braids | ponytail | long | cap | none.
// voice: a name in VOICES (clay-voice.js) or its numbers, for stage.say(). Left out, it follows from the size and the seed: small people are high, no two quite alike.
// gait: a name in GAITS, or its numbers. habits: names in HABITS. sit: put the root on the seat top (bench 0.33, chair 0.32). walk + path: [[x, z], ...] loops every `every` seconds.
export function person({ top = P.roof, bottom = P.ink, skin = P.skin, hair = tone(P.wood, -0.3), style = 'bob', pose = 'stand', umbrella = null, hat = null, hatColor = P.accent, scarf = null, knit = true, coat = null, glasses = null, brows = false, size = 1, seed = 1, path, every = 12, phase = 0, gait = null, habits = null, voice = null } = {}) {
  const root = new THREE.Group(), body = new THREE.Group(), O = { wobble: 0.01, grain: 5, boil: 0.45, seed }, shoe = tone(bottom, -0.35);
  root.add(body);
  const legs = sides((s) => {
    const hip = new THREE.Group(), knee = new THREE.Group(), ankle = new THREE.Group(); hip.position.set(0.1 * s, 0.32, 0); knee.position.y = -0.15; ankle.position.y = -0.12; knee.add(ankle); hip.add(knee); body.add(hip);
    hip.add(M([{ drum: [0.093, 0.09, 0.17], at: [0, -0.16, 0], color: bottom }], O));
    knee.add(M([{ ball: 0.089, color: bottom }, { drum: [0.084, 0.082, 0.13], at: [0, -0.12, 0], color: bottom }], O));
    ankle.add(M([{ ball: [0.095, 0.065, 0.13], at: [0, 0, 0.035], color: shoe }], O));
    return [{ hip, knee, ankle, s, l1: 0.15, l2: 0.12 }];
  });
  const torso = M([{ drum: [0.25, 0.27, 0.17], at: [0, 0.22, 0], color: bottom },
    { turn: [[0, 0.3], [0.27, 0.31], [0.29, 0.42], [0.27, 0.58], [0.21, 0.72], [0.12, 0.8], [0, 0.81]], soft: true, color: top }, { ball: [0.11, 0.05, 0.1], at: [0, 0.8, 0], color: skin }], O); body.add(torso);
  const head = new THREE.Group(); head.position.y = 0.98; body.add(head);
  const scalp = { dome: [0.245, 0.19], at: [0, 0.03, -0.03], rot: [-0.5, 0, 0], color: hair };   // under every full head of hair, so no skin shows between the lumps
  const nape = { ball: [0.234, 0.2, 0.165], at: [0, -0.005, -0.075], color: hair };                       // and down the back of the head to the neck, or it sits there like a beanie
  const H = { bob: [nape, { dome: [0.25, 0.2], at: [0, 0.02, -0.03], rot: [-0.45, 0, 0], color: hair }, ...sides((s) => [{ ball: [0.08, 0.15, 0.12], at: [s * 0.19, -0.03, -0.05], color: hair }])],
    bun: [nape, { dome: [0.245, 0.17], at: [0, 0.04, -0.03], rot: [-0.5, 0, 0], color: hair }, { ball: 0.1, at: [0, 0.22, -0.1], color: hair }],
    cap: [{ dome: [0.24, 0.17], at: [0, 0.05, 0], rot: [-0.25, 0, 0], color: P.accent }, { ball: [0.17, 0.025, 0.13], at: [0, 0.1, 0.2], rot: [-0.25, 0, 0], color: P.accent }, { ball: 0.035, at: [0, 0.23, -0.02], color: P.accent }],
    curly: [scalp, nape, ...Array.from({ length: 9 }, (_, i) => { const a = i / 9 * 6.28; return { ball: 0.085, at: [Math.cos(a) * 0.17, 0.12 + Math.sin(a * 2) * 0.02, Math.sin(a) * 0.15 - 0.05], color: hair }; }), ...(hat ? [] : [{ ball: [0.1, 0.07, 0.1], at: [0.05, 0.2, -0.05], color: hair }, { ball: [0.09, 0.065, 0.09], at: [-0.07, 0.195, -0.07], color: hair }])],
    crop: [scalp, { ...nape, ball: [0.232, 0.17, 0.16], at: [0, 0.03, -0.072] }, ...(hat ? [] : [-0.12, -0.04, 0.04, 0.12].map((x, i) => ({ ball: [0.055, 0.05, 0.07], at: [x, 0.165 - Math.abs(x) * 0.3, 0.125 - Math.abs(x) * 0.3], rot: [-0.5, 0, i % 2 ? 0.3 : -0.3], color: hair })))],
    afro: [scalp, ...(hat ? [] : [{ ball: [0.31, 0.25, 0.26], at: [0, 0.15, -0.1], color: hair }]), ...Array.from({ length: 13 }, (_, i) => { const a = -0.5 + i / 12 * 4.14; return { ball: hat ? 0.075 : 0.1, at: hat ? [Math.cos(a) * 0.23, Math.min(-0.03, Math.sin(a) * 0.2), -0.09] : [Math.cos(a) * 0.27, 0.12 + Math.sin(a) * 0.2, -0.06 - (i % 2) * 0.05], color: hair }; }).filter((l) => !hat || Math.abs(l.at[0]) > 0.15)],
    coils: [scalp, ...(hat ? [] : [[15, 0.215, 0.1], [13, 0.165, 0.165], [9, 0.105, 0.21], [4, 0.04, 0.232]].flatMap(([n, r, y]) => Array.from({ length: n }, (_, i) => { const a = i / n * 6.283 + r * 9, z = Math.sin(a) * r * 0.9 - 0.045; return { ball: 0.046, at: [Math.cos(a) * r, y + (z > 0 ? z * 0.35 : z * 0.5), z], color: hair }; })))],
    locs: [scalp, ...[0, 1, 2].map((g) => ({ hang: Array.from({ length: 11 }, (_, i) => i).filter((i) => (i < 4 ? 0 : i < 7 ? 1 : 2) === g).map((i) => { const a = Math.PI + 0.02 + i / 10 * (Math.PI - 0.04), x = Math.cos(a), z = Math.sin(a), k = i % 2; return { roll: [[[x * 0.13, 0.16, z * 0.13 - 0.02], [x * 0.235, 0.06, z * 0.2 - 0.03], [x * 0.265, -0.1, z * 0.22 - 0.03], [x * (0.25 + k * 0.02), -0.2 - k * 0.04, z * 0.21 - 0.02]], 0.04], color: hair }; }), at: [[-0.19, 0.08, -0.08], [0, 0.08, -0.22], [0.19, 0.08, -0.08]][g], len: 0.3, max: 0.3, in: [[1, 0, 0.4], [0, 0, 1], [-1, 0, 0.4]][g] }))],
    braids: [scalp, nape, ...sides((s) => [{ hang: [0, 1, 2, 3].map((i) => ({ ball: [0.058 - i * 0.004, 0.056, 0.055], at: [s * (0.235 + i * 0.009), -0.04 - i * 0.078, -0.03 + i * 0.026], rot: [0, 0, i % 2 ? 0.5 : -0.5], color: hair })).concat([{ ball: 0.034, at: [s * 0.268, -0.335, 0.066], color: hatColor }, { ball: 0.038, at: [s * 0.27, -0.38, 0.072], color: hair }]), at: [s * 0.225, 0, -0.04], dir: [s * 0.1, -1, 0.28], len: 0.34, in: [-s, 0, 0] }])],
    ponytail: [scalp, nape, { ball: 0.06, at: [0, 0.13, -0.235], color: hatColor }, { hang: [{ roll: [[[0, 0.14, -0.24], [0.02, 0.15, -0.34], [0.05, 0, -0.38], [0.07, -0.17, -0.34]], 0.075], color: hair }], at: [0, 0.13, -0.24], dir: [0.15, -0.9, -0.4], len: 0.32, in: [0, 0, 1] }],
    long: [scalp, { ball: [0.235, 0.27, 0.1], at: [0, -0.1, -0.15], color: hair }, ...sides((s) => [{ hang: [{ roll: [[[s * 0.17, 0.12, 0.03], [s * 0.235, 0, -0.01], [s * 0.245, -0.16, -0.02], [s * 0.23, -0.28, 0.01]], 0.062], color: hair }], at: [s * 0.19, 0.08, 0.01], len: 0.36, max: 0.35, in: [-s, 0, 0] }])], none: [] }[style];
  head.add(M([{ ball: [0.23, 0.22, 0.21], color: skin }, { ball: [0.035, 0.03, 0.03], at: [0, -0.02, 0.205], color: tone(skin, -0.12) }, ...sides((s) => [{ ball: [0.04, 0.055, 0.04], at: [s * 0.225, -0.01, 0], color: skin }]), ...H.filter((l) => !l.hang)], { ...O, wobble: 0.008 }));
  for (const { hang, at, ...o } of H.filter((l) => l.hang)) head.add(loose(at, M(hang, { ...O, wobble: 0.008 }), o));                    // braids and tails come along a moment late
  const f = face({ size: 0.3, gap: 0.32, cheeks: P.blush, head: [0.23, 0.22, 0.21, 0, -0.01, -0.2], mouthAt: { y: -0.235 }, skin, brow: typeof brows === 'string' ? brows : style === 'none' ? tone(P.wood, -0.45) : tone(hair, -0.25), brows: !!brows }); f.position.set(0, 0.01, 0.2); head.add(f);
  const joints = sides((s) => {                                                              // shoulder, elbow, hand
    const sh = new THREE.Group(), el = new THREE.Group(), hand = new THREE.Group(), { wrist, fingers } = handOf(M, s, skin, O); sh.position.set(0.255 * s, 0.68, 0); el.position.y = -0.155; hand.position.set(0, -0.057, 0.03); wrist.add(hand); el.add(wrist); sh.add(el); body.add(sh);
    sh.add(M([{ turn: [[0, -0.226], [0.045, -0.208], [0.069, -0.155], [0.077, -0.09], [0.072, -0.02], [0.05, 0.035], [0, 0.052]], soft: true, color: top, detail: 0.7 }], O));
    el.add(M([{ turn: [[0, -0.142], [0.045, -0.136], [0.058, -0.11], [0.067, -0.05], [0.069, 0], [0.045, 0.053], [0, 0.071]], soft: true, color: top, detail: 0.7 }], O));
    if (coat) { sh.add(feltSleeve({ color: coat, seed: seed + s, part: 'upper' })); el.add(feltSleeve({ color: coat, seed: seed + s, part: 'fore' })); }
    return [{ sh, el, hand, wrist, fingers, side: s, at: sh.position.clone(), l1: 0.155, l2: 0.167 }];
  });
  const arms = joints.map((a) => a.sh), elbows = joints.map((a) => a.el), hands = joints.map((a) => a.hand);
  const wool = { ...O, wobble: 0.008, mat: knit ? 'knit' : {} };
  let hatM = null;
  if (hat === 'felt') head.add(hatM = feltHat({ color: hatColor, seed }));
  else if (hat && hat !== 'top' && knit === 'chunky') head.add(hatM = knitHat({ color: hatColor, pom: hat === 'bobble' ? P.cream : null, seed }));
  else if (hat) {                                                                            // bobble and beanie are knitted; top is a top hat
    hatM = hat === 'top' ? M([{ drum: [0.3, 0.3, 0.04], at: [0, 0.14, -0.01], color: P.ink }, { drum: [0.19, 0.21, 0.3], at: [0, 0.15, -0.01], color: P.ink }, { drum: [0.222, 0.228, 0.07], at: [0, 0.19, -0.01], color: hatColor }], { ...O, wobble: 0.008 })
      : M([{ dome: [0.262, hat === 'beanie' ? 0.2 : 0.23], at: [0, 0.02, -0.015], rot: [-0.12, 0, 0], color: hatColor }, { drum: [0.3, 0.292, 0.09], at: [0, -0.005, -0.01], rot: [-0.12, 0, 0], color: hat === 'beanie' ? tone(hatColor, -0.2) : P.cream },
      ], wool);
    if (hat === 'bobble') hatM.add(loose([0, 0.2, -0.045], M([{ ball: 0.09, at: [0, 0.27, -0.05], color: P.cream }], wool), { dir: [0, 1, 0], len: 0.12, beat: 3, hang: 0, max: 0.5 }));
    head.add(hatM);
  }
  if (hatM && brows && hat !== 'top') { hatM.position.y += 0.035; hatM.rotation.x -= 0.14; }       // pushed back, so the eyebrows show
  root.torso = torso; if (coat) body.add(root.torso = feltCoat({ color: coat, seed }));            // what someone else's hands land on in a hug
  if (glasses) head.add(wireGlasses(typeof glasses === 'string' ? { color: glasses, seed } : { seed }));
  if (scarf && knit === 'chunky') body.add(knitScarf({ color: scarf, out: coat ? 0.05 : 0, seed }));
  else if (scarf) body.add(M([{ ring: [0.2, 0.065], at: [0, 0.79, 0], rot: [Math.PI / 2, 0, 0], color: scarf }], wool), loose([0.07, 0.79, 0.2], M([{ roll: [[[0.07, 0.8, 0.19], [0.09, 0.7, 0.235], [0.1, 0.57, 0.283]], 0.052], color: scarf }], wool), { dir: [0.1, -1, 0.35], len: 0.24, in: [0, 0, -1] }));   // a fat roll round the neck and one end down the chest: proud of the coat, never flush with it
  if (umbrella) {
    const u = M([{ dome: [0.62, 0.32], at: [0.06, 1.32, 0.06], color: umbrella }, ...Array.from({ length: 8 }, (_, i) => ({ ball: [0.16, 0.08, 0.16], at: [0.06 + Math.cos(i * 0.785) * 0.52, 1.33, 0.06 + Math.sin(i * 0.785) * 0.52], color: i % 2 ? umbrella : tone(umbrella, 0.3) })),
      { ball: 0.06, at: [0.06, 1.66, 0.06], color: umbrella }, { roll: [[[0.27, 0.42, 0.22], [0.06, 1.34, 0.06]], 0.03], color: P.ink }], { wobble: 0.02, boil: 0.3, mat: { rough: 0.4, coat: 0.3 } });
    body.add(u);
  }
  const mv = mover(root, path, every, phase), ph = seed * 0.37 + phase, ANKLE = 0.05;
  const W = typeof gait === 'string' ? GAITS[gait] ?? (() => { throw new Error(`clay-props: no gait "${gait}". Gaits: ${Object.keys(GAITS).join(', ')}`); })() : gait ?? {};
  const pace = (len, speed, closed) => strideOf(len, speed, closed, W.stride ? { base: 0.36 * W.stride, grow: 0.33 * W.stride, min: 0.4 * W.stride, max: 1.15 * W.stride, reach: 0.34 * Math.sqrt(W.stride) } : {});
  const G = mv && pace(mv.route.len / size, mv.route.len / every / size, true);
  const PT = new THREE.Vector3(), PW = new THREE.Vector3(), HW = new THREE.Vector3();
  let feet = null, seated = false, faced = null;                                                           // where the feet are now, in root's space
  const stand = () => legs.map((l) => ({ x: l.hip.position.x, y: ANKLE + Math.max(0, body.position.y - 0.03), z: 0 }));   // they leave the ground only when the body jumps
  const settle = () => { if (!seated) plant(body, legs, feet ?? stand()); return root; };
  const stepOut = (R, s, g, back, yaw) => {                                                       // one moment of a walk: the body rides over planted feet, arms against legs
    const w = stride(R, s, g, legs, size, ANKLE, back, yaw), run = clamp01((0.5 - g.down) * 5), a = feet = w.feet, u = s / (g.S * size) * Math.PI * 2, sw = W.swing ?? 1;
    root.position.copy(w.here.p); root.rotation.y = w.here.yaw + (back ? Math.PI : 0);
    body.position.y = w.y + (W.bounce ?? 0) * Math.abs(Math.cos(u)); body.rotation.x = (back ? -0.05 : 0.03 + run * 0.13) + (W.lean ?? 0); body.rotation.z = (a[1].y - a[0].y) * 0.35 - Math.cos(u) * (W.sway ?? 0);
    joints.forEach((j, i) => { if (umbrella && i) return; j.sh.rotation.x = a[i].z * (2.4 + run) * sw; j.el.rotation.x = -(0.3 + run * 0.9 + Math.max(0, -a[i].z) * 1.2 * sw); });
  };
  root.userData.kind = 'person'; root.pose = pose; root.face = f; root.head = head; root.arms = arms; root.elbows = elbows; root.legs = legs; root.body = body; root.hands = hands; root.hat = hatM;
  root.joints = joints; root.size = size; root.voice = voice ?? { pitch: 205 * size ** -1.4 * (0.84 + (seed * 0.618 % 1) * 0.32), size: 1.1 * size ** -0.55 }; root.busy = []; root.walks = mv && { R: mv.route, G, every, phase, legs, size };   // walks: for footprints() in clay-marks.js
  // Acting. Call these after tick(t); each is pure in t, so the film can be seeked. The feet stay planted through all of them.
  root.hold = (obj, i = 1) => { hands[i].add(obj); obj.position.set(-joints[i].side * 0.045, -0.02, -0.02); joints[i].holds = true; return obj; };   // put something in a hand: its origin sits in the closed fist
  root.handAt = (i = 1) => { root.updateWorldMatrix(true, true); return hands[i].getWorldPosition(new THREE.Vector3()).toArray(); };   // where that hand is now: a toss starts here
  root.gaps = () => gaps(root);                                                             // how far each hand is from what it holds: capture.mjs `hands` measures it all through the film
  const elbow = (i, b, k = 1) => { elbows[i].rotation.x = lerp(elbows[i].rotation.x, -b, k); };
  // reach(target, k, hand, how): the palm goes to a point, or lies on the surface of a thing. k 0 to 1 (a beats() channel). hand 0, 1, or 'both' for one each side of a thing.
  //   how, for a thing: from 'near' | 'top' | 'under' | [x, y, z], high 0 (its foot) to 1 (its top), by [x, y, z] a place on it in its own space, off: how far short the palm waits.
  //   how, for a point: palm [x, y, z], the way the palm faces there. shape: 'open' | 'cup' | 'fist' | 'point', when the fingers should not close on it by themselves.
  root.reach = (target, k = 1, hand = 1, how = {}) => {
    if (k <= 0) return root; const both = hand === 'both', thing = target.isObject3D && !target.head?.isObject3D ? target : null; let miss = 0;
    for (const i of both ? [0, 1] : [hand]) {
      if (thing) miss = Math.max(miss, grasp(root, i, contact(root, i, thing, { ...how, both }), k, { thing, off: how.off ?? 0, shape: how.shape }));
      else if (how.palm) { spot(target, PW); miss = Math.max(miss, grasp(root, i, { p: PW.clone(), n: new THREE.Vector3(...[].concat(how.palm.isVector3 ? how.palm.toArray() : how.palm)).negate().normalize() }, k, { shape: how.shape })); }
      else { spot(target, PW); body.updateWorldMatrix(true, false); PT.copy(body.worldToLocal(PW)); if (both) PT.x += joints[i].side * 0.1; miss = Math.max(miss, bend(joints[i], PT, k) * size); if (how.shape != null) handShape(joints[i], how.shape, k); }
    }
    if (k > 0.98 && miss > 0.02) root.userData.short = Math.max(root.userData.short ?? 0, miss);
    return root;
  };
  root.watch = (target, k = 1) => { gaze(head, f, target, k); root.userData.watching = Math.max(root.userData.watching ?? 0, k); return root; };                                              // look at a point or a thing: eyes first, then the head
  // take(t, thing, { at, until, to, hand, hold }): pick a thing up at second `at`, carry it, put it down at `to` by second `until`. Before and after, it stays where it lies.
  //   hold: where the hand carries it, from the body: [side, height, front]. Give it from beats() to raise a cup to the mouth ([0.13, 0.86, 0.3]) and back.
  //   by: [x, y, z] in the thing's own space, where it is held: a handle, the tail of a bow. palm: [side, up, front], which side of it the hand is on. Left out, the hand goes round the outside.
  root.take = (t, ob, { at = 1, until = Infinity, to = null, hand = 1, hold = [0.2, 0.56, 0.27], palm: from = null, by = null, shape = null, lead = 0.35 } = {}) => {
    const j = joints[hand], o = { move: lead, back: 0, over: 0 }, lies = ob.userData.lies ??= ob.position.clone(), end = to ? new THREE.Vector3(...to) : lies, W3 = (x, y, z) => body.localToWorld(new THREE.Vector3(x, y, z));
    const near = snap(t, at, o), up = snap(t, at + 0.17 + lead, o), down = until < Infinity ? snap(t, until, o) : 0, away = until < Infinity ? snap(t, until + 0.17 + lead, o) : 0;
    const par = ob.parent; par.updateWorldMatrix(true, false); body.updateWorldMatrix(true, false);
    ob.position.copy(lies); ob.updateWorldMatrix(true, false); const O0 = ob.getWorldPosition(new THREE.Vector3());
    const side = from ? W3(from[0] * j.side, from[1], from[2]).sub(W3(0, 0, 0)).toArray() : 'side', on = contact(root, hand, ob, { from: side, by }), grip = on.p.clone().sub(O0);
    const goal = on.p.clone().lerp(W3(hold[0] * j.side, hold[1], hold[2]), up).lerp(par.localToWorld(end.clone()).add(grip), down); goal.y += (up * (1 - up) + down * (1 - down)) * 0.2 * size;
    const has = t >= at && t < until; ob.position.copy(has ? par.worldToLocal(goal.clone().sub(grip)) : t >= until ? end : lies);
    if (near > 0 && away < 1) { const miss = grasp(root, hand, { p: goal, n: on.n }, near * (1 - away), { thing: ob, shape }); if (near * (1 - away) > 0.98 && miss > 0.02) root.userData.short = Math.max(root.userData.short ?? 0, miss); }
    if (has) ob.position.copy(par.worldToLocal(palmAt(root, hand).p.sub(grip)));
    return root;
  };
  // walkTo(t, path, from, to): stand at the start of the path, walk it between these two seconds, stand at its end. For someone who arrives and then acts. True while walking.
  const walks = new Map();
  //   back: true walks it backwards, for whoever leads when two people carry something.
  root.walkOn = (points, from = 0, to = from + 3) => {                                      // the measured walk, made once
    const key = JSON.stringify([points, from, to]); let w = walks.get(key);
    if (!w) { const R = route(points); walks.set(key, w = { R, G: pace(R.len / size, R.len / (to - from) / size, false), from, to, legs, size }); }
    return w;
  };
  root.walkTo = (t, points, from = 0, to = from + 3, { back = false, progress = (u) => u, yaw = null } = {}) => {
    const w = root.walkOn(points, from, to), s = progress(clamp01((t - from) / (to - from))) * w.R.len, on = t > from && t < to;
    if (on) stepOut(w.R, s, w.G, back, yaw); else { const h = w.R.at(s); root.position.copy(h.p); root.rotation.y = (yaw ?? h.yaw) + (back ? Math.PI : 0); feet = null; }
    settle(); return on;
  };
  // turnTo(t, target, at, seconds): turn on the spot, in small steps, to face a point, a thing or a heading in radians by second `at`. Call it after walkTo; one after another is fine.
  root.turnTo = (t, target, at = 1, seconds = 0.6) => {
    const y0 = root.rotation.y; faced ??= y0; if (t <= at - seconds) return false;
    let to = target; if (typeof target !== 'number') { spot(target, PW); to = Math.atan2(PW.x - root.position.x, PW.z - root.position.z); }
    const dy = Math.atan2(Math.sin(to - y0), Math.cos(to - y0)), k = clamp01((t - at + seconds) / seconds); root.rotation.y = y0 + dy * smooth(0, 1, k);
    if (k < 1 && !seated) {
      const n = Math.max(2, Math.ceil(Math.abs(dy) / 0.55)), first = dy > 0 ? 1 : 0;                                            // the foot on the side they turn to goes first
      feet = legs.map((l, i) => { let a = 0, up = 0; for (let j = 0; j < n; j++) if (j % 2 === (i === first ? 0 : 1)) { const u = clamp01(k * n - j), was = a; a = lerp(a, dy * (j + 1) / n, smooth(0, 1, u)); if (u > 0 && u < 1) up = Math.sin(u * Math.PI); else if (!u) a = was; }
        const q = a - dy * smooth(0, 1, k), x = l.hip.position.x; return { x: x * Math.cos(q), y: ANKLE + up * 0.05, z: -x * Math.sin(q), yaw: q }; });
    } else feet = null;
    settle(); return k < 1;
  };
  root.throwAt = (t, at, i = 1) => {                                                                                       // wind up, release at time `at`, follow through. True while it lasts
    const u = t - at; if (u < -0.6 || u > 0.7) return false;
    const wind = smooth(-0.6, -0.15, u), rel = smooth(-0.08, 0.04, u), back = smooth(0.2, 0.7, u);
    arms[i].rotation.x = wind * 1.1 - rel * 2.9 + back * 1.8; elbow(i, 0.22 + 1.25 * wind * (1 - rel)); body.rotation.x += -0.12 * wind + 0.42 * rel - 0.3 * back; settle(); return true;
  };
  root.duck = (k) => { body.position.y -= 0.15 * k; body.rotation.x += 0.24 * k; body.scale.y *= 1 - 0.15 * k; joints.forEach((a) => bend(a, PT.set(a.side * 0.16, 1.16, 0.06), k)); return settle(); };   // k 0 to 1: a deep crouch behind something, hands over head
  root.lift = (k, i) => { arms.forEach((a, j) => { if (i != null && i !== j) return; a.rotation.x = lerp(a.rotation.x, -2.5, k); a.rotation.z = lerp(a.rotation.z, (j ? 1 : -1) * 0.5, k); elbow(j, 0.55 * (1 - k) + 0.12, Math.min(1, k * 2.5)); }); return root; };   // k 0 to 1: arms forward (0.45) to overhead (1), to carry or place something. Splayed, so raised arms clear the head and hat
  root.flinch = (k) => { body.rotation.x -= 0.4 * k; body.scale.set(1 + k * 0.09, 1 - k * 0.16, 1 + k * 0.09); return settle(); };          // k 0 to 1: knocked back and squashed by a hit
  // strike(pose): put the body in a pose, after tick(t). Every channel is optional, and beats() in clay-acting.js gives you the pose for any second.
  //   duck, flinch: 0 to 1.  lift: 0 to 1 for both arms (forward at 0.45, overhead at 1), or [arm 0, arm 1].  swing: [arm 0, arm 1] forward, in radians.
  //   elbows: radians, for both or [arm 0, arm 1]: 0 straight, 2.4 folded.
  //   lean (forward), sway (sideways), twist: the body, in radians.  up: off the ground.  squash: 0.2 is a fifth shorter and wider, negative stretches.
  //   place: [arm 0, arm 1]: where the hands go on their own body: a name in PLACES or [out, up, front]. reach: 0 to 1, how far along.
  //   hands: 'open' | 'rest' | 'cup' | 'fist' | 'point', or [hand 0, hand 1].
  //   look, nod, tilt: the head, in radians.  eyes: 0 shut to 1 wide.  feel, mouth, brows, lids: the face, by name (see act() on face() in claykit.js).
  root.strike = (p = {}) => {
    if (p.duck) root.duck(p.duck);
    if (Array.isArray(p.lift)) p.lift.forEach((k, i) => k && root.lift(k, i)); else if (p.lift) root.lift(p.lift);
    if (p.swing) p.swing.forEach((k, i) => { arms[i].rotation.x -= k; });
    if (p.elbows != null) [0, 1].forEach((i) => elbow(i, [].concat(p.elbows)[i] ?? [].concat(p.elbows)[0]));
    if (p.place) joints.forEach((a, i) => { const q = p.place[i], at = typeof q === 'string' ? PLACES[q] : q; if (!at) { if (q) throw new Error(`clay-props: no place "${q}" for a hand. Places: ${Object.keys(PLACES).join(', ')}`); return; } bend(a, PT.set(at[0] * a.side, at[1], at[2]), p.reach ?? 1); });
    if (p.hands) [0, 1].forEach((i) => { const h = Array.isArray(p.hands) ? p.hands[i] : p.hands; if (h != null) handShape(joints[i], h); });
    if (p.flinch) root.flinch(p.flinch);
    body.rotation.x += p.lean ?? 0; body.rotation.z += p.sway ?? 0; body.rotation.y += p.twist ?? 0; body.position.y += p.up ?? 0;
    if (p.squash) { body.scale.x *= 1 + p.squash * 0.55; body.scale.y *= 1 - p.squash; body.scale.z *= 1 + p.squash * 0.55; }
    if (p.look != null) head.rotation.y = p.look;
    head.rotation.x += p.nod ?? 0; head.rotation.z += p.tilt ?? 0;
    if (p.eyes != null || p.mouth || p.feel || p.brows || p.lids) f.act({ open: p.eyes, mouth: p.mouth, feel: p.feel, brows: p.brows, lids: p.lids });
    return settle();
  };
  // habit(t, name, k): a small thing someone does with their hands or head, k 0 to 1. People with `habits` do theirs by themselves while they stand or sit; root.busy = [[from, to], ...] keeps them still.
  root.habit = (t, name, k = 1) => {
    if (k <= 0) return root; const h = HABITS[name]; if (!h) throw new Error(`clay-props: no habit "${name}". Habits: ${Object.keys(HABITS).join(', ')}`);
    const q = h.pose(t);
    if (q.hands) q.hands.forEach((p, i) => p && bend(joints[i], PT.set(...p), k));
    body.rotation.z += (q.sway ?? 0) * k; body.position.y += (q.up ?? 0) * k; body.rotation.x += (q.lean ?? 0) * k; head.rotation.x += (q.nod ?? 0) * k; head.rotation.z += (q.tilt ?? 0) * k; if (q.look != null) head.rotation.y = lerp(head.rotation.y, q.look, k);
    if (q.face && k > 0.5) f.act(q.face); return root;
  };
  const habitNow = (t) => {                                                                  // one at a time, spaced out, never two people on the same beat
    if (!habits?.length || root.busy.some(([a, b]) => t > a - 0.4 && t < b)) return;
    const every = 5.2, q = t / every + ph * 1.7, i = Math.floor(q), u = (q - i) * every, name = habits[((i * 7 + seed) % habits.length + habits.length) % habits.length], long = HABITS[name]?.seconds ?? 1.6, at = 1.2;
    const next = root.busy.map(([a]) => a - 0.4 - t).filter((d) => d > 0), off = Math.min(at + long - u, ...next); if (u < at || off <= 0) return;
    root.habit(t, name, Math.min(smooth(at, at + 0.4, u), smooth(0, 0.4, off)));
  };
  root.tick = (t) => {
    f.tick(t); if (faced != null) { root.rotation.y = faced; faced = null; }
    const p = root.pose, b = wave(t, 3.2, 0.012, ph), g = glance(t, ph);
    seated = p === 'sit' || p === 'sleep'; feet = null;
    body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); body.scale.set(1 - b * 0.5, 1 + b, 1 - b * 0.5); head.rotation.set(0, g, 0); f.look(g * 0.5);
    restLegs(legs); root.userData.grips = []; joints.forEach((a) => { restArm(a); restHand(a); if (a.holds) handShape(a, 'fist'); });
    if (umbrella) { bend(joints[1], PT.set(0.25, 0.5, 0.2), 1); handShape(joints[1], 'fist'); }                                // a hand on the handle
    if (p === 'walk') {
      if (mv) stepOut(mv.route, mv.far(t), G);
      else { const w = Math.sin((t / 0.9 + ph) * 6.283); feet = legs.map((l) => ({ x: l.hip.position.x, y: ANKLE + Math.max(0, Math.cos((t / 0.9 + ph) * 6.283) * l.s) * 0.07, z: -w * 0.13 * l.s })); arms.forEach((a, i) => { if (!(umbrella && i)) a.rotation.x = feet[i].z * 2.6; }); body.position.y = -0.02 - Math.abs(w) * 0.02; body.rotation.z = w * 0.03; }
    } else if (p === 'wave') { arms[1].rotation.set(0, 0, 1.95); elbows[1].rotation.set(0, 0, 0.75 + wave(t, 0.7, 0.42, ph)); head.rotation.z = -0.12; handShape(joints[1], 'open'); }   // the upper arm holds, the forearm waves
    else if (p === 'cheer') { const k = Math.abs(wave(t, 1.2, 1, ph)); arms.forEach((a, i) => { a.rotation.set(0, 0, (i ? 1 : -1) * (2.05 + k * 0.35)); elbows[i].rotation.set(0, 0, (i ? 1 : -1) * 0.5 * (1 - k)); }); body.position.y = k * 0.08; }
    else if (seated) {
      body.position.y = -0.32;
      legs.forEach((l) => { l.hip.rotation.x = -1.5; l.knee.rotation.x = 1.45 + wave(t, 2.4, 0.08, ph + l.s * 0.25); });
      if (!umbrella) joints.forEach((a) => bend(a, PT.set(a.side * 0.13, 0.43, 0.24), 1));   // hands on the lap
      if (p === 'sleep') { head.rotation.set(0.3, 0, 0.25); body.rotation.x = 0.1; f.act({ open: 0, mouth: 'o' }); } else f.act();
    }
    if (p !== 'sleep') f.act();
    if (p === 'stand' || p === 'sit') habitNow(t);
    settle(); root.userData.watching = 0; root.userData.headAt = [head.rotation.x, head.rotation.y, head.rotation.z];
  };
  root.scale.setScalar(size);
  return root;
}
function beast(c, { pose, size, seed, sleepy, path, every, phase }) {
  const root = new THREE.Group(), trunk = new THREE.Group(), inner = new THREE.Group(), O = { wobble: 0.01, grain: 6, boil: 0.45, seed };
  root.add(trunk); trunk.position.set(0, c.hip, c.rear); trunk.add(inner); inner.position.set(0, -c.hip, -c.rear);
  const standing = M(c.body, O), sitting = c.sit ? M(c.sit, O) : null; inner.add(standing); if (sitting) { sitting.visible = false; root.add(sitting); }   // two sculpts: one on four legs, one sat down
  const head = new THREE.Group(); head.position.set(...c.head); inner.add(head); head.add(M(c.headL, { ...O, wobble: 0.008 })); for (const { lumps, at, ...o } of c.loose ?? []) head.add(loose(at, M(lumps, { ...O, wobble: 0.008 }), o));
  const f = face({ size: c.face, gap: 0.32, cheeks: c.cheeks, sleepy, head: c.ball, mouthAt: c.mouth, skin: c.body[0].color, brow: c.brow }); f.position.set(...c.faceAt); head.add(f);
  const legs = c.legs.map(([x, z]) => { const g = new THREE.Group(); g.position.set(x, c.hip, z); g.add(M(c.leg, O)); inner.add(g); return g; });
  const tail = new THREE.Group(); tail.position.set(...c.tailAt); tail.add(M(c.tail, O)); inner.add(tail);
  const mv = mover(root, path, every, phase), ph = seed * 0.29 + phase, A = c.sitA ?? 0.5, frontY = c.hip * 0.6 + (c.legs[0][1] - c.rear) * Math.sin(A);
  const XA = new THREE.Vector3(1, 0, 0), TO = new THREE.Vector3(), TQ = new THREE.Quaternion(); root.wag = 0;                              // wag: 0 to 1, how pleased the tail is, sitting or standing
  tail.rotation.order = 'YXZ'; root.size = size; root.voice = { like: c.kind, pitch: VOICES[c.kind].pitch * size ** -0.8 };
  root.userData.kind = c.kind; root.pose = pose; root.face = f; root.head = head; root.tail = tail;
  root.watch = (target, k = 1) => { gaze(head, f, target, k, { yaw: 1.3 }); root.userData.watching = Math.max(root.userData.watching ?? 0, k); return root; };                                  // after tick(t): look at a point or a thing
  const G = mv && strideOf(mv.route.len / size, mv.route.len / every / size, true, { base: c.legLen * 1.3, grow: 0.3, min: c.legLen * 1.8, max: c.legLen * 4.2, reach: c.legLen * 1.45 });
  root.walks = mv && { R: mv.route, G, every, phase, paws: c.legs, size };
  root.tick = (t) => {
    f.tick(t);
    const p = root.pose, b = wave(t, p === 'sleep' ? 3.6 : 2.2, 0.02, ph);
    trunk.position.y = c.hip; trunk.rotation.set(0, 0, 0); inner.scale.set(1 + b, 1 + b * 0.6, 1);
    head.rotation.set(0, wave(t, 6, 0.3, ph), wave(t, 4, 0.06, ph)); tail.rotation.set(0, 0, 0);
    legs.forEach((l) => { l.visible = true; l.rotation.set(0, 0, 0); l.scale.set(1, 1, 1); }); tail.position.set(...c.tailAt); standing.visible = !sitting || p !== 'sit'; if (sitting) { sitting.visible = !standing.visible; sitting.scale.set(1 + b * 0.8, 1 + b * 0.4, 1 + b * 0.8); }
    if (p !== 'sleep') f.act();
    if (p === 'walk') {
      const far = mv ? mv(t) / size : 0, w = Math.sin(mv ? far / G.S * 6.283 : (t / 0.6 + ph) * 6.283);
      trunk.position.y = c.hip + Math.abs(w) * 0.012;
      if (!mv) legs.forEach((l, i) => { l.rotation.x = w * 0.5 * (i === 0 || i === 3 ? 1 : -1); });
      else legs.forEach((l, i) => {                                                          // opposite corners step together; a paw that is down stays put while the body passes over it
        const o = foot(far, i === 0 || i === 3 ? 0 : 0.5, G, mv.route.len / size, true), z = (o.w > 0 ? lerp(o.from, o.to, smooth(0, 1, o.w)) : o.from) - far, y = trunk.position.y - Math.sin(o.w * Math.PI) * c.legLen * 0.3;
        l.rotation.x = Math.atan2(-z, y); l.scale.y = Math.hypot(z, y) / c.hip;
      });
      head.rotation.y = 0; tail.rotation.set(c.tailUp, 0, wave(t, 0.8, 0.3, ph));
    } else if (p === 'sit') {
      trunk.position.y = c.hip * 0.6; trunk.rotation.x = -A; head.rotation.x = A * 0.8;
      legs.forEach((l, i) => { if (i < 2) { l.rotation.x = A; l.scale.y = frontY / c.legLen; } else { l.rotation.x = -1.45; } });
      if (sitting) { legs.forEach((l) => { l.visible = false; }); tail.position.set(0, c.tailSit[0] - trunk.position.y, c.tailSit[1] - c.rear).applyAxisAngle(XA, A).add(TO.set(0, c.hip, c.rear)); }
      tail.rotation.set(c.tailSit?.[2] ?? -1.2, (sitting ? 0.9 : 1.3) - (root.wag ? 0.7 : 0) + wave(t, 0.42, 0.5, ph) * root.wag, 0); if (sitting) tail.quaternion.premultiply(TQ.setFromAxisAngle(XA, A));   // along the ground, whatever the back does
    } else if (p === 'sleep') {
      trunk.position.y = c.hip - c.legLen * 0.85; legs.forEach((l, i) => { if (c.lie && i < 2) l.rotation.x = -1.45; else l.visible = false; });
      head.rotation.set(0.35, 0.2, 0.15); tail.rotation.set(-1.3, 1.7, 0); f.act({ open: 0, mouth: 'flat' });
    } else tail.rotation.set(0, 0, wave(t, p === 'wag' || root.wag ? 0.35 : 3, p === 'wag' ? 0.6 : 0.2 + 0.4 * root.wag, ph));
    root.userData.watching = 0; root.userData.headAt = [head.rotation.x, head.rotation.y, head.rotation.z];
  };
  root.scale.setScalar(size);
  return root;
}
// cat: pose sit | stand | walk | sleep. About 0.7 long. stripes: a colour, or null.
export function cat({ fur = P.accent, belly = P.cream, stripes = tone(fur, -0.32), pose = 'sit', size = 1, seed = 2, sleepy = false, path, every = 10, phase = 0 } = {}) {
  const pink = P.blush, stripe = (z) => { const k = Math.sqrt(1 - (z / 0.31) ** 2); return { roll: [[-1.2, -0.6, 0, 0.6, 1.2].map((a) => [Math.sin(a) * 0.195 * k, 0.29 + Math.cos(a) * 0.165 * k, z]), 0.026], color: stripes }; };
  return beast({
    kind: 'cat', hip: 0.17, rear: -0.18, legLen: 0.17, head: [0, 0.45, 0.3], face: 0.2, faceAt: [0, 0.025, 0.135], cheeks: null, ball: [0.17, 0.15, 0.15, 0, -0.025, -0.135], mouth: { y: -0.36, size: 0.72, on: [0.1, 0.052, 0.05, 0, -0.08, -0.015] }, brow: tone(stripes ?? fur, -0.4), tailAt: [0, 0.3, -0.29], tailUp: -0.3,
    body: [{ ball: [0.19, 0.16, 0.31], at: [0, 0.29, 0], color: fur }, { ball: [0.13, 0.11, 0.09], at: [0, 0.27, 0.21], color: belly }, { ball: [0.14, 0.07, 0.22], at: [0, 0.17, 0.02], color: belly }, ...(stripes ? [-0.12, 0, 0.12].map(stripe) : [])],
    headL: [{ ball: [0.17, 0.15, 0.15], color: fur }, ...sides((s) => [{ cone: [0.075, 0.14], at: [s * 0.1, 0.08, -0.01], rot: [0, 0, -s * 0.35], color: fur }, { cone: [0.045, 0.1], at: [s * 0.1, 0.09, 0.02], rot: [0, 0, -s * 0.35], color: pink },
      { ball: [0.055, 0.045, 0.045], at: [s * 0.04, -0.055, 0.12], color: belly }]), { ball: [0.03, 0.022, 0.02], at: [0, -0.012, 0.152], color: pink }, ...(stripes ? [{ roll: [[[0, 0.1, 0.11], [0, 0.15, 0]], 0.022], color: stripes }] : [])],
    sit: [{ ball: [0.17, 0.15, 0.175], at: [0, 0.145, -0.1], color: fur }, { ball: [0.135, 0.22, 0.13], at: [0, 0.3, 0.015], rot: [0.2, 0, 0], color: fur }, { ball: [0.085, 0.13, 0.055], at: [0, 0.32, 0.11], rot: [0.1, 0, 0], color: belly },
      ...sides((s) => [{ turn: [[0, 0], [0.042, 0.01], [0.043, 0.1], [0.052, 0.19], [0.04, 0.26], [0, 0.29]], soft: true, at: [s * 0.062, 0.015, 0.12], rot: [-0.08, 0, 0], color: fur }, { ball: [0.052, 0.036, 0.066], at: [s * 0.062, 0.036, 0.145], color: belly },
        { ball: [0.07, 0.105, 0.125], at: [s * 0.135, 0.105, -0.06], rot: [0.35, 0, 0], color: fur }, { ball: [0.044, 0.032, 0.07], at: [s * 0.15, 0.032, 0.05], rot: [0, s * 0.3, 0], color: belly }]),
      ...(stripes ? [-0.02, 0.07, 0.145].map((d) => { const k = Math.sqrt(1 - (d / 0.22) ** 2); return { roll: [[-1.2, -0.6, 0, 0.6, 1.2].map((a) => [Math.sin(a) * 0.138 * k, 0.3 + d, 0.015 + d * 0.2 - Math.cos(a) * 0.133 * k]), 0.024], color: stripes }; }) : [])], tailSit: [0.09, -0.24, -1.05],
    legs: [[-0.09, 0.2], [0.09, 0.2], [-0.09, -0.18], [0.09, -0.18]],
    leg: [{ drum: [0.055, 0.05, 0.17], at: [0, -0.17, 0], color: fur }, { ball: [0.06, 0.04, 0.07], at: [0, -0.155, 0.02], color: belly }],
    tail: [{ roll: [[[0, 0, 0], [0, 0.04, -0.1], [0, 0.15, -0.17], [0, 0.3, -0.16], [0.02, 0.38, -0.1]], 0.042], color: fur }, { ball: 0.045, at: [0.02, 0.38, -0.1], color: stripes ?? fur }],
  }, { pose, size, seed, sleepy, path, every, phase });
}
// dog: pose stand | sit | walk | wag | sleep. About 0.8 long. patch: colour of a patch on its back.
export function dog({ fur = tone(P.wood, 0.3), ears = tone(P.wood, -0.15), patch = tone(P.wood, -0.1), belly = P.cream, pose = 'stand', size = 1, seed = 3, path, every = 10, phase = 0 } = {}) {
  return beast({
    kind: 'dog', hip: 0.21, rear: -0.2, legLen: 0.21, head: [0, 0.52, 0.34], face: 0.22, faceAt: [0, 0.05, 0.135], cheeks: null, ball: [0.17, 0.16, 0.16, 0, -0.05, -0.135], mouth: { y: -0.52, size: 0.8, on: [0.1, 0.08, 0.11, 0, -0.1, -0.005] }, brow: tone(ears, -0.35), tailAt: [0, 0.42, -0.31], tailUp: 0.2, lie: true,
    body: [{ ball: [0.2, 0.18, 0.33], at: [0, 0.34, 0], color: fur }, { ball: [0.13, 0.11, 0.1], at: [0, 0.32, 0.23], color: belly }, ...(patch ? [{ ball: [0.13, 0.1, 0.15], at: [0.08, 0.43, -0.06], rot: [0, 0, -0.4], color: patch }] : [])],
    headL: [{ ball: [0.17, 0.16, 0.16], color: fur }, { ball: [0.1, 0.08, 0.11], at: [0, -0.05, 0.13], color: belly }, { ball: [0.045, 0.035, 0.03], at: [0, -0.005, 0.235], color: P.ink },
      { ball: [0.04, 0.02, 0.05], at: [0, -0.115, 0.17], rot: [0.4, 0, 0], color: P.blush }],
    loose: sides((s) => [{ lumps: [{ ball: [0.06, 0.14, 0.085], at: [s * 0.16, -0.04, -0.01], rot: [0, 0, s * 0.35], color: ears }], at: [s * 0.13, 0.08, -0.01], dir: [s * 0.3, -1, 0], len: 0.2, beat: 2.4, hang: 0.35, max: 0.8, in: [-s, 0, 0] }]),
    sit: [{ ball: [0.185, 0.17, 0.19], at: [0, 0.165, -0.12], color: fur }, { ball: [0.16, 0.25, 0.155], at: [0, 0.345, 0.015], rot: [0.22, 0, 0], color: fur }, { ball: [0.105, 0.14, 0.07], at: [0, 0.37, 0.125], rot: [0.1, 0, 0], color: belly },
      ...sides((s) => [{ turn: [[0, 0], [0.05, 0.01], [0.052, 0.1], [0.064, 0.22], [0.05, 0.31], [0, 0.34]], soft: true, at: [s * 0.083, 0.02, 0.145], rot: [-0.1, 0, 0], color: fur }, { ball: [0.066, 0.045, 0.088], at: [s * 0.083, 0.045, 0.178], color: belly },
        { ball: [0.082, 0.125, 0.145], at: [s * 0.155, 0.125, -0.07], rot: [0.35, 0, 0], color: fur }, { ball: [0.056, 0.04, 0.095], at: [s * 0.18, 0.04, 0.06], rot: [0, s * 0.3, 0], color: belly }]), ...(patch ? [{ ball: [0.12, 0.14, 0.09], at: [0.07, 0.33, -0.1], rot: [0.3, -0.4, 0], color: patch }] : [])], tailSit: [0.1, -0.29, -1.2],
    legs: [[-0.1, 0.2], [0.1, 0.2], [-0.1, -0.2], [0.1, -0.2]],
    leg: [{ drum: [0.062, 0.056, 0.21], at: [0, -0.21, 0], color: fur }, { ball: [0.068, 0.045, 0.085], at: [0, -0.19, 0.025], color: belly }],
    tail: [{ roll: [[[0, 0, 0], [0, 0.08, -0.07], [0, 0.18, -0.09]], 0.045], color: fur }],
  }, { pose, size, seed, sleepy: false, path, every, phase });
}
// bird: pose perch | fly. fly + path: [[x, y, z], ...] loops every `every` seconds.
export function bird({ color = P.sky, belly = P.cream, beak = P.accent, pose = 'perch', size = 1, seed = 4, path, every = 8, phase = 0 } = {}) {
  const root = new THREE.Group(), body = new THREE.Group(), O = { wobble: 0.006, grain: 10, boil: 0.45, seed }; root.add(body);
  body.add(M([{ ball: [0.12, 0.11, 0.15], at: [0, 0.16, 0], color }, { ball: [0.085, 0.075, 0.08], at: [0, 0.13, 0.07], color: belly }, { ball: 0.095, at: [0, 0.28, 0.09], color },
    { cone: [0.035, 0.09], at: [0, 0.27, 0.17], rot: [Math.PI / 2, 0, 0], color: beak }, { cut: [[[0, 0], [-0.08, -0.14], [0.08, -0.14]], 0.03], at: [0, 0.19, -0.13], rot: [-1.1, 0, 0], color: tone(color, -0.2) },
    ...sides((s) => [{ roll: [[[s * 0.04, 0.07, 0], [s * 0.04, 0, 0.02]], 0.016], color: beak }])], O));
  const f = face({ size: 0.13, gap: 0.42, cheeks: null, head: [0.095, 0.095, 0.095, 0, -0.02, -0.075], mouthAt: false, skin: color, brow: tone(color, -0.5) }); f.position.set(0, 0.3, 0.165); body.add(f);
  const wings = sides((s) => { const g = new THREE.Group(); g.position.set(s * 0.09, 0.2, -0.01); g.add(M([{ ball: [0.12, 0.03, 0.085], at: [s * 0.09, 0, -0.01], color: tone(color, -0.12) }], O)); body.add(g); return [{ g, s }]; });
  const mv = mover(root, path, every, phase), ph = seed * 0.41 + phase;
  root.pose = pose; root.face = f;
  root.tick = (t) => {
    f.tick(t); body.rotation.set(0, 0, 0); body.position.set(0, 0, 0);
    if (root.pose === 'fly') { if (mv) mv(t); const k = wave(t, 0.34, 1, ph); wings.forEach(({ g, s }) => { g.rotation.z = s * k * 0.9; }); body.position.y = -k * 0.03; body.rotation.x = 0.15; }
    else {
      const u = ((t / 3 + ph) % 1 + 1) % 1, peck = u > 0.55 && u < 0.7, hopping = u > 0.85;
      wings.forEach(({ g, s }) => { g.rotation.z = -s * 1.15 + (hopping ? s * 0.4 : 0); });
      body.rotation.x = peck ? 0.6 : 0; body.position.y = hopping ? Math.sin((u - 0.85) / 0.15 * Math.PI) * 0.08 : 0;
    }
  };
  root.scale.setScalar(size);
  return named(root, 'bird');
}
// fish: centred, swims toward +z with its tail wagging. path: [[x, y, z], ...] to swim around.
export function fish({ color = P.accent, belly = P.cream, fin = P.roof, size = 1, seed = 5, path, every = 8, phase = 0 } = {}) {
  const root = new THREE.Group(), O = { wobble: 0.006, grain: 10, boil: 0.45, seed }, body = new THREE.Group(); root.add(body);
  body.add(M([{ ball: [0.085, 0.15, 0.28], color }, { ball: [0.06, 0.08, 0.2], at: [0, -0.07, 0.03], color: belly }, ...[0.06, -0.08].map((z) => ({ ring: [0.145, 0.015], at: [0, 0, z], scale: [0.6, 1.02, 1], color: fin })),
    { cut: [[[0.12, 0], [-0.04, 0.12], [-0.14, 0]], 0.03], at: [0, 0.13, 0], rot: [0, Math.PI / 2, 0], color: fin }, { ring: [0.018, 0.01], at: [0, -0.02, 0.278], color: tone(fin, -0.2) },
    ...sides((s) => [{ ball: 0.04, at: [s * 0.062, 0.04, 0.15], color: P.cream }, { ball: 0.024, at: [s * 0.09, 0.045, 0.16], color: P.ink }, { ball: [0.015, 0.045, 0.07], at: [s * 0.08, -0.05, 0.06], rot: [0, s * 0.5, s * 0.4], color: fin }])], { ...O, mat: { coat: 0.3 } }));
  const tail = new THREE.Group(); tail.position.z = -0.24; body.add(tail);
  tail.add(M([{ cut: [[[0.03, 0], [-0.22, 0.18], [-0.15, 0], [-0.22, -0.18]], 0.05], rot: [0, Math.PI / 2, 0], color: fin }], O));
  const mv = mover(root, path, every, phase), ph = seed * 0.3 + phase;
  root.tick = (t) => { if (mv) mv(t); tail.rotation.y = wave(t, 0.5, 0.5, ph); body.rotation.y = wave(t, 0.5, -0.08, ph); };
  root.scale.setScalar(size);
  return named(root, 'fish');
}
function vehicle(lumps, wheels, R, w, o) {
  const root = new THREE.Group(), body = new THREE.Group(), O = { wobble: 0.012, grain: 3, boil: 0.25, seed: o.seed ?? 1 }; root.add(body);
  body.add(M(lumps, O));
  const ws = wheels.map(([x, z]) => {
    const g = new THREE.Group(), s = Math.sign(x); g.position.set(x, R, z); root.add(g);
    g.add(M([{ drum: [R, R, w], at: [s * w / 2, 0, 0], rot: [0, 0, s * Math.PI / 2], color: P.ink }, { drum: [R * 0.5, R * 0.5, 0.03], at: [s * w / 2, 0, 0], rot: [0, 0, -s * Math.PI / 2], color: P.cream }, { ball: R * 0.15, at: [s * (w / 2 + 0.02), R * 0.28, 0], color: P.cream }], O));
    return g;
  });
  const mv = mover(root, o.path, o.every ?? 8, o.phase ?? 0), ph = (o.seed ?? 1) * 0.3;
  root.tick = (t) => { const d = mv ? mv(t) : 0; ws.forEach((g) => { g.rotation.x = d / R; }); body.position.y = mv ? Math.abs(wave(t, 0.5, 0.025, ph)) : wave(t, 0.25, 0.006, ph); body.rotation.z = mv ? wave(t, 1.1, 0.02, ph) : 0; };
  root.scale.setScalar(o.size ?? 1);
  return root;
}
// car: a little round car facing +z, 1.6 long. path: [[x, z], ...] to drive a loop every `every` seconds.
export function car({ color = P.roof, trim = P.cream, glass = tone(P.sky, -0.1), size = 1, seed = 1, path, every = 8, phase = 0 } = {}) {
  return named(vehicle([{ box: [0.84, 0.4, 1.56], at: [0, 0.14, 0], color, round: 0.16 }, { box: [0.74, 0.4, 0.86], at: [0, 0.46, -0.12], color, round: 0.15 },
    { box: [0.78, 0.22, 0.66], at: [0, 0.57, -0.12], color: glass }, { box: [0.6, 0.24, 0.07], at: [0, 0.55, 0.3], rot: [-0.35, 0, 0], color: glass },
    ...sides((s) => [{ ball: 0.075, at: [s * 0.27, 0.38, 0.77], color: tone(trim, 0.4), glow: P.glow }, { ball: [0.06, 0.05, 0.03], at: [s * 0.3, 0.4, -0.78], color: P.roof, glow: P.roof }]),
    ...[0.79, -0.79].map((z) => ({ roll: [[[-0.4, 0.2, z], [0.4, 0.2, z]], 0.06], color: trim }))], [[-0.4, 0.5], [0.4, 0.5], [-0.4, -0.5], [0.4, -0.5]], 0.2, 0.17, { size, seed, path, every, phase }), 'car');
}
// van: kind van | bus. A van is 2.1 long, a bus 3.2. Windows glow at night.
export function van({ kind = 'van', color = P.sky, trim = P.cream, stripe = P.accent, size = 1, seed = 1, path, every = 10, phase = 0 } = {}) {
  const L = kind === 'bus' ? 3.2 : 2.1, H = kind === 'bus' ? 1.1 : 0.95, glass = tone(P.sky, -0.4), n = kind === 'bus' ? 5 : 2, l = [
    { box: [1.0, H, L], at: [0, 0.16, 0], color, round: 0.2 }, { box: [1.04, 0.12, L + 0.02], at: [0, 0.42, 0], color: stripe },
    { box: [0.84, 0.36, 0.08], at: [0, 0.68, L / 2 - 0.02], color: glass, glow: P.glow }, ...[L / 2 + 0.02, -L / 2 - 0.02].map((z) => ({ roll: [[[-0.46, 0.22, z], [0.46, 0.22, z]], 0.065], color: trim })),
    ...sides((s) => [{ ball: 0.08, at: [s * 0.33, 0.4, L / 2 + 0.01], color: tone(trim, 0.4), glow: P.glow }, ...Array.from({ length: n }, (_, i) => ({ box: [0.08, 0.32, (L - 0.9) / n - 0.1], at: [s * 0.5, 0.68, -L / 2 + 0.35 + (i + 0.5) * (L - 0.9) / n], color: glass, glow: P.glow }))]),
    ...(kind === 'bus' ? [{ box: [1.06, 0.1, L + 0.04], at: [0, H + 0.1, 0], color: trim }] : [])];
  const z = L / 2 - 0.42;
  return named(vehicle(l, [[-0.46, z], [0.46, z], [-0.46, -z], [0.46, -z]], 0.22, 0.18, { size, seed, path, every, phase }), kind);
}
// bike: a fat-tyred bicycle facing +z, leaning when parked. path: rides a loop and spins its wheels.
export function bike({ color = P.roof, tyre = P.ink, seat = P.wood, basket = null, size = 1, seed = 1, path, every = 9, phase = 0 } = {}) {
  const root = new THREE.Group(), body = new THREE.Group(), O = { wobble: 0.006, grain: 6, boil: 0.25, seed }, R = 0.25; root.add(body);
  body.add(M([{ roll: [[[0, R, -0.36], [0, 0.56, -0.08], [0, R + 0.02, 0.02], [0, R, -0.36]], 0.035], color }, { roll: [[[0, 0.56, -0.08], [0, 0.6, 0.24], [0, R, 0.36]], 0.035], color }, { roll: [[[0, R + 0.02, 0.02], [0, 0.6, 0.22]], 0.035], color },
    { ball: [0.07, 0.04, 0.12], at: [0, 0.62, -0.1], color: seat }, { roll: [[[-0.17, 0.7, 0.2], [0, 0.66, 0.24], [0.17, 0.7, 0.2]], 0.03], color }, ...sides((s) => [{ ball: [0.04, 0.035, 0.06], at: [s * 0.18, 0.7, 0.19], color: seat }]),
    { drum: [0.05, 0.05, 0.06], at: [0.03, R + 0.02, 0.02], rot: [0, 0, Math.PI / 2], color: P.ink },
    ...(basket ? [{ drum: [0.11, 0.14, 0.16], at: [0, 0.6, 0.38], color: basket }] : [])], O));
  const ws = [-0.36, 0.36].map((z) => { const g = new THREE.Group(); g.position.set(0, R, z); g.add(M([{ ring: [R - 0.045, 0.05], rot: [0, Math.PI / 2, 0], color: tyre }, { ring: [R * 0.55, 0.018], rot: [0, Math.PI / 2, 0], color: tone(color, 0.3) }, { roll: [[[0, -R * 0.7, 0], [0, R * 0.7, 0]], 0.018], color: tone(color, 0.3) }, { ball: 0.035, color }], O)); root.add(g); return g; });
  const mv = mover(root, path, every, phase);
  root.tick = (t) => { const d = mv ? mv(t) : 0; ws.forEach((g) => { g.rotation.x = d / R; }); root.rotation.z = mv ? wave(t, 1.3, 0.04) : 0.12; };
  root.scale.setScalar(size);
  return named(root, 'bike');
}
// boat: kind row | sail. Root at the waterline; it rocks. path: [[x, z], ...] to sail a loop.
export function boat({ kind = 'row', color = P.roof, trim = P.cream, sail = P.cream, size = 1, seed = 1, path, every = 14, phase = 0 } = {}) {
  const root = new THREE.Group(), O = { wobble: 0.015, grain: 3, boil: 0.3, seed }, hull = new THREE.Group(); root.add(hull);
  hull.add(M([{ dome: [1, 1], rot: [Math.PI, 0, 0], scale: [0.5, 0.36, 1.05], at: [0, 0.12, 0], color }, { ring: [1, 0.06], rot: [Math.PI / 2, 0, 0], scale: [0.5, 1.05, 1], at: [0, 0.12, 0], color: trim },
    { box: [0.9, 0.06, 0.2], at: [0, 0.02, 0.15], color: P.wood }, ...(kind === 'sail'
      ? [{ drum: [0.04, 0.035, 1.5], at: [0, 0, 0.25], color: P.wood }, { cut: [[[0, 0.25], [0, 1.45], [0.75, 0.3]], 0.04], at: [0, 0, 0.21], rot: [0, Math.PI / 2, 0], color: sail }, { cut: [[[0, 0], [0.18, 0.08], [0, 0.16]], 0.03], at: [0, 1.4, 0.25], rot: [0, Math.PI / 2, 0], color: P.accent }]
      : sides((s) => [{ roll: [[[s * 0.2, 0.2, 0.05], [s * 0.55, 0.05, -0.15], [s * 0.85, -0.12, -0.3]], 0.03], color: P.wood }, { ball: [0.04, 0.09, 0.03], at: [s * 0.86, -0.15, -0.32], rot: [0, 0, s * 0.6], color: P.wood }]))], O));
  const mv = mover(root, path, every, phase), ph = seed * 0.33 + phase;
  root.tick = (t) => { if (mv) mv(t); root.position.y = (mv ? root.position.y : 0) + wave(t, 2.6, 0.03, ph); hull.rotation.set(wave(t, 4.1, 0.04, ph), 0, wave(t, 3, 0.07, ph)); };
  root.scale.setScalar(size);
  return named(root, 'boat');
}
// lanterns: paper lanterns on a sagging string from `from` to `to`, swinging. poles: true puts a pole under each end.
export function lanterns({ from = [-2, 2.2, 0], to = [2, 2.2, 0], sag = 0.35, n = 6, colors = [P.glow, P.roof], cord = P.ink, poles = true, seed = 1 } = {}) {
  const r = rng(seed), g = new THREE.Group(), at = (u) => [lerp(from[0], to[0], u), lerp(from[1], to[1], u) - Math.sin(u * Math.PI) * sag, lerp(from[2], to[2], u)];
  g.add(M([{ roll: [Array.from({ length: 9 }, (_, i) => at(i / 8)), 0.03], color: cord }, ...(poles ? [from, to].map((p) => ({ drum: [0.08, 0.065, p[1] + 0.1], at: [p[0], 0, p[2]], color: P.wood })) : [])], { wobble: 0.01, boil: 0 }));
  const sets = colors.map((c, k) => {
    const items = Array.from({ length: n }, (_, i) => i).filter((i) => i % colors.length === k).map((i) => ({ at: at((i + 0.5) / n), ph: r(), scale: 0.85 + r() * 0.3 }));
    const s = scatter([{ ball: [0.2, 0.22, 0.2], at: [0, -0.36, 0], color: tone(c, 0.3), glow: c }, ...[-0.3, -0.42].map((y) => ({ ring: [0.19, 0.016], at: [0, y, 0], rot: [Math.PI / 2, 0, 0], color: tone(c, -0.35), detail: 0.6 })),
      { drum: [0.1, 0.1, 0.07], at: [0, -0.18, 0], color: tone(P.roof, -0.3), detail: 0.6 }, { drum: [0.1, 0.1, 0.07], at: [0, -0.6, 0], color: tone(P.roof, -0.3), detail: 0.6 }, { roll: [[[0, 0, 0], [0, -0.17, 0]], 0.022], color: cord }], items, { wobble: 0.012, grain: 4, boil: 0.3 });
    g.add(s); return s;
  });
  g.tick = (t) => sets.forEach((s) => s.place((it) => ({ rot: [wave(t, 3.7, 0.07, it.ph), 0, wave(t, 3.1, 0.12, it.ph)] })));
  return named(g, 'lanterns');
}
// rain: n drops falling over x × z from `top` to the ground (low may be a function (x, z) for roofs). avoid(x, z) keeps a spot dry.
// streak stretches each drop (1 a round bead, 3 a long streak: what reads as rain on film). splash: a little crown where it lands.
export function rain({ x = [-5, 5], z = [-5, 5], n = 200, top = 6, low = 0, every = 1.3, color = tone(P.sky, 0.2), size = 1, streak = 3, splash = true, near = 2.5, avoid, seed = 1 } = {}) {
  const r = rng(seed), items = [], R = (streak > 1 ? 0.04 : 0.06) * size, H = 0.19 * size * streak, bead = Array.from({ length: 13 }, (_, i) => { const a = i / 12 * Math.PI;
    return [R * (streak > 1 ? Math.sin(a) ** 0.5 * (1 - 0.4 * a / Math.PI) : Math.sin(a) * Math.cos(a / 2)), -Math.cos(a) * H]; });   // a streak is a soft rod, fatter at the bottom
  for (let k = 0; items.length < n && k < n * 20; k++) { const px = lerp(x[0], x[1], r()), pz = lerp(z[0], z[1], r()); if (avoid?.(px, pz)) continue; items.push({ at: [px, 0, pz], low: typeof low === 'function' ? low(px, pz) : low, ph: r(), k: 0.85 + r() * 0.3, scale: 0.8 + r() * 0.5 }); }
  const g = new THREE.Group(), drops = scatter([{ turn: bead, color, detail: 0.45 }], items, { wobble: 0.004, boil: 0, mat: { rough: 0.25, coat: 0.8 } });
  g.add(drops); drops.traverse((o) => { o.castShadow = false; });                 // streak shadows read as scratches on the set
  const crown = splash && scatter([{ ring: [0.09, 0.022], rot: [Math.PI / 2, 0, 0], color, detail: 0.5 },
    ...Array.from({ length: 5 }, (_, i) => ({ ball: [0.026, 0.04, 0.026], at: [Math.cos(i * 1.26) * 0.1, 0.05, Math.sin(i * 1.26) * 0.1], color, detail: 0.4 }))], items, { wobble: 0.004, boil: 0, mat: { rough: 0.25, coat: 0.8 } });
  if (crown) { g.add(crown); crown.traverse((o) => { o.castShadow = false; }); }
  g.late = (t, stage) => {                                                          // late: after the camera is set, so no drop sits on the lens
    const c = stage.camera.position, far = (px, py, pz) => Math.hypot(px - c.x, py - c.y, pz - c.z) >= near;
    drops.place((it) => { const u = (t / (every * it.k) + it.ph) % 1, px = it.at[0] - u * 0.3, py = lerp(top, it.low, u) + H;
      return { at: [px, py, it.at[2]], rot: [0, 0, -0.05], scale: far(px, py, it.at[2]) ? it.scale : 1e-4 }; });
    if (crown) crown.place((it) => { const s = (t / (every * it.k) + it.ph) % 1 * every * it.k, px = it.at[0] - 0.3, v = s < 0.3 ? s / 0.3 : 1;   // the 0.3 s after it lands
      return { at: [px, it.low + 0.01, it.at[2]], scale: s < 0.3 && far(px, it.low, it.at[2]) ? [it.scale * (0.6 + v * 0.7), it.scale * (1 - v * 0.8), it.scale * (0.6 + v * 0.7)] : 1e-4 }; });
  };
  return named(g, 'rain');
}
// ripples: rings spreading over a puddle or pond while it rains (one draw). Place at the water's surface; w × d is the area.
export function ripples({ w = 1, d = 0.6, n = 6, every = 1.1, color = tone(P.sky, 0.35), size = 1, seed = 1 } = {}) {
  const r = rng(seed), items = Array.from({ length: n }, () => ({ at: [(r() - 0.5) * w * 0.8, 0, (r() - 0.5) * d * 0.8], ph: r(), k: 0.8 + r() * 0.4 }));
  const g = scatter([{ ring: [0.12 * size, 0.014 * size], rot: [Math.PI / 2, 0, 0], color, detail: 0.6 }], items, { wobble: 0.003, boil: 0, mat: { rough: 0.15, coat: 1 } });
  g.traverse((o) => { o.castShadow = false; });
  g.tick = (t) => g.place((it) => { const u = (t / (every * it.k) + it.ph) % 1, s = 0.3 + u * 1.7;
    return { at: [it.at[0], 0.005, it.at[2]], scale: [s, Math.max(1e-3, 1 - u), s] }; });
  return named(g, 'ripples');
}
// drips: beads of water running down a pane in stops and starts (one draw). The pane is w wide and h tall in x × y,
// facing +z, with its bottom centre at the origin: put it on the glass and turn it with the window.
export function drips({ w = 1, h = 1, n = 6, every = 4, color = '#f4f8ff', size = 1, seed = 1 } = {}) {
  const r = rng(seed), items = Array.from({ length: n }, () => ({ x: (r() - 0.5) * w * 0.85, ph: r(), k: 0.7 + r() * 0.6, s: (0.7 + r() * 0.6) * size }));
  const g = scatter([{ turn: Array.from({ length: 11 }, (_, i) => { const a = i / 10 * Math.PI; return [0.042 * Math.sin(a) * Math.cos(a / 2) ** 1.5, -Math.cos(a) * 0.08]; }), scale: [1, 1, 0.45], color, detail: 0.5 }], items.map((it) => ({ ...it, at: [it.x, h, 0.02] })), { wobble: 0.003, boil: 0, mat: { rough: 0.1, coat: 1 } });
  g.traverse((o) => { o.castShadow = false; });
  g.tick = (t) => g.place((it) => { const u = (t / (every * it.k) + it.ph) % 1, steps = 5, i = Math.floor(u * steps), f = u * steps - i, y = (i + smooth(0.65, 1, f)) / steps;   // hold, then slip
    return { at: [it.x + Math.sin(i * 2.1 + it.ph * 9) * 0.03, h * (0.95 - y * 0.85), 0.02], scale: u > 0.97 ? 1e-4 : it.s }; });
  return named(g, 'drips');
}
// steam: little cotton puffs rising from `at` and shrinking away (cups, bowls, chimneys, kettles).
export function steam({ at = [0, 0, 0], color = tone(P.cream, 0.5), size = 1, n = 4, every = 4, rise = 0.8 } = {}) {
  const g = scatter([{ ball: 0.16, color }, { ball: 0.12, at: [0.14, 0.05, 0], color }, { ball: 0.1, at: [-0.12, 0.06, 0.04], color }], Array.from({ length: n }, (_, i) => ({ at, ph: i / n })), { wobble: 0.02, grain: 5, boil: 0.8, mat: { rough: 1, sheen: 0.9, bump: 0.008 } });
  g.tick = (t) => g.place((it) => { const u = (t / every + it.ph) % 1; return { at: [at[0] + Math.sin(u * 5 + it.ph * 9) * 0.08 * size, at[1] + u * rise * size, at[2]], scale: (Math.sin(u * Math.PI) ** 0.7 * 0.6 + 0.001) * size, rot: u * 3 }; });
  return named(g, 'steam');
}

// snow: living. Slow flakes that drift sideways (one draw). No flake comes within `near` of the lens, so none fills the frame.
export function snow({ x = [-6, 6], z = [-6, 6], n = 260, top = 7, low = 0, fall = 11, drift = 0.22, size = 1, color = '#ffffff', near = 3, avoid, seed = 1 } = {}) {
  const r = rng(seed), items = [];
  for (let k = 0; items.length < n && k < n * 20; k++) { const px = lerp(x[0], x[1], r()), pz = lerp(z[0], z[1], r()); if (avoid?.(px, pz)) continue; items.push({ at: [px, 0, pz], low: typeof low === 'function' ? low(px, pz) : low, ph: r(), k: 0.75 + r() * 0.5, s: (0.6 + r() * 0.9) * size }); }
  const g = scatter([{ ball: 0.045, color, detail: 0.4 }], items, { wobble: 0.004, boil: 0, mat: 'cotton' });
  g.traverse((o) => { o.castShadow = false; });                                    // a flake's shadow on a face reads as a bruise
  g.late = (t, stage) => { const c = stage.camera.position; g.place((it) => {
    const u = (t / (fall * it.k) + it.ph) % 1, px = it.at[0] + Math.sin(t * 0.9 + it.ph * 40) * drift, py = lerp(top, it.low, u), pz = it.at[2] + Math.cos(t * 0.7 + it.ph * 30) * drift * 0.7;
    return { at: [px, py, pz], scale: Math.hypot(px - c.x, py - c.y, pz - c.z) < near ? 1e-4 : it.s }; }); };   // shrunk, not moved: a hidden flake must not stretch the set's bounds
  return named(g, 'snow');
}
// drift: a low heap of snow (or sand, or flour): static.
export function drift({ w = 1.5, d = 1.2, h = 0.16, color = SNOW, seed = 1 } = {}) {
  const r = rng(seed);
  return done([{ ball: [w / 2, h, d / 2], color }, { ball: [w * 0.3, h * 0.8, d * 0.3], at: [w * 0.28 * (r() - 0.3), h * 0.3, d * 0.2 * (r() - 0.5)], color }], 1, { wobble: 0.03, boil: 0, mat: 'cotton', seed }, 'drift');
}
// gift: a wrapped box with a ribbon and a bow, 0.4 across: static.
export function gift({ size = 1, color = P.accent, ribbon = P.cream, seed = 1 } = {}) {
  const s = 0.4;
  return done([{ box: [s, s * 0.8, s], color }, { box: [s * 1.1, s * 0.85, s * 0.2], color: ribbon }, { box: [s * 0.2, s * 0.85, s * 1.1], color: ribbon }, { ball: [s * 0.14, s * 0.1, s * 0.1], at: [-s * 0.11, s * 0.84, 0], color: ribbon }, { ball: [s * 0.14, s * 0.1, s * 0.1], at: [s * 0.11, s * 0.84, 0], color: ribbon }], size, { wobble: 0.015, grain: 4, boil: 0.15, seed }, 'gift');
}
// snowman: living, 1.6 tall with the hat. Handles: .head (a group you can lift off: it carries .carrot, .eyes and .hat), .face, .scarf.
export function snowman({ size = 1, scarf = P.accent, hat = P.ink, band = P.accent, color = '#f4f7ff', seed = 6 } = {}) {
  const root = new THREE.Group(), O = { wobble: 0.02, grain: 3, boil: 0.2, mat: 'cotton', seed };
  root.add(M([{ ball: [0.44, 0.4, 0.44], at: [0, 0.36, 0], color }, { ball: [0.31, 0.29, 0.31], at: [0, 0.86, 0], color: tone(color, -0.04) }], O));
  root.add(M([{ ball: 0.035, at: [0, 0.9, 0.3], color: P.ink }, { ball: 0.035, at: [0, 0.74, 0.3], color: P.ink }, { ball: 0.04, at: [0, 0.5, 0.42], color: P.ink },
    { roll: [[[0.26, 0.9, 0], [0.55, 1.05, 0.05], [0.72, 1.22, 0.05]], 0.03], color: P.wood }, { roll: [[[-0.26, 0.9, 0], [-0.55, 1.0, 0.08], [-0.74, 1.12, 0.1]], 0.03], color: P.wood }], { wobble: 0.01, grain: 5, boil: 0.25, seed }));
  const scarfM = scarf ? M([{ ring: [0.27, 0.075], at: [0, 1.07, 0], rot: [Math.PI / 2, 0, 0], color: scarf }, { roll: [[[0.1, 1.06, 0.25], [0.13, 0.93, 0.31], [0.14, 0.78, 0.3]], 0.06], color: scarf }], { wobble: 0.008, grain: 5, boil: 0.3, mat: 'knit', seed }) : null;
  if (scarfM) root.add(scarfM);                                                         // a roll in the neck between the balls, one end down the front
  const head = new THREE.Group(); head.position.y = 1.26; root.add(head);
  head.add(M([{ ball: [0.23, 0.22, 0.22], color }], { ...O, wobble: 0.012, grain: 4 }));
  const carrot = M([{ cone: [0.05, 0.24], rot: [Math.PI / 2, 0, 0], color: '#f08a2c' }], { wobble: 0.006, grain: 6, boil: 0.3 }); carrot.position.set(0, -0.01, 0.19); head.add(carrot);
  const eyes = new THREE.Group(), f = face({ size: 0.27, gap: 0.34, head: [0.23, 0.22, 0.22, 0, -0.03, -0.2], mouthAt: { y: -0.36, size: 0.9 }, skin: color, brow: P.ink }); f.position.set(0, 0.03, 0.2); eyes.add(f); head.add(eyes);
  const hatM = hat ? M([{ drum: [0.24, 0.24, 0.035], color: hat }, { drum: [0.15, 0.17, 0.26], at: [0, 0.02, 0], color: hat }, { drum: [0.18, 0.186, 0.07], at: [0, 0.045, 0], color: band }], { wobble: 0.008, grain: 5, boil: 0.3 }) : null;
  if (hatM) { hatM.position.y = 0.16; hatM.rotation.z = -0.12; head.add(hatM); }
  Object.assign(head, { carrot, eyes, hat: hatM });
  root.userData.kind = 'snowman'; root.head = head; root.face = f; root.scarf = scarfM; root.tick = (t) => { f.tick(t); head.rotation.z = wave(t, 3.4, 0.05, seed); };
  root.scale.setScalar(size); return root;
}

/* ---------- festival and temple (a Himalayan festival: assets/gallery/props-festival.jpg) ---------- */
const FLAGS5 = ['#3a62b8', '#f4efe4', '#d0412f', '#2f8a6b', '#f2c94c'];         // prayer-flag blue, white, red, green, yellow in clay tones
// the dancer's spin, in seconds of a 2.4 s cycle: hold, the beater lifts and strikes the drum, a whole turn in a few frames with the skirt flaring, settle
const SPIN = beats([[0, { s: 0, flare: 0, drum: 0 }], [0.9, { drum: 1 }, { move: 0.17, back: 0.3 }], [1.25, { drum: 0 }, { move: 0.17 }],
  [1.75, { s: 1, flare: 1 }, { move: 0.42, back: 0.12, over: 0.1, settle: 0.3 }], [2.25, { flare: 0 }, { move: 0.25, back: 0 }]]);
// dancer: living, 1.6 tall with the hat. A brocade robe that flares as it spins, a wide hat with a crown, ribbons, a hand drum
// (arm 0) and a curved beater (arm 1). pose spin | stand. Spins in place every `every` seconds; phase is a share of a cycle (0 to 1).
// It spins an inner group, so a turn you give the root stays. Handles: .face, .head, .arms, .body, .skirt.
export function dancer({ robe = P.roof, trim = P.accent, apron = P.sky, crown, hat = P.ink, skin = P.skin, drum: dc = P.leaf, lead = false, pose = 'spin', phase = 0, every = 2.4, size = 1, seed = 1 } = {}) {
  crown ??= lead ? P.accent : tone(hat, 0.15);
  const root = new THREE.Group(), spin = new THREE.Group(), body = new THREE.Group(), O = { wobble: 0.012, grain: 4, boil: 0.45, seed }, wood = P.wood;
  root.add(spin); spin.add(body);
  const skirt = M([{ turn: [[0.5, 0], [0.47, 0.08], [0.34, 0.36], [0.22, 0.58], [0.18, 0.66]], soft: true, color: robe }, { ring: [0.49, 0.035], at: [0, 0.03, 0], rot: [Math.PI / 2, 0, 0], color: trim },
    { drum: [0.44, 0.415, 0.06], at: [0, 0.18, 0], color: trim }, ...Array.from({ length: 8 }, (_, i) => { const a = i / 8 * 6.283 + 0.2; return { ball: [0.045, 0.045, 0.025], at: [Math.sin(a) * 0.455, 0.1, Math.cos(a) * 0.455], rot: [0, a, 0], color: apron }; }),
    { box: [0.3, 0.46, 0.05], at: [0, 0.08, 0.38], rot: [-0.42, 0, 0], color: apron }, { box: [0.31, 0.06, 0.06], at: [0, 0.1, 0.4], rot: [-0.42, 0, 0], color: trim }], { ...O, wobble: 0.014 });
  body.add(skirt);
  body.add(M([{ drum: [0.23, 0.17, 0.34], at: [0, 0.54, 0], color: robe }, { drum: [0.235, 0.225, 0.07], at: [0, 0.58, 0], color: apron }, { ball: [0.28, 0.07, 0.26], at: [0, 0.86, 0], color: trim }], O));
  const head = new THREE.Group(); head.position.y = 1.04; body.add(head);
  head.add(M([{ ball: 0.17, color: skin }, { ball: [0.035, 0.03, 0.03], at: [0, -0.02, 0.165], color: tone(skin, -0.12) },
    { drum: [0.44, 0.44, 0.05], at: [0, 0.12, 0], color: hat }, { ring: [0.44, 0.032], at: [0, 0.145, 0], rot: [Math.PI / 2, 0, 0], color: trim },
    { turn: [[0.16, 0], [0.13, 0.17], [0.06, 0.3], [0, 0.38]], at: [0, 0.15, 0], color: crown }, { ball: lead ? 0.07 : 0.055, at: [0, 0.53, 0], color: lead ? P.accent : trim }], { ...O, wobble: 0.008 }));
  const f = face({ size: 0.2, gap: 0.34, cheeks: P.blush, head: [0.17, 0.17, 0.17, 0, 0.005, -0.165], mouthAt: { y: -0.25 }, skin, brow: tone(P.wood, -0.4) }); f.position.set(0, -0.005, 0.165); head.add(f);
  // ribbons hang from under the brim at the back and sides; they fly out with the skirt
  const rib = new THREE.Group(); rib.position.y = 1.14; body.add(rib);
  rib.add(M([Math.PI - 0.5, Math.PI + 0.5, Math.PI - 1.3, Math.PI + 1.3].map((a, k) => ({ roll: [[[Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3], [Math.sin(a) * 0.4, -0.25, Math.cos(a) * 0.4], [Math.sin(a) * 0.44, -0.6, Math.cos(a) * 0.44]], 0.032], color: [P.roof, P.sky, P.leaf, P.accent][(k + seed) % 4] })), O));
  const joints = sides((s) => {                                                              // shoulder, elbow, hand; what is held sits in the hand
    const sh = new THREE.Group(), el = new THREE.Group(), hand = new THREE.Group(), o = { ...O, seed: seed + 2 + s }; sh.position.set(s * 0.22, 0.8, 0); el.position.y = -0.22; hand.position.set(0, -0.27, 0); el.add(hand); sh.add(el); body.add(sh);
    sh.add(M([{ roll: [[[0, 0.01, 0], [0, -0.11, 0], [0, -0.22, 0]], 0.068], color: robe }], o));
    el.add(M([{ ball: 0.068, color: robe }, { roll: [[[0, 0, 0], [0, -0.1, 0]], 0.066], color: robe }, { cone: [0.12, 0.17], at: [0, -0.23, 0], color: trim }, { ball: [0.052, 0.058, 0.052], at: [0, -0.26, 0], color: skin }, { ball: [0.02, 0.032, 0.022], at: [-0.035 * s, -0.25, 0.04], rot: [0.5, 0, 0], color: skin }], o));
    hand.add(M(s < 0 ? [{ roll: [[[0, 0.02, 0], [0, -0.13, 0.02]], 0.026], color: wood }, { drum: [0.15, 0.15, 0.09], at: [0, -0.26, -0.03], rot: [Math.PI / 2, 0, 0], color: dc },
      ...[-0.03, 0.06].map((z) => ({ ring: [0.15, 0.028], at: [0, -0.26, z], color: trim })), ...[-0.035, 0.065].map((z) => ({ ball: [0.07, 0.07, 0.02], at: [0, -0.26, z], color: P.roof }))]
      : [{ roll: [[[0, 0, -0.03], [0, 0.03, 0.2], [-0.04, -0.05, 0.36]], 0.022], color: wood }, { ball: 0.04, at: [-0.04, -0.05, 0.36], color: wood }], o));
    return [{ sh, el, hand, side: s, at: sh.position.clone(), l1: 0.22, l2: 0.26 }];
  });
  const arms = joints.map((a) => a.sh), pose1 = (i, x, z, e) => { restArm(joints[i], 0, e); arms[i].rotation.set(x, 0, z); if (!i) joints[0].hand.rotation.x = Math.PI - x + e; }, PD = new THREE.Vector3();
  const ph = seed * 0.37 + phase, k = Math.min(1, every / 2.4);
  root.userData.kind = 'person'; root.name = lead ? 'lead dancer' : 'dancer'; root.pose = pose;
  root.face = f; root.head = head; root.arms = arms; root.elbows = joints.map((a) => a.el); root.hands = joints.map((a) => a.hand); root.joints = joints; root.size = size; root.body = body; root.skirt = skirt; root.spin = spin;
  root.watch = (target, k = 1) => { gaze(head, f, target, k); root.userData.watching = Math.max(root.userData.watching ?? 0, k); return root; };                                              // after tick(t), as on person()
  root.reach = (target, k = 1, hand = 1) => { if (k > 0) { spot(target, PD); body.updateWorldMatrix(true, false); const miss = bend(joints[hand], body.worldToLocal(PD), k); if (k > 0.98 && miss > 0.02) root.userData.short = Math.max(root.userData.short ?? 0, miss * size); } return root; };
  root.tick = (t) => {
    f.tick(t);
    const b = wave(t, 3.2, 0.01, ph);
    body.position.set(0, 0, 0); body.scale.set(1 - b * 0.5, 1 + b, 1 - b * 0.5); head.rotation.set(0, 0, 0);
    if (root.pose === 'stand') {                                                     // still, the drum held up and the beater ready
      spin.rotation.y = 0; skirt.scale.set(1, 1, 1); rib.scale.set(1, 1, 1);
      pose1(0, -0.9, -0.66, 0.7); pose1(1, -0.55, 0.42, 1.1); head.rotation.y = glance(t, ph, 2.6, 0.2); f.act(); return;
    }
    const u = (((t / every + phase) % 1) + 1) % 1 * every / k, p = SPIN(u);
    spin.rotation.y = p.s * Math.PI * 2;
    skirt.scale.set(1 + p.flare * 0.3, 1 - p.flare * 0.14, 1 + p.flare * 0.3); rib.scale.set(1 + p.flare * 0.45, 1 - p.flare * 0.3, 1 + p.flare * 0.45);
    pose1(0, -0.6 - p.drum * 0.45 + p.flare * 0.3, -0.42 - p.flare * 0.75, 0.65 * (1 - p.flare * 0.8)); pose1(1, -0.45 - p.drum * 0.7 + p.flare * 0.2, 0.42 + p.flare * 0.75, 0.55 + p.drum * 0.95 - p.flare * 0.5);
    body.position.y = p.flare * 0.06;
    if (p.flare > 0.4) f.act({ open: 0.6, mouth: 'o' }); else f.act();
  };
  root.scale.setScalar(size);
  return root;
}
// horn: static, a long ochre horn with gold bands lying along +z from its mouthpiece at the origin, the bell at the far end.
export function horn({ length = 2.3, color = tone(P.accent, -0.12), band = P.accent, size = 1 } = {}) {
  const L = length, R = (z) => 0.045 + (0.12 - 0.045) * z / L, X = [Math.PI / 2, 0, 0];
  const l = [{ drum: [0.06, 0.06, 0.07], at: [0, 0, -0.04], rot: X, color: band }, { drum: [0.045, 0.12, L - 0.05], at: [0, 0, 0.02], rot: X, color },
    ...[0.15, 0.48, 0.8].map((k) => ({ ring: [R(k * L) + 0.012, 0.03], at: [0, 0, k * L], color: band })),
    { turn: [[0.11, 0], [0.13, 0.08], [0.18, 0.16], [0.25, 0.23], [0.26, 0.27], [0.2, 0.27], [0.12, 0.22]], at: [0, 0, L - 0.08], rot: X, color: band },
    { drum: [0.2, 0.2, 0.03], at: [0, 0, L + 0.13], rot: X, color: tone(color, -0.45) }];
  return done(l, size, { wobble: 0.01, grain: 4, boil: 0.2 }, 'horn');
}
// prayerWheel: living, a big red-and-gold prayer wheel on an axle: the drum 1.3 tall, 1.4 to the axle's knob. It turns in clay-frame steps.
// house: true puts it in a small open-fronted shelter (walls in `wall`, a hipped roof, a gold finial), 2.6 tall, open to +z. Handle: .wheel.
export function prayerWheel({ size = 1, color = P.roof, band = P.accent, house: shelter = false, wall = P.wall, roof = tone(P.roof, -0.3), speed = 1.1, seed = 1 } = {}) {
  const root = new THREE.Group(), O = { wobble: 0.015, grain: 3, boil: 0.25, seed }, wood = P.wood;
  root.add(M([{ drum: [0.2, 0.22, 0.1], color: P.stone }, { drum: [0.06, 0.06, 1.36], color: wood }, { ball: 0.07, at: [0, 1.36, 0], color: band }], { ...O, boil: 0.1 }));
  const wheel = M([{ drum: [0.48, 0.48, 1.0], at: [0, 0.16, 0], color }, ...[0.16, 0.62, 1.1].map((y) => ({ drum: [0.505, 0.505, 0.09], at: [0, y - 0.04, 0], color: band })),
    { dome: [0.42, 0.12], at: [0, 1.15, 0], color: band }, ...Array.from({ length: 6 }, (_, i) => ({ ball: [0.08, 0.13, 0.04], at: [Math.sin(i * 1.047) * 0.49, 0.36, Math.cos(i * 1.047) * 0.49], rot: [0, i * 1.047, 0], color: i % 2 ? P.sky : P.leaf })),
    ...Array.from({ length: 10 }, (_, i) => ({ ball: [0.03, 0.04, 0.02], at: [Math.sin(i * 0.628 + 0.3) * 0.485, 0.86, Math.cos(i * 0.628 + 0.3) * 0.485], rot: [0, i * 0.628 + 0.3, 0], color: band }))], O);
  root.add(wheel);
  if (shelter) {
    const red = tone(roof, -0.25);
    root.add(M([{ box: [1.9, 0.08, 1.8], at: [0, -0.02, -0.05], color: P.stone }, { box: [1.9, 1.5, 0.25], at: [0, 0, -0.85], color: wall }, ...sides((s) => [{ box: [0.25, 1.5, 1.7], at: [s * 0.85, 0, 0], color: wall }]),
      { box: [2.0, 0.16, 1.9], at: [0, 1.5, 0], color: red }, { box: [1.7, 0.1, 0.12], at: [0, 1.34, 0.85], color: band },
      { cone: [1.75, 0.7], sides: 4, rot: [0, Math.PI / 4, 0], at: [0, 1.62, 0], color: roof }, { turn: [[0.12, 0], [0.16, 0.1], [0.08, 0.22], [0.1, 0.3], [0.02, 0.42]], soft: true, at: [0, 2.2, 0], color: band }], { wobble: 0.02, grain: 2, boil: 0.1, seed }));
  }
  root.userData.kind = 'prayer wheel'; root.name = 'prayer wheel'; root.wheel = wheel;
  root.tick = (t) => { wheel.rotation.y = Math.floor(t * 12) / 12 * speed + seed; };
  root.scale.setScalar(size);
  return root;
}
// prayerFlags: living, a sagging string of small five-colour flags from `from` to `to` (world points) that flutter in clay-frame steps.
// One model for the string, one scatter for the flags. poles: true puts a pole under each end.
export function prayerFlags({ from = [-2, 2.2, 0], to = [2, 2.2, 0], sag = 0.6, gap = 0.3, colors = FLAGS5, cord = tone(P.cream, -0.12), poles = false, seed = 1 } = {}) {
  const r = rng(seed), g = new THREE.Group(), len = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]), n = Math.max(2, Math.floor(len / gap)), pts = [];
  for (let i = 0; i <= n; i++) { const k = i / n; pts.push([lerp(from[0], to[0], k), lerp(from[1], to[1], k) - sag * 4 * k * (1 - k), lerp(from[2], to[2], k)]); }
  g.add(M([{ roll: [pts, 0.016], color: cord }, ...(poles ? [from, to].map((p) => ({ drum: [0.06, 0.05, p[1] + 0.1], at: [p[0], 0, p[2]], color: P.wood })) : [])], { wobble: 0.004, boil: 0.1, welds: false }));
  const yaw = Math.atan2(to[0] - from[0], to[2] - from[2]) - Math.PI / 2, w = Math.min(0.2, gap * 0.75);
  const items = pts.slice(1, -1).map((p, i) => ({ at: p, rot: yaw, color: colors[i % colors.length], ph: i * 0.61 + r() * 0.4 }));
  const flags = scatter([{ box: [w, 0.25, 0.026], at: [0, -0.26, 0], color: '#ffffff', detail: 0.5, round: 0.012 }], items, { boil: 0.35, wobble: 0.006, welds: false });
  g.add(flags);
  // 'YXZ': the flutter turns each flag about the string, after the yaw that lines it up with the string
  g.tick = (t) => { const k = Math.floor(t * 12) / 12; flags.place((it) => ({ rot: [Math.sin(k * 3.1 + it.ph) * 0.35, it.rot, 0, 'YXZ'] })); };
  g.tick(0);
  return named(g, 'prayer flags');
}
// flagPole: living, a tall pole with a long white banner down one side that swings in steps; base at y 0.
export function flagPole({ h = 2.9, color = tone(P.cream, 0.45), pole = tone(P.cream, 0.2), tip = P.accent, seed = 1 } = {}) {
  const root = new THREE.Group(), banner = new THREE.Group(), O = { wobble: 0.006, grain: 5, boil: 0.15, seed }, ph = seed * 1.37;
  root.add(M([{ dome: [0.16, 0.1], color: P.stone }, { drum: [0.045, 0.035, h], color: pole }, { cone: [0.075, 0.2], at: [0, h, 0], color: tip }], O));
  banner.add(M([{ box: [0.32, h * 0.6, 0.028], at: [0.2, h * 0.34, 0], color, round: 0.012 }, ...[0.36, 0.64, 0.92].map((k) => ({ ring: [0.06, 0.018], at: [0, h * k, 0], rot: [Math.PI / 2, 0, 0], color: pole }))], { ...O, boil: 0.3, welds: false }));
  root.add(banner);
  root.userData.kind = 'flag'; root.name = 'flag pole'; root.banner = banner;
  root.tick = (t) => { banner.rotation.y = Math.sin(Math.floor(t * 12) / 12 * 1.7 + ph) * 0.5 + 0.4; };
  return root;
}
// terraces({ out, step, rise, colors, earth, floor, patch, base }): stepped fields for land(). out(x, z) is how far a point is outside
// the flat area (0 or less inside); every `step` further out the ground steps up by `rise`. Risers are earth, fields alternate the
// colours in patches `patch` wide. Returns { height(x, z), color(x, z) }: land({ x, z, step: 0.2, ...terraces({ out }) }).
export function terraces({ out, step = 1.25, rise = 0.5, colors = [P.ground, tone(P.leaf, 0.2), tone(P.accent, -0.12), tone(P.ground, -0.12), tone(P.accent, 0.15)], earth = tone(P.wood, -0.1), floor = P.ground, patch = 3.1, base = 0 } = {}) {
  const at = (x, z) => { const d = out(x, z); if (!(d > 0)) return null; const i = Math.floor(d / step); return { i, f: d / step - i }; }, n = colors.length;
  const height = (x, z) => { const s = at(x, z); return s ? base + s.i * rise + smooth(0.78, 0.98, s.f) * rise + 0.02 : base; };
  const color = (x, z) => { const s = at(x, z); if (!s) return floor; if (s.f > 0.76) return earth;
    const c = Math.floor((x + 400) / patch) * 7 + Math.floor((z + 400) / patch) * 11 + s.i * 3; return colors[((c % n) + n) % n]; };
  return { height, color };
}
