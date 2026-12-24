// clay-craft.js: the other things on a stop-motion maker's table, so that only clay is clay: felt, wool, cotton, wire, paper, card and cloth.
// All of it is made in code. Catalogue and examples: references/props.md, "Other materials".
//   model(lumps, { mat: 'felt' })                        any lumps in another material: felt, wool, fluff, wire, paper, card, fabric
//   model(lumps, { mat: fabric({ check: '#d8503c' }) })  checked cloth
//   stage.add(wireTree()); kid.head.add(feltHat());      ready-made pieces: finished models, one to three draws each. Place them with .position
// Living pieces (bunting) have .tick(t) and are pure in t.
import { THREE, clay, matOf, addMaterial, sculpt, rng, noise, lerp, smooth, wave } from './claykit.js';
import { loose } from './clay-swing.js';

let P = { leaf: '#3fae7d', wood: '#a8674a', roof: '#d8503c', accent: '#f2a33c', cream: '#fbe3c0', ink: '#3a2a4c', sky: '#7cc6e4' };
export const shareCraftPalette = (p) => { P = p; };                                  // clay-props.js hands over its palette, so usePalette() colours these too

/* ---------- the materials ----------
   Each is the clay material with the clay turned off (bump 0: no prints, dents, lint) and its own surface drawn on top. One program does them all,
   so a scene compiles one more shader however many it uses. Patterns follow craftUV where a piece has one (z says what it is), else the nearest flat side. */
const KIND = { felt: 1, wool: 2, fluff: 3, wire: 4, paper: 5, card: 6, fabric: 7 };
const SIDE = { piece: 1, paperEdge: 2, cardEdge: 3, thread: 4, hair: 9 };              // craftUV.z
const CRAFT_GLSL = /* glsl */`
varying vec3 kP, kN, kUV;
uniform float uCraft, uCheckSize; uniform vec3 uCheck;
float kHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float kNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(kHash(i), kHash(i+vec2(1,0)), f.x), mix(kHash(i+vec2(0,1)), kHash(i+vec2(1,1)), f.x), f.y); }
// short hairs lying every way: four layers of stretched noise, each bent a little
// crumpled, then smoothed out: flat facets meeting in sharp creases
float kCreases(vec3 p){ float h = 0.; vec3 d = vec3(.62, .55, .56); for (int i = 0; i < 5; i++) { float w = .21 + .05 * float(i); h += abs(fract(dot(p, d) / w + .17 * float(i)) - .5) * w; d = normalize(d.yzx * vec3(1., -1., .6) + vec3(.13, .4, -.31)); } return h; }
float kHairs(vec2 q){
  float h = 0.;
  for (int i = 0; i < 4; i++) { float a = float(i) * .83 + .3, c = cos(a), s = sin(a); vec2 r = vec2(q.x*c + q.y*s, q.y*c - q.x*s); r.y += sin(r.x * 19. + float(i) * 2.) * .012; h = max(h, smoothstep(.5, .95, kNoise(r * vec2(19., 190.) + float(i) * 17.)) * (.7 + .1 * float(i))); }
  return h;
}
vec2 kFlat(){ vec3 n = abs(kN); return n.y > n.x && n.y > n.z ? kP.xz : n.x > n.z ? kP.zy : kP.xy; }
// Colours the surface and returns x: height 0..1, y: how much light it keeps (less between threads), z: how deep the relief is, in units
vec3 kSurface(inout vec3 col, float ck){
  vec2 q = (kUV.z > .5 && kUV.z < 1.5 && (uCraft < 1.5 || uCraft > 2.5) ? kUV.xy : kFlat()) * ck;
  float px = max(length(fwidth(q)), 1e-5), near = 1. - smoothstep(.004, .014, px), mid = 1. - smoothstep(.02, .07, px);
  if (kUV.z > 8.5) { col = mix(col, vec3(1.), .12); return vec3(0., 1., 0.); }         // a stray fibre
  if (kUV.z > 3.5) { float s = sin(6.2832 * (kUV.x * 2. + kUV.y * .13)); return vec3(.5 + .5 * s, .7 + .3 * smoothstep(-.9, .4, s), .01); }   // plied thread: two strands twisted
  if (uCraft < 1.5) {                                                                // felt: matted fibres, no thread, no shine, flecks of other shades
    float h = kHairs(q), m = kNoise(q * 9.) * .6 + kNoise(q * 23.) * .4;
    col *= .84 + .24 * m + (h - .3) * .18 * near; col = mix(col, col * 1.35 + .04, smoothstep(.62, .85, kNoise(q * vec2(50., 30.) + 5.)) * .35 * mid);
    return vec3(m * mid, .92 + .08 * h, .009);
  }
  if (uCraft < 2.5) {                                                                // wool: rows of V-shaped stitches, each a fat twisted strand. craftUV counts stitches and rows
    vec2 s = kUV.z > .5 ? kUV.xy : q * vec2(15., 19.); float w = length(fwidth(s)), x = fract(s.x) - .5, a = abs(x), y = s.y + a * 1.25, f = abs(fract(y) - .5) * 2.;
    float strand = sqrt(max(0., 1. - pow(abs(a - .25) * 4., 2.2))), loop = sqrt(max(0., 1. - pow(f, 2.6))), k = 1. - smoothstep(.25, .7, w), h = strand * (.35 + .65 * loop);
    float ply = sin(6.2832 * (y * 2.2 + a * 5.)) * (1. - smoothstep(.04, .12, w)), hair = kHairs(q * 1.3) * near;
    col *= mix(.8, (.42 + .68 * h) * (1. + .07 * ply + .12 * (hair - .3)), k);
    return vec3((h + ply * .05) * (1. - smoothstep(.09, .3, w)), 1., .017);
  }
  if (uCraft < 3.5) {                                                                // cotton wool: wisps, almost no shadow of its own
    float h = kHairs(q * .65), m = kNoise(q * 7.) * .6 + kNoise(q * 17.) * .4; col *= .93 + .07 * m + .07 * h * near; return vec3(m * mid + h * .4 * near, 1., .014);
  }
  if (uCraft < 4.5) { float n = kNoise(q * 70.); col *= .86 + .2 * n; return vec3(n * near, 1., .0005); }                              // wire: drawn metal, faintly scuffed
  if (uCraft < 6.5) {
    float fl = kNoise(q * vec2(150., 60.)), big = kNoise(q * 14.);
    if (kUV.z > 2.5) {                                                               // the cut edge of card: two skins with a wave of paper between
      float v = kUV.y, wav = abs(v - .5 - .34 * sin(kUV.x * ck * 130.)), sheet = max(1. - smoothstep(.09, .16, wav), max(step(v, .13), step(.87, v)));
      col *= mix(.16, 1.06, mix(.6, sheet, 1. - smoothstep(.02, .05, length(fwidth(kUV.xy * ck))))); return vec3(sheet, 1., .004);
    }
    if (kUV.z > 1.5) { col = mix(col, vec3(1., .97, .92), .55); return vec3(fl * .3, 1., .001); }                                       // the cut edge of paper shows its pale core
    if (uCraft < 5.5 && kUV.z < .5) { float cr = kCreases(kP * ck); col *= .97 + .05 * fl * near; return vec3(cr * 26. + fl * near * .04, 1., .0125); }        // lumps in paper: a balled-up sheet
    if (uCraft < 5.5) { col *= .97 + .05 * fl * near + .03 * big; return vec3(fl * near * .6 + kNoise(q * 34.) * .6 * mid, 1., .0016); }
    col *= .9 + .1 * big + .1 * (fl - .5) * near + .05 * sin(q.x * 130.) * mid; col = mix(col, col * .55, smoothstep(.8, .9, kNoise(q * vec2(90., 45.) + 3.)) * .5 * near);   // card: flutes showing through, dark flecks
    return vec3(.5 + .5 * sin(q.x * 130.) + fl * .3 * near, 1., .0022 * mid);
  }
  // cloth: threads over and under. A check is dyed in the threads, so where a red thread crosses a white one you see both
  vec2 th = q * 62., id = floor(th), fr = fract(th); float over = mod(id.x + id.y, 2.), k = 1. - smoothstep(.2, .6, length(fwidth(th)));
  vec2 st = step(.5, fract(q / max(uCheckSize, 1e-3))) * step(1e-3, uCheckSize), r = sin(3.1416 * fr), hump = sin(3.1416 * fr.yx);
  float dye = mix((st.x + st.y) * .5, over > .5 ? st.x : st.y, k), h = over > .5 ? r.x * (.55 + .45 * hump.x) : r.y * (.55 + .45 * hump.y);
  col = mix(col, uCheck, dye); col *= mix(.9, .62 + .46 * h, k) * (.94 + .1 * kHash(over > .5 ? vec2(id.x, 3.) : vec2(7., id.y)));
  return vec3(h * (1. - smoothstep(.1, .3, length(fwidth(th)))), 1., .007);
}
vec3 kTilt(vec3 sp, vec3 sn, float h, float fd){ vec3 dx = dFdx(sp), dy = dFdy(sp), r1 = cross(dy, sn), r2 = cross(sn, dx); float det = dot(dx, r1) * fd; return normalize(abs(det) * sn - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2)); }
`;
function craft(o) {
  return (m) => {                                                                    // called by clay() once the clay material is made
    m.userData.notClay = true;                                                        // no knife marks or cracks on cloth
    const base = m.onBeforeCompile, own = { uCraft: { value: KIND[o.is] }, uCheck: { value: new THREE.Color(o.check ?? '#ffffff') }, uCheckSize: { value: o.check ? o.checkSize ?? 0.12 : 0 } };
    m.side = THREE.DoubleSide; m.sheenRoughness = 0.55;
    if (o.is === 'wire') { m.metalness = 1; m.envMapIntensity = 1.1; }
    m.onBeforeCompile = function (sh, r) {
      base.call(this, sh, r); Object.assign(sh.uniforms, own);
      sh.vertexShader = 'attribute vec3 craftUV;\nuniform float uCraft;\nvarying vec3 kP, kN, kUV;\n' + sh.vertexShader.replace('#include <project_vertex>', `
        vec3 kS = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
        #ifdef USE_INSTANCING
          kS *= vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        #endif
        kP = position * kS; kN = objectNormal; kUV = craftUV;                        // patterns keep one size in the world, like the thumbprints; stitches are counted, so they grow with the piece
        if (kUV.z > .5 && kUV.z < 1.5 && (uCraft < 1.5 || uCraft > 2.5)) kUV.xy *= kS.x; else if (kUV.z > 2.5 && kUV.z < 3.5) kUV.x *= kS.x;
        #include <project_vertex>`);
      sh.fragmentShader = CRAFT_GLSL + sh.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\nfloat kck = .6 / uThumb; vec3 kS3 = kSurface(diffuseColor.rgb, kck);')
        .replace('#include <clearcoat_normal_fragment_begin>', 'if (kUV.z > 8.5) normal = normalize(vNormal); else normal = kTilt(-vViewPosition, normal, kS3.x * kS3.z / kck, faceDirection);\n#include <clearcoat_normal_fragment_begin>')
        .replace('#include <opaque_fragment>', 'outgoingLight *= kS3.y; if (uCraft > 2.5 && uCraft < 3.5) outgoingLight += diffuseColor.rgb * .16 * uAmb;\n#include <opaque_fragment>');   // cotton lets light through
    };
    m.customProgramCacheKey = () => 'craft';
  };
}
const preset = (is, o, extra = {}) => ({ ...o, is, bump: 0, coat: 0, ...extra, craft: craft({ is, ...extra }) });
for (const [name, o] of Object.entries({
  felt: { rough: 1, sheen: 0.9 }, wool: { rough: 1, sheen: 0.8 }, fluff: { rough: 1, sheen: 1 }, wire: { rough: 0.3, sheen: 0 },
  paper: { rough: 0.92, sheen: 0 }, card: { rough: 0.95, sheen: 0 }, fabric: { rough: 0.95, sheen: 0.35 },
})) addMaterial(name, preset(name, o));
// fabric({ check, size }): cloth with a woven check of a second colour, `size` units to a repeat. Use it as mat.
export const fabric = ({ check = null, size = 0.12 } = {}) => preset('fabric', { rough: 0.95, sheen: 0.35 }, { check, checkSize: size });

/* ---------- making pieces: parts (points, colours, craftUV) -> one mesh ---------- */
const TAU = Math.PI * 2, C3 = new THREE.Color(), rgb = (h) => C3.set(h).toArray(), V3 = (a) => new THREE.Vector3(...a);
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)).toString(16).padStart(2, '0')).join(''); };
// A sheet of nu x nv cells: at(u, v) gives [x, y, z, a, b], where a, b are its craftUV. color: a hex or (u, v) => hex. ring: the two ends in u are one seam.
// It faces the way u x v points; flip turns it over. Which way it faces matters although both sides are drawn: the soft contact shadow looks at fronts only.
function grid(nu, nv, at, color, { side = SIDE.piece, ring = false, flip = false } = {}) {
  const p = [], c = [], u = [], i = [], seams = [], fix = typeof color === 'string' ? rgb(color) : null;
  for (let b = 0; b <= nv; b++) for (let a = 0; a <= nu; a++) {
    const q = at(a / nu, b / nv), k = b * (nu + 1) + a; p.push(q[0], q[1], q[2]); u.push(q[3] ?? 0, q[4] ?? 0, side); c.push(...(fix ?? rgb(color(a / nu, b / nv))));
    if (a < nu && b < nv) i.push(...(flip ? [k, k + nu + 1, k + 1, k + 1, k + nu + 1, k + nu + 2] : [k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1]));
    if (ring && a === nu) seams.push(k - nu, k);
  }
  return { p, c, u, i, seams };
}
const orb = (r, nu, nv, color, f, o) => grid(nu, nv, (u, v) => { const d = [Math.sin(u * TAU) * Math.sin(v * Math.PI), Math.cos(v * Math.PI), Math.cos(u * TAU) * Math.sin(v * Math.PI)], q = f ? f(d) : r; return [d[0] * q, d[1] * q, d[2] * q, u * TAU * r, v * Math.PI * r]; }, color, { ring: true, flip: true, ...o });
// A thread, a strand of yarn or a length of wire through some points. Its craftUV twists it like plied yarn (plain: true for wire).
export function strand(points, r, color, { sides = 5, seg = points.length * 3, plain = false, closed = false } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map(V3), closed, 'centripetal'), g = new THREE.TubeGeometry(curve, seg, r, sides, closed), n = g.attributes.position.count, len = curve.getLength() / r, col = rgb(color), u = [], c = [], seams = [];
  for (let k = 0; k < n; k++) { const a = k % (sides + 1); u.push(a / sides, Math.floor(k / (sides + 1)) / seg * len, plain ? SIDE.piece : SIDE.thread); c.push(...col); if (a === sides) seams.push(k - sides, k); }
  return { p: Array.from(g.attributes.position.array), c, u, i: Array.from(g.index.array), seams };
}
// A shape cut from a flat sheet with scissors: crisp edges, the same thickness all over. outline: [[x, y], ...]. bend(x, y, z) => [x, y, z] curls or folds it.
// edge: the colour of the cut; split: how finely it is divided, so it can bend (0 to 3); kind: 'paper', 'card' or 'cloth' says how the cut edge looks.
export function cutOut(outline, { thick = 0.012, color = P.cream, back = color, edge = color, bend, split = 2, kind = 'paper' } = {}) {
  if (outline.reduce((s, [x, y], i) => { const [a, b] = outline[(i + 1) % outline.length]; return s + x * b - a * y; }, 0) < 0) outline = outline.slice().reverse();   // anticlockwise, so the front faces +z
  let tris = THREE.ShapeUtils.triangulateShape(outline.map(([x, y]) => new THREE.Vector2(x, y)), []).map((t) => t.map((k) => outline[k])), rim = outline.map((a, i) => [a, outline[(i + 1) % outline.length]]);
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], side = { paper: SIDE.paperEdge, card: SIDE.cardEdge }[kind] ?? SIDE.piece;
  for (let n = 0; n < split; n++) { tris = tris.flatMap(([a, b, c]) => { const x = mid(a, b), y = mid(b, c), z = mid(c, a); return [[a, x, z], [x, b, y], [z, y, c], [x, y, z]]; }); rim = rim.flatMap(([a, b]) => { const m = mid(a, b); return [[a, m], [m, b]]; }); }
  const p = [], c = [], u = [], i = [], put = (x, y, z) => p.push(...(bend ? bend(x, y, z) : [x, y, z]));
  for (const f of [1, -1]) {
    const seen = new Map(), col = rgb(f > 0 ? color : back);
    for (const t of tris) for (const [x, y] of f > 0 ? t : [t[0], t[2], t[1]]) { const k = x.toFixed(5) + ',' + y.toFixed(5); if (!seen.has(k)) { seen.set(k, p.length / 3); put(x, y, f * thick / 2); u.push(x, y, SIDE.piece); c.push(...col); } i.push(seen.get(k)); }
  }
  const col = rgb(edge); let run = 0;
  for (const [a, b] of rim) { const k = p.length / 3, l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (const [q, s] of [[a, run], [b, run + l]]) for (const z of [0, 1]) { put(q[0], q[1], (z - 0.5) * thick); u.push(s, side === SIDE.piece ? z * thick : z, side); c.push(...col); } run += l; i.push(k, k + 2, k + 1, k + 2, k + 3, k + 1); }
  return { p, c, u, i, seams: [] };
}
// shift(part, at, rot, k): move, turn and grow a part
export function shift(part, at = [0, 0, 0], rot = [0, 0, 0], k = 1) {
  const m = new THREE.Matrix4().compose(V3(at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(k, k, k)), v = new THREE.Vector3(), p = part.p.slice();
  for (let i = 0; i < p.length; i += 3) v.fromArray(p, i).applyMatrix4(m).toArray(p, i);
  return { ...part, p };
}
// Stray fibres standing off a surface, in the same mesh: what makes felt, wool and cotton wool look soft at the edge. n hairs (3 triangles each), len long, w wide.
function hairy(g, { n, len, w = 0.0026, curl = 0.7, lie = 0.75, seed = 1, all = false }) {
  const r = rng(seed), idx = g.index.array, pos = g.attributes.position.array, U = g.attributes.craftUV.array, a = new THREE.Vector3(), b = a.clone(), c = a.clone(), area = []; let sum = 0;
  for (let i = 0; i < idx.length; i += 3) { if (all || U[idx[i] * 3 + 2] === SIDE.piece) { a.fromArray(pos, idx[i] * 3); b.fromArray(pos, idx[i + 1] * 3); c.fromArray(pos, idx[i + 2] * 3); sum += b.sub(a).cross(c.sub(a)).length(); } area.push(sum); }
  const H = Array.from({ length: n }, () => {                                        // where each hair is rooted (a triangle and a place on it) and which way it goes: the same in every boil pose
    const s = r() * sum; let lo = 0, hi = area.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (area[m] < s) lo = m + 1; else hi = m; }
    let x = r(), y = r(); if (x + y > 1) { x = 1 - x; y = 1 - y; }
    return { t: lo * 3, x, y, d: [r() - 0.5, r() - 0.5, r() - 0.5], e: [r() - 0.5, r() - 0.5, r() - 0.5], l: len * (0.5 + r() * 0.9) };
  });
  const N0 = pos.length / 3, grow = (arr, size) => { const out = new Float32Array(arr.length + n * 5 * size); out.set(arr); return out; }, at = (A, s = 3) => new THREE.BufferAttribute(A, s);
  const o = new THREE.Vector3(), no = o.clone(), d = o.clone(), s = o.clone(), t = o.clone(), p1 = o.clone(), p2 = o.clone();
  const pose = (Q, NN) => {
    const q = Q.array, nn = NN.array, A = grow(q, 3), M = grow(nn, 3); let k = N0 * 3;
    for (const h of H) {
      const [i, j, l] = [0, 1, 2].map((z) => idx[h.t + z] * 3), z = 1 - h.x - h.y;
      for (let e = 0; e < 3; e++) { o.setComponent(e, q[i + e] * z + q[j + e] * h.x + q[l + e] * h.y); no.setComponent(e, nn[i + e] * z + nn[j + e] * h.x + nn[l + e] * h.y); }
      no.normalize(); d.set(...h.d).multiplyScalar(lie * 2.4).add(no).normalize(); s.set(...h.e).cross(d).normalize().multiplyScalar(w / 2); t.set(...h.e).multiplyScalar(curl * 2).add(d).normalize();
      p1.copy(o).addScaledVector(d, h.l * 0.5); p2.copy(p1).addScaledVector(t, h.l * 0.5);
      for (const [v, e] of [[o, 1], [o, -1], [p1, 0.8], [p1, -0.8], [p2, 0]]) { for (let y = 0; y < 3; y++) { A[k + y] = v.getComponent(y) + s.getComponent(y) * e; M[k + y] = no.getComponent(y); } k += 3; }
    }
    return [at(A), at(M)];
  };
  const main = pose(g.attributes.position, g.attributes.normal), mp = g.morphAttributes.position, mn = g.morphAttributes.normal, more = mp?.map((q, i) => pose(q, mn[i]));
  const I = new Uint32Array(idx.length + n * 9), col = grow(g.attributes.color.array, 3), uv = grow(U, 3); I.set(idx);
  H.forEach((h, i) => { const k = N0 + i * 5; I.set([k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4], idx.length + i * 9); for (let v = 0; v < 5; v++) { uv[(k + v) * 3 + 2] = SIDE.hair; for (let e = 0; e < 3; e++) col[(k + v) * 3 + e] = col[idx[h.t] * 3 + e]; } });
  g.setAttribute('color', at(col)); g.setAttribute('craftUV', at(uv)); g.setAttribute('position', main[0]); g.setAttribute('normal', main[1]);
  for (const [name, size] of [['clayAxis', 4], ['clayWeld', 4], ['uv', 2]]) if (g.attributes[name]) g.setAttribute(name, at(grow(g.attributes[name].array, size), size));
  if (more) { g.morphAttributes.position = more.map((q) => q[0]); g.morphAttributes.normal = more.map((q) => q[1]); }
  g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
// Join parts into one geometry: pushed slightly out of true and given its boil poses like everything else in the kit.
function join(parts, { wobble = 0.004, grain = 6, boil = 0.4, seed = 1, hairs = null, uv = null } = {}) {
  const p = [], c = [], u = [], idx = [], seams = [];
  for (const q of parts.flat()) { const k = p.length / 3; for (const v of q.p) p.push(v); for (const v of q.c) c.push(v); for (const v of q.u) u.push(v); for (const v of q.i) idx.push(v + k); for (const v of q.seams) seams.push(v + k); }
  const g = new THREE.BufferGeometry(), f = (a) => new THREE.Float32BufferAttribute(a, 3);
  g.setAttribute('position', f(p)); g.setAttribute('color', f(c)); g.setAttribute('craftUV', f(u)); if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv(p, u), 2));
  g.setIndex(idx); g.userData.tidy = true; sculpt(g, { wobble, grain, boil, seed });
  const v = new THREE.Vector3(), w = new THREE.Vector3();
  for (const N of [g.attributes.normal, ...(g.morphAttributes.normal ?? [])]) for (let k = 0; k < seams.length; k += 2) { v.fromBufferAttribute(N, seams[k]).add(w.fromBufferAttribute(N, seams[k + 1])).normalize(); N.setXYZ(seams[k], v.x, v.y, v.z); N.setXYZ(seams[k + 1], v.x, v.y, v.z); }   // no crease where a tube closes
  return hairs ? hairy(g, { seed, ...hairs }) : g;
}
// fuzzy(model): stray fibres on a model made from lumps, in the same draw: stage.add(fuzzy(model(lumps, { mat: 'fluff' }))). n: hairs to a square unit; len: how long.
export function fuzzy(m, { n = 900, len = 0.03, w = 0.0022, ...o } = {}) {
  m.traverse((k) => {
    const g = k.geometry; if (!g) return;
    const N = g.attributes.position.count; if (!g.index) g.setIndex(Array.from({ length: N }, (_, i) => i));
    if (!g.attributes.craftUV) g.setAttribute('craftUV', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const q = g.attributes.position, a = new THREE.Vector3(), b = a.clone(), c = a.clone(); let area = 0;
    for (let i = 0; i < g.index.count; i += 3) { a.fromBufferAttribute(q, g.index.getX(i)); b.fromBufferAttribute(q, g.index.getX(i + 1)).sub(a); c.fromBufferAttribute(q, g.index.getX(i + 2)).sub(a); area += b.cross(c).length() / 2; }
    hairy(g, { n: Math.min(4000, Math.round(area * n)), len, w, all: true, ...o });
  });
  return m;
}
const matFor = (mat, key) => clay('#ffffff', { vc: true, ...matOf(mat), ...(key ? { key } : {}) });
const shady = (m) => { m.castShadow = m.receiveShadow = true; return m; };
// assemble(parts, mat, options): a piece of your own from strand(), cutOut() and shift(), in one draw. hairs: { n, len } for a soft edge.
export const assemble = (parts, mat = 'felt', o = {}) => shady(new THREE.Mesh(join(parts, o), matFor(mat)));
const group = (name, size, ...kids) => { const g = new THREE.Group(); g.name = name; kids.filter(Boolean).forEach((k) => g.add(k)); g.scale.setScalar(size); return g; };
const spline = (pts) => { const c = new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))); return (v) => { const q = c.getPoint(v); return [q.x, q.y]; }; };
const round = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * TAU, i)), between = (n, a, b, f) => Array.from({ length: n }, (_, i) => f(lerp(a, b, i / (n - 1)), i));
// Turned round the y axis from a profile [[r, y], ...], as a sheet. tweak(r, y, angle, v) => [r, y]. Angle 0 faces +z.
function turned(profile, color, { nu = 40, nv = 10, from = 0, to = TAU, tweak, uv, flip } = {}) {
  const f = spline(profile), R = Math.max(...profile.map((q) => q[0])); let len = 0; for (let k = 1; k <= 24; k++) { const a = f((k - 1) / 24), b = f(k / 24); len += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  return grid(nu, nv, (u, v) => { const a = lerp(from, to, u); let [r, y] = f(v); if (tweak) [r, y] = tweak(r, y, a, v); r = Math.max(0, r); return [Math.sin(a) * r, y, Math.cos(a) * r, ...(uv ? uv(u, v) : [a * R, v * len])]; }, color, { ring: Math.abs(to - from - TAU) < 1e-6, flip });
}
// Running stitches: short threads lying along a line of points, with gaps between.
const sewn = (points, color, r = 0.0055, share = 0.6) => points.slice(0, -1).map((p, i) => strand([0.5 - share / 2, 0.5, 0.5 + share / 2].map((k) => p.map((v, j) => lerp(v, points[i + 1][j], k))), r, color, { seg: 3 }));

/* ---------- felt ---------- */
// feltHat: a soft brimmed hat with a pinched crown, a band, and blanket stitch round the brim. Its origin is the middle of the head: person.head.add(feltHat()).
export function feltHat({ color = P.roof, band = P.cream, thread = P.cream, size = 1, seed = 1 } = {}) {
  const floppy = (r, y, a) => { const k = smooth(0.28, 0.42, r); return [r * (1 + 0.02 * Math.cos(a * 2 + seed)), y + k * 0.026 * Math.sin(a * 3 + seed) + k * 0.02 * Math.cos(a)]; };
  const pinch = (r, y, a) => { const q = floppy(r, y, a), x = Math.sin(a) * r, z = Math.cos(a) * r; q[1] -= 0.065 * smooth(0.2, 0.3, y) * Math.exp(-((x / 0.055) ** 2)) * smooth(-0.25, 0.1, z); return q; };
  const Y = 0.1, top = [[0.415, -0.02], [0.35, 0.002], [0.29, 0.02], [0.266, 0.05], [0.262, 0.12], [0.248, 0.19], [0.185, 0.24], [0.09, 0.255], [0, 0.258]], under = [[0.25, 0.09], [0.252, 0.03], [0.285, 0], [0.35, -0.02], [0.415, -0.042]], up = (l) => l.map(([r, y]) => [r, y + Y]);
  const ring = (n, r, y, turn = 0) => round(n, (a) => { const [q, h] = floppy(r, y + Y, a + turn); return [Math.sin(a + turn) * q, h, Math.cos(a + turn) * q]; }), A = ring(38, 0.378, 0), B = ring(38, 0.424, -0.031), D = ring(38, 0.385, -0.044);
  const m = assemble([turned(up(top), color, { nu: 56, nv: 22, tweak: pinch }), turned(up(under), color, { nu: 56, nv: 8, tweak: floppy }), turned(up([[0.415, -0.042], [0.42, -0.031], [0.415, -0.02]]), color, { nu: 56, nv: 2, tweak: floppy }),
    turned(up([[0.277, 0.03], [0.28, 0.062], [0.274, 0.094]]), band, { nu: 48, nv: 3 }), turned(up([[0.274, 0.094], [0.255, 0.094]]), band, { nu: 48, nv: 1 }),
    A.map((p, i) => strand([p, B[i], D[i]], 0.006, thread, { seg: 5 }))], 'felt', { wobble: 0.005, grain: 7, seed, hairs: { n: 1300, len: 0.016, w: 0.0017 } });
  return group('felt hat', size, m);
}
// feltCoat: a wrap coat with a collar, a patch pocket and wooden buttons, origin at the feet. person({ coat: '#3f6f8f' }) puts one on, with sleeves.
export function feltCoat({ color = P.sky, thread = P.cream, button = P.wood, size = 1, seed = 1 } = {}) {
  const prof = [[0.372, 0.2], [0.352, 0.3], [0.33, 0.42], [0.306, 0.56], [0.262, 0.68], [0.19, 0.765]], f = spline(prof), from = -0.12, to = TAU + 0.42, th = 0.02;
  const hang = (r, y, a) => [r + 0.026 * smooth(TAU - 0.35, TAU - 0.02, a) + 0.014 * Math.cos(a * 5 + 1) * smooth(0.5, 0.2, y), y], inner = (r, y, a) => { const q = hang(r, y, a); return [q[0] - th, q[1]]; };
  const vAt = (y) => { let lo = 0, hi = 1; for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (f(m)[1] < y) lo = m; else hi = m; } return lo; }, on = (a, y, out = 0.005) => { const r = hang(f(vAt(y))[0], y, a)[0] + out; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
  const collar = [[0.178, 0.75], [0.196, 0.806], [0.246, 0.774], [0.282, 0.694]], cf = spline(collar), wing = (r, y, a, v) => [r, y - 0.05 * v * smooth(0.9, 0.35, Math.min(a, TAU - a))];
  const pa = -0.78, onPocket = (x, y, z) => on(pa + x / 0.36, 0.34 + y, 0.012 + z), pocket = [[-0.066, 0.05], [0.066, 0.05], [0.062, -0.04], [0.034, -0.066], [-0.034, -0.066], [-0.062, -0.04]], path = pocket.map(([x, y]) => [x * 0.82, y * 0.82]).concat([[-0.054, 0.041]]).slice(1);
  const m = assemble([turned(prof, color, { nu: 64, nv: 14, from, to, tweak: hang }), turned(prof, color, { nu: 48, nv: 6, from, to, tweak: inner, flip: true }),
    grid(1, 14, (u, v) => { const [r0, y] = f(v), r = hang(r0, y, to)[0] - u * th; return [Math.sin(to) * r, y, Math.cos(to) * r, u * th, y]; }, color),                        // the cut front edge
    grid(64, 1, (u, v) => { const a = lerp(from, to, u), r = hang(prof[0][0], prof[0][1], a)[0] - v * th; return [Math.sin(a) * r, prof[0][1], Math.cos(a) * r, a * 0.37, v * th]; }, color, { flip: true }),   // the hem
    turned(collar, color, { nu: 44, nv: 8, from: 0.3, to: TAU - 0.3, tweak: wing, flip: true }), cutOut(pocket, { thick: 0.016, color, kind: 'cloth', bend: onPocket }),
    sewn(path.flatMap((p, i) => (path[i + 1] ? [0, 0.34, 0.67].map((k) => onPocket(lerp(p[0], path[i + 1][0], k), lerp(p[1], path[i + 1][1], k), 0.012)) : [])), thread),
    sewn(between(16, 0.22, 0.74, (y) => on(to - 0.07, y)), thread), sewn(between(46, from + 0.6, to - 0.07, (a) => on(a, 0.228)), thread),
    sewn(between(28, 0.36, TAU - 0.36, (a) => { const [r, y] = wing(...cf(0.84), a, 0.84); return [Math.sin(a) * (r + 0.006), y + 0.004, Math.cos(a) * (r + 0.006)]; }), thread)], 'felt', { wobble: 0.004, grain: 6, seed, hairs: { n: 1300, len: 0.015, w: 0.0017 } });
  const disc = grid(14, 3, (u, v) => { const k = Math.round(v * 3), r = [0, 0.027, 0.033, 0.029][k]; return [Math.cos(u * TAU) * r, Math.sin(u * TAU) * r, [0.013, 0.013, 0.006, -0.004][k], r, u]; }, button, { ring: true, flip: true });
  const buttons = assemble([0.34, 0.47, 0.6].flatMap((y) => { const a = to - 0.2, at = on(a, y, 0.006), tilt = y > 0.55 ? -0.35 : -0.15, put = (q, z = 0) => shift(shift(q, [0, 0, 0], [0, 0, z]), at, [tilt, a - TAU, 0]); return [put(disc), ...[0.75, -0.75].map((z) => put(strand([[-0.013, 0, 0.013], [0, 0, 0.018], [0.013, 0, 0.013]], 0.004, thread, { sides: 4, seg: 3 }), z))]; }), 'card', { wobble: 0.001, seed });
  return group('felt coat', size, m, buttons);
}
// feltSleeve: goes over the kit's arm (origin at the shoulder). part: 'upper' (to the elbow) or 'fore' (origin at the elbow), so it bends; without one, a straight arm's.
export function feltSleeve({ color = P.sky, thread = P.cream, seed = 1, part = null } = {}) {
  const o = { wobble: 0.003, seed, hairs: { n: part ? 130 : 220, len: 0.014, w: 0.0017 } }, cuff = part === 'fore' ? 0.155 : 0;
  if (part === 'upper') return assemble([turned([[0, -0.25], [0.05, -0.236], [0.086, -0.18], [0.094, -0.1], [0.072, 0.01], [0, 0.056]], color, { nu: 22, nv: 12 })], 'felt', o);
  return assemble([turned([[0.082, cuff - 0.285], [0.096, cuff - 0.2], ...(part ? [[0.09, 0], [0.056, 0.07], [0, 0.09]] : [[0.094, -0.1], [0.07, 0.01], [0, 0.048]])], color, { nu: 22, nv: 10 }), turned([[0.066, cuff - 0.28], [0.082, cuff - 0.285]], color, { nu: 22, nv: 1 }),
    sewn(between(16, 0, TAU, (a) => [Math.sin(a) * 0.093, cuff - 0.255, Math.cos(a) * 0.093]), thread, 0.005)], 'felt', o);
}

/* ---------- wool ---------- */
// A knitted band along a path: at(v) gives { c: centre, n: the way it faces, b: across it }. w wide, t thick. craftUV counts stitches and rows.
function knitted(at, length, w, t, color, { gauge = 0.034, closed = false, nv = 40, sides = 16 } = {}) {
  const across = 2 * Math.round((w + t) * 1.75 / gauge / 2), rows = Math.max(1, Math.round(length / (gauge * 0.78)));
  return grid(sides, nv, (u, v) => {
    const { c, n, b } = at(v), a = u * TAU, S = Math.sin(a), K = Math.cos(a), end = closed ? 1 : Math.min(1, Math.sqrt(Math.min(v, 1 - v) * nv / 2 + 0.25));
    const x = Math.sign(S) * Math.abs(S) ** 0.7 * w / 2, z = Math.sign(K) * Math.abs(K) ** 0.8 * t / 2 * end;
    return [0, 1, 2].map((k) => c[k] + b[k] * x + n[k] * z).concat(u * across, v * rows);
  }, typeof color === 'function' ? (u, v) => color(v * rows) : color, { ring: true, flip: true });
}
// knitScarf: a chunky striped scarf for a person: person.body.add(knitScarf()). stripe: a second colour or null. out: how far it stands off the chest (0.05 over a coat).
export function knitScarf({ color = P.accent, stripe = P.cream, out = 0, size = 1, seed = 1 } = {}) {
  const paint = stripe ? (row) => (Math.floor(row / 3 + 1e-6) % 3 === 2 ? stripe : color) : color, R = 0.212 + out * 0.6, ends = []; let parts = [];
  const ring = [knitted((v) => { const a = v * TAU, s = Math.sin(a), c = Math.cos(a); return { c: [s * R, 0.79 - 0.02 * c, c * R], n: [s, 0.35, c], b: [-s * 0.3, 1, -c * 0.3] }; }, TAU * R, 0.115, 0.068, paint, { closed: true, nv: 56 })], wool = (list, n) => assemble(list, 'wool', { wobble: 0.006, grain: 6, seed, hairs: { n, len: 0.022, w: 0.002 } });
  const tail = (pts, k0) => {
    parts = []; const c = new THREE.CatmullRomCurve3(pts.map(V3)), end = pts[pts.length - 1];
    parts.push(knitted((v) => { const q = c.getPointAt(v), d = c.getTangentAt(v), b = new THREE.Vector3(1, 0, -q.x * 1.2).normalize(), n = d.clone().cross(b).normalize(); return { c: q.toArray(), n: n.toArray(), b: b.toArray() }; }, c.getLength(), 0.105, 0.05, paint, { nv: 26 }));
    for (let i = 0; i < 6; i++) { const x = end[0] + (i - 2.5) * 0.018, z = end[2] - (x - end[0]) * end[0] * 1.2, k = (noise(i * 3.1, k0, 0, seed) - 0.5) * 0.03; parts.push(strand([[x, end[1] + 0.012, z], [x + k * 0.4, end[1] - 0.035, z + 0.004], [x + k, end[1] - 0.075 - Math.abs(k), z]], 0.0085, i % 2 && stripe ? stripe : color, { seg: 6 })); }
    ends.push(loose(pts[0], wool(parts, 110), { dir: [end[0] - pts[0][0], end[1] - pts[0][1], end[2] - pts[0][2]], len: c.getLength(), in: [0, 0, -1] }));
  };
  tail([[0.02, 0.79, 0.222 + out], [0.075, 0.715, 0.272 + out], [0.1, 0.6, 0.302 + out], [0.104, 0.45, 0.328 + out]], 1);
  tail([[-0.01, 0.78, 0.225 + out], [-0.045, 0.71, 0.262 + out], [-0.066, 0.62, 0.288 + out], [-0.072, 0.54, 0.302 + out]], 2);
  return group('knitted scarf', size, wool(ring, 200), ...ends);
}
// knitHat: a ribbed hat with a turned-up edge and a yarn pompom (pom: a colour, or null). Origin as feltHat.
export function knitHat({ color = P.accent, cuff = color, pom = P.cream, size = 1, seed = 1 } = {}) {
  const body = turned([[0.262, 0.08], [0.266, 0.14], [0.246, 0.215], [0.18, 0.285], [0.08, 0.325], [0, 0.33]], color, { nu: 40, nv: 14, uv: (u, v) => [u * 36, v * 13] });
  const brim = turned([[0.25, 0.145], [0.284, 0.148], [0.298, 0.1], [0.29, 0.052], [0.25, 0.048]], cuff, { nu: 72, nv: 8, flip: true, uv: (u, v) => [u * 36, v * 7], tweak: (q, y, a) => [q + 0.007 * Math.cos(a * 36), y] });
  const ball = pom && assemble([orb(0.07, 16, 10, pom, null, { side: SIDE.hair })], 'wool', { seed, hairs: { n: 1100, len: 0.062, w: 0.0085, lie: 0.35, curl: 0.35, all: true } }); if (ball) ball.position.set(0, 0.375, -0.01); const pompom = ball && loose([0, 0.32, 0], ball, { dir: [0, 1, 0], len: 0.12, beat: 3, hang: 0, max: 0.5 });
  const g = group('knitted hat', size, assemble([body, brim], 'wool', { wobble: 0.006, grain: 6, seed, hairs: { n: 380, len: 0.022, w: 0.002 } }), pompom); g.rotation.x = -0.12; return g;
}
// yarnBall: a wound ball with a loose end trailing off. Origin on the ground, 0.4 across.
export function yarnBall({ color = P.roof, size = 1, seed = 1 } = {}) {
  const r = rng(seed), parts = [shift(orb(0.172, 18, 12, shade(color, -0.3), null, { side: SIDE.hair }), [0, 0.2, 0])];
  for (let k = 0; k < 4; k++) { const e = [r() * 3, r() * 6, r() * 3]; for (let i = 0; i < 8; i++) { const h = (i - 3.5) * 0.034, R = Math.sqrt(0.19 ** 2 - h * h) - 0.004 + k * 0.0035; parts.push(shift(strand(round(12, (a, j) => [Math.cos(a) * R, h + 0.008 * Math.sin(j * 2 + i), Math.sin(a) * R]), 0.0165, color, { closed: true, seg: 26 }), [0, 0.2, 0], e)); } }
  parts.push(strand([[0.12, 0.05, 0.13], [0.2, 0.018, 0.2], [0.34, 0.018, 0.17], [0.44, 0.018, 0.26], [0.58, 0.018, 0.22]], 0.0165, color, { seg: 22 }));
  return group('ball of yarn', size, assemble(parts, 'wool', { wobble: 0.003, seed }));
}

/* ---------- cotton wool ---------- */
// cottonWool: teased-out cotton for clouds, smoke, snow and sheep. puffs: [[x, y, z, radius], ...]. Centred.
export function cottonWool({ puffs = [[-0.34, -0.02, 0, 0.24], [0, 0.07, 0.02, 0.33], [0.35, -0.01, -0.02, 0.26], [0.12, -0.06, 0.14, 0.22]], color = '#f7f3ec', size = 1, seed = 1 } = {}) {
  const parts = puffs.map(([x, y, z, r], k) => shift(orb(r, 22, 14, color, (d) => r * (0.86 + 0.3 * noise(d[0] * 2.6 + k * 5 + 9, d[1] * 2.6 + 9, d[2] * 2.6 + 9, seed))), [x, y, z])), n = Math.min(4000, Math.round(puffs.reduce((a, p) => a + p[3] * p[3], 0) * 9500));
  return group('cotton wool', size, assemble(parts, 'fluff', { wobble: 0.02, grain: 5, boil: 0.5, seed, hairs: { n, len: 0.07, w: 0.0024, curl: 1.8, lie: 0.8 } }));
}

/* ---------- wire ---------- */
// wireTree: lengths of wire twisted into a trunk and let go one by one as branches, each end curled round a pair of pliers. leaves: paper leaves in this colour, or null. About 1.2 tall.
export function wireTree({ color = '#c98a5b', leaves = P.leaf, n = 9, h = 1.2, size = 1, seed = 1 } = {}) {
  const r = rng(seed), wires = [], cut = [], leaf = [[0, 0], [0.032, 0.035], [0.04, 0.08], [0.024, 0.125], [0, 0.16], [-0.024, 0.125], [-0.04, 0.08], [-0.032, 0.035]];
  for (let i = 0; i < n; i++) {
    const a0 = i / n * TAU, leave = lerp(0.36, 0.72, i / (n - 1)) * h, a1 = i * 2.4 + r() * 0.5, reach = lerp(0.46, 0.2, i / (n - 1)) * h * (0.85 + r() * 0.3), dx = Math.cos(a1), dz = Math.sin(a1), R = 0.055 + r() * 0.02;
    const pts = [[Math.cos(a0) * 0.2, 0.011, Math.sin(a0) * 0.2], [Math.cos(a0) * 0.11, 0.014, Math.sin(a0) * 0.11]];
    for (let y = 0.07; y < leave; y += 0.075) pts.push([Math.cos(a0 + y * 9) * 0.03, y, Math.sin(a0 + y * 9) * 0.03]);
    pts.push([dx * reach * 0.4, leave + reach * 0.26, dz * reach * 0.4], [dx * reach * 0.8, leave + reach * 0.55, dz * reach * 0.8]);
    for (let k = 0; k < 9; k++) { const b = k * 0.85 - 0.6, q = R * (1 - k / 11), s = reach + Math.sin(b) * q; pts.push([dx * s, leave + reach * 0.75 + R - Math.cos(b) * q, dz * s]); }
    wires.push(strand(pts, 0.0115, color, { plain: true, seg: pts.length * 5, sides: 6 }));
    if (leaves) for (let k = 0; k < 4; k++) {
      const f = 0.45 + k * 0.2, c = k % 2 ? leaves : shade(leaves, 0.2);
      cut.push(shift(cutOut(leaf, { thick: 0.004, split: 1, color: c, edge: shade(c, 0.5), bend: (x, y, z) => [x, y, z + Math.abs(x) * 0.7 + y * y * 1.6] }), [dx * reach * f, leave + reach * (f * 0.72) + 0.01, dz * reach * f], [(r() - 0.5) * 0.8, r() * TAU, (k % 2 ? 1 : -1) * (0.6 + r() * 0.6)], 0.75 + r() * 0.5));
    }
  }
  for (const y of [0.1, 0.3 * h]) wires.push(strand(Array.from({ length: 22 }, (_, i) => [Math.cos(i * 0.95) * 0.046, y + i * 0.0036, Math.sin(i * 0.95) * 0.046]), 0.0085, color, { plain: true, seg: 80 }));   // bound where it might untwist
  return group('wire tree', size, assemble(wires, 'wire', { wobble: 0.004, grain: 5, boil: 0.35, seed }), cut.length ? assemble(cut, 'paper', { wobble: 0.002, boil: 0.5, seed }) : null);
}
// wireGlasses: round spectacles bent from wire, fitted to the kit's person: person({ glasses: true }), or head.add(wireGlasses()).
export function wireGlasses({ color = '#b9803f', r = 0.066, size = 1, seed = 1 } = {}) {
  const x = 0.097, y = 0.008, z = 0.245, w = 0.0068, o = { plain: true, sides: 6 }, parts = [];
  for (const s of [-1, 1]) {
    parts.push(strand(round(14, (a) => { const q = s * x + Math.cos(a) * r; return [q, y + Math.sin(a) * r * 0.96, z - q * q * 1.5]; }), w, color, { ...o, closed: true, seg: 34 }));
    parts.push(strand([[s * (x + r), y + 0.012, 0.205], [s * 0.2, y + 0.018, 0.17], [s * 0.25, y + 0.014, 0.05], [s * 0.256, y, -0.03], [s * 0.24, y - 0.05, -0.065]], w, color, { ...o, seg: 20 }));
  }
  parts.push(strand([[-x + r, y + 0.014, z - 0.002], [-0.018, y + 0.034, z + 0.008], [0.018, y + 0.034, z + 0.008], [x - r, y + 0.014, z - 0.002]], w, color, { ...o, seg: 14 }));
  return group('wire glasses', size, assemble(parts, 'wire', { wobble: 0.0016, grain: 12, boil: 0.2, seed }));
}

/* ---------- paper, card and cloth ---------- */
const SIGNS = new Map();
function lettering(text, w, h, ink, seed) {                                           // words in marker pen, on white: it multiplies the paper's colour
  const key = [text, w, h, ink, seed].join('|'); if (SIGNS.has(key)) return SIGNS.get(key);
  const cv = document.createElement('canvas'), W = cv.width = 768, H = cv.height = Math.round(768 * h / w), g = cv.getContext('2d'), r = rng(seed + 5), lines = String(text).split('\n');
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = g.strokeStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const font = (px) => { g.font = `900 ${px}px "Arial Rounded MT Bold", "Trebuchet MS", system-ui, sans-serif`; };
  let px = H * 0.74 / lines.length; font(px); const wide = Math.max(...lines.map((l) => g.measureText(l).width * 1.06)); if (wide > W * 0.8) { px *= W * 0.8 / wide; font(px); }
  lines.forEach((l, i) => {
    const y = H / 2 + (i - (lines.length - 1) / 2) * px * 1.04;
    if (!/^[\x20-\x7e -ɏ]*$/.test(l)) { g.fillText(l, W / 2, y); return; }          // scripts whose letters join are written in one go
    let x = W / 2 - g.measureText(l).width * 1.06 / 2;
    for (const ch of l) { const a = g.measureText(ch).width * 1.06; g.save(); g.translate(x + a / 2, y + (r() - 0.5) * px * 0.09); g.rotate((r() - 0.5) * 0.14); g.lineWidth = px * 0.035; g.strokeText(ch, 0, 0); g.fillText(ch, 0, 0); g.restore(); x += a; }
  });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; SIGNS.set(key, t); return t;
}
// Scissors never cut straight: a rectangle whose sides wander a little.
const snipped = (w, h, seed, k = 0.012) => { const r = rng(seed), c = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]; return c.flatMap((p, i) => [0, 1, 2, 3].map((j) => p.map((v, e) => lerp(v, c[(i + 1) % 4][e], j / 4) + (r() - 0.5) * k))); };
// paperSign: words on paper, taped to a piece of cardboard box. kind: stand (on a stick, base at y 0) or board (just the board, centred, to hang or lean). \n starts a new line.
export function paperSign({ text = 'OPEN', w = 0.84, h = 0.5, paper = P.cream, ink = P.ink, card = '#b98a5c', tape = '#e9d9a8', kind = 'stand', size = 1, seed = 1 } = {}) {
  const y0 = kind === 'stand' ? 0.62 + h / 2 : 0, pw = w * 0.86, ph = h * 0.78, parts = [shift(cutOut(snipped(w, h, seed, 0.02), { thick: 0.034, color: card, kind: 'card' }), [0, y0, 0])];
  if (kind === 'stand') parts.push(shift(cutOut([[-0.034, 0], [0.034, 0], [0.034, y0], [-0.034, y0]], { thick: 0.02, color: '#d9b384', kind: 'cloth' }), [0, 0, -0.028]));
  const curl = (x, y, z) => { const k = Math.max(0, x / pw + y / ph - 0.62); return [x - k * k * 0.1, y - k * k * 0.1, z + k * k * 0.75 + 0.006 * Math.sin(x * 9 + seed)]; };      // one corner has come away
  const sheet = shift(cutOut(snipped(pw, ph, seed + 3), { thick: 0.005, color: paper, split: 3, bend: curl }), [0, y0, 0.026]);
  const tapes = [[-1, 1, 0.75], [-1, -1, -0.75], [1, -1, 0.7]].map(([x, y, a], i) => shift(cutOut(snipped(0.17, 0.052, seed + i, 0.008), { thick: 0.003, color: tape, split: 1 }), [x * pw * 0.485, y0 + y * ph * 0.485, 0.037], [0, 0, a]));
  const front = sheet.u.findIndex((v, i) => i % 3 === 2 && v === SIDE.paperEdge) / 3 | 0, uv = (p, u) => { const out = new Float32Array(p.length / 3 * 2).fill(0.01); for (let i = 0; i < front / 2; i++) { out[i * 2] = u[i * 3] / pw + 0.5; out[i * 2 + 1] = u[i * 3 + 1] / ph + 0.5; } return out; };   // only the front is written on
  const face = shady(new THREE.Mesh(join([sheet, ...tapes], { wobble: 0.002, boil: 0.5, seed, uv }), matFor('paper', 'sign|' + [text, w, h, ink, seed].join('|')))); face.material.map = lettering(text, pw, ph, ink, seed);
  return group('paper sign', size, assemble(parts, 'card', { wobble: 0.003, boil: 0.25, seed }), face);
}
// bunting: living, a sagging string of triangles folded over the string, swinging a little. mat: paper, felt, fabric or fabric({ check }).
export function bunting({ from = [-2, 2, 0], to = [2, 2, 0], sag = 0.4, n = 12, colors = [P.roof, P.cream, P.accent, P.leaf, P.sky], mat = 'paper', w = 0.24, h = 0.3, cord = P.cream, seed = 1 } = {}) {
  const A = V3(from), B = V3(to), at = (u) => A.clone().lerp(B, u).setY(lerp(A.y, B.y, u) - sag * 4 * u * (1 - u)), soft = mat !== 'paper' && mat !== 'card', kind = soft ? 'cloth' : 'paper', turn = -Math.atan2(B.z - A.z, B.x - A.x);
  const flag = cutOut([[-w / 2, 0.012], [w / 2, 0.012], [0.008, -h], [-0.008, -h]], { thick: soft ? 0.014 : 0.004, color: '#ffffff', split: 3, kind, bend: (x, y, z) => [x, y, z + (soft ? 0.02 * Math.sin(x * 16 + y * 5) * Math.min(1, -y / h + 0.1) : 0.35 * x * x + 0.16 * y * y)] });
  const fold = cutOut([[-w / 2, 0], [w / 2, 0], [w / 2 - 0.02, -0.045], [-w / 2 + 0.02, -0.045]], { thick: soft ? 0.012 : 0.004, color: '#e6e0da', split: 1, kind, bend: (x, y, z) => [x, y + 0.012, z + 0.016 - y * 0.1 + (soft ? 0 : 0.35 * x * x)] });
  const thread = soft ? sewn(between(8, -w / 2 + 0.03, w / 2 - 0.03, (x) => [x, -0.02, 0.028]), '#ffffff', 0.004) : [];
  const im = shady(new THREE.InstancedMesh(join([flag, fold, thread], { wobble: 0.004, boil: 0.6, seed, hairs: mat === 'felt' ? { n: 90, len: 0.015, w: 0.0018 } : null }), matFor(mat), n)); im.morphTargetInfluences = [0, 0, 0]; im.frustumCulled = false;
  for (let i = 0; i < n; i++) im.setColorAt(i, C3.set(colors[i % colors.length]));
  const g = group('bunting', 1, im, assemble([strand(between(13, 0, 1, (u) => at(u).toArray()), 0.011, cord, { seg: 72 })], 'wool', { wobble: 0.003, boil: 0.2, seed }));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), one = new THREE.Vector3(1, 1, 1);
  g.tick = (t) => { for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, s = at(u + 0.01).sub(at(u - 0.01)); e.set(wave(t, 2.6, 0.16, i * 0.13 + seed) + wave(t, 1.1, 0.05, i * 0.37), turn, Math.atan2(s.y, Math.hypot(s.x, s.z))); im.setMatrixAt(i, m4.compose(at(u), q.setFromEuler(e), one)); } im.instanceMatrix.needsUpdate = true; };
  g.tick(0); return g;
}
// tableCloth: a round cloth over a table, falling in folds. Origin at the middle of the table top; r: the table's radius. check: a second colour woven in, or null.
export function tableCloth({ r = 0.45, drop = 0.24, color = P.cream, check = P.roof, checkSize = 0.13, folds = 9, size = 1, seed = 1 } = {}) {
  const at = (u, v) => {
    const a = u * TAU, q = v * (r + drop), over = Math.max(0, q - r), k = over / drop, f = Math.cos(a * folds + Math.sin(a * 2 + seed) * 0.8), out = Math.min(q, r) + 0.014 * smooth(0, 0.04, over) + (0.016 + 0.05 * f) * k;
    return [Math.sin(a) * out, 0.012 - smooth(0, 0.05, over) * 0.008 - over * 0.96, Math.cos(a) * out, Math.sin(a) * q, Math.cos(a) * q];
  };
  const hem = between(73, 0, 1, (u) => { const p = at(u, 0.965), l = 1 + 0.005 / Math.hypot(p[0], p[2]); return [p[0] * l, p[1], p[2] * l]; });
  return group('table cloth', size, assemble([grid(108, 22, (u, v) => at(u, v ** 0.8), color, { ring: true, flip: true }), sewn(hem, shade(color, 0.3), 0.0042)], fabric({ check, size: checkSize }), { wobble: 0.005, grain: 5, boil: 0.25, seed }));
}
