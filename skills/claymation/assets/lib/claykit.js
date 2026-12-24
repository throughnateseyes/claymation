// claykit.js: the plumbing for claymation scenes in three.js r160.
// Sculpting (model, scatter, land), the clay material, the stepped clock, light, lens, film and video export.
// Everything that moves is a pure function of time, so any frame can be rendered again exactly.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { soundFor } from './clay-sound.js';
import { say, nods, listens } from './clay-acting.js';
import { swing } from './clay-swing.js';
import { batcher } from './clay-batch.js';

export { THREE };

/* ---------- geometry ---------- */
// Split every edge longer than `max`. Each edge is judged on its own length, so both triangles that share it agree and no crack opens.
function subdivide(geo, max) {
  const P = (geo.index ? geo.toNonIndexed() : geo).attributes.position; let tris = [];
  for (let i = 0; i < P.count; i += 3) tris.push([0, 1, 2].map((k) => [P.getX(i + k), P.getY(i + k), P.getZ(i + k)]));
  const mid = (a, b) => a.map((v, i) => (v + b[i]) / 2), long = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > max;
  for (let n = 0; n < 4; n++) {
    const next = []; let split = false;
    for (let [a, b, c] of tris) {
      let e = [long(a, b), long(b, c), long(c, a)]; const k = e.filter(Boolean).length;
      if (!k) { next.push([a, b, c]); continue; }
      split = true;
      if (k === 3) { const x = mid(a, b), y = mid(b, c), z = mid(c, a); next.push([a, x, z], [x, b, y], [z, y, c], [x, y, z]); continue; }
      while (k === 1 ? !e[0] : e[2]) { [a, b, c] = [b, c, a]; e = [e[1], e[2], e[0]]; }       // turn it so the split edges come first
      const x = mid(a, b);
      if (k === 1) next.push([a, x, c], [x, b, c]);
      else { const y = mid(b, c); next.push([x, b, y], [a, x, y], [a, y, c]); }
    }
    tris = next; if (!split) break;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(2), 3));
  g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(tris.length * 6), 2));
  return g;
}

/* ---------- maths ---------- */
export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const lin = (a, b, x) => clamp01((x - a) / (b - a));
export const smooth = (a, b, x) => { const t = lin(a, b, x); return t * t * (3 - 2 * t); };
export const bump = (a, b, c, d, x) => smooth(a, b, x) * (1 - smooth(c, d, x));
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const overshoot = (t) => { const c = 1.9; return t <= 0 ? 0 : t >= 1 ? 1 : 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
export function rng(seed = 1) {
  let s = seed | 0;
  return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function hash3(x, y, z, s) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177) ^ Math.imul(s, 1103515245);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
const mix3 = (h) => { h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };   // the end of hash3
export function noise(x, y = 0, z = 0, s = 0) {                                       // hash3 at the eight corners, its products shared: a build calls this millions of times
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const X0 = Math.imul(xi, 374761393), X1 = Math.imul(xi + 1, 374761393), Y0 = Math.imul(yi, 668265263), Y1 = Math.imul(yi + 1, 668265263), S = Math.imul(s, 1103515245);
  const Z0 = Math.imul(zi, 1274126177) ^ S, Z1 = Math.imul(zi + 1, 1274126177) ^ S, A = Y0 ^ Z0, B = Y1 ^ Z0, C = Y0 ^ Z1, D = Y1 ^ Z1;
  const a0 = mix3(X0 ^ A), b0 = mix3(X0 ^ B), a = a0 + (mix3(X1 ^ A) - a0) * u, b = b0 + (mix3(X1 ^ B) - b0) * u, n = a + (b - a) * v;
  if (w === 0) return n;                                                              // a flat picture (wood grain): the far four corners do not count
  const c0 = mix3(X0 ^ C), d0 = mix3(X0 ^ D), c = c0 + (mix3(X1 ^ C) - c0) * u, d = d0 + (mix3(X1 ^ D) - d0) * u, f = c + (d - c) * v;
  return n + (f - n) * w;
}
export const fbm = (x, y, z, s = 0) => noise(x, y, z, s) * 0.62 + noise(x * 2.03, y * 2.03, z * 2.03, s + 7) * 0.28 + noise(x * 4.1, y * 4.1, z * 4.1, s + 13) * 0.1;

/* ---------- shared look controls: every clay material reads these ---------- */
const U = { prints: { value: 1 }, colour: { value: 1 }, fuzz: { value: 1 }, wax: { value: 1 }, thumb: { value: 0.6 }, amb: { value: 1 },
  bounce: { value: null }, bouncePos: { value: null }, bounceOn: { value: 0 }, bounceVP: { value: new THREE.Matrix4() }, bounceRes: { value: new THREE.Vector2(1, 1) } };
// Light bounced off nearby clay, traced by clay-bounce.js for final renders: it sets these, and every clay surface adds it.
export const bounceLight = { tex: U.bounce, pos: U.bouncePos, on: U.bounceOn, vp: U.bounceVP, res: U.bounceRes };
// Two switches for the stage to set with the quality tier. clayDetail: the extra hand work (tool marks, ragged seams, cracks, light through
// thin clay): 1 draws it, 0 is the plain clay for weak devices, whose shader then never contains it. clayCrease: how strongly the baked
// shadow in the joins shows, 0 to 1: 1 where there is no ambient occlusion pass, 0 where there is, or joins go dark twice.
// Left unset, the first material compiled asks pickTier.
let detail = null, crease = null, plain = false;                                      // plain: some material was compiled without the hand work
export const clayDetail = { get value() { return detail ?? 0; }, set value(v) { detail = v; if (v && plain) { plain = false; MATS.forEach((m) => { m.needsUpdate = true; }); } } };
export const clayCrease = { get value() { return crease ?? 0; }, set value(v) { crease = v; } };
const MATS = new Map();
const GLOWS = new Set();

/* ---------- sculpting ---------- */
const KEEP = new Set(['position', 'color', 'clayAxis', 'clayWeld', 'clayTwo']);   // [realism]
function tidy(geo) {
  const quick = weldExact(geo); if (quick) return quick;
  const g = geo.clone();
  for (const k of Object.keys(g.attributes)) if (!KEEP.has(k)) g.deleteAttribute(k);   // [realism] keeps the roll axis and weld marks too
  g.morphAttributes = {};
  return mergeVertices(g, 1e-4);
}

// tidy() without the text keys: the same vertices, kept in the same order, joined by the same rounding as mergeVertices(g, 1e-4),
// so the result is byte for byte the same and about ten times quicker. Null for packed or interleaved data (then the slow way).
function weldExact(geo) {
  const names = Object.keys(geo.attributes).filter((k) => KEEP.has(k)), src = names.map((k) => geo.attributes[k]);
  if (!src.length || src.some((a) => a.isInterleavedBufferAttribute || a.normalized || !a.array)) return null;
  const I = geo.index?.array, P = geo.attributes.position, n = I ? geo.index.count : P.count, w = src.reduce((t, a) => t + a.itemSize, 0);
  const mul = Math.pow(10, Math.log10(1 / 1e-4)), add = 1e-4 * 0.5 * mul, K = new Int32Array(P.count * w);   // each vertex as whole numbers
  for (let a = 0, at = 0; a < src.length; a++) { const A = src[a].array, z = src[a].itemSize; for (let i = 0, j = 0; i < P.count; i++) for (let k = 0; k < z; k++, j++) K[i * w + at + k] = A[j] * mul + add; at += z; }
  let cap = 16; while (cap < P.count * 2) cap *= 2;
  const table = new Int32Array(cap).fill(-1), same = new Int32Array(P.count).fill(-1), from = [], idx = new Array(n);
  for (let q = 0; q < n; q++) {
    const i = I ? I[q] : q;
    if (same[i] < 0) {
      let h = 0; for (let k = 0; k < w; k++) h = Math.imul(h ^ K[i * w + k], 1540483477) ^ (h >>> 15);
      for (h &= cap - 1; ; h = (h + 1) & (cap - 1)) {
        const e = table[h]; if (e < 0) { table[h] = same[i] = from.length; from.push(i); break; }
        const o = from[e] * w; let k = 0; while (k < w && K[o + k] === K[i * w + k]) k++;
        if (k === w) { same[i] = e; break; }
      }
    }
    idx[q] = same[i];
  }
  const g = new THREE.BufferGeometry(); g.name = geo.name; g.userData = geo.userData; g.groups = geo.groups.map((r) => ({ ...r })); g.drawRange = { ...geo.drawRange };
  g.boundingBox = geo.boundingBox?.clone() ?? null; g.boundingSphere = geo.boundingSphere?.clone() ?? null;
  src.forEach((a, s) => { const z = a.itemSize, A = a.array, out = new A.constructor(from.length * z); for (let i = 0; i < from.length; i++) for (let k = 0; k < z; k++) out[i * z + k] = A[from[i] * z + k]; g.setAttribute(names[s], new THREE.BufferAttribute(out, z)); });
  return g.setIndex(idx);
}

// geometry.computeVertexNormals() on the bare arrays: the same sums and the same rounding, about five times quicker.
function normals(g) {
  if (!g.index) { g.computeVertexNormals(); return g; }
  const P = g.attributes.position.array, I = g.index.array, N = new Float32Array(P.length);
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, x = P[b], y = P[b + 1], z = P[b + 2];
    const cx = P[c] - x, cy = P[c + 1] - y, cz = P[c + 2] - z, ax = P[a] - x, ay = P[a + 1] - y, az = P[a + 2] - z, nx = cy * az - cz * ay, ny = cz * ax - cx * az, nz = cx * ay - cy * ax;
    const a0 = N[a] + nx, a1 = N[a + 1] + ny, a2 = N[a + 2] + nz, b0 = N[b] + nx, b1 = N[b + 1] + ny, b2 = N[b + 2] + nz, c0 = N[c] + nx, c1 = N[c + 1] + ny, c2 = N[c + 2] + nz;
    N[a] = a0; N[a + 1] = a1; N[a + 2] = a2; N[b] = b0; N[b + 1] = b1; N[b + 2] = b2; N[c] = c0; N[c + 1] = c1; N[c + 2] = c2;
  }
  for (let i = 0; i < N.length; i += 3) { const x = N[i], y = N[i + 1], z = N[i + 2], k = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); N[i] = x * k; N[i + 1] = y * k; N[i + 2] = z * k; }
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); return g;
}

export { normals as smoothNormals };                                                 // clay-marks.js reshapes finished models

// Push a clean shape out of true, then store two more hand-touched poses ("boil") and the clean original.
// Morph slots: 0 and 1 are boil poses, 2 is the untouched machine-perfect shape.
export function sculpt(base, { wobble, grain, boil = 0.3, seed = 1 } = {}) {
  const g = base.userData.tidy ? base : tidy(base);   // [realism] mold hands over lumps that are already tidy
  dentable(zeroAttrs(g));   // [realism]
  g.computeBoundingSphere();
  const R = g.boundingSphere.radius || 1;
  const amp = wobble ?? R * 0.035, freq = grain ?? 1.9 / R;
  const src = Float32Array.from(g.attributes.position.array), n = src.length / 3;
  const shape = new Float32Array(src);
  for (let i = 0; i < n; i++) {
    const x = src[i * 3] * freq, y = src[i * 3 + 1] * freq, z = src[i * 3 + 2] * freq;
    shape[i * 3] += (fbm(x, y, z, seed) - 0.5) * 2 * amp;
    shape[i * 3 + 1] += (fbm(x + 19.1, y, z, seed + 1) - 0.5) * 2 * amp;
    shape[i * 3 + 2] += (fbm(x, y + 7.7, z, seed + 2) - 0.5) * 2 * amp;
  }
  g.attributes.position.array.set(shape);
  normals(g); edges(g);
  if (boil > 0) {
    const pose = (k) => {
      const a = new Float32Array(shape), f = freq * 2.4, b = amp * boil * 2;
      for (let i = 0; i < n; i++) {
        const x = src[i * 3] * f, y = src[i * 3 + 1] * f, z = src[i * 3 + 2] * f;
        a[i * 3] += (noise(x, y, z, seed + 100 + k * 31) - 0.5) * b;
        a[i * 3 + 1] += (noise(x + 5.2, y, z, seed + 101 + k * 31) - 0.5) * b;
        a[i * 3 + 2] += (noise(x, y + 3.1, z, seed + 102 + k * 31) - 0.5) * b;
      }
      return a;
    };
    const mp = [], mn = [];
    for (const arr of [pose(1), pose(2), src]) {
      const tmp = new THREE.BufferGeometry();
      tmp.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      tmp.setIndex(g.index);
      normals(tmp);
      mp.push(tmp.attributes.position); mn.push(tmp.attributes.normal);
    }
    g.morphAttributes.position = mp; g.morphAttributes.normal = mn; g.morphTargetsRelative = false;
  }
  g.computeBoundingSphere(); g.computeBoundingBox(); delete g.userData.tidy;   // [realism]
  return g;
}

const lathe = (pts, segs) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(Math.max(0, x), y)), segs);
function drum(rb, rt, h, segs) {
  const b = Math.min(rb, Math.max(rt, 0.001), h) * 0.22, pts = [[0, 0]];
  for (let i = 0; i <= 4; i++) { const a = -Math.PI / 2 + (i / 4) * Math.PI / 2; pts.push([rb - b + Math.cos(a) * b, b + Math.sin(a) * b]); }
  for (let i = 1; i < 4; i++) pts.push([lerp(rb, rt, i / 4), lerp(b, h - b, i / 4)]);
  for (let i = 0; i <= 4; i++) { const a = (i / 4) * Math.PI / 2; pts.push([rt - b + Math.cos(a) * b, h - b + Math.sin(a) * b]); }
  pts.push([0, h]);
  return lathe(pts, segs);
}
// A rounded box with points across its faces (not only its corners), so a wall can be lumpy.
function brick(w, h, l, r, corner, across) {
  const n = corner * 2 + across, g = new THREE.BoxGeometry(w, h, l, n, n, n), P = g.attributes.position, half = [w / 2, h / 2, l / 2];
  const spread = (c, a) => {
    const i = Math.round((c / half[a] + 1) / 2 * n), e = half[a];
    if (i <= corner) return -e + r * i / corner;
    if (i >= n - corner) return e - r * (n - i) / corner;
    return lerp(-e + r, e - r, (i - corner) / across);
  };
  for (let i = 0; i < P.count; i++) {
    const p = [P.getX(i), P.getY(i), P.getZ(i)].map(spread), q = p.map((c, a) => Math.max(-half[a] + r, Math.min(half[a] - r, c)));
    const d = p.map((c, a) => c - q[a]), len = Math.hypot(...d) || 1;
    P.setXYZ(i, ...q.map((c, a) => c + d[a] / len * r));
  }
  return g;
}
// [realism] Per-vertex extras the clay shader reads.
// clayAxis xyz: the way a roll was rolled (length 1), or only a hint of which way tools were pulled (length 0.05). w: the tool, see toolCode.
// clayWeld x: 0..1 near another lump, y: 0..1 how far thumb dents may move the surface (0 where the mesh is too coarse to hold them),
//          z: 0..1 on an outside edge, 0..-1 in the crease beside another lump, w: how thick the lump is, in thumbs (1 is thick: nothing shines through).
// clayTwo, only on marbled lumps: rgb the second clay, w: 1 + ten times the swirl size, rounded, + 0.9 of its share.
function zeroAttrs(g) {
  const n = g.attributes.position.count;
  if (!g.attributes.clayAxis) g.setAttribute('clayAxis', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
  if (!g.attributes.clayWeld) { const w = new Float32Array(n * 4); for (let i = 3; i < w.length; i += 4) w[i] = 1; g.setAttribute('clayWeld', new THREE.BufferAttribute(w, 4)); }
  return g;
}
// Dents need about four points across them, or the surface crumples: judge each vertex by its longest edge against a thumb.
function dentable(g) {
  const P = g.attributes.position.array, I = g.index?.array, W = g.attributes.clayWeld.array, e = new Float32Array(W.length / 4), t = U.thumb.value;
  if (!I) return g;
  const len = (a, b) => (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2;   // squared
  for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const a = I[i + k], b = I[i + (k + 1) % 3], l = len(a, b); if (l > e[a]) e[a] = l; if (l > e[b]) e[b] = l; }
  for (let i = 0; i < e.length; i++) W[i * 4 + 1] = smooth(0.45, 0.2, Math.sqrt(e[i]) / t);
  return g;
}
// Outside edges: where the surface bends hard one way and not the other (a corner, a rim), not where it is simply a small ball.
function edges(g) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index?.array, W = g.attributes.clayWeld.array, n = W.length / 4; if (!I) return g;
  const hi = new Float32Array(n).fill(-1e9), lo = new Float32Array(n).fill(1e9), t = U.thumb.value;
  for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = I[i + k] * 3, b = I[i + (k + 1) % 3] * 3, x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], l = x * x + y * y + z * z; if (l < 1e-12) continue;
    const c = ((N[b] - N[a]) * x + (N[b + 1] - N[a + 1]) * y + (N[b + 2] - N[a + 2]) * z) / l, u = a / 3, v = b / 3;   // one over the radius of the bend
    if (c > hi[u]) hi[u] = c; if (c < lo[u]) lo[u] = c; if (c > hi[v]) hi[v] = c; if (c < lo[v]) lo[v] = c;
  }
  for (let i = 0; i < n; i++) if (W[i * 4 + 2] >= 0) W[i * 4 + 2] = smooth(1.2, 5, (hi[i] - Math.max(0, lo[i])) * t);
  return g;
}
const setAxis = (g, f) => { const n = g.attributes.position.count, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const v = f(i); a[i * 4] = v.x; a[i * 4 + 1] = v.y; a[i * 4 + 2] = v.z; } g.setAttribute('clayAxis', new THREE.BufferAttribute(a, 4)); return g; };
// Which tool finished a lump. 'auto' leaves about a third of them plain and goes by shape: flat things are mostly shaved with a knife,
// turned and round ones mostly smoothed with a finger. Small lumps and heads are never tooled.
const TOOLS = { none: 0, knife: 1, rake: 2, stipple: 3, finger: 4 };
function toolCode(p, g, i, { tool = 'auto', tools = 1, seed = 1 }) {
  let t = p.tool ?? tool, k = p.tools ?? tools;
  if (t === false || !k) return 0;
  if (t === 'auto' || t === true) {
    const s = g.boundingBox.getSize(new THREE.Vector3()).toArray().sort((a, b) => a - b), r = hash3(i, seed, 17, Math.round(s[1] * 100));
    if (s[1] < U.thumb.value * 0.5) return 0;
    if (s[1] > U.thumb.value * 6) k *= 0.6;                                             // a floor or a wall: quieter, or it takes over the picture
    const pick = (...a) => { let q = r; for (let j = 0; j < a.length; j += 2) if ((q -= a[j + 1]) < 0) return a[j]; return 'none'; };
    if (p.box || p.cut || p.roof) t = pick('knife', 0.34, 'finger', 0.16, 'rake', 0.13, 'stipple', 0.12);
    else if (p.ball && s[2] < U.thumb.value * 2) t = 'none';                            // heads: a stroke across a face reads as a wrinkle
    else if (p.ball || p.dome) t = pick('finger', 0.6, 'rake', 0.12); else t = pick('finger', 0.34, 'knife', 0.18, 'rake', 0.16);
  }
  if (!(t in TOOLS)) throw new Error('claykit: no tool ' + t + '. Tools: auto, ' + Object.keys(TOOLS).join(', '));
  return TOOLS[t] ? TOOLS[t] + Math.min(0.95, 0.45 * k) : 0;
}
const markTool = (g, code) => { if (code) { const A = g.attributes.clayAxis.array; for (let i = 3; i < A.length; i += 4) A[i] = code; } };
// Two clays half kneaded together. m: '#hex', or { color, amount (the second clay's share), size (of the swirls, in thumbs) }.
const swirled = (lumps, opts) => (opts.marble || lumps.some((p) => p.marble) ? { marble: true } : {});
function marbled(g, m) {
  const n = g.attributes.position.count, a = new Float32Array(n * 4), c = new THREE.Color(m?.color ?? m ?? '#000000');
  const w = m ? 1 + Math.round(Math.min(9, Math.max(0.1, m.size ?? 1)) * 10) + 0.9 * clamp01(m.amount ?? 0.4) : 1;
  for (let i = 0; i < n; i++) { c.toArray(a, i * 4); a[i * 4 + 3] = w; }
  g.setAttribute('clayTwo', new THREE.BufferAttribute(a, 4));
}
function lumpGeo(p) {
  const d = p.detail ?? 1, seg = (n) => Math.max(5, Math.round(n * d));
  let g, lift = 0, ax = null;                                  // [realism] ax: one roll direction for the whole lump                                             // lift: from the geometry's centre to its base
  if (p.box) {
    const [w, h, l] = p.box, m = Math.min(w, h, l);
    g = brick(w, h, l, p.round ?? m * 0.22, m < 0.12 || d < 0.6 ? 1 : 2, d < 0.6 || m < 0.12 ? 1 : seg(5)); lift = h / 2;
  } else if (p.ball) {
    const [x, y = x, z = x] = [].concat(p.ball);
    g = new THREE.SphereGeometry(1, seg(22), seg(16)); g.scale(x, y, z);
    const big = Math.max(x, y, z); if (big > 1.7 * Math.min(x, y, z)) ax = x === big ? new THREE.Vector3(1, 0, 0) : y === big ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);   // [realism] a long ball was rolled lengthwise
  } else if (p.drum) { const [rb, rt, h] = p.drum; g = drum(rb, rt, h, p.sides ?? seg(24)); ax = new THREE.Vector3(0, 1, 0); }   // [realism]
  else if (p.cone) { const [r, h] = p.cone; g = lathe([[0, 0], [r * 0.92, 0.02 * h], [r, 0.08 * h], [r * 0.72, 0.34 * h], [r * 0.4, 0.66 * h], [r * 0.1, 0.97 * h], [0, h]], p.sides ?? seg(22)); }
  else if (p.dome) {
    const [r, h = r] = p.dome, pts = [[0, 0]];
    for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI / 2; pts.push([Math.cos(a) * r, Math.sin(a) * h]); }
    g = lathe(pts, p.sides ?? seg(26));
  } else if (p.turn) {
    const pts = p.soft ? new THREE.SplineCurve(p.turn.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(p.turn.length * 4).map((q) => [q.x, q.y]) : p.turn;
    g = lathe(pts, p.sides ?? seg(28));
  }
  else if (p.ring) { const [R, r, arc = Math.PI * 2] = p.ring; g = new THREE.TorusGeometry(R, r, 8, seg(40), arc); const ts = seg(40); setAxis(g, (i) => { const u = (i % (ts + 1)) / ts * arc; return { x: -Math.sin(u), y: Math.cos(u), z: 0 }; }); }   // [realism]
  else if (p.roll) {
    const [pts, r, closed = false] = p.roll;
    const c = new THREE.CatmullRomCurve3(pts.map((v) => new THREE.Vector3(...v)), closed, 'centripetal');
    const tube = new THREE.TubeGeometry(c, Math.max(8, Math.round(pts.length * 7 * d)), r, 8, closed);
    setAxis(tube, (i) => tube.tangents[Math.floor(i / 9)]);   // [realism] ridges run along the roll
    if (closed) g = tube;
    else {
      const a = new THREE.SphereGeometry(r, 8, 6), b = a.clone();
      a.translate(...pts[0]); b.translate(...pts[pts.length - 1]);
      g = mergeGeometries([tube, a, b].map((x) => zeroAttrs(tidy(x))));   // [realism]
    }
  } else if (p.roof) {
    const [w, h, l] = p.roof;                                      // a rounded block pinched to a ridge
    g = brick(w, h, l, Math.min(w, h, l) * 0.1, d < 0.6 ? 1 : 2, d < 0.6 ? 1 : seg(5));
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) P.setX(i, P.getX(i) * lerp(1, 0.1, P.getY(i) / h + 0.5));
    lift = h / 2;
  } else if (p.cut) {
    const [outline, depth] = p.cut, b = depth * 0.25;
    const s = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
    g = new THREE.ExtrudeGeometry(s, { depth: depth - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2 });
    g.translate(0, 0, -depth / 2 + b);
    if (d >= 0.6) {                                            // points across the face, so wobble bends it instead of creasing it
      g.computeBoundingBox(); const sz = g.boundingBox.getSize(new THREE.Vector3());
      g = subdivide(g, Math.max(sz.x, sz.y) / 6);
    }
  } else if (p.geo) g = p.geo;
  else throw new Error('claykit: unknown lump ' + JSON.stringify(Object.keys(p)) + '. Use box, ball, drum, cone, dome, turn, ring, roll, roof, cut or geo.');
  g = tidy(g);
  if (!p.roll && !p.ring) {   // [realism] rolled lengthwise, or (short) only the way a tool would be pulled: along the longest side
    const [w, h, l] = p.box ?? [0, 1, 0], far = Math.max(w, h, l), hint = new THREE.Vector3(+(w === far), +(h === far && w !== far), +(l === far && w !== far && h !== far)).multiplyScalar(0.05);
    setAxis(g, () => ax ?? hint);
  }
  zeroAttrs(g);
  g.computeBoundingBox(); const kk = [].concat(p.scale ?? 1), size = g.boundingBox.getSize(new THREE.Vector3()).toArray(), slim = p.roll ? p.roll[1] * 2 : p.ring ? p.ring[1] * 2 : Math.min(...size.map((s, i) => s * Math.abs(kk[i] ?? kk[0])));
  const thick = p.thin === undefined ? clamp01(slim / U.thumb.value) : 0.3 - 0.24 * clamp01(+p.thin) + (p.thin ? 0 : 1); for (let i = 3, W = g.attributes.clayWeld.array; i < W.length; i += 4) W[i] = Math.min(1, thick); g.userData.thin = !!p.thin;   // how much light comes through
  if (lift) g.translate(0, lift, 0);
  const k = [].concat(p.scale ?? 1), rq = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(p.rot ?? [0, 0, 0])));
  g.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(...(p.at ?? [0, 0, 0])), rq,
    new THREE.Vector3(k[0], k[1] ?? k[0], k[2] ?? k[0])));
  const A = g.attributes.clayAxis, v = new THREE.Vector3();   // [realism] turn the roll axis with the lump
  if (p.rot) for (let i = 0; i < A.count; i++) { v.fromBufferAttribute(A, i).applyQuaternion(rq); A.setXYZ(i, v.x, v.y, v.z); }
  return g;
}
// A Map for whole-number keys, several times quicker than the built-in one: weld() looks in 27 cells for every vertex near a join.
class IntMap {
  constructor() { this.n = 0; this.grow(4096); }
  grow(cap) { const k = this.keys, v = this.vals; this.keys = new Int32Array(cap); this.vals = new Array(cap).fill(undefined); this.mask = cap - 1; this.n = 0; if (k) for (let i = 0; i < k.length; i++) if (v[i]) this.set(k[i], v[i]); }
  slot(k) { let i = (Math.imul(k, 1540483477) >>> 12) & this.mask; while (this.vals[i] !== undefined && this.keys[i] !== k) i = (i + 1) & this.mask; return i; }
  get(k) { return this.vals[this.slot(k)]; }
  set(k, v) { if (this.n * 3 > this.mask) this.grow((this.mask + 1) * 4); const i = this.slot(k); if (this.vals[i] === undefined) this.n++; this.keys[i] = k; this.vals[i] = v; }
}
// [realism] Where two lumps meet, real clay shows a pressed seam. Mark each vertex by how close it is to another lump's
// surface (clayWeld 1 at the join, 0 a third of a thumb away) and smear a little of the neighbour's colour into it.
// The distance is to the tangent plane at the nearest vertex of the other lump, so coarse meshes still give a clean seam.
function weld(geos) {
  const w = U.thumb.value * 0.3, inv = 1 / w, cells = new IntMap(), box = [], md = [], P = [], N = [], C = [];
  const key = (x, y, z) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) | 0;
  geos.forEach((g, a) => { g.computeBoundingBox(); md.push(Math.min(...g.boundingBox.getSize(new THREE.Vector3()).toArray())); box.push(g.boundingBox.clone().expandByScalar(w)); P.push(g.attributes.position.array); C.push(g.attributes.color.array); });
  // A thin lump stuck flat on a bigger one (a nose, a window frame) has no light behind it, so nothing shines through.
  const mid = new THREE.Vector3(), back = new THREE.Box3();
  geos.forEach((g, a) => { const W = g.attributes.clayWeld.array; if (W[3] > 0.3 || g.userData.thin) return; box[a].getCenter(mid);
    if (geos.some((_, b) => md[b] > 1.5 * md[a] && back.copy(box[b]).expandByScalar(0.75 * md[a] - w).containsPoint(mid))) for (let i = 3; i < W.length; i += 4) W[i] = 1; });
  const near = geos.map((_, a) => box.map((b, i) => i).filter((i) => i !== a && box[i].intersectsBox(box[a])));
  if (!near.some((x) => x.length)) return;
  geos.forEach((g, a) => { normals(g); N[a] = g.attributes.normal.array; });
  const hot = geos.map((g, a) => { const p = P[a], out = []; if (!near[a].length) return out;
    for (let i = 0; i < p.length; i += 3) for (const b of near[a]) { const B = box[b]; if (p[i] >= B.min.x && p[i] <= B.max.x && p[i + 1] >= B.min.y && p[i + 1] <= B.max.y && p[i + 2] >= B.min.z && p[i + 2] <= B.max.z) { out.push(i); break; } }
    for (const i of out) { const k = key(Math.floor(p[i] * inv), Math.floor(p[i + 1] * inv), Math.floor(p[i + 2] * inv)); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(a, i); }
    return out; });
  const moved = [], step = geos.map((g, a) => { const s = box[a].getSize(new THREE.Vector3()).subScalar(2 * w); return Math.sqrt(2 * (s.x * s.y + s.y * s.z + s.z * s.x) / (P[a].length / 3)); });   // step: about how far apart the points are
  geos.forEach((g, a) => {
    if (!hot[a].length) return;
    const p = P[a], na = N[a], col = C[a], W = g.attributes.clayWeld.array;
    for (const i of hot[a]) {
      const x = p[i], y = p[i + 1], z = p[i + 2], cx = Math.floor(x * inv), cy = Math.floor(y * inv), cz = Math.floor(z * inv);
      let best = 4 * w * w, bl = -1, bi = 0;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        const c = cells.get(key(cx + dx, cy + dy, cz + dz)); if (!c) continue;
        for (let j = 0; j < c.length; j += 2) { const b = c[j]; if (b === a) continue; const q = P[b], k = c[j + 1], e = (x - q[k]) ** 2 + (y - q[k + 1]) ** 2 + (z - q[k + 2]) ** 2; if (e < best) { best = e; bl = b; bi = k; } }
      }
      if (bl < 0) continue;
      const q = P[bl], n = N[bl], qc = C[bl], dist = (x - q[bi]) * n[bi] + (y - q[bi + 1]) * n[bi + 1] + (z - q[bi + 2]) * n[bi + 2];
      const same = Math.abs(col[i] - qc[bi]) + Math.abs(col[i + 1] - qc[bi + 1]) + Math.abs(col[i + 2] - qc[bi + 2]) < 0.05;
      const thin = Math.min(w, 0.25 * Math.min(md[a], md[bl])), reach = Math.min(w, Math.max(thin, Math.min(1.3 * step[a], 3 * thin))), hold = thin / reach;   // a small lump gets a thin seam, not a dark blot, but never thinner than the mesh can draw: then wider and fainter, or its triangles show
      const near1 = (1 - clamp01(dist / reach)) ** 2, k = near1 * (same ? 0.5 : 1) * lerp(0.3, 1, hold);
      W[i / 3 * 4] = Math.max(W[i / 3 * 4], k);
      const turn = 1 - Math.max(0, na[i] * n[bi] + na[i + 1] * n[bi + 1] + na[i + 2] * n[bi + 2]);              // 0: the surfaces run side by side, 1: they meet at a right angle
      W[i / 3 * 4 + 2] = Math.min(W[i / 3 * 4 + 2], -(1 - clamp01(dist / Math.min(w, 0.6 * Math.max(md[a], md[bl])))) * Math.min(1, turn * 1.5));   // the shadow in the join
      // Clay pressed onto clay flares out at the join, more so when both are one colour and a thumb blended them.
      const push = near1 * turn * thin * hold * (same ? 0.45 : 0.22);
      if (push > 1e-5) moved.push(p, i, na[i] * push, na[i + 1] * push, na[i + 2] * push);
      for (let t = 0; t < 3; t++) col[i + t] = lerp(col[i + t], qc[bi + t], 0.2 * k * k);   // a smear of the neighbour's colour
    }
  });
  for (let j = 0; j < moved.length; j += 5) { const p = moved[j], i = moved[j + 1]; p[i] += moved[j + 2]; p[i + 1] += moved[j + 3]; p[i + 2] += moved[j + 4]; }   // after every distance is measured, so the order of the lumps does not matter
}
// Squeeze a list of lumps into one geometry, each keeping its own colour.
// `at` is the lump's base (its centre for ball, ring, roll and cut).
export function mold(lumps, opts = {}) {
  const c = new THREE.Color(), swirl = swirled(lumps, opts).marble;
  const geos = lumps.map((p, i) => {
    const g = lumpGeo(p), n = g.attributes.position.count, col = new Float32Array(n * 3);
    c.set(p.color ?? '#ffffff');
    for (let i = 0; i < n; i++) c.toArray(col, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeBoundingBox(); markTool(g, toolCode(p, g, i, opts)); if (swirl) marbled(g, p.marble ?? opts.marble);
    return g;
  });
  if (geos.length > 1 && opts.welds !== false) weld(geos);   // [realism]
  const merged = geos.length > 1 ? mergeGeometries(geos) : geos[0]; merged.userData.tidy = true; merged.deleteAttribute('normal');   // [realism]
  return sculpt(merged, opts);
}

/* ---------- clay material ---------- */
const GLSL = /* glsl */`
varying vec3 vClay;
varying vec4 vAxis, vWeld;                                                     // clayAxis and clayWeld, see zeroAttrs
#ifdef CLAY_DETAIL
varying vec3 vTan, vBit;                                                       // along and across the pull of a tool, both lying in the surface
#endif
#ifdef CLAY_MARBLE
varying vec4 vTwo;
#endif
uniform float uDetail, uCrease, uBump, uPrints, uColour, uFuzz, uWax, uThumb, uAmb, uKnit;   // uKnit: 1 on knitted wool (hats, scarves, jumpers)
varying vec3 vBW;                                                              // world position, for the traced bounce light
uniform sampler2D uBounce, uBouncePos; uniform float uBounceOn; uniform mat4 uBounceVP; uniform vec2 uBounceRes;
float cHash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
vec3 cHash3(vec3 p){ return fract(sin(vec3(dot(p, vec3(127.1,311.7,74.7)), dot(p, vec3(269.5,183.3,246.1)), dot(p, vec3(113.5,271.9,124.6)))) * 43758.5453); }
float cNoise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  vec4 n = vec4(i.x, i.x + 1., i.x, i.x + 1.) * 12.9898 + vec4(i.yy, i.yy + 1.) * 78.233;                            // the eight corners, four at a time: a quarter of the instructions
  vec4 k = mix(fract(sin(n + i.z * 37.719) * 43758.5453), fract(sin(n + (i.z + 1.) * 37.719) * 43758.5453), f.z);
  k.xy = mix(k.xy, k.zw, f.y); return mix(k.x, k.y, f.x);
}
float cLine(float x, float s){ float i = floor(x), f = x - i; return mix(cHash(vec3(i, s, 1.7)), cHash(vec3(i + 1., s, 1.7)), f*f*(3.-2.*f)); }   // noise along one line: cheap
// [realism] Thumb presses, p in thumbs. On a warped grid about half the cells hold one: a shallow oval dent turned at
// random, with ridges in only part of it, because a real print is rarely complete. x: dent 0..1, y: ridges -1..1.
vec2 cPress(vec3 p, float ridges){
  p = p * 1.25 + sin(p.yzx * 1.9 + sin(p.zxy * 1.3)) * .3;
  vec3 c = floor(p), h = cHash3(c);
  if (h.x > .6) return vec2(0.);
  vec3 d = fract(p) - .5 - (cHash3(c + 7.3) - .5) * .1, ax = normalize(cHash3(c + 3.1) - .5);
  float e = length(d - ax * dot(d, ax) * .3) / (.26 + .07 * h.y);
  if (e >= 1.) return vec2(0.);
  float env = 1. - e * e; env *= env;
  return vec2(env * (.55 + .45 * h.z), ridges * sin(e * 50. + h.y * 6.) * env * smoothstep(-.2, .3, dot(d, ax.zxy) * 3. + h.z - .5));
}
`;
// [realism] The surface height, in thumbs/.6. ax: roll direction (0 if none), pr: cPress, px: pixel size.
const HEIGHT = /* glsl */`
#ifdef CLAY_DETAIL
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
uniform mat4 directionalShadowMatrix[NUM_DIR_LIGHT_SHADOWS];
#endif
// What a tool left behind. p in thumbs, px: a pixel in thumbs, bend: how far the surface turns within a pixel. x: height, y: shade. Strokes live one to a cell of a warped
// grid, like the thumb presses, so most of the surface stays plain; each is turned a little off the pull of the lump.
vec2 cTool(vec3 p, float px, float bend){
  float kind = floor(vAxis.w + .01), k = (vAxis.w - kind) * 2.2; vec2 r = vec2(0.);
  if (kind < .5 || k < .05) return r;
  vec3 T = normalize(vTan + 1e-5), B = normalize(vBit + 1e-5);
  float fine = 1. - smoothstep(.01, .026, px);
  if (kind > 2.5 && kind < 3.5) {                                                       // stipple: a stiff brush dabbed in patches
    vec3 w = sin(p * 1.7 + sin(p.yzx * 2.3) * 1.2); float m = smoothstep(.05, .5, w.x * w.y + w.z * .5) * (1. - smoothstep(.012, .03, px));
    if (m > .01) {
      vec3 q = p * 9. + sin(p.yzx * 6.1) * .55 + sin(p.zxy * 13.7) * .3, c = floor(q), h = cHash3(c), d = q - c - .5 - (h - .5) * .5;
      float e = smoothstep(.2 + .2 * h.y, .04, length(vec2(dot(d, T), dot(d, B)) * vec2(1., 1.25))) * step(.22, h.z) * (.4 + .6 * h.x);
      r = vec2(-e * .55, -e * .1) * m * k;
    }
    return r;
  }
  // one stroke to a cell of a warped grid, three cells in four
  vec3 q = p * (kind > 3.5 ? .66 : .9); q += sin(q.yzx * 1.9) * .22;
  vec3 c = floor(q), g = cHash3(c + kind * 5.), d = fract(q) - .5, w3 = abs(d);
  float a = (g.y - .5) * 1.4, cs = cos(a), sn = sin(a), w = (kind > 3.5 ? .3 : kind > 1.5 ? mix(.13, .24, g.z) : mix(.1, .2, g.z));
  vec2 e = vec2(dot(d, T), dot(d, B)); e = vec2(e.x * cs + e.y * sn, e.y * cs - e.x * sn); e.y += (g.z - .5) * .12 + e.x * e.x * (g.x - .3) * 1.3;   // no two pulls are quite straight
  float u = e.x / .47, v = e.y / w, len = smoothstep(1., .55, abs(u)) * smoothstep(.5, .4, max(w3.x, max(w3.y, w3.z)));
  vec3 h = vec3(g.xy, w); len *= 1. - smoothstep(.06, .2, bend * .5 / w);                // round a tight edge a stroke would be squeezed into a pixel or two
  if (g.x < .74 && len > 0. && abs(v) < 1.6) {
    float av = abs(v), s = clamp(px * 2.2 / h.z, .12, .5), body = smoothstep(1. + s, 1. - s, av), line = (cLine(v * 7., h.y * 40.) - .5) * fine;
    if (kind > 3.5) {                                                                   // a finger drawn along: a broad shallow track with a soft shoulder
      float b = max(0., 1. - v * v); r = vec2(-b * b * .8 + exp(-pow((av - 1.02) * 4., 2.)) * .17 + line * .05 * body, 0.) * len;
    } else if (kind > 1.5) {                                                            // a rake or loop tool: a few grooves side by side, none cut to the same depth
      float n = 2. + floor(h.y * 2.99), x = (v * .5 + .5) * n, g = abs(fract(x) - .5) * 2., tooth = .25 + .75 * cHash(vec3(floor(x), h.xy));
      float gr = smoothstep(.9, .1, g) * tooth * (1. - smoothstep(.2, .6, px * n / h.z)); r = vec2(-gr * .6 + smoothstep(.7, 1., g) * .1 + line * .12, -gr * .05) * body * smoothstep(0., .5, len - .35 * (1. - tooth)) ;
    } else {                                                                            // a knife: one clean wall, a flat floor with drag lines, and the clay it pushed up
      float wall = .3 + .7 * smoothstep(-1., .9, v);
      r = vec2((-wall * .46 + line * .14) * body + exp(-pow((v - 1.16) / (.14 + s * .3), 2.)) * .22, line * .13 * body + body * .03) * len;
    }
  }
  r.y += r.x * .13;                                                                     // low places hold a little shade, whichever way the light falls
  return r * k * (1. - smoothstep(.04, .1, px)) * (1. - .6 * max(0., vWeld.z));           // edges were rounded off afterwards, by hand
}
// How pressed the join is here, 0..1: the line wanders, and here and there a thumb has smoothed it away. No early return: D3D drops the whole program.
float cSeam(vec3 p, float calm){
  float w = vWeld.x;
  if (w > .03) w = clamp(w + (cNoise(p * 7.) - .5) * (.1 + .4 * vWeld.y) * (1. - abs(w * 2. - 1.)), 0., 1.) * mix(.6, 1.06, smoothstep(.3, .52, calm));
  return w;
}
// x: short splits across outside edges and thin bits, where clay dries first. y: crumbs caught beside joins.
vec2 cCrack(vec3 p, float px, float bend){
  vec2 r = vec2(0.); float on = 1. - smoothstep(.008, .016, px), e = max(vWeld.z, (1. - smoothstep(.08, .3, vWeld.w)) * .4), j = vWeld.x * (1. - vWeld.x) * 4.;
  if (on > 0. && e > .25 && uBump > .02) {
    vec3 q = p * 1.7; q += sin(q.zxy * 2.3) * .2; vec3 c = floor(q), h = cHash3(c + 3.), d = fract(q) - .5;
    if (h.x > .7) {
      float a = (h.y - .5) * 1.6, x = dot(d, vBit), y = dot(d, vTan), u = (x * cos(a) + y * sin(a)) / .42, v = y * cos(a) - x * sin(a) + (cLine(u * 5., h.z * 30.) - .5) * .16 + (cLine(u * 17., h.z * 70.) - .5) * .05;
      float w = (1. - u * u) * .042 * (.5 + h.z), q1 = px * 1.7 + bend * .4; r.x = w > 0. ? smoothstep(w + q1, w * .25, abs(v)) * smoothstep(1.3, 2.6, w / q1) * smoothstep(.25, .6, e) : 0.;   // drawn only where it is a few pixels wide: thinner, it would be a dotted line
    }
  }
  if (on > 0. && j > .3) { vec3 q = p * 11., c = floor(q), h = cHash3(c); if (h.x > .88) r.y = (1. - smoothstep(.004, .009, px)) * smoothstep(.2 + .24 * h.y, .02, length(q - c - .5 - (h.zxy - .5) * .2)) * smoothstep(.3, .6, j); }
  return r * on;
}
#endif
#ifdef CLAY_MARBLE
// How much of the second clay shows: folded, stretched swirls, noise looked up through noise. p in thumbs. The size and share are packed by marbled().
float cMarble(vec3 p){
  float z = vTwo.w - 1., sz = floor(z + .01) / 10., am = (z - floor(z + .01)) / .9;
  p *= 1.7 / max(sz, .1); vec3 q = p + sin(p.yzx * 1.3 + sin(p.zxy * 1.9) * .9) * .8; q += sin(q.zxy * 2.1 + 1.7) * .35;
  float a = dot(q, vec3(1.1, 2.6, .8)), b = cNoise(q * 1.6 + 9.), m = .5 + .5 * sin(a * 1.5 + b * 2.2), hair = sin(a * 9. + b * 5.) * .07;   // broad folds, and the hairlines drawn out beside them
  return smoothstep(1. - am - .1, 1. - am + .1, m * .96 + .02 + hair) * (.8 + .15 * b);
}
#endif
vec2 cKnit(vec3 p){                                                                      // stockinette round the model's upright axis. x: height 0..1, y: the shade in the grooves
  float r = max(length(p.xz), .05), cols = max(8., floor(6.2832 * r * 9. / 4. + .5) * 4.);
  float u = atan(p.z, p.x) / 6.2832 * cols, v = p.y * 9., cu = abs(fract(u) - .5);
  float st = .5 + .5 * sin((v + cu * 1.3) * 6.2832), rib = 1. - smoothstep(.3, .5, cu);
  return vec2(st * .65 + rib * .35, 1. - rib * (.4 + .6 * st));
}
float cHeight(vec3 p, vec3 ax, vec2 pr, float px, vec3 dt, vec2 ck){                        // dt: cTool and the seam, ck: cCrack
  if (uKnit > .5) return cKnit(p).x*1.5*(1.-smoothstep(.03,.1,px)) + cNoise(p*90.)*.12*(1.-smoothstep(.005,.015,px)) - smoothstep(.4, 1., vWeld.x)*.5;   // stitches, a little yarn fuzz, never a thumb dent
  float h = cNoise(p*6.)*.5*(1.-smoothstep(.06,.2,px)) + cNoise(p*15.)*.22*(1.-smoothstep(.025,.08,px));
  h += cNoise(p*52.)*.085*(1.-smoothstep(.01,.03,px));                                 // the grain of the clay itself
  float al = length(ax); vec3 a = al > .1 ? ax / al : vec3(0., 1., 0.); float s = dot(p, a);
  h += cNoise((p - a*s)*26. + a*s*4.)*(al > .1 ? .3 : .18)*(1.-smoothstep(.015,.05,px)); // palm ridges along a roll, thumb drags elsewhere
  h -= pr.x * 1.2 * (1.-smoothstep(.06,.16,px));                                       // thumb dents
  h += pr.y * .1 * (1.-smoothstep(.007,.016,px));                                   // fingerprint ridges
  h -= smoothstep(.4, 1., dt.z) * .7;                                                  // the pressed seam where lumps join
  #ifdef CLAY_DETAIL
  if (uDetail > .5) h += dt.x - ck.x * .45 + ck.y * .4;   // tool marks, cracks and crumbs
  if (uDetail > .5) h *= 1. + .55 * (1. - smoothstep(.005, .016, px));                  // all of it a little deeper up close, where there are pixels to draw it
  #endif
  return h;
}
vec3 cPerturb(vec3 sp, vec3 sn, float h, float fd){
  vec3 dx = dFdx(sp), dy = dFdy(sp), r1 = cross(dy,sn), r2 = cross(sn,dx);
  float det = dot(dx,r1)*fd;
  vec3 grad = sign(det)*(dFdx(h)*r1 + dFdy(h)*r2);
  #ifdef CLAY_DETAIL
  grad *= min(1., .75*abs(det)/max(length(grad), 1e-12));                                 // no slope steeper than a hand leaves: where a mark is squeezed into a pixel or two it would sparkle
  #endif
  return normalize(abs(det)*sn - grad);
}
`;
const askTier = (renderer) => { if (!renderer || (detail != null && crease != null)) return; const q = new URLSearchParams(location.search), low = pickTier(renderer.getContext(), q, q.get('quality')) === 'low'; detail ??= low ? 0 : 1; crease ??= low ? 1 : 0; };
function compileClay(sh, renderer) {
  askTier(renderer); const top = detail !== 0 && !this.userData.notClay ? '#define CLAY_DETAIL\n' + GLSL : GLSL; if (detail === 0) plain = true;
  Object.assign(sh.uniforms, { uKnit: this.userData.knit, uBump: this.userData.bump, uDetail: clayDetail, uCrease: clayCrease, uPrints: U.prints, uColour: U.colour, uFuzz: U.fuzz, uWax: U.wax, uThumb: U.thumb, uAmb: U.amb,
    uBounce: U.bounce, uBouncePos: U.bouncePos, uBounceOn: U.bounceOn, uBounceVP: U.bounceVP, uBounceRes: U.bounceRes });
  // prints are measured in world units, so a thumbprint is the same size on a pebble and on a tower
  sh.vertexShader = top + 'attribute vec4 clayAxis, clayWeld;\n#ifdef CLAY_MARBLE\nattribute vec4 clayTwo;\n#endif\n' + sh.vertexShader.replace('#include <morphtarget_vertex>', `#include <morphtarget_vertex>
    vec3 cs = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz)), co = vec3(0.);
    #ifdef USE_INSTANCING
      cs *= vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      co = vec3(float(gl_InstanceID % 97) * 3.71);
    #endif
    vClay = transformed * cs + co;
    vAxis = clayAxis; vWeld = clayWeld;
    #ifdef CLAY_MARBLE
      vTwo = clayTwo;                                                       // in a scatter the item's colour tints the first clay only, or white swirls would vanish
    #endif
    #ifdef CLAY_DETAIL
    vTan = vBit = vec3(0.);
    if (uDetail > .5) {
      vTan = clayAxis.xyz - objectNormal * dot(objectNormal, clayAxis.xyz);
      if (length(vTan) < .35 * length(clayAxis.xyz)) vTan = cross(objectNormal, objectNormal.yzx + vec3(.3, 0., 0.));   // looking along the pull (the end of a block): any direction in the surface
      vTan = normalize(vTan); vBit = cross(objectNormal, vTan);
    }
    #endif
    vec4 cbw = vec4(transformed, 1.);
    #ifdef USE_INSTANCING
      cbw = instanceMatrix * cbw;
    #endif
    vBW = (modelMatrix * cbw).xyz;                                        // [realism] real relief: dents and seams move the silhouette
    float cLump = 1.;
    #ifdef MORPHTARGETS_TEXTURE
      #if MORPHTARGETS_COUNT > 2
        cLump = 1. - morphTargetInfluences[2];                                 // "lumps" off shows the clean shape
      #endif
    #endif
    float cDent = (cPress(vClay / uThumb, 0.).x * .025 * clayWeld.y * uPrints * (1. - uKnit) + smoothstep(.5, 1., clayWeld.x) * .025) * smoothstep(.01, .025, uBump);
    transformed -= objectNormal * cDent * cLump * uThumb * 3. / max(cs.x + cs.y + cs.z, 1e-4);`);
  sh.fragmentShader = top + HEIGHT + sh.fragmentShader
    .replace('#include <color_fragment>', `#include <color_fragment>
      float ck = .6 / uThumb; vec3 cp = vClay*ck; float cpx = length(fwidth(cp)); vec2 cPr = uKnit > .5 ? vec2(0.) : cPress(vClay / uThumb, 1.);
      vec3 cDt = vec3(0., 0., vWeld.x); vec2 cCk = vec2(0.);                             // the hand work: only where the device can afford it and the pixel can hold it
      #ifdef CLAY_MARBLE
        if (vTwo.w > 1.5) diffuseColor.rgb = mix(diffuseColor.rgb, vTwo.rgb, cMarble(vClay / uThumb));
      #endif
      diffuseColor.rgb *= 1. + (cNoise(vClay*ck*1.3) - .5) * .14 * uPrints;
      // [realism] soft or glazed clay (low bump) stays clean. Kneaded streaks and uneven pigment, darker in dents, a dark crease at seams, lint and dust from the table
      float cFine = (1. - smoothstep(.01, .03, cpx)) * smoothstep(.01, .025, uBump), cSpk = cNoise(cp*30. + 9.), cMask = cNoise(cp*.5 + 11.);
      #ifdef CLAY_DETAIL
        float cBend = length(fwidth(vNormal));
        if (uDetail > .5 && uBump > .01 && uKnit < .5 && cpx < .07) { cDt = vec3(cTool(vClay / uThumb, cpx / .6, cBend) * uPrints, cSeam(cp, cMask)); cCk = cCrack(cp, cpx, cBend) * uPrints; }
      #endif
      diffuseColor.rgb *= 1. + uColour * (sin(cMask*26. + dot(cp, vec3(.9, .4, .7))) * .045 * (1. - smoothstep(.04, .12, cpx))
        - smoothstep(.83, .88, cSpk) * .2 * cFine - cPr.x * .07 * uPrints * smoothstep(.01, .025, uBump));
      diffuseColor.rgb *= 1. - .3 * smoothstep(.45, 1., cDt.z) * smoothstep(.01, .025, uBump);
      #ifdef CLAY_DETAIL
      if (uDetail > .5) {                                                                // scraped clay is fresher, cracks are dark, edges are worn, and the two ends of a kneaded block never quite match
        float cOn = smoothstep(.01, .025, uBump) * uColour;
        diffuseColor.rgb *= (1. + (cDt.y - cCk.x * .4 + cCk.y * .08 + max(0., vWeld.z) * .07) * cOn) * (1. + vec3(.04, .0, -.04) * sin(cMask * 17. + 2.) * cOn);
      }
      #endif
      float cLint = (1. - smoothstep(0., .012, abs(cNoise(cp*4.) - .5))) * smoothstep(.84, .88, cMask) * .22 + smoothstep(.11, .08, cSpk) * smoothstep(.7, .76, cMask) * .18;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .83, .8), cLint * cFine * uFuzz);
      if (uKnit > .5) diffuseColor.rgb *= 1. - .34 * cKnit(cp).y * (1. - smoothstep(.03, .1, cpx));   // shade in the grooves between stitches
      diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3,.59,.11))), diffuseColor.rgb, uColour);`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      #ifdef CLAY_DETAIL                                                                  // skin oil: pressed clay is a touch smoother than torn or scraped clay. Never enough to shine
        if (uDetail > .5) roughnessFactor = max(min(roughnessFactor, .5), roughnessFactor + (cMask - .5) * .08 - cPr.x * .13 - cPr.y * .07 + abs(cDt.x) * .1 + cCk.x * .2);
      #endif`)
    .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      reflectedLight.indirectDiffuse *= 1. + .6 * uCrease * min(0., vWeld.z);               // the baked shadow in the joins`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = cPerturb(-vViewPosition, normal, cHeight(cp, vAxis.xyz, cPr, cpx, cDt, cCk) * uBump * uPrints / ck, faceDirection);`)
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      #ifdef USE_SHEEN
        material.sheenColor *= mix(diffuseColor.rgb, vec3(1.), .12);
      #endif
      if (uKnit > .5) {                                                                  // wool is matt: no glaze, a soft glow at grazing angles
        material.roughness = max(material.roughness, .96);
        #ifdef USE_CLEARCOAT
          material.clearcoat = 0.;
        #endif
        #ifdef USE_SHEEN
          material.sheenColor *= 2.2; material.sheenRoughness = .6;
        #endif
      }`)
    .replace('#include <opaque_fragment>', `
      if (uBounceOn > 0.) {                                                              // traced bounce light: four nearest texels, each weighted by how near its surface is to this one
        vec4 cq = uBounceVP * vec4(vBW, 1.); vec2 cst = cq.xy / cq.w * .5 + .5, cpx = cst * uBounceRes - .5, cf = fract(cpx);
        vec3 cb = vec3(0.); float cw = 0.;
        for (int i = 0; i < 4; i++) { vec2 co = vec2(float(i % 2), float(i / 2)), cuv = (floor(cpx) + co + .5) / uBounceRes;
          float w = (co.x > .5 ? cf.x : 1. - cf.x) * (co.y > .5 ? cf.y : 1. - cf.y) * exp(-distance(texture2D(uBouncePos, cuv).xyz, vBW) / (uThumb * .5)) + 1e-5;
          cb += texture2D(uBounce, cuv).rgb * w; cw += w; }
        outgoingLight += diffuseColor.rgb * cb / cw * uBounceOn;
      }
      #ifdef CLAY_DETAIL
      if (uDetail > .5 && vWeld.w < .3) {                                              // thin clay lit from behind glows: the key light if nothing but this lump is in its way, and any lamp
        float cTh = 1. - smoothstep(.06, .3, vWeld.w); vec3 cIn = vec3(0.);
        #if NUM_DIR_LIGHTS > 0
          float cBk = smoothstep(.1, .8, -dot(normal, directionalLights[0].direction));
          #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
            if (cBk > 0.) { vec3 sc = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w; mat4 sm = directionalShadowMatrix[0];
              float past = (vWeld.w * 1.6 + .12) * uThumb * length(vec3(sm[0].z, sm[1].z, sm[2].z));   // look from the far side of the lump
              if (all(greaterThan(sc.xy, vec2(0.))) && all(lessThan(sc.xy, vec2(1.)))) {
                float lit = 0.; vec2 tx = 1.5 / vec2(textureSize(directionalShadowMap[0], 0));                  // four soft taps, or the edge of the shadow map shows as steps
                for (int i = 0; i < 4; i++) lit += 1. - smoothstep(past, past * 2., sc.z - unpackRGBAToDepth(textureLod(directionalShadowMap[0], sc.xy + tx * (vec2(float(i % 2), float(i / 2)) * 2. - 1.), 0.)));
                cBk *= lit * .25; } }
          #endif
          cIn += directionalLights[0].color * cBk;
        #endif
        #if NUM_POINT_LIGHTS > 0
          for (int i = 0; i < NUM_POINT_LIGHTS; i++) { vec3 lv = pointLights[i].position + vViewPosition; float ld = length(lv);
            cIn += pointLights[i].color * getDistanceAttenuation(ld, pointLights[i].distance, pointLights[i].decay) * smoothstep(.1, .8, -dot(normal, lv / ld)); }
        #endif
        outgoingLight += diffuseColor.rgb * mix(vec3(1.), diffuseColor.rgb, .5) * cIn * cTh * .5 * uWax;
      }
      #endif
      float cRim = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 2.5);
      outgoingLight += diffuseColor.rgb * cRim * (.35 + cNoise(vClay*ck*34.)) * .42 * uFuzz * uAmb * (1. + 1.6 * uKnit);   // lint and fibres catching the light at the edge
      outgoingLight += diffuseColor.rgb * diffuseColor.rgb * .07 * uWax * uAmb;                      // waxy scatter: shadows stay coloured
      #include <opaque_fragment>`);
}
// A lump of clay. Options: rough, sheen, coat, bump (print depth), glow (colour), glowBy ('night' | 'always'), glowI.
// Named materials: mat: 'knit' (yarn, for hats, scarves and jumpers), 'cotton' (snow, cloud, fog), 'wet' (glazed), 'water'.
const PRESETS = { knit: { knit: true, rough: 0.96, sheen: 0.6, coat: 0, bump: 0.06 }, cotton: { rough: 1, sheen: 0.9, bump: 0.008 }, wet: { rough: 0.3, coat: 0.6, bump: 0.006 }, water: { rough: 0.45, coat: 0.18 } };
export const matOf = (m) => { if (typeof m !== 'string') return m ?? {}; if (!PRESETS[m]) throw new Error('claykit: no material ' + m + '. Materials: ' + Object.keys(PRESETS).join(', ')); return PRESETS[m]; };
export const addMaterial = (name, o) => { PRESETS[name] = o; };                         // clay-craft.js adds felt, wool, fluff, wire, paper, card and fabric
export function clay(hex = '#ffffff', o = {}) {
  o = matOf(o);
  const id = hex + JSON.stringify(o);
  if (MATS.has(id)) return MATS.get(id);
  const c = new THREE.Color(hex);
  const m = new THREE.MeshPhysicalMaterial({
    color: c, vertexColors: !!o.vc, roughness: o.rough ?? 0.62, metalness: 0,
    sheen: o.sheen ?? 0.3, sheenRoughness: 0.75, sheenColor: new THREE.Color('#fff'),
    clearcoat: o.coat ?? 0.04, clearcoatRoughness: 0.55, envMapIntensity: 0.25,
  });
  m.userData.bump = { value: o.bump ?? 0.028 }; m.userData.knit = { value: o.knit ? 1 : 0 };
  m.userData.sheen = m.sheen;
  if (o.glow) { m.emissive = new THREE.Color(o.glow); m.emissiveIntensity = 0; m.userData.glow = { by: o.glowBy ?? 'night', i: o.glowI ?? 2.2 }; GLOWS.add(m); }
  m.onBeforeCompile = compileClay;
  if (o.marble) m.defines.CLAY_MARBLE = '';                                          // its own program, so nobody else pays for it
  m.customProgramCacheKey = () => (detail === 0 ? 'clay' : 'clay-detail');
  o.craft?.(m);                                                                       // a material from clay-craft.js draws its own surface on top
  m.userData.coat = m.clearcoat; if (thin && m.clearcoat <= 0.05) m.clearcoat = 0;
  MATS.set(id, m);
  return m;
}
// Low and medium leave out the faint wax coat most clay has (0.04, hardly visible): it is a tenth of the work of every pixel. Glazed and wet clay keep theirs.
let thin = false;
const coats = () => MATS.forEach((m) => { const c = m.userData.coat; if (c > 0 && c <= 0.05 && (m.clearcoat === c || m.clearcoat === 0)) m.clearcoat = thin ? 0 : c; });
const shade = (m) => { m.castShadow = m.receiveShadow = true; return m; };
const splitGlow = (lumps) => [lumps.filter((l) => !l.glow), lumps.filter((l) => l.glow)];
const litSets = (lit) => { const m = new Map(); lit.forEach((l) => { const k = (l.color ?? '') + (l.glow === true ? '' : l.glow); m.set(k, [...(m.get(k) ?? []), l]); }); return [...m.values()]; };   // one mesh per glow colour
const glowMat = (l) => clay(l.color ?? '#ffe3a3', { glow: l.glow === true ? '#ffbf57' : l.glow, bump: 0.005 });

// The same lumps with the same options always give the same geometry, so models that repeat (cups, chairs, shoes, heads) share one
// copy instead of being built and stored again. Held weakly: a shape nobody uses any more is freed.
const MOLDED = new Map();
function molded(lumps, opts) {
  if (lumps.some((l) => l.geo)) return mold(lumps, opts);
  const key = U.thumb.value + JSON.stringify([lumps, opts]), hit = MOLDED.get(key), old = hit?.ref.deref();
  if (old && old.index === hit.index) return old;                                    // a trimmed one (tabletop cuts the ground) is not handed out again
  const g = mold(lumps, opts); MOLDED.set(key, { ref: new WeakRef(g), index: g.index }); return g;
}
// One hand-made object from a list of lumps. Lumps with `glow` light up at night.
export function model(lumps, { mat = {}, ...opts } = {}) {
  const [solid, lit] = splitGlow(lumps), g = new THREE.Group();
  if (solid.length) g.add(shade(new THREE.Mesh(molded(solid, opts), clay('#ffffff', { vc: true, ...swirled(solid, opts), ...matOf(mat) }))));
  for (const set of litSets(lit)) g.add(shade(new THREE.Mesh(molded(set.map((l) => ({ ...l, color: '#ffffff' })), opts), glowMat(set[0]))));
  g.lumps = lumps; g.mat = mat;                                                      // for capture.mjs: thin parts and colours
  if (opts.prop) g.userData.prop = opts.prop;                                        // for clay-edit.js: 'tree', 'bench'
  return g;
}
// Many copies of one object in a single draw. items: [{ at, rot (y, or [x,y,z]), scale (number or [x,y,z]), color }]
// color multiplies the lumps' own colours, so paint what it should tint white.
export function scatter(lumps, items, { mat = {}, ...opts } = {}) {
  const [solid, lit] = splitGlow(lumps), g = new THREE.Group(), c = new THREE.Color();
  if (opts.prop) g.userData.prop = opts.prop;
  const put = (geometry, material, tint) => {
    const im = shade(new THREE.InstancedMesh(geometry, material, items.length));
    im.frustumCulled = false;
    if (geometry.morphAttributes.position) im.morphTargetInfluences = [0, 0, 0];      // r160 does not set this up for instances
    if (tint) items.forEach((it, i) => im.setColorAt(i, c.set(it.color ?? '#ffffff')));
    g.add(im);
  };
  if (solid.length) put(molded(solid, opts), clay('#ffffff', { vc: true, ...swirled(solid, opts), ...matOf(mat) }), items.some((i) => i.color));
  for (const set of litSets(lit)) put(molded(set.map((l) => ({ ...l, color: '#ffffff' })), opts), glowMat(set[0]), false);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  g.items = items; g.lumps = lumps; g.mat = mat;
  // place(fn): fn(item, i) may return { at, rot, scale } for this frame
  g.place = (fn) => {
    items.forEach((it, i) => {
      const o = fn ? { ...it, ...fn(it, i) } : it, r = o.rot ?? 0, k = o.scale ?? 1;
      p.set(...o.at);
      if (Array.isArray(r)) e.set(...r); else e.set(0, r, 0);
      q.setFromEuler(e);
      if (Array.isArray(k)) s.set(...k); else s.setScalar(k);
      m4.compose(p, q, s);
      g.children.forEach((im) => im.setMatrixAt(i, m4));
    });
    g.children.forEach((im) => { im.instanceMatrix.needsUpdate = true; });
    return g;
  };
  return g.place();
}

/* ---------- motion: pure functions of t ---------- */
export const wave = (t, every = 1, size = 1, phase = 0) => Math.sin((t / every + phase) * Math.PI * 2) * size;
export function hop(t, every = 1, height = 0.3, phase = 0) {          // anticipation, arc, squash on landing
  const u = (((t / every + phase) % 1) + 1) % 1;
  if (u < 0.15) return { y: 0, squash: u / 0.15 * 0.14 };
  if (u < 0.6) { const k = (u - 0.15) / 0.45; return { y: 4 * k * (1 - k) * height, squash: -0.1 * Math.abs(2 * k - 1) }; }
  if (u < 0.75) return { y: 0, squash: 0.18 * (1 - (u - 0.6) / 0.15) };
  return { y: 0, squash: 0 };
}
export function squash(obj, k) { obj.scale.set(1 + k * 0.55, 1 - k, 1 + k * 0.55); }          // keeps the volume
export function popIn(obj, t, at, len = 0.5) { const k = overshoot(lin(at, at + len, t)); obj.visible = k > 0; obj.scale.setScalar(Math.max(0.001, k)); }
// toss(obj, from, to, t, at, seconds, height): fly obj along an arc starting at time `at`; hidden before and after.
// Returns -1 before, 0..1 in flight, 2 after: use it to time the splat.
export function toss(obj, from, to, t, at, seconds = 0.7, height = 0.6) {
  const k = (t - at) / seconds; obj.visible = k >= 0 && k <= 1;
  if (obj.visible) { obj.position.set(lerp(from[0], to[0], k), lerp(from[1], to[1], k) + 4 * height * k * (1 - k), lerp(from[2], to[2], k)); obj.rotation.x = k * 7; }
  return k < 0 ? -1 : k > 1 ? 2 : k;
}
export function track(points, closed = false) {
  const c = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed, 'centripetal'), tan = new THREE.Vector3();
  return {
    curve: c,
    at(u, obj) {                                                       // moves obj along the path and turns its +z to face the way it goes
      const v = closed ? ((u % 1) + 1) % 1 : clamp01(u);
      c.getPointAt(v, obj.position); c.getTangentAt(v, tan); obj.rotation.y = Math.atan2(tan.x, tan.z);
      return obj;
    },
  };
}

/* ---------- characters: put a face on anything ---------- */
// Replacement animation: every mouth, brow and lid is its own small sculpt, and a face snaps from one to the next between frames.
// All of it is in face units (eyes at x = ±gap, y 0). Each sculpt is made once, shared by every face that fits the same head, and swapped
// into one mesh, so the shapes not showing are never drawn.
const PIECES = new Map();
const piece = (key, make) => { if (!PIECES.has(key)) PIECES.set(key, make()); return PIECES.get(key); };
const LIP = '#6b3b4f', INSIDE = '#42202f', TEETH = '#fff0da', TONGUE = '#dc6a74';
const loop = (pts, n = 32) => new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, 'centripetal').getPoints(n).slice(0, n).map((p) => [p.x, p.y]);
const mirror = (half) => [...half, ...half.filter(([x]) => x).reverse().map(([x, y]) => [-x, y])];             // right half from the top down, then the left half going up
// Keep the part of an outline above (side 1) or below (side -1) the line y = f(x), and follow that line along the cut.
function slice(outline, f, side) {
  const inn = ([x, y]) => (y - f(x)) * side > 0, n = outline.length, s = outline.findIndex((p, i) => inn(p) && !inn(outline[(i + n - 1) % n])), out = []; let left = null;
  if (s < 0) return outline;
  for (let i = 0; i < n; i++) {
    const a = outline[(s + i) % n], b = outline[(s + i + 1) % n]; if (inn(a)) out.push(a);
    if (inn(a) === inn(b)) continue;
    const da = a[1] - f(a[0]), db = b[1] - f(b[0]), p = a.map((v, j) => lerp(v, b[j], da / (da - db)));
    if (inn(a)) left = p; else for (let k = 0; k <= 6; k++) { const x = lerp(left[0], p[0], k / 6); out.push([x, f(x)]); }
  }
  if (left && !inn(outline[(s + n - 1) % n])) { const p = outline[s]; for (let k = 0; k < 6; k++) { const x = lerp(left[0], p[0], k / 6); if (!out.some((q) => Math.hypot(q[0] - x, q[1] - f(x)) < 0.004)) out.push([x, f(x)]); } }
  return out;
}
const shrink = (o, k) => { const cx = o.reduce((a, p) => a + p[0], 0) / o.length, cy = o.reduce((a, p) => a + p[1], 0) / o.length; return o.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]); };
// An open mouth: a dark hollow, teeth down to `teeth`, lower teeth up from `lower`, a tongue up to `tongue` (heights, or functions of x), and a lip rolled round the edge.
function mouthful(half, { teeth, lower, tongue, rim = 0.02, gaps = [] }) {
  const o = loop(mirror(half)), inner = shrink(o, 0.95), at = (v) => (typeof v === 'function' ? v : () => v), tooth = (f, side, color, depth, z) => ({ cut: [slice(inner, f, side), depth], at: [0, 0, z], color });
  return [{ geo: subdivide(new THREE.ShapeGeometry(new THREE.Shape(o.map(([x, y]) => new THREE.Vector2(x, y)))), 0.06), at: [0, 0, 0.014], color: INSIDE },
    ...(tongue != null ? [tooth(at(tongue), -1, TONGUE, 0.034, 0.018)] : []), ...(teeth != null ? [tooth(at(teeth), 1, TEETH, 0.034, 0.022)] : []), ...(lower != null ? [tooth(at(lower), -1, TEETH, 0.034, 0.022)] : []),
    ...gaps.map((g) => ({ roll: [g.map(([x, y]) => [x, y, 0.038]), 0.0055], color: INSIDE, detail: 0.5 })),
    { roll: [o.filter((_, i) => i % 2 === 0).map(([x, y]) => [x, y, 0.016]), rim, true], color: LIP, detail: 0.45 }];
}
const line = (pts, r = 0.026, color = LIP) => ({ roll: [pts.map(([x, y]) => [x, y, 0.008]), r], color, detail: 0.7 });
// The mouths. y 0 is where the lips meet when shut: the upper lip stays there and the jaw drops away from it.
const MOUTHS = {
  // speech
  closed: () => [line([[-0.14, -0.022], [-0.07, -0.03], [0, -0.032], [0.07, -0.03], [0.14, -0.022]], 0.029), { ball: [0.06, 0.016, 0.02], at: [0, -0.082, 0.004], color: '#c98478', detail: 0.5 }],
  small: () => mouthful([[0, 0], [0.062, -0.014], [0.088, -0.05], [0.058, -0.088], [0, -0.1]], {}),
  wide: () => mouthful([[0, 0.012], [0.1, 0.006], [0.165, -0.045], [0.14, -0.16], [0.07, -0.225], [0, -0.238]], { teeth: -0.042, tongue: (x) => -0.155 - x * x * 3 }),
  round: () => mouthful([[0, 0], [0.056, -0.022], [0.078, -0.085], [0.056, -0.148], [0, -0.17]], { rim: 0.036 }),
  teeth: () => mouthful([[0, 0.006], [0.1, 0.004], [0.175, -0.04], [0.1, -0.088], [0, -0.094]], { teeth: -0.036, lower: -0.054 }),
  tongue: () => mouthful([[0, 0.01], [0.075, 0.002], [0.12, -0.05], [0.095, -0.13], [0, -0.165]], { teeth: -0.03, tongue: (x) => -0.04 - x * x * 14 }),
  // feelings
  grin: () => mouthful([[0, -0.03], [0.12, -0.016], [0.235, 0.034], [0.262, 0.026], [0.215, -0.085], [0.11, -0.16], [0, -0.182]], { teeth: -0.5 }),
  smirk: () => [line([[-0.13, -0.052], [-0.04, -0.066], [0.07, -0.048], [0.165, 0.03]], 0.027), line([[0.135, 0.058], [0.172, 0.036], [0.2, 0.0]], 0.02)],
  gritted: () => mouthful([[0, 0.016], [0.13, 0.01], [0.235, -0.022], [0.255, -0.09], [0.22, -0.146], [0.12, -0.134], [0, -0.126]], { teeth: -0.5,
    gaps: [[[-0.235, -0.072], [-0.12, -0.058], [0, -0.054], [0.12, -0.058], [0.235, -0.072]], ...[-0.17, -0.102, -0.034, 0.034, 0.102, 0.17].map((x) => [[x, 0.0 - Math.abs(x) * 0.07], [x * 1.02, -0.06], [x * 1.04, -0.118 - Math.abs(x) * 0.1]])] }),
  laugh: () => mouthful([[0, -0.012], [0.14, 0.004], [0.25, 0.046], [0.278, 0.02], [0.24, -0.13], [0.135, -0.27], [0, -0.315]], { teeth: (x) => -0.068 + x * x * 0.9, tongue: (x) => -0.19 - Math.abs(Math.abs(x) - 0.06) * 0.5 - x * x * 1.5 }),
  pout: () => [line([[-0.105, -0.05], [-0.055, -0.018], [0, -0.008], [0.055, -0.018], [0.105, -0.05]], 0.024), { ball: [0.088, 0.04, 0.055], at: [0, -0.066, 0.012], color: '#d98a86', detail: 0.6 }, line([[-0.045, -0.145], [0, -0.135], [0.045, -0.145]], 0.011)],
  frown: () => [line([[-0.12, -0.085], [-0.065, -0.035], [0, -0.016], [0.065, -0.035], [0.12, -0.085]])],
  wavy: () => [line([[-0.16, -0.062], [-0.105, -0.02], [-0.05, -0.056], [0.005, -0.018], [0.06, -0.056], [0.112, -0.022], [0.16, -0.066]], 0.025)],
};
// Brows, from the nose outward: [distance from the middle of the eye, height]. Lids: how far they tip forward (cover), how they slope
// (+ is down toward the nose, cross; - is down at the outside, worried).
const BROWS = { rest: [[-0.1, 0.185], [0, 0.212], [0.11, 0.186]], up: [[-0.11, 0.262], [0, 0.318], [0.12, 0.268]], worried: [[-0.12, 0.292], [-0.01, 0.246], [0.11, 0.168]], cross: [[-0.15, 0.118], [-0.02, 0.172], [0.1, 0.246]], flat: [[-0.11, 0.166], [0, 0.17], [0.11, 0.16]] };
BROWS.sly = [BROWS.flat, BROWS.up];                                                     // two lists: one brow each
const LIDS = { half: { cover: 0.02 }, cross: { cover: -0.12, slope: 0.44 }, worried: { cover: -0.3, slope: -0.4 }, shut: {} };
const FEELINGS = {
  surprised: { brows: 'up', eyes: 'wide', mouth: 'round' }, worried: { brows: 'worried', lids: 'worried', mouth: 'wavy' }, cross: { brows: 'cross', lids: 'cross', mouth: 'gritted' },
  sleepy: { brows: 'flat', lids: 'half', mouth: 'small' }, delighted: { brows: 'up', eyes: 'happy', mouth: 'laugh' }, sly: { brows: 'sly', lids: 'half', mouth: 'smirk' },
  sad: { brows: 'worried', lids: 'worried', mouth: 'pout', cheeks: 'low' }, hopeful: { brows: 'worried', eyes: 'shiny', mouth: 'smile', cheeks: 'up' }, awe: { brows: 'up', eyes: 'shiny', mouth: 'wide' }, proud: { brows: 'up', lids: 'shut', mouth: 'grin' },
  shy: { brows: 'worried', eyes: 'bead', mouth: 'smile', cheeks: 'flush' }, love: { brows: 'worried', eyes: 'happy', mouth: 'smile', cheeks: 'flush' }, content: { brows: 'rest', eyes: 'happy', mouth: 'smile', cheeks: 'up' },
  determined: { brows: 'cross', eyes: 'bead', mouth: 'closed', cheeks: 'puff' }, yuck: { brows: 'worried', eyes: 'squeezed', mouth: 'tongue' },
};
// Cheeks: where the blush sits, and the lump of skin a smile pushes up under it. [x, y, z] and [rx, ry, rz], in face units from the middle; flesh: null for blush alone.
const CHEEKS = { rest: { at: [0.2, -0.2, -0.05], r: [0.13, 0.075, 0.05] }, up: { at: [0.15, -0.155, -0.035], r: [0.125, 0.078, 0.045], flesh: [0.17, 0.11, 0.08] }, flush: { at: [0.16, -0.165, -0.045], r: [0.165, 0.095, 0.05], flesh: [0.17, 0.105, 0.07], deep: true },
  puff: { at: [0.13, -0.225, -0.025], r: [0.12, 0.08, 0.045], flesh: [0.19, 0.135, 0.085] }, low: { at: [0.2, -0.235, -0.052], r: [0.12, 0.06, 0.045] } };
const LIFTS = { grin: 'up', laugh: 'up' };                                              // the mouths that push the cheeks up
export const EXPRESSIONS = { mouths: ['smile', 'sad', 'flat', 'o', ...Object.keys(MOUTHS)], brows: Object.keys(BROWS), lids: Object.keys(LIDS), feelings: Object.keys(FEELINGS), cheeks: Object.keys(CHEEKS), eyes: ['bead', 'wide', 'happy', 'shiny', 'squeezed'] };
const placed = (g, at, k) => {                                                          // a copy of a finished sculpt, boil poses included
  const c = g.clone(), m = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion(), new THREE.Vector3(...k)), n = new THREE.Matrix3().getNormalMatrix(m);
  c.applyMatrix4(m); c.morphAttributes.position.forEach((a) => a.applyMatrix4(m)); c.morphAttributes.normal.forEach((a) => a.applyNormalMatrix(n)); return c;
};
const warned = new Set(), OLD = { smile: 1, sad: 1, flat: 1, o: 1 }, EVERY = { ...OLD, ...MOUTHS };
// blinks(t, seed): 0 open, 1 half way, 2 shut. Never on a beat: one every two to five seconds, now and then two together.
const blinks = (t, seed) => { const S = 3.3, i = Math.floor(t / S), h = (n) => { const x = Math.sin((i + n) * 12.9898 + seed * 78.233) * 43758.5453; return x - Math.floor(x); }, u = t - i * S - 0.3 - h(0) * 2, one = (v) => (v >= 0 && v < 0.25 ? (v >= 1 / 12 && v < 1 / 6 ? 2 : 1) : 0); return one(u) || (h(0.5) < 0.22 ? one(u - 0.34) : 0); };
let faces = 0;                                                                        // each face blinks in its own time
// head: [rx, ry, rz, x, y, z], the ball the face sits on, seen from the face and in the same units as size: brows and mouths are pressed onto it.
// mouthAt: { y, size, on }: where the lips meet (face units), how big, and another ball to press it onto (a muzzle). false: only the first four mouths (a beak).
// skin: the colour of the eyelids (none without it). brow: the brows' colour. brows: true keeps them on between feelings.
export function face({ size = 1, gap = 0.3, cheeks = '#ff9eb1', sleepy = false, head = null, mouthAt = {}, skin = null, brow = '#4a3040', brows = false } = {}) {
  const g = new THREE.Group(), ink = clay('#2b2233', { rough: 0.22, coat: 1, sheen: 0, bump: 0.002 }), white = clay('#ffffff', { glow: '#ffffff', glowBy: 'always', glowI: 0.5, bump: 0 });
  const bead = piece('bead', () => sculpt(new THREE.SphereGeometry(1, 14, 10), { seed: 9, boil: 0.5 }));
  const pair = (name, x, y, z, k) => piece(`${name}|${x}`, () => mergeGeometries([-1, 1].map((s) => placed(bead, [x * s + (name[0] === 'g' ? 0.03 : 0), y, z], k))));
  const ball = (b) => { const [rx, ry, rz, cx, cy, cz] = b; return (x, y) => cz + rz * Math.sqrt(Math.max(0.04, 1 - ((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2)); };
  const H = head ? head.map((v) => v / size) : [0.75, 0.72, 0.7, 0, -0.03, -0.68], MB = mouthAt.on ? mouthAt.on.map((v) => v / size) : H, my = mouthAt.y ?? -0.21, mk = mouthAt.size ?? 1, fitKey = [...H, ...MB, my, mk].map((v) => v.toFixed(3)).join();
  // press lumps onto a ball: each point moves back by as much as the ball curves away there
  const press = (lumps, b, k = 1, dy = 0, o = {}) => { const f = ball(b); return mold(lumps.map((p) => { const q = lumpGeo(p), P = q.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i) * k, y = P.getY(i) * k + dy; P.setXYZ(i, x, y, P.getZ(i) * k + f(x, y)); } return { geo: q, color: p.color }; }), { welds: false, wobble: 0.005, grain: 9, boil: 0.45, seed: 4, ...o }); };
  const mesh = (geo, mat, shadow) => { const m = new THREE.Mesh(geo, mat); m.receiveShadow = !!shadow; g.add(m); return m; };
  const EYES = { bead: () => pair('eyes', gap, 0, 0, [0.1, 0.11, 0.08]), wide: () => pair('eyesW', gap, 0.012, 0, [0.128, 0.146, 0.09]),
    happy: () => piece('eyesH|' + gap, () => mold([-1, 1].map((s) => ({ roll: [[[-0.115, -0.05], [-0.07, 0.028], [0, 0.058], [0.07, 0.028], [0.115, -0.05]].map(([x, y]) => [x + gap * s, y, 0.035 - x * x * 2]), 0.032], color: '#ffffff', detail: 0.8 })), { welds: false, wobble: 0.005, grain: 9, boil: 0.4, seed: 5 })),
    shiny: () => pair('eyesS', gap, 0.008, 0, [0.138, 0.152, 0.092]),
    squeezed: () => piece('eyesQ|' + gap, () => mold([-1, 1].map((s) => ({ roll: [[[0.1, 0.085], [0.0, 0.045], [-0.085, 0.0], [0.0, -0.045], [0.1, -0.085]].map(([x, y]) => [(gap + x) * s, y, 0.045 - x * x * 2]), 0.03], color: '#ffffff', detail: 0.8 })), { welds: false, wobble: 0.005, grain: 9, boil: 0.4, seed: 5 })) };
  const eyes = mesh(EYES.bead(), ink), glint = mesh(pair('glint', gap, 0.04, 0.066, [0.028, 0.028, 0.02]), white);
  const glints = { bead: glint.geometry, wide: pair('glintW', gap, 0.062, 0.076, [0.04, 0.04, 0.022]) };
  glints.shiny = piece('glintS|' + gap, () => mergeGeometries([-1, 1].flatMap((s) => [placed(bead, [gap * s - 0.035, 0.062, 0.068], [0.05, 0.05, 0.026]), placed(bead, [gap * s + 0.045, -0.05, 0.074], [0.026, 0.026, 0.018])])));
  const arch = piece('smile', () => sculpt(new THREE.TorusGeometry(0.09, 0.026, 6, 14, Math.PI), { seed: 4 })), lip = clay(LIP), hollow = clay('#5a2c40', { bump: 0.004 }), soft = clay('#ffffff', { vc: true, rough: 0.5, coat: 0.12, bump: 0.008 });
  const cheekM = cheeks ? mesh(arch, clay('#ffffff', { vc: true }), true) : null, cheekGeo = (name) => piece(`cheek|${name}|${gap}|${cheeks}|${skin}`, () => {
    const { at: [x, y, z], r, flesh, deep } = CHEEKS[name];
    return mold([-1, 1].flatMap((s) => [...(flesh && skin ? [{ ball: flesh, at: [(gap + x - 0.02) * s, y - 0.01, z - 0.045], color: skin }] : []), { ball: r, at: [(gap + x) * s, y, z + (flesh && skin ? 0.0 : 0)], rot: [0, 0.35 * s, 0], color: deep ? '#e87f7a' : cheeks }]), { welds: false, wobble: 0.004, grain: 9, boil: 0.45, seed: 9 });
  });
  const mouth = mesh(arch, lip), browM = mesh(arch, clay(brow), true), lidM = mesh(arch, clay(skin ?? '#ffffff', { vc: true, bump: 0.012 }), true); browM.visible = lidM.visible = false;
  const lidGeo = (name) => piece(`lid|${name}|${gap}`, () => {
    const { cover = 0, slope = 0 } = LIDS[name], shut = name === 'shut', R = [0.12, 0.132, 0.1], lash = { color: '#4a3038', detail: 0.6 };
    return mold([-1, 1].flatMap((s) => {
      const rot = shut ? [0, 0, 0] : [cover, 0, slope * s], at = [gap * s, 0, 0], rim = [-1.35, -0.8, -0.3, 0.3, 0.8, 1.35].map((a) => (shut ? [Math.sin(a) * R[0] * 0.93, -0.03 - Math.cos(a) * 0.032, Math.cos(a) * R[2]] : [Math.sin(a) * R[0], 0, Math.cos(a) * R[2]]));
      return [{ geo: new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, shut ? Math.PI : Math.PI * 0.5), scale: R, rot, at }, { roll: [rim, shut ? 0.016 : 0.02], rot, at, ...lash }];
    }), { welds: false, wobble: 0.004, grain: 9, boil: 0.35, seed: 6 });
  });
  const browGeo = (name) => piece(`brow|${name}|${gap}|${fitKey}`, () => {
    const b = BROWS[name], two = Array.isArray(b[0][0]) ? b : [b, b];
    return press([-1, 1].map((s, i) => ({ roll: [two[i].map(([x, y]) => [(gap + x) * s, y, 0.012]), 0.033], color: '#ffffff', detail: 0.8 })), H, 1, 0, { seed: 7 });
  });
  const setMouth = (name) => {
    if (name === 'sad' && mouthAt.y != null) name = 'frown';                              // under a nose or on a muzzle the old arc was hidden
    const old = name === 'smile' || name === 'sad' || name === 'flat', o = name === 'o', made = !old && !o;
    mouth.geometry = old ? arch : o ? bead : piece(`mouth|${name}|${fitKey}`, () => press(MOUTHS[name](), MB, mk, my)); mouth.material = old ? lip : o ? hollow : soft; mouth.visible = !(made && mouthAt === false);
    mouth.position.set(0, old ? -0.14 : o ? -0.2 : 0, 0); mouth.rotation.z = old && name !== 'sad' ? Math.PI : 0;
    if (o) mouth.scale.set(0.1, 0.13, 0.05); else mouth.scale.set(1, name === 'flat' ? 0.15 : 1, 1);
  };
  const known = (kind, set, name) => { if (name == null || name in set) return name; if (!warned.has(name)) { warned.add(name); console.warn(`claykit: no ${kind} called "${name}". There are: ${Object.keys(set).join(', ')}`); } return null; };
  const ph = (faces++ * 1.27) % 3.4; let want = {}, lid = 1, blink = 0, now = 0;
  // Both tick and act redraw the whole face from what was asked and the time, so an expression shows in its own frame, not the next.
  const show = () => {
    const said = g.speaks?.(now), felt = want.feel ?? (want.brows || want.lids || want.eyes ? null : said?.feel), f = FEELINGS[felt] ?? {}, acted = !!(felt || want.lids || want.brows || want.eyes), open = want.open ?? (blink === 2 ? 0.1 : null);
    let e = want.eyes ?? f.eyes ?? 'bead', l = want.lids ?? f.lids ?? null, k = want.open ?? lid;
    const line = e === 'happy' || e === 'squeezed';                                      // drawn shut already
    if (skin && !line) { if (open != null && open < 0.25) { l = 'shut'; k = 1; } else if (blink === 1 && !l && want.open == null) { l = 'half'; k = 1; } }   // lids come down, a frame half way
    if (acted) {
      if (l && !skin) { k = Math.min(k, l === 'shut' ? 0.1 : l === 'half' ? 0.45 : 0.8); l = null; }        // no skin colour, no lids: the bead itself narrows
    }
    if (line) { k = 1; l = null; }
    eyes.geometry = EYES[e](); glint.visible = !line && l !== 'shut'; eyes.visible = l !== 'shut'; if (glints[e]) glint.geometry = glints[e];
    eyes.scale.y = glint.scale.y = k;
    lidM.visible = !!l; if (l) lidM.geometry = lidGeo(l);
    const b = want.brows ?? f.brows ?? (brows ? 'rest' : null); browM.visible = !!b; if (b) browM.geometry = browGeo(b);
    const m = said?.mouth ?? want.mouth ?? f.mouth ?? 'smile'; setMouth(m);
    if (cheekM) cheekM.geometry = cheekGeo(want.cheeks ?? f.cheeks ?? LIFTS[want.mouth ?? f.mouth ?? m] ?? 'rest');                            // speaks: set by stage.say(), the mouth of the line being said
  };
  g.scale.setScalar(size);
  // look(yaw, pitch): slide the eyes round the head, in radians, as far as beads go (0.2). tick() looks straight ahead again.
  const C = new THREE.Vector3(H[3], H[4], H[5]), gazeE = new THREE.Euler(0, 0, 0, 'YXZ'), gazeP = new THREE.Vector3();
  g.look = (yaw = 0, pitch = 0) => {
    const lim = (v, m) => Math.min(m, Math.max(-m, v)); gazeE.set(lim(pitch, 0.16), lim(yaw, 0.2), 0); gazeP.copy(C).negate().applyEuler(gazeE).add(C);
    for (const m of [eyes, glint, lidM]) { m.rotation.copy(gazeE); m.position.copy(gazeP); }
  };
  g.tick = (t) => {
    now = t; g.look();
    blink = blinks(t + gap * 7 + ph, ph); lid = blink ? (blink === 2 ? 0.1 : 0.5) : sleepy ? 0.32 + wave(t, 5, 0.08) : 1; show();
  };
  // act({ feel, mouth, open, brows, lids, eyes }): hold an expression. act() goes back to blinking and smiling.
  //   feel: surprised | worried | cross | sleepy | delighted | sly sets the lot; anything else you name wins over it.
  //   open: 0 shut to 1 wide (stops the blinking).  mouth: smile, sad, flat, o, or a replacement mouth (EXPRESSIONS.mouths).
  //   brows: rest, up, worried, cross, flat, sly.  lids: half, cross, worried, shut.  eyes: bead, wide, happy, shiny, squeezed.
  //   cheeks: rest, up, flush, puff, low. Left out, a grin or a laugh pushes them up.
  //   also: sad | hopeful | awe | proud | shy | love | content | determined | yuck, for feel.
  g.act = ({ open, mouth: m, feel, brows: b, lids: l, eyes: e, cheeks: c } = {}) => {
    want = { open: open == null ? null : Math.max(0.07, open), mouth: known('mouth', EVERY, m), feel: known('feeling', FEELINGS, feel), brows: known('brows', BROWS, b), lids: known('lids', LIDS, l), eyes: known('eyes', EYES, e), cheeks: known('cheeks', CHEEKS, c) };
    show();
  };
  // hint(...): the same words, but only where nobody has asked for anything: what a face does by itself while it listens. A whole feeling is left alone.
  g.hint = (o = {}) => { if (want.feel) return; const n = { ...want }; for (const k of ['open', 'mouth', 'brows', 'lids', 'eyes', 'cheeks']) n[k] = want[k] ?? o[k] ?? null; want = n; show(); };
  show();
  return g;
}
// A small gumdrop person: pinched top, wide-set bead eyes, stub legs. hat: 'sprout' | 'none'.
export function buddy({ color = '#f2a65a', legs = '#b0664a', hat = 'sprout' } = {}) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  body.add(model([
    { turn: [[0, 0.16], [0.25, 0.17], [0.35, 0.25], [0.37, 0.4], [0.33, 0.62], [0.25, 0.84], [0.17, 1.0], [0.09, 1.08], [0, 1.1]], color, sides: 34 },
    { drum: [0.09, 0.08, 0.22], at: [-0.15, 0, 0], color: legs }, { drum: [0.09, 0.08, 0.22], at: [0.15, 0, 0], color: legs },
    ...(hat === 'sprout' ? [{ roll: [[[0, 1.05, 0], [0.02, 1.16, 0], [0.06, 1.24, 0]], 0.022], color: '#6fae74' }, { ball: [0.11, 0.035, 0.07], at: [0.15, 1.27, 0], rot: [0, 0, 0.4], color: '#8fd08a' }, { ball: [0.09, 0.03, 0.06], at: [-0.04, 1.28, 0], rot: [0, 0, -0.5], color: '#8fd08a' }] : []),
  ], { wobble: 0.03, seed: 4 }));
  const f = face({ size: 0.42, gap: 0.34, cheeks: '#e8705f', head: [0.36, 0.7, 0.36, 0, -0.14, -0.318], mouthAt: { y: -0.27 }, skin: color }); f.position.set(0, 0.66, 0.3); f.rotation.x = -0.2; body.add(f); root.face = f;
  const arms = [-1, 1].map((s) => {
    const p = new THREE.Group(); p.position.set(0.31 * s, 0.56, 0.02);
    const a = model([{ ball: [0.06, 0.17, 0.06], at: [0.04 * s, -0.13, 0], color }]); a.rotation.z = 0.35 * s;
    p.add(a); body.add(p); return p;
  });
  // pose: y (height off the ground), squash, arms (0 down .. 1 up)
  root.pose = ({ y = 0, squash: k = 0, arms: up = 0 } = {}) => { body.position.y = y; squash(body, k); arms[0].rotation.z = -up * 2.3; arms[1].rotation.z = up * 2.3; };
  root.tick = (t) => { f.tick(t); const h = hop(t, 2.6, 0.16); root.pose({ y: h.y, squash: h.squash + wave(t, 2.6, 0.02), arms: 0.1 }); };
  return root;
}

/* ---------- real places ---------- */
// Latitude / longitude to scene units: x east, z south. metres: how many real metres one unit stands for.
export function geo(lat0, lon0, metres) {
  const kx = 111320 * Math.cos(lat0 * Math.PI / 180) / metres, kz = -110950 / metres;
  const at = (lat, lon) => [(lon - lon0) * kx, (lat - lat0) * kz];
  at.units = (m) => m / metres;
  return at;
}
export function inside(poly, x, z) {
  let r = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [c, d] = poly[j]; if ((b > z) !== (d > z) && x < (c - a) * (z - b) / (d - b) + a) r = !r; }
  return r;
}
export function coast(poly, x, z) {                                     // signed distance to a coastline: positive on land
  let best = 1e9;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = poly[j], [c, d] = poly[i], ex = c - a, ez = d - b, t = clamp01(((x - a) * ex + (z - b) * ez) / (ex * ex + ez * ez));
    best = Math.min(best, Math.hypot(x - a - ex * t, z - b - ez * t));
  }
  return inside(poly, x, z) ? best : -best;
}
// A pressed sheet of clay: height(x, z) and color(x, z) sampled on a grid.
export function land({ x: [x0, x1], z: [z0, z1], step = 0.15, height, color, seed = 2, wobble = 0.03, boil = 0, mat = {} }) {
  const nx = Math.round((x1 - x0) / step), nz = Math.round((z1 - z0) / step);
  const P = new Float32Array((nx + 1) * (nz + 1) * 3), K = new Float32Array(P.length), idx = [], c = new THREE.Color();
  for (let j = 0, k = 0; j <= nz; j++) for (let i = 0; i <= nx; i++, k += 3) {
    const x = lerp(x0, x1, i / nx), z = lerp(z0, z1, j / nz);
    P[k] = x; P[k + 1] = height(x, z) + (fbm(x * 1.3, 0, z * 1.3, seed) - 0.5) * wobble * 2; P[k + 2] = z;
    c.set(color(x, z)).toArray(K, k);
    if (i < nx && j < nz) { const a = k / 3, b = a + 1, d = a + nx + 1, e = d + 1; idx.push(a, d, b, b, d, e); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(K, 3)); g.setIndex(idx);
  let out = g;
  if (boil) out = sculpt(g, { wobble: boil, grain: 0.9, boil: 1, seed }); else { g.computeVertexNormals(); dentable(zeroAttrs(g)); }   // [realism]
  return shade(new THREE.Mesh(out, clay('#ffffff', { vc: true, ...matOf(mat) })));
}

/* ---------- moods: sky, light and colour by time of day ---------- */
const C = (h) => new THREE.Color(h);
export const MOODS = {
  dawn:    { top: '#8e7fd9', bot: '#ffc4b2', haze: '#ffd7c2', sky: '#d8c8ff', ground: '#e8b29e', hemi: 0.62, key: '#ffc08e', keyI: 3.0, az: 70, el: 24, fill: '#c9b8ff', fillI: 0.6, rim: '#ffc2d6', rimI: 1.2, night: 0.12, lift: '#3a2450', amb: 0.9 },
  morning: { top: '#93c6ff', bot: '#ffe8d6', haze: '#fff2e3', sky: '#dcedff', ground: '#efd0b8', hemi: 0.6, key: '#fff0da', keyI: 4.0, az: 50, el: 42, fill: '#c9b8ff', fillI: 0.5, rim: '#ffd9e0', rimI: 1.0, night: 0, lift: '#3a2450', amb: 1 },
  noon:    { top: '#84c8ff', bot: '#fff0e2', haze: '#ffffff', sky: '#e6f4ff', ground: '#f2dbc4', hemi: 0.85, key: '#fff6ea', keyI: 4.1, az: 20, el: 58, fill: '#cfe0ff', fillI: 0.5, rim: '#ffe6d6', rimI: 0.8, night: 0, lift: '#33265a', amb: 1 },
  golden:  { top: '#7fa6f5', bot: '#ffb98c', haze: '#ffcb9c', sky: '#d9dcff', ground: '#f0b896', hemi: 0.62, key: '#ffc98a', keyI: 4.4, az: -60, el: 28, fill: '#b9a8ff', fillI: 0.75, rim: '#ffb59a', rimI: 1.3, night: 0, lift: '#3a2450', amb: 1 },
  dusk:    { top: '#7a6ccc', bot: '#ff9f86', haze: '#ffb79a', sky: '#c9b4ff', ground: '#e59a8c', hemi: 0.5, key: '#ff9c70', keyI: 2.6, az: -75, el: 18, fill: '#8f8bff', fillI: 0.8, rim: '#ff9fb4', rimI: 1.3, night: 0.6, lift: '#33235c', amb: 0.8 },
  night:   { top: '#1d2354', bot: '#5a4c98', haze: '#8571c2', sky: '#6c74c8', ground: '#3a2e5c', hemi: 0.26, key: '#a6b6ff', keyI: 1.0, az: 40, el: 45, fill: '#6f66c8', fillI: 0.6, rim: '#8f9cff', rimI: 0.9, night: 1, lift: '#2b2a6b', amb: 0.4 },
  fog:     { top: '#b9c3d8', bot: '#eef0f4', haze: '#f6f5f3', sky: '#eef2ff', ground: '#dcd6dc', hemi: 1.0, key: '#fdf6ee', keyI: 2.2, az: -30, el: 48, fill: '#d5dcf5', fillI: 0.5, rim: '#ffffff', rimI: 0.6, night: 0.1, lift: '#3a3a58', amb: 0.95 },
};
for (const m of Object.values(MOODS)) for (const k of ['top', 'bot', 'haze', 'sky', 'ground', 'key', 'fill', 'rim', 'lift']) m[k] = C(m[k]);

// addMood('bluehour', { top: '#27337c', night: 0.85 }, 'dusk'): a mood of your own, as changes to a built-in one.
// Colours: top bot haze (sky), sky ground (bounce), key fill rim lift. Numbers: hemi keyI fillI rimI amb, az el (the key's direction), night (0 to 1: how lit the lamps are).
export function addMood(name, spec = {}, base = 'dusk') {
  if (!MOODS[base]) throw new Error('claykit: no mood ' + base + ' to start from. Moods: ' + Object.keys(MOODS).join(', '));
  const m = { ...MOODS[base] };
  for (const [k, v] of Object.entries(spec)) if (k !== 'from') m[k] = typeof v === 'string' ? C(v) : v;
  return (MOODS[name] = m);
}

export const SHAPES = { window: 0, wide: 16 / 9, phone: 9 / 16, square: 1, feed: 4 / 5 };   // what the live page can letterbox itself to
export const FORMATS = { '1080p': [1920, 1080], '720p': [1280, 720], '4k': [3840, 2160], reel: [1080, 1920], feed: [1080, 1350], square: [1080, 1080], scope: [2048, 858] };

// Quality tiers for the live page. high is the look as designed; lower tiers drop the costly extras first
// (soft contact shadow, glow, edge smoothing, pixels) and keep what makes it clay: prints, fuzz, shadows, the lens.
// dpr caps the screen's pixel ratio, px caps the pixels drawn (the canvas is stretched to fit), ao is GTAO samples. aoRes: its size.
export const TIERS = {
  low:    { rank: 0, dpr: 1.25, px: 0.9e6, msaa: 0, shadow: 2048, ao: 0,  aoRes: 1,   bloom: false, fine: 1, lens: 8, coat: false },   // fine: small things are drawn simpler where it moves them by less than this many pixels (clay-batch.js). lens: taps of the quick blur. coat: false skips the faint wax coat
  medium: { rank: 1, dpr: 1.5,  px: 2.1e6, msaa: 2, shadow: 2048, ao: 12, aoRes: 0.5, bloom: true, fine: 0.7, lens: 12, coat: false, aoDepth: true },   // aoDepth: soft shadow from the depth already drawn, instead of drawing the set again
  high:   { rank: 2, dpr: 2,    px: 1e9,   msaa: 4, shadow: 4096, ao: 16, aoRes: 1,   bloom: true },
  ultra:  { rank: 3, dpr: 3,    px: 1e9,   msaa: 8, shadow: 4096, ao: 24, aoRes: 1,   bloom: true },
};
const SOFTWARE_GPU = /swiftshader|llvmpipe|softpipe|software|basic render/i;
function pickTier(gl, q, asked) {                                                      // a first guess; play() checks it with a real frame
  if (TIERS[asked]) return asked;
  if (q.has('low')) return 'low';
  if (q.has('hold')) return 'high';                                                   // capture.mjs: stills are exports, never degraded
  const ext = gl.getExtension('WEBGL_debug_renderer_info'), gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
  const mem = navigator.deviceMemory ?? 8, cores = navigator.hardwareConcurrency ?? 8;
  if (SOFTWARE_GPU.test(gpu) || matchMedia('(pointer: coarse)').matches || mem <= 2 || cores <= 2) return 'low';
  if (mem < 8 || cores < 6 || /intel|mali|adreno|powervr|apple gpu|videocore/i.test(gpu)) return 'medium';
  return 'high';
}
// The lens blur for low and medium: the picture is halved first with each point's blur beside its colour, then a few taps of that are
// enough (three reads the full picture 41 times a pixel). Same blur size as the full one. A tap that is sharp and nearer than this
// pixel is left out, so the hero's edge does not bleed into the background.
function quickLens(bokeh, taps) {
  const COC = `uniform highp sampler2D tDepth; uniform float nearClip, farClip, focus, aperture, maxblur;
    float coc(vec2 p){ float z = texture2D(tDepth, p).x, v = nearClip * farClip / ((farClip - nearClip) * z - farClip); return clamp((focus + v) * aperture, -maxblur, maxblur); }`;
  const vs = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }', full = { tColor: { value: null }, tHalf: { value: null }, uWide: { value: 1 } };
  for (const k of ['tDepth', 'nearClip', 'farClip', 'focus', 'aperture', 'maxblur', 'aspect']) full[k] = bokeh.uniforms[k];   // the same knobs as the full lens
  const mat = (fs) => new THREE.ShaderMaterial({ uniforms: full, vertexShader: vs, fragmentShader: fs, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const half = mat(`varying vec2 u; uniform sampler2D tColor; ${COC} void main(){ gl_FragColor = vec4(texture2D(tColor, u).rgb, coc(u)); }`);
  const out = mat(`varying vec2 u; uniform sampler2D tColor, tHalf; uniform float aspect, uWide; ${COC}
    void main(){
      vec4 c = texture2D(tColor, u); float k = coc(u), r = .4 * abs(k), px = r * uWide;
      if (px > .1) {
        vec3 sum = vec3(0.); float w = 1e-4;
        for (int i = 0; i < ${taps}; i++) {
          float a = float(i) * 2.39996, d = r * sqrt((float(i) + .6) / ${taps}.) * 1.15;
          vec4 t = texture2D(tHalf, u + vec2(cos(a), sin(a) * aspect) * d);
          float q = t.a > k + maxblur * .08 ? clamp(abs(t.a) / abs(k), 0., 1.) : 1.; q *= q;
          sum += t.rgb * q; w += q;
        }
        c.rgb = mix(c.rgb, sum / w, smoothstep(.1, 2., px) * min(1., w));
      }
      gl_FragColor = c;
    }`);
  const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false }), quad = bokeh.fsQuad, free = bokeh.dispose?.bind(bokeh);
  bokeh.dispose = () => { rt.dispose(); half.dispose(); out.dispose(); free?.(); };
  return { half, out, render(r, wb, rb) {
    const w = Math.ceil(rb.width / 2), h = Math.ceil(rb.height / 2); if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
    full.tColor.value = rb.texture; full.tHalf.value = rt.texture; full.uWide.value = rb.width; const was = quad.material;
    quad.material = half; r.setRenderTarget(rt); quad.render(r); quad.material = out; r.setRenderTarget(wb); quad.render(r); quad.material = was;
  } };
}

/* ---------- the stage ----------
   settings: radius    how far the set reaches from its centre (shadows, fog and zoom follow it)
             thumb     size of a thumbprint in scene units: the scale cue
             lens      degrees on the frame's short side
             mood      a name from MOODS
             exposure  camera exposure (0.78 is normal)
             sun       degrees added to every mood's key direction
             haze      [near, far] for distance haze
             focus     lens blur strength (1 is normal, 0 sharp)
             centre    [x, y, z] the light aims at
             fps       clay frames a second
             rigs      true, or { kind: 'stick' | 'arm' | 'line', for, skip, shots }: show what holds the flying things up
             quality   low | medium | high | ultra (or ?quality=); left out, the kit picks one
             adapt     false keeps the picture size fixed on a slow machine */
export function createStage(canvas, settings = {}) {
  const o = { radius: 8, thumb: 0.6, lens: 28, mood: 'morning', sun: 0, haze: null, focus: 1, duration: 12, fps: 12, exposure: 0.78, ...settings };
  const q = new URLSearchParams(location.search), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  U.thumb.value = o.thumb;
  if (o.mood && typeof o.mood === 'object') { addMood('custom', o.mood, o.mood.from ?? 'dusk'); o.mood = 'custom'; }   // settings.mood may be { from: 'dusk', top: '#27337c', ... }
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = o.exposure;
  renderer.shadowMap.autoUpdate = false;                                             // shadows are redrawn on clay frames only (seek); a camera drag reuses them
  let tierName = pickTier(renderer.getContext(), q, q.get('quality') ?? o.quality), auto = !TIERS[q.get('quality') ?? o.quality] && !q.has('low') && !q.has('hold');
  let T = TIERS[tierName], adapt = 1, exporting = false, seen = true, raf = 0, slow = 0;
  let low = tierName === 'low';                                                       // the old flag: true on the low tier
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(o.lens, 1, Math.max(0.05, o.radius * 0.01), o.radius * 80);
  const pmrem = new THREE.PMREMGenerator(renderer);                                  // made once, then its working buffers are freed
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture; pmrem.dispose();
  scene.fog = new THREE.Fog('#fff', ...(o.haze ?? [o.radius * 3, o.radius * 10]));
  const hemi = new THREE.HemisphereLight(), key = new THREE.DirectionalLight(), fill = new THREE.DirectionalLight(), rim = new THREE.DirectionalLight();
  key.castShadow = true; key.shadow.mapSize.setScalar(T.shadow); key.shadow.bias = -0.0004; key.shadow.normalBias = o.radius * 0.002;   // size from the tier
  const R = o.radius * 1.25;
  Object.assign(key.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 0.5, far: o.radius * 8 });
  fill.position.set(0.8, 0.35, 0.6); rim.position.set(0.2, 0.6, -1);
  scene.add(hemi, key, key.target, fill, rim);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTop: { value: C('#fff') }, uBot: { value: C('#fff') }, uHaze: { value: C('#fff') } },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec3 d; uniform vec3 uTop, uBot, uHaze; void main(){ vec3 n = normalize(d), c = mix(uBot, uTop, smoothstep(-.02, .32, n.y)); c = mix(c, uHaze, exp(-abs(n.y - .02) * 9.) * .5); gl_FragColor = vec4(c * 1.55, 1.); }',
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(o.radius * 60, 40, 20), skyMat);
  dome.renderOrder = -1; dome.userData.backdrop = true; scene.add(dome);

  const batch = batcher({ renderer, scene, height: () => H, detail: () => (exporting || stage.final ? 0 : T.fine ?? 0), boiling: () => look.boil && look.lumps });   // many models, few draw calls
  const look = { twos: !calm, boil: !calm, prints: true, lumps: true, fuzz: true, colour: true, lens: true, flicker: !calm, grain: true, soft: true, rigs: false };
  let W = 2, H = 2, clock = 0, composer, bokeh, gtao, bloom, grade;
  let sceneDepth = null;
  function build() {
    composer?.passes.forEach((p) => p.dispose?.()); composer?.dispose();
    const Q = exporting && T.rank < 2 ? TIERS.high : T;                              // a film is never made at less than high
    clayDetail.value = Q.rank > 0 ? 1 : 0; clayCrease.value = Q.ao ? 0 : 1;          // plain clay for weak devices, with a baked crease where there is no AO
    thin = Q.coat === false; coats();
    if (key.shadow.mapSize.x !== Q.shadow) { key.shadow.mapSize.setScalar(Q.shadow); key.shadow.map?.dispose(); key.shadow.map = null; }
    renderer.shadowMap.needsUpdate = true;
    const msaa = Math.min(Q.msaa, renderer.capabilities.maxSamples);
    const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: msaa, depthTexture: new THREE.DepthTexture(W, H) });   // keeps the scene's depth for the lens
    composer = new EffectComposer(renderer, rt); composer.setPixelRatio(1); composer.setSize(W, H);
    composer.renderTarget2.depthTexture = new THREE.DepthTexture(W, H); composer.msaa = msaa;   // its own, not a shared copy
    const rp = new RenderPass(scene, camera), rpRender = rp.render.bind(rp); composer.addPass(rp);   // remember where the scene left its depth
    rp.render = (r, wb, rb, ...a) => { sceneDepth = rb.depthTexture; rpRender(r, wb, rb, ...a); };
    gtao = null;
    if (Q.ao) {
      gtao = new GTAOPass(scene, camera, W, H); gtao.output = GTAOPass.OUTPUT.Default; gtao.blendIntensity = 0.9; gtao.enabled = look.soft;
      gtao.updateGtaoMaterial({ radius: o.thumb * 0.8, distanceExponent: 1.4, thickness: 1.2, scale: 1.1, samples: Q.ao, distanceFallOff: 1 });   // samples: Q.ao
      gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: Math.round(Q.ao * 0.75) });   // 12 at high
      if (Q.aoRes < 1) { const set = gtao.setSize.bind(gtao); gtao.setSize = (w, h) => set(Math.ceil(w * Q.aoRes), Math.ceil(h * Q.aoRes)); }   // soft shadow at a fraction of the pixels
      if (Q.aoDepth) {
        gtao.setGBuffer(gtao.depthTexture, undefined); const run = gtao.render.bind(gtao);       // undefined: the pass works out which way a surface faces from its depth
        gtao.render = (...a) => { gtao.gtaoMaterial.uniforms.tDepth.value = gtao.pdMaterial.uniforms.tDepth.value = sceneDepth; run(...a); };
      }
      composer.addPass(gtao);
    }
    bokeh = new BokehPass(scene, camera, { focus: 10, aperture: 0.001, maxblur: 0.006 }); composer.addPass(bokeh);
    // The lens reads the depth the scene pass already drew, instead of drawing every triangle again.
    bokeh.materialBokeh.defines.DEPTH_PACKING = 0;
    const quick = Q.lens ? quickLens(bokeh, Q.lens) : null;
    bokeh.render = (r, wb, rb) => {
      const u = bokeh.uniforms;
      u.tDepth.value = sceneDepth; u.tColor.value = rb.texture; u.nearClip.value = camera.near; u.farClip.value = camera.far;
      if (quick && !stage.final) { quick.render(r, wb, rb); return; }
      r.setRenderTarget(wb); bokeh.fsQuad.render(r);
    };
    if (Q.bloom) { bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.5, 0.45, 1.5); composer.addPass(bloom); }
    composer.addPass(new OutputPass());
    grade = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uSeed: { value: 0 }, uFlick: { value: 1 }, uGrain: { value: 0.026 }, uVig: { value: 0.4 }, uLift: { value: C('#3a2450') }, uRes: { value: new THREE.Vector2() } },
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uSeed, uFlick, uGrain, uVig; uniform vec3 uLift; uniform vec2 uRes; varying vec2 u;
        float r(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed * 7.13) * 43758.5453); }
        void main(){
          vec3 c = texture2D(tDiffuse, u).rgb * uFlick;
          c = uLift * .06 + c * (1. - .06 * uLift);
          c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.16);
          c = mix(c, c * mix(uLift, vec3(1.), .45), (1. - smoothstep(.95, .28, distance(u, vec2(.5)))) * uVig);
          c += (r(floor(u * uRes / max(1., min(uRes.x, uRes.y) / 900.))) - .5) * uGrain;
          gl_FragColor = vec4(c, 1.);
        }`,
    });
    composer.addPass(grade);
  }
  const base = new THREE.Vector3(...(o.centre ?? [0, 0, 0]));
  const M = {};                                                                       // the mood as it is now
  let moodFrom = null, moodTo = MOODS[q.get('mood')] ? q.get('mood') : o.mood, moodAt = -9;
  function applyMood(n) {
    const A = MOODS[moodFrom ?? moodTo], B = MOODS[moodTo], f = moodFrom ? smooth(0, 1.5, stage.t - moodAt) : 1;
    for (const k in B) M[k] = B[k].isColor ? (M[k]?.isColor ? M[k] : new THREE.Color()).copy(A[k]).lerp(B[k], f) : lerp(A[k], B[k], f);
    skyMat.uniforms.uTop.value.copy(M.top); skyMat.uniforms.uBot.value.copy(M.bot); skyMat.uniforms.uHaze.value.copy(M.haze);
    scene.fog.color.copy(M.bot).lerp(M.haze, 0.5).multiplyScalar(1.5);                    // the sky goes through the same exposure as the set, so both are lifted to stay luminous
    hemi.color.copy(M.sky); hemi.groundColor.copy(M.ground); hemi.intensity = M.hemi;
    const az = (M.az + o.sun) * Math.PI / 180, el = M.el * Math.PI / 180, d = o.radius * 3;
    key.position.set(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d).add(base); key.target.position.copy(base);
    key.color.copy(M.key); key.intensity = M.keyI * (look.flicker ? 1 + (hash3(n, 3, 7, 1) - 0.5) * 0.04 : 1);
    fill.color.copy(M.fill); fill.intensity = M.fillI; rim.color.copy(M.rim); rim.intensity = M.rimI;
    U.amb.value = M.amb;
    GLOWS.forEach((m) => { const g = m.userData.glow; m.emissiveIntensity = g.by === 'always' ? g.i : M.night * g.i; });
    lamps.forEach(({ l, power, by }) => { l.intensity = power * (by === 'always' ? 1 : M.night); });
    const u = grade.uniforms;
    u.uLift.value.copy(M.lift); u.uFlick.value = look.flicker ? 1 + (hash3(n, 5, 2, 1) - 0.5) * 0.015 : 1; u.uSeed.value = (n % 97) + 0.5;
    u.uGrain.value = look.grain ? 0.026 : 0; u.uVig.value = look.lens ? 0.4 : 0; u.uRes.value.set(W, H);
  }
  function boilAll(n) {
    scene.traverseVisible((ob) => {
      const inf = ob.morphTargetInfluences; if (!inf || inf.length < 3) return;
      const k = look.boil ? (n + (ob.id % 3)) % 3 : 0;
      inf[0] = look.lumps && k === 1 ? 1 : 0; inf[1] = look.lumps && k === 2 ? 1 : 0; inf[2] = look.lumps ? 0 : 1;
    });
  }

  /* camera: named shots, a film made of shots, or free orbit */
  const shots = {}, reel = [], v = (a) => new THREE.Vector3(...a), jig = { pos: new THREE.Vector3(6, 5, 9), tgt: new THREE.Vector3() };
  let cam = { mode: 'shot', name: null, since: 0 };
  let shotLens = 0, shotBlur = 1, freeLens = 0;                                      // a shot's own lens and blur, 0 and 1 = the stage's; freeLens: the free camera's
  let script = [];                                                                    // the film as scene.js wrote it (the Director edits a copy)
  let shape = (q.get('shape') ?? o.shape) in SHAPES ? (q.get('shape') ?? o.shape) : 'window';
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, maxPolarAngle: 1.45, minDistance: o.radius * 0.15, maxDistance: o.radius * 4 });
  controls.addEventListener('start', () => { cam = { mode: 'free' }; stage.onCamera?.('free'); });
  /* walk through the set at puppet height: W A S D or the arrows, drag to look, or the on-screen pad. Solid things stop you. */
  const walk = { pos: new THREE.Vector3(), yaw: 0, pitch: 0, keys: new Set(), pad: [0, 0], solid: [], focus: 3, goal: 0, dirty: false, drag: null, ray: new THREE.Raycaster() };
  const EYE = o.eye ?? 0.82, DOWN = new THREE.Vector3(0, -1, 0), wd = new THREE.Vector3(), wp = new THREE.Vector3(), WALK_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift']);
  const column = (x, z) => { walk.ray.set(wp.set(x, 60, z), DOWN); walk.ray.far = 200; const h = walk.ray.intersectObjects(walk.solid, false); if (!h.length) return null; const g = h[h.length - 1].point.y; return { g, clear: h.every((i) => i.point.y < g + 0.05 || i.point.y > g + EYE + 0.4) }; };
  const floorAt = (x, y, z) => { walk.ray.set(wp.set(x, y, z), DOWN); walk.ray.far = 6; const h = walk.ray.intersectObjects(walk.solid, false)[0]; return h ? h.point.y : null; };
  const blocked = (dx, dz, len) => { walk.ray.set(wp.set(walk.pos.x, walk.pos.y - EYE * 0.55, walk.pos.z), wd.set(dx, 0, dz).normalize()); walk.ray.far = len + 0.45; return walk.ray.intersectObjects(walk.solid, false).length > 0; };
  const tryStep = (mx, mz) => {
    if (!mx && !mz) return false;
    if (blocked(mx, mz, Math.hypot(mx, mz))) return false;
    const feet = walk.pos.y - EYE, g = floorAt(walk.pos.x + mx, walk.pos.y, walk.pos.z + mz);
    if (g == null || g - feet > 0.32 || feet - g > 0.7) return false;                   // the edge of the set, too high a step, or a drop
    walk.pos.x += mx; walk.pos.z += mz; walk.goal = g + EYE; return true;
  };
  function stepWalk(dt) {                                                               // once per screen frame; true when the view changed
    const K = walk.keys, has = (a, b) => (K.has(a) || K.has(b) ? 1 : 0);
    const f = has('w', 'arrowup') - has('s', 'arrowdown') - walk.pad[1], r = has('d', 'arrowright') - has('a', 'arrowleft') + walk.pad[0];
    let moved = walk.dirty; walk.dirty = false;
    if (f || r) {
      const s = Math.sin(walk.yaw), c = Math.cos(walk.yaw), sp = o.radius * 0.16 * (K.has('shift') ? 2.2 : 1) * dt / Math.max(1, Math.hypot(f, r));
      const mx = (s * f - c * r) * sp, mz = (c * f + s * r) * sp;
      if (tryStep(mx, mz) || tryStep(mx, 0) || tryStep(0, mz)) moved = true;            // slide along what is in the way
    }
    const dy = walk.goal - walk.pos.y; if (Math.abs(dy) > 1e-3) { walk.pos.y += dy * Math.min(1, dt * 10); moved = true; }
    return moved;
  }
  const leaveWalk = () => { freeLens = 0;  controls.enabled = true; walk.keys.clear(); walk.pad = [0, 0]; walk.drag = null; };
  const onKey = (e) => { const k = e.key.toLowerCase(); if (cam.mode !== 'walk' || !WALK_KEYS.has(k) || e.ctrlKey || e.metaKey) return; if (e.type === 'keydown') walk.keys.add(k); else walk.keys.delete(k); if (k !== 'shift') e.preventDefault(); };
  addEventListener('keydown', onKey); addEventListener('keyup', onKey);
  canvas.addEventListener('pointerdown', (e) => { if (cam.mode !== 'walk') return; walk.drag = [e.clientX, e.clientY]; canvas.setPointerCapture?.(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (cam.mode !== 'walk' || !walk.drag) return; walk.yaw += (e.clientX - walk.drag[0]) * 0.0045; walk.pitch = Math.max(-1.1, Math.min(1.1, walk.pitch + (e.clientY - walk.drag[1]) * 0.0035)); walk.drag = [e.clientX, e.clientY]; walk.dirty = true; });
  const dragEnd = () => { walk.drag = null; }; canvas.addEventListener('pointerup', dragEnd); canvas.addEventListener('pointercancel', dragEnd);
  function setCamera(t) {
    shotLens = 0; shotBlur = 1;
    if (cam.mode === 'free') { controls.update(); shotLens = freeLens; return; }
    if (cam.mode === 'walk') {                                                        // a wider lens, a gentler blur, and focus on whatever is straight ahead
      const cp = Math.cos(walk.pitch); wd.set(Math.sin(walk.yaw) * cp, Math.sin(walk.pitch), Math.cos(walk.yaw) * cp);
      walk.ray.set(walk.pos, wd); walk.ray.far = 14; const hit = walk.ray.intersectObjects(walk.solid, false)[0];
      walk.focus += (Math.max(0.9, Math.min(9, hit ? hit.distance : 6)) - walk.focus) * 0.3;
      camera.position.copy(walk.pos); controls.target.copy(walk.pos).addScaledVector(wd, walk.focus); camera.lookAt(controls.target);
      shotLens = o.walkLens ?? 52; shotBlur = 0.45; return;
    }
    let s, k = 0;
    if (cam.mode === 'film' && reel.length) {
      let u = t % stage.duration;
      for (const r of reel) { s = r; if (u < r.seconds) break; u -= r.seconds; }
      k = clamp01(u / s.seconds);
    } else { s = shots[cam.name] ?? Object.values(shots)[0]; k = s?.to || s?.move ? clamp01((t - cam.since) / (s.seconds ?? 6)) : 0; }
    if (!s) return;
    shotLens = s.lens ?? 0; shotBlur = s.blur ?? 1;
    const e = lerp(k, easeInOut(k), 0.5);
    jig.pos.copy(v(s.pos)); jig.tgt.copy(v(s.tgt));
    const a = W / H, tf = a < 1 ? lin(1, 0.5625, a) : 0, p = s.tall ?? {};
    if (a < 1) {                                                                       // a tall frame: its own aim, and step back so the set still fits
      if (p.pos) jig.pos.lerp(v(p.pos), tf);
      if (p.tgt) jig.tgt.lerp(v(p.tgt), tf);
      jig.pos.sub(jig.tgt).multiplyScalar(lerp(1, p.back ?? (p.pos ? 1 : 1.2), tf)).add(jig.tgt);
    }
    if (s.to) { jig.pos.add(v(s.to.pos ?? s.pos).sub(v(s.pos)).multiplyScalar(e)); jig.tgt.add(v(s.to.tgt ?? s.tgt).sub(v(s.tgt)).multiplyScalar(e)); }
    if (look.flicker) jig.pos.addScalar((hash3(Math.floor(t * o.fps), 1, 4, 2) - 0.5) * 0.0006 * jig.pos.distanceTo(jig.tgt));   // someone bumped the tripod
    camera.position.copy(jig.pos); camera.lookAt(jig.tgt); controls.target.copy(jig.tgt);
    stage.focusAt = s.focus ? v(s.focus) : jig.tgt.clone();
    if (tf && p.focus) stage.focusAt.lerp(v(p.focus), tf);                            // a tall frame can focus somewhere else (an over-the-shoulder: the far face)
    if (s.move || s.roll) {                                                            // moves from clay-cameras.js: orbit, crane, follow, rack focus...
      const rig = { pos: jig.pos, tgt: jig.tgt, focus: stage.focusAt };
      for (const m of [].concat(s.move ?? [])) m(k, t, rig, stage);
      if (rig.blur) shotBlur = rig.blur;
      camera.position.copy(jig.pos); camera.lookAt(jig.tgt); camera.rotateZ((s.roll ?? 0) * Math.PI / 180); controls.target.copy(jig.tgt);
    }
  }
  function focusLens() {
    if (cam.mode === 'free') { shotLens = freeLens; shotBlur = 1; }                  // a lens chosen while framing shows at once
    const a = W / H;
    camera.aspect = a;
    camera.fov = a >= 1 ? o.lens : Math.atan(Math.tan(o.lens * Math.PI / 360) / Math.max(a, 0.62)) * 360 / Math.PI;
    camera.updateProjectionMatrix();
    const d = camera.position.distanceTo(cam.mode === 'free' || cam.mode === 'walk' ? controls.target : stage.focusAt ?? controls.target);
    bokeh.enabled = look.lens && o.focus > 0;
    bokeh.uniforms.focus.value = d; bokeh.uniforms.aspect.value = a;
    const wide = 1.78 / Math.min(1.78, Math.max(1, a));                                // blur follows the short side, so a Reel is as soft as a wide frame
    bokeh.uniforms.aperture.value = 0.011 * o.focus * wide / Math.max(2, d); bokeh.uniforms.maxblur.value = 0.0075 * wide;
    if (shotLens || shotBlur !== 1) { if (shotLens) { camera.fov = Math.atan(Math.tan(camera.fov * Math.PI / 360) * Math.tan(shotLens * Math.PI / 360) / Math.tan(o.lens * Math.PI / 360)) * 360 / Math.PI; camera.updateProjectionMatrix(); } bokeh.uniforms.aperture.value *= shotBlur; bokeh.uniforms.maxblur.value *= Math.sqrt(shotBlur); }   // a shot's own lens and blur
  }
  const live = { tracer: null, at: -1, when: 0, cam: new THREE.Matrix4(), loading: null, allowed: false };
  function liveDraw() {
    const b = live.tracer, on = stage.bounce > 0;
    if (on) {
      const moved = !live.cam.equals(camera.matrixWorld), now = performance.now();
      if (stage.t !== live.at || (moved && now - live.when > 80)) { b.update(); live.at = stage.t; live.when = now; live.cam.copy(camera.matrixWorld); }
      else b.show();
      const g = hemi.groundColor.clone(); hemi.groundColor.setRGB(0, 0, 0);        // the traced bounce replaces the even fake one
      try { composer.render(); } finally { hemi.groundColor.copy(g); }
    } else { b.off(); composer.render(); }
  }
  const draw = () => { focusLens(); if (stage.building && !stage.playing && !exporting && !stage.final) return; if (stage.final) stage.final(); else if (live.tracer) liveDraw(); else composer.render(); };   // stage.final: the slow optical render from clay-final.js

  const ticks = [], lates = [], lamps = [];
  // everybody at second t: the scene's own moves, then the nods of whoever is talking. What hangs loose follows from that (after)
  let folk = [], folkOf = -1; const onSet = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  const company = () => { if (folkOf !== scene.children.length) { folkOf = scene.children.length; folk = []; scene.traverse((o) => { if (o.head && o.face?.hint) folk.push(o); }); } return folk; };   // everybody with a face
  const run = (t) => { const was = stage.t; stage.t = t; for (const f of ticks) f(t); if (stage.lines.length) for (const w of new Set(stage.lines.map((q) => q.who))) if (w?.userData?.says) nods(w, t); if (stage.lines.some((q) => t >= q.at && t < q.at + q.seconds + 1.7)) company().forEach((w, i) => onSet(w) && listens(w, t, stage.lines, i * 1.7 + 1)); stage.t = was; };
  const stage = {
    batch, THREE, scene, camera, renderer, look, M, shots, t: 0, duration: o.duration, options: o, low, playing: false, focusAt: null,
    final: null, get rig() { return { composer, bokeh, key, hemi, fill, scene }; },                     // what clay-final.js needs to drive the passes
    controls,
    // bounce: how much light bounces off the clay (0 off, 1 natural, 2 double). Final renders always trace it; the live
    // page traces a lighter version on desktop GPUs (high and ultra), so moving the slider shows the change.
    bounce: o.bounce ?? 1,
    setBounce(v) { stage.bounce = Math.max(0, +v || 0); live.at = -1; if (!live.allowed) return; if (stage.bounce > 0) stage.traceLive(); if (!stage.playing) draw(); },
    get bounceLive() { return live.allowed; },                                       // true: the slider changes the picture right away
    // traceLive(on = true): start or stop the live tracer. play() starts it by itself on high and ultra.
    async traceLive(on = true) {
      if (!on) { live.tracer?.dispose(); live.tracer = null; if (!stage.playing) draw(); return false; }
      if (live.tracer || o.liveBounce === false) return !!live.tracer;
      live.loading ??= import('./clay-bounce.js').then((m) => m.bounce(stage, { rays: 4, passes: 1, scale: 0.35, budget: 6 }))
        .then((t) => { live.tracer = t; live.at = -1; if (!stage.playing) draw(); }, (e) => { console.warn('claykit: no live bounce light (' + e.message + ')'); });
      await live.loading; return !!live.tracer;
    },
    // still({ samples: 64, width?, height?, t?, type? }): a final-quality picture as a Blob. See clay-final.js.
    async still(opts) {
      await stage.swapping; const up = T.rank < 2 && !exporting; if (!up) return (await import('./clay-final.js')).still(stage, opts);
      const m = await import('./clay-final.js'), w = W, h = H; exporting = true; stage.size(W, H);      // a still is a deliverable: high quality, whatever the live tier
      try { return await m.still(stage, opts); } finally { exporting = false; stage.size(w, h); stage.seek(stage.t); }
    },
    // add(object, tick?): tick(t, object) runs once per clay frame. An object with its own .tick is animated automatically.
    add(ob, tick) { scene.add(ob); hung.find(ob); if (tick) ticks.push((t) => tick(t, ob)); else if (ob.tick) ticks.push(ob.tick); if (ob.late) lates.push((t) => ob.late(t, stage)); return ob; },   // ob.late(t, stage) runs once the camera is in place
    tick(fn) { ticks.push(fn); },
    // join(ob): somebody put into a group that is on the set already, in the place of someone else: what hangs loose on them swings too
    join(ob) { hung.find(ob); folkOf = -1; return ob; },
    // say(who, at, line, { feel, voice, style, seconds, level, pan }): somebody speaks, in babble: the mouth, the nods and the sound. See clay-acting.js. Returns { from, to, seconds }
    lines: [], say(who, at, line, opts) { return say(stage, who, at, line, opts); },
    // pose(t): move everything to time t without drawing (to measure a film before it is shown)
    pose(t) { stage.t = look.twos ? Math.floor(t * o.fps + 1e-6) / o.fps : t; run(stage.t); hung.after(stage.t); },
    // rigs({ kind, for, skip, shots }): leave the sticks that hold up whatever flies in the picture (lib/clay-rigs.js). rigs(false): none
    rigs(r = true) { o.rigs = r; return stage; },
    // the shot on screen now, in a film or out of it
    get shotNow() { if (cam.mode === 'film' && reel.length) { let u = stage.t % stage.duration; for (const r of reel) { if (u < r.seconds) return r.shot; u -= r.seconds; } return reel[reel.length - 1].shot; } return cam.mode === 'shot' ? cam.name ?? Object.keys(shots)[0] : cam.mode; },
    // plan([{ who, does, at, react, eye, why }, ...]): what each cut of the film is for, one entry a cut (null: no acting in it). Changes nothing on screen;
    // `capture.mjs direct` holds the footage to it. See references/directing.md
    planned: null, plan(list) { stage.planned = list; return stage; },
    // lamp({ at, color, power, reach, by }): a real light. Glowing lumps shine but do not light their neighbours; this does. At most about 6.
    lamp({ at = [0, 1, 0], color = '#ffc46b', power = 8, reach = 5, by = 'night' } = {}) { const l = new THREE.PointLight(color, 0, reach, 1.6); l.position.set(...at); lamps.push({ l, power, by }); scene.add(l); return l; },
    // shot(name, { pos, tgt, focus?, to?: { pos?, tgt? }, seconds?, tall?: { pos?, tgt?, back?, focus? } })
    shot(name, s) { shots[name] = { name, ...s }; cam.name ??= name; return stage; },
    // also: move (one or a list from clay-cameras.js), lens (degrees), blur (x the stage's), roll (degrees)
    // film([{ shot: 'wide', seconds: 4 }, ...]): hard cuts between shots, looping
    film(list, { edit = false } = {}) { if (!edit) script = list.map((r) => ({ ...r })); reel.length = 0; list.forEach((r) => reel.push({ ...shots[r.shot], ...r })); stage.duration = reel.reduce((a, r) => a + r.seconds, 0); cam = { mode: 'film' }; return stage; },
    use(name) { leaveWalk(); freeLens = 0; if (name === 'film') { cam = { mode: 'film' }; clock = 0; } else cam = { mode: 'shot', name, since: stage.t }; stage.onCamera?.(name); },
    // free(at?): drag to orbit, from wherever the camera is now, or from at: { pos, tgt, lens }
    free(at) { leaveWalk(); freeLens = at?.lens && at.lens !== o.lens ? at.lens : 0; if (at) { camera.position.fromArray(at.pos); controls.target.fromArray(at.tgt); camera.lookAt(controls.target); } cam = { mode: 'free' }; stage.onCamera?.('free'); if (at && !stage.playing) stage.seek(stage.t); },
    set freeLens(v) { freeLens = v === o.lens ? 0 : v; if (!stage.playing) draw(); },
    // walk(at?): step into the set at puppet height. at: [x, z] to start somewhere particular; otherwise in front of what the camera was looking at.
    walk(at) {
      scene.updateMatrixWorld(true); walk.solid = [];
      const gather = (ob) => { if (ob.userData.backdrop || ob.userData.table || !ob.visible) return; if (ob.isMesh && !ob.isInstancedMesh) walk.solid.push(ob); ob.children.forEach(gather); };   // the set only: not the desk, the room or the painted sky
      gather(scene);
      const tx = controls.target.x, tz = controls.target.z, a0 = Math.atan2(camera.position.x - tx, camera.position.z - tz);
      let spot = null;
      const tries = at ? [at] : [0.28, 0.4, 0.2, 0.52, 0.12, 0.64].flatMap((d) => [0, 0.5, -0.5, 1, -1].map((da) => [tx + Math.sin(a0 + da) * o.radius * d, tz + Math.cos(a0 + da) * o.radius * d]));
      for (const [x, z] of tries) { const c = column(x, z); if (c && (c.clear || at)) { spot = [x, c.g, z]; break; } }
      if (!spot) { const c = column(tx, tz); spot = [tx, c ? c.g : 0, tz]; }
      walk.pos.set(spot[0], spot[1] + EYE, spot[2]); walk.goal = walk.pos.y; walk.pitch = 0; walk.focus = 3; walk.keys.clear(); walk.pad = [0, 0];
      walk.yaw = Math.atan2(tx - spot[0], tz - spot[2]);                               // facing what the last camera was looking at
      controls.enabled = false; cam = { mode: 'walk' }; stage.onCamera?.('walk'); stage.seek(stage.t);
    },
    get walking() { return cam.mode === 'walk'; },
    pad(x, y) { walk.pad = [x, y]; },                                                  // an on-screen stick: x right, y back, each -1 to 1
    // shape(name): the frame the page shows. 'window' fills the window; 'wide' 16:9, 'phone' 9:16, 'square' 1:1, 'feed' 4:5 letterbox it.
    shape(name) { if (!(name in SHAPES)) throw new Error('claykit: no shape ' + name + '. Shapes: ' + Object.keys(SHAPES).join(', ')); shape = name; stage.fit(); stage.seek(stage.t); },
    get shapeName() { return shape; },
    get hasFilm() { return reel.length > 0; },
    get script() { return script; },                                                 // the film as scene.js wrote it
    // goto(t): jump the film clock to t (seconds) and show that frame
    goto(t) { clock = Math.max(0, t); stage.seek(clock); },
    // view: where the camera is and what it looks at, as arrays (for saving a framing)
    get view() { return { pos: camera.position.toArray(), tgt: controls.target.toArray(), lens: freeLens || shotLens || o.lens }; },
    get camMode() { return cam.mode; },
    get cuts() { let t = 0; return reel.map((r) => { const c = { shot: r.shot, from: t, seconds: r.seconds }; t += r.seconds; return c; }); },   // the film as a list, for storyboards
    get moodName() { return moodTo; },
    mood(name, now = false) {
      if (!MOODS[name]) throw new Error('claykit: no mood ' + name + '. Moods: ' + Object.keys(MOODS).join(', '));
      moodFrom = now ? null : moodTo; moodTo = name; moodAt = stage.t;
    },
    // set('twos' | 'boil' | 'prints' | 'lumps' | 'fuzz' | 'colour' | 'lens' | 'flicker' | 'grain' | 'soft', on)
    // 'rigs' too: the first time, it resolves once they are built
    set(k, on) {
      look[k] = on;
      if (k === 'rigs') {
        const show = () => { if (!stage.playing) stage.seek(stage.t); };
        if (!on || stage.rigged) { show(); return Promise.resolve(); }
        return stage.rigging ??= import('./clay-rigs.js').then((m) => { stage.rigged = m.install(stage, typeof o.rigs === 'object' ? o.rigs : {}); show(); });
      }
      U.prints.value = look.prints ? 1 : 0; U.colour.value = look.colour ? 1 : 0; U.fuzz.value = U.wax.value = look.fuzz ? 1 : 0;
      MATS.forEach((m) => { m.sheen = look.fuzz ? m.userData.sheen : 0; });
      key.castShadow = look.soft; if (gtao) gtao.enabled = look.soft;
      renderer.shadowMap.needsUpdate = true;
    },
    size(w, h) { W = Math.max(2, w | 0); H = Math.max(2, h | 0); renderer.setPixelRatio(1); renderer.setSize(W, H, false); build(); },
    // Render the world at time t. The same t always gives the same picture.
    seek(t) {
      const n = Math.floor(t * o.fps + 1e-6);
      stage.t = look.twos ? n / o.fps : t;
      run(stage.t); hung.after(stage.t);
      renderer.shadowMap.needsUpdate = true;                                          // the puppets may have moved
      setCamera(stage.t); for (const f of lates) f(stage.t); applyMood(n); boilAll(n); draw();
    },
    // Draw again without moving anything (a camera nudge, a benchmark).
    redraw() { draw(); },
    // Make the shaders of the next picture side by side, off the main thread, before it is drawn. Drawn cold, each one is waited for in
    // turn, seconds in all. A dry run of the frame, with nothing drawn, says which material meets which kind of mesh in which pass.
    // under: a function that puts another look on and returns one that takes it off again. Its shaders are then made in small slices while
    // the page plays on in the look it has (swapIn uses this).
    async warm({ seconds = 20, under } = {}) {
      let off = under?.();
      const NONE = [], jobs = [], seen = new Set(), direct = renderer.renderBufferDirect, fog = scene.fog, none = new THREE.Scene(), was = renderer.getRenderTarget();
      renderer.renderBufferDirect = (cam, from, g, m, ob) => {
        const rt = renderer.getRenderTarget(), cut = renderer.localClippingEnabled && m.clippingPlanes && (from !== null || m.clipShadows) ? m.clippingPlanes : NONE, id = [m.uuid, cut.length, m.side, rt ? rt.texture.colorSpace ?? '' : 'screen', from === scene, ob.type, !!ob.isInstancedMesh, !!ob.instanceColor, !!ob.isBatchedMesh, ob.receiveShadow, Object.keys(g.attributes).join(), g.morphAttributes.position?.length, g.morphAttributes.normal?.length].join('|');
        if (!seen.has(id)) { seen.add(id); jobs.push({ rt, m, cut, side: m.side, cam, from, ob: Object.create(ob, { material: { value: m }, geometry: { value: g } }) }); }
      };
      try { stage.seek(stage.t); } finally { renderer.renderBufferDirect = direct; renderer.shadowMap.needsUpdate = true; off?.(); }
      if (under) { for (let i = jobs.length; i--;) if (!jobs[i].m.userData.bump) jobs.splice(i, 1); }                // only clay changes its look
      // three counts the planes a material is cut by (the table's edge) only while it draws: one triangle that leaves no mark sets the count for all alike
      const tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Array(9).fill(0), 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false })); tri.frustumCulled = false;
      let cuts = -1; jobs.sort((a, b) => a.cut.length - b.cut.length);
      const make = (until) => { try {
        for (let j; performance.now() < until && (j = jobs.shift());) {
          const { rt, m, cut, side, cam, from, ob } = j;
          if (cut.length !== cuts) { cuts = cut.length; tri.material.clippingPlanes = cuts ? cut : null; tri.material.needsUpdate = true; renderer.setRenderTarget(composer.readBuffer); renderer.render(tri, camera); }
          const keep = m.side; m.side = side; renderer.setRenderTarget(rt); if (from === null) scene.fog = null;                          // null: the shadow pass, lit like the scene but without its fog
          try { renderer.compile({ traverse: (f) => f(ob), traverseVisible() {} }, cam, from === null || from === scene ? scene : none); } finally { m.side = keep; scene.fog = fog; if (under) m.needsUpdate = true; }   // else the next frame would wait for the new one
        }
      } finally { renderer.setRenderTarget(was); cuts = -1; } };
      if (!under) make(Infinity);
      else while (jobs.length) { await new Promise((r) => setTimeout(r, 20)); off = under(); try { make(performance.now() + 6); } finally { off(); } }
      tri.geometry.dispose(); tri.material.dispose();
      const end = performance.now() + seconds * 1000;
      while (performance.now() < end && renderer.info.programs.some((p) => !p.isReady())) await new Promise((r) => setTimeout(r, 12));
      return renderer.info.programs.length;
    },
    // swapIn(set): change the look of all clay while the page plays, without a stall. set(true) puts the new look on, set(false) takes it
    // off. The new shaders are made in the background, then every piece changes at the same frame. record() and still() wait for it.
    swapIn(set) {
      const turn = (on) => { set(on); MATS.forEach((m) => { m.needsUpdate = true; }); };
      return stage.swapping = stage.warm({ under: () => { turn(true); return () => turn(false); } }).catch((e) => console.warn('claykit: swapped without a warm-up', e)).then(() => { turn(true); stage.swapping = null; if (!stage.playing) stage.seek(stage.t); });
    },
    // stage.quality: the tier in use. setQuality('low' | 'medium' | 'high' | 'ultra') forces one.
    get quality() { return { name: tierName, ...T, msaa: composer.msaa, adapt, auto }; },
    setQuality(name) {
      if (!TIERS[name]) throw new Error('claykit: no quality ' + name + '. Tiers: ' + Object.keys(TIERS).join(', '));
      tierName = name; T = TIERS[name]; low = stage.low = name === 'low'; adapt = 1; slow = 0;
      stage.fit(); stage.seek(stage.t);                                              // a rebuilt chain needs this frame's light and grade again
    },
    fit() {   // the tier caps the pixel ratio and the pixel count; adapt shrinks it further on a struggling machine
      const f = q.get('size'), s = f && (FORMATS[f] ?? f.split('x').map(Number)), dpr = Math.min(devicePixelRatio || 1, T.dpr);
      const A = SHAPES[shape], W0 = innerWidth * dpr, H0 = innerHeight * dpr;
      const [w, h] = s || (A ? [Math.min(W0, H0 * A), Math.min(W0, H0 * A) / A] : [W0, H0]), k = Math.min(1, Math.sqrt(T.px / (w * h))) * adapt;
      stage.size(w * k, h * k); canvas.style.objectFit = s || A ? 'contain' : ''; canvas.style.background = A && !s ? '#1d1722' : '';   // a chosen shape sits letterboxed on a dark surround
    },
    play() {
      stage.playing = true; if (o.batch !== false && !q.has('nobatch')) batch.start();
      let last = performance.now(), shown = -1, drewAt = 0, skip = 3;
      const free = auto, bounceNow = () => {
        live.allowed = T.rank >= 2 && o.liveBounce !== false && !q.has('nobounce');
        if (live.allowed && stage.bounce > 0) stage.traceLive();                       // desktop GPUs see the bounce light live
        else if (live.tracer) stage.traceLive(false);
      };
      // the page's own change of tier: if it changes the clay's shader, the new one is made in the background first
      const move = (name) => {
        const next = TIERS[name].coat === false, from = tierName, go = () => {
          if (stage.playing && tierName === from && !exporting) { stage.setQuality(name); stage.onQuality?.(stage.quality); } else { thin = T.coat === false; coats(); }   // someone chose a tier meanwhile: theirs stands
          bounceNow();
        };
        if (next === thin) go(); else stage.swapIn((on) => { thin = on ? next : !next; coats(); }).then(go);
      };
      if (auto) {                                                                     // one timed frame says more than the GPU's name
        const gl = renderer.getContext(), px = new Uint8Array(4), frame = () => { const t0 = performance.now(); draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t0; };
        frame(); const ms = frame(); auto = false; stage.probeMs = Math.round(ms);
        if (ms > 50 && T.rank > 0) move(T.rank > 1 && ms < 150 ? 'medium' : 'low');
        else if (ms < 12 && tierName === 'medium') move('high');
      }
      if (!stage.swapping) bounceNow();
      // Frames that keep missing 1/24 s shrink the picture a notch (never back up, so it cannot flicker
      // between sizes). Exports are unaffected: record() and capture.mjs never run this loop.
      const watch = (ms) => {
        if (skip > 0) { skip--; return; }
        slow = ms > 1000 / 24 ? slow + 1 : Math.max(0, slow - 1);
        if (slow >= 10 && adapt > 0.6 && o.adapt !== false) { adapt *= 0.85; slow = 0; skip = 3; stage.fit(); stage.seek(clock); stage.onQuality?.(stage.quality); }
        else if (slow >= 10 && adapt <= 0.6 && free && T.rank > 0 && o.adapt !== false && !stage.swapping) { slow = 0; skip = 12; move(T.rank > 1 ? 'medium' : 'low'); }   // small as it gets and still slow: the next tier down
      };
      const loop = (now) => {
        raf = requestAnimationFrame(loop);
        if (!stage.playing || !seen || document.hidden) { last = now; drewAt = 0; return; }   // nobody is looking: hold this clay frame
        if (drewAt) watch(now - drewAt);
        drewAt = 0;
        const dt = Math.min(0.1, Math.max(0, now - last) / 1000); clock += dt; last = now;   // never backwards (headless Chrome can hand out older timestamps)
        const stepped = cam.mode === 'walk' && stepWalk(dt);
        const n = Math.floor(clock * o.fps);
        if (!look.twos || n !== shown) { shown = n; stage.seek(clock); stage.onFrame?.(n); drewAt = now; }
        else if (cam.mode === 'free' && controls.update()) { draw(); drewAt = now; }   // a drag stays smooth while the puppets hold their pose
        else if (stepped) { setCamera(clock); draw(); drewAt = now; }                  // so does a walk
        if (!drewAt) batch.lighter();                                                  // nothing to draw this time: make the far-away versions of things (low and medium only)
      };
      raf = requestAnimationFrame(loop);
    },
    // Free the GPU memory (geometry, materials, render targets) and stop. For pages that swap scenes.
    dispose() {
      stage.playing = false; cancelAnimationFrame(raf); removeEventListener('resize', onResize); removeEventListener('keydown', onKey); removeEventListener('keyup', onKey); io.disconnect(); controls.dispose();
      composer.passes.forEach((p) => p.dispose?.()); composer.dispose();
      scene.traverse((ob) => { ob.geometry?.dispose(); [ob.material].flat().forEach((m) => m?.dispose()); if (ob.isLight || ob.isInstancedMesh) ob.dispose(); });
      batch.dispose(); live.tracer?.dispose(); live.tracer = null; key.shadow.map?.dispose(); scene.environment?.dispose(); renderer.renderLists.dispose(); renderer.dispose(); ticks.length = 0; lates.length = 0;
    },
    // sound.ambience / cue / music / shot: sound laid out on film time (lib/clay-sound.js), made on first use
    get sound() { return this._sound ??= soundFor(stage, () => reel, () => cam); },
    // Film it: an H.264 MP4 Blob. 24 fps video with each clay frame held for two, like a real stop-motion print.
    // quality: 'final' (with samples) renders it the slow, photographic way; sound: false films it silent.
    async record({ seconds = stage.duration, fps = 24, width = 1920, height = 1080, from = 0, onProgress, sound = true, quality, samples } = {}) {
      if (!('VideoEncoder' in window)) throw new Error('This browser cannot encode video. Use a recent Chrome or Edge.');
      const { Muxer, ArrayBufferTarget } = await import('https://cdn.jsdelivr.net/npm/mp4-muxer@5.1.3/build/mp4-muxer.mjs');
      await stage.swapping; const was = { playing: stage.playing, W, H, clock };
      stage.playing = false; width &= ~1; height &= ~1;
      let failed = null;
      try {
        exporting = true; stage.size(width, height);                                 // full quality, whatever the live tier
        const aud = sound && stage._sound?.active ? await stage._sound.track(seconds, from) : null;                  // null: exactly the silent path
        const mux = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'avc', width, height, frameRate: fps }, ...(aud && { audio: aud.mux }), fastStart: 'in-memory' });
        await aud?.encode(mux);                                                                                   // the whole track goes in first
        const enc = new VideoEncoder({ output: (c, m) => mux.addVideoChunk(c, m), error: (e) => { failed = e; } });
        const conf = { codec: width * height > 2100000 ? 'avc1.640033' : 'avc1.64002a', width, height, bitrate: Math.round(width * height * 8), framerate: fps, avc: { format: 'avc' } };
        if (!(await VideoEncoder.isConfigSupported(conf)).supported) throw new Error(`This browser cannot encode ${width}x${height} video.`);
        enc.configure(conf);
        const total = Math.round(seconds * fps);
        const fin = quality === 'final' ? (await import('./clay-final.js')).finalPass(stage, samples) : stage.final;   // useFinal() also counts
        await fin?.ready;
        let held = null, heldN = -1;                                                       // a clay frame held on twos is rendered once and reused
        for (let i = 0; i < total; i++) {
          const n = look.twos ? Math.floor((from + i / fps) * o.fps + 1e-6) : i;
          if (!fin) stage.seek(from + i / fps);
          else if (n !== heldN) { const k = stage.final; stage.final = fin; try { stage.seek(from + i / fps); } finally { stage.final = k; } held?.close(); held = new VideoFrame(canvas, { timestamp: 0 }); heldN = n; }
          const f = new VideoFrame(fin ? held : canvas, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
          enc.encode(f, { keyFrame: i % (fps * 2) === 0 }); f.close();
          if (failed) throw failed;
          onProgress?.((i + 1) / total);
          while (enc.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 4));
          if (i % 4 === 0) await new Promise((r) => setTimeout(r, 0));
        }
        held?.close(); if (fin !== stage.final) fin?.dispose();
        await enc.flush(); mux.finalize();
        return new Blob([mux.target.buffer], { type: 'video/mp4' });
      } finally { exporting = false; stage.size(was.W, was.H); clock = was.clock; stage.playing = was.playing; stage.seek(clock); }   // exporting = false
    },
    // Numbers to check a frame against references/look.md.
    measure() {
      const w = 320, h = Math.round(320 * H / W), cv = document.createElement('canvas'), N = w * h, hue = new Array(12).fill(0);
      cv.width = w; cv.height = h;
      const g = cv.getContext('2d');
      draw(); g.drawImage(canvas, 0, 0, w, h);
      const d = g.getImageData(0, 0, w, h).data;
      let L = 0, sat = 0, hot = 0, black = 0;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), s = mx ? (mx - mn) / mx : 0;
        L += r * 0.299 + gg * 0.587 + b * 0.114; sat += s; if (mn > 0.97) hot++; if (mx < 0.05) black++;
        if (s > 0.15) { const c = mx - mn, k = mx === r ? ((gg - b) / c) % 6 : mx === gg ? (b - r) / c + 2 : (r - gg) / c + 4; hue[Math.floor(((k * 60 + 360) % 360) / 30)]++; }
      }
      let pieces = 0;
      scene.traverse((ob) => { if (ob.isInstancedMesh) pieces += ob.count; else if (ob.isMesh && !ob.userData.backdrop) pieces++; });
      renderer.render(scene, camera);
      const info = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }, r3 = (x) => Math.round(x * 1000) / 1000;
      draw();
      return { brightness: r3(L / N), saturation: r3(sat / N), blownPct: r3(hot / N * 100), blackPct: r3(black / N * 100), hueFamilies: hue.filter((x) => x / N > 0.03).length, pieces, ...info };
    },
  };
  const hung = swing(stage, run);                                                    // braids, scarf ends, ears: clay-swing.js
  stage.fit();
  const onResize = () => { if (stage.playing) { stage.fit(); stage.seek(clock); } };   // named, so dispose can remove it
  addEventListener('resize', onResize);
  const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; }); io.observe(canvas);   // scrolled away: stop drawing
  return stage;
}

// The Director's and Edit mode's saved changes: packed into the page by bundle.mjs, or director.json beside it, or this browser's copy.
// The newest wins. None: null.
async function direction() {
  const all = [];
  try { const el = document.getElementById('clay-direction'); if (el) all.push(JSON.parse(el.textContent)); } catch { /* not ours */ }
  if (location.protocol.startsWith('http')) try { const r = await fetch('director.json', { cache: 'no-store' }); if (r.ok) all.push(await r.json()); } catch { /* none */ }
  try { const s = localStorage.getItem('clay-direction:' + location.pathname); if (s) all.push(JSON.parse(s)); } catch { /* storage off */ }
  return all.filter((d) => d && typeof d === 'object' && !Array.isArray(d)).sort((a, b) => (b.saved ?? 0) - (a.saved ?? 0))[0] ?? null;
}

// Three little balls that hop while the set is being made. They move by transform alone, so they keep going while the page is busy.
// settings.loader === false leaves them out.
function waiting(canvas) {
  const was = canvas.style.visibility; canvas.style.visibility = 'hidden';            // black until the first picture: the page's own colour shows instead
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, el = document.createElement('div');
  el.setAttribute('role', 'status'); el.setAttribute('aria-label', 'Loading'); el.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;gap:12px;pointer-events:none;z-index:5;transition:opacity .25s';
  ['#e8735a', '#f2b84b', '#5fa8a0'].forEach((c, i) => {
    const b = document.createElement('i'); b.style.cssText = `width:20px;height:19px;border-radius:52% 48% 50% 50%;background:${c};box-shadow:inset -3px -4px 5px #0002,0 2px 3px #0002`; el.append(b);
    if (!calm) b.animate([{ transform: 'translateY(0) scale(1.08,.9)' }, { transform: 'translateY(-16px) scale(.96,1.05)' }, { transform: 'translateY(0) scale(1.08,.9)' }], { duration: 900, delay: i * 130, iterations: Infinity, easing: 'ease-in-out' });
  });
  document.body.append(el);
  return { shown: new Promise((r) => { setTimeout(r, 120); requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0))); }), done() { canvas.style.visibility = was; el.style.opacity = 0; setTimeout(() => el.remove(), 300); } };
}

// Boot a page: build the scene, draw one frame, then play (unless ?hold, which capture.mjs uses).
export async function mount(canvas, scene, settings = {}) {
  const q = new URLSearchParams(location.search), wait = q.has('hold') || settings.loader === false ? null : waiting(canvas); if (wait) await wait.shown;
  const stage = createStage(canvas, settings);
  window.__clay = stage;
  try {
    const t0 = performance.now();
    stage.building = true;                                                          // a scene may seek to pose and measure things: nobody sees that picture, so it is not drawn
    try { await scene(stage); } finally { stage.building = false; }
    const d = await direction();                                                     // the Director's edits (director.json), if any
    if (d?.edits) await import('./clay-edit.js').then((m) => m.apply(stage, d.edits));   // Edit mode's changes to the things in the set: before the film and the rigs, which measure them
    if (d) await import('./clay-director.js').then((m) => m.apply(stage, d));
    if (stage.options.rigs && d?.rigs === undefined) await stage.set('rigs', true);
    if (stage.shots[q.get('shot')]) stage.use(q.get('shot'));
    if (stage.options.batch !== false && !q.has('nobatch')) { stage.building = true; try { stage.seek(0); } finally { stage.building = false; } stage.batch.start(); }   // posed, boiled and lit first, not drawn: pieces are gathered in the pose they will have
    if (!q.has('nowarm')) await stage.warm().catch((e) => console.warn('claykit: warm-up skipped', e));
    stage.seek(0);
    stage.buildMs = Math.round(performance.now() - t0); stage.ready = true;
    wait?.done(); if (!q.has('hold')) stage.play();
  } catch (e) { stage.error = String(e.stack || e); console.error(e); wait?.done(); }
  return stage;
}
