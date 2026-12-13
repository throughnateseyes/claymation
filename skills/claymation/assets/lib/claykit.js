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
export function noise(x, y = 0, z = 0, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const c = (a, b, d) => hash3(xi + a, yi + b, zi + d, s);
  return lerp(lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
export const fbm = (x, y, z, s = 0) => noise(x, y, z, s) * 0.62 + noise(x * 2.03, y * 2.03, z * 2.03, s + 7) * 0.28 + noise(x * 4.1, y * 4.1, z * 4.1, s + 13) * 0.1;

/* ---------- shared look controls: every clay material reads these ---------- */
const U = { prints: { value: 1 }, colour: { value: 1 }, fuzz: { value: 1 }, wax: { value: 1 }, thumb: { value: 0.6 }, amb: { value: 1 },
  bounce: { value: null }, bouncePos: { value: null }, bounceOn: { value: 0 }, bounceVP: { value: new THREE.Matrix4() }, bounceRes: { value: new THREE.Vector2(1, 1) } };
// Light bounced off nearby clay, traced by clay-bounce.js for final renders: it sets these, and every clay surface adds it.
export const bounceLight = { tex: U.bounce, pos: U.bouncePos, on: U.bounceOn, vp: U.bounceVP, res: U.bounceRes };
const MATS = new Map();
const GLOWS = new Set();

/* ---------- sculpting ---------- */
const KEEP = new Set(['position', 'color', 'clayAxis', 'clayWeld']);   // [realism]
function tidy(geo) {
  const g = geo.clone();
  for (const k of Object.keys(g.attributes)) if (!KEEP.has(k)) g.deleteAttribute(k);   // [realism] keeps the roll axis and weld marks too
  g.morphAttributes = {};
  return mergeVertices(g, 1e-4);
}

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
  g.computeVertexNormals();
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
      tmp.computeVertexNormals();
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
// [realism] Per-vertex extras the clay shader reads: clayAxis (the way a roll was rolled, 0 if none) and clayWeld
// (x: 0..1 near another lump, y: 0..1 how far thumb dents may move the surface; 0 where the mesh is too coarse to hold them).
function zeroAttrs(g) {
  const n = g.attributes.position.count;
  if (!g.attributes.clayAxis) g.setAttribute('clayAxis', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  if (!g.attributes.clayWeld) g.setAttribute('clayWeld', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}
// Dents need about four points across them, or the surface crumples: judge each vertex by its longest edge against a thumb.
function dentable(g) {
  const P = g.attributes.position.array, I = g.index?.array, W = g.attributes.clayWeld.array, e = new Float32Array(W.length / 2), t = U.thumb.value;
  if (!I) return g;
  const len = (a, b) => (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2;   // squared
  for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const a = I[i + k], b = I[i + (k + 1) % 3], l = len(a, b); if (l > e[a]) e[a] = l; if (l > e[b]) e[b] = l; }
  for (let i = 0; i < e.length; i++) W[i * 2 + 1] = smooth(0.45, 0.2, Math.sqrt(e[i]) / t);
  return g;
}
const setAxis = (g, f) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const v = f(i); a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z; } g.setAttribute('clayAxis', new THREE.BufferAttribute(a, 3)); return g; };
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
  if (ax) setAxis(g, () => ax); zeroAttrs(g);   // [realism]
  if (lift) g.translate(0, lift, 0);
  const k = [].concat(p.scale ?? 1), rq = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(p.rot ?? [0, 0, 0])));
  g.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(...(p.at ?? [0, 0, 0])), rq,
    new THREE.Vector3(k[0], k[1] ?? k[0], k[2] ?? k[0])));
  const A = g.attributes.clayAxis, v = new THREE.Vector3();   // [realism] turn the roll axis with the lump
  if ((ax || p.roll || p.ring) && p.rot) for (let i = 0; i < A.count; i++) { v.fromBufferAttribute(A, i).applyQuaternion(rq); A.setXYZ(i, v.x, v.y, v.z); }
  return g;
}
// [realism] Where two lumps meet, real clay shows a pressed seam. Mark each vertex by how close it is to another lump's
// surface (clayWeld 1 at the join, 0 a third of a thumb away) and smear a little of the neighbour's colour into it.
// The distance is to the tangent plane at the nearest vertex of the other lump, so coarse meshes still give a clean seam.
function weld(geos) {
  const w = U.thumb.value * 0.3, inv = 1 / w, cells = new Map(), box = [], md = [], P = [], N = [], C = [];
  const key = (x, y, z) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) | 0;
  geos.forEach((g, a) => { g.computeBoundingBox(); md.push(Math.min(...g.boundingBox.getSize(new THREE.Vector3()).toArray())); box.push(g.boundingBox.clone().expandByScalar(w)); P.push(g.attributes.position.array); C.push(g.attributes.color.array); });
  const near = geos.map((_, a) => box.map((b, i) => i).filter((i) => i !== a && box[i].intersectsBox(box[a])));
  if (!near.some((x) => x.length)) return;
  geos.forEach((g, a) => { g.computeVertexNormals(); N[a] = g.attributes.normal.array; });
  const hot = geos.map((g, a) => { const p = P[a], out = []; if (!near[a].length) return out;
    for (let i = 0; i < p.length; i += 3) for (const b of near[a]) { const B = box[b]; if (p[i] >= B.min.x && p[i] <= B.max.x && p[i + 1] >= B.min.y && p[i + 1] <= B.max.y && p[i + 2] >= B.min.z && p[i + 2] <= B.max.z) { out.push(i); break; } }
    for (const i of out) { const k = key(Math.floor(p[i] * inv), Math.floor(p[i + 1] * inv), Math.floor(p[i + 2] * inv)); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(a, i); }
    return out; });
  geos.forEach((g, a) => {
    if (!hot[a].length) return;
    const p = P[a], col = C[a], W = g.attributes.clayWeld.array;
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
      const k = (1 - clamp01(dist / Math.min(w, 0.25 * Math.min(md[a], md[bl])))) ** 2 * (same ? 0.5 : 1);   // a small lump gets a thin seam, not a dark blot
      W[i / 3 * 2] = Math.max(W[i / 3 * 2], k);
      for (let t = 0; t < 3; t++) col[i + t] = lerp(col[i + t], qc[bi + t], 0.2 * k * k);   // a smear of the neighbour's colour
    }
  });
}
// Squeeze a list of lumps into one geometry, each keeping its own colour.
// `at` is the lump's base (its centre for ball, ring, roll and cut).
export function mold(lumps, opts = {}) {
  const c = new THREE.Color();
  const geos = lumps.map((p) => {
    const g = lumpGeo(p), n = g.attributes.position.count, col = new Float32Array(n * 3);
    c.set(p.color ?? '#ffffff');
    for (let i = 0; i < n; i++) c.toArray(col, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  });
  if (geos.length > 1 && opts.welds !== false) weld(geos);   // [realism]
  const merged = geos.length > 1 ? mergeGeometries(geos) : geos[0]; merged.userData.tidy = true; merged.deleteAttribute('normal');   // [realism]
  return sculpt(merged, opts);
}

/* ---------- clay material ---------- */
const GLSL = /* glsl */`
varying vec3 vClay, vAxis;
varying float vWeld;
uniform float uBump, uPrints, uColour, uFuzz, uWax, uThumb, uAmb, uKnit;   // uKnit: 1 on knitted wool (hats, scarves, jumpers)
varying vec3 vBW;                                                              // world position, for the traced bounce light
uniform sampler2D uBounce, uBouncePos; uniform float uBounceOn; uniform mat4 uBounceVP; uniform vec2 uBounceRes;
float cHash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
vec3 cHash3(vec3 p){ return fract(sin(vec3(dot(p, vec3(127.1,311.7,74.7)), dot(p, vec3(269.5,183.3,246.1)), dot(p, vec3(113.5,271.9,124.6)))) * 43758.5453); }
float cNoise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(cHash(i),cHash(i+vec3(1,0,0)),f.x),mix(cHash(i+vec3(0,1,0)),cHash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(cHash(i+vec3(0,0,1)),cHash(i+vec3(1,0,1)),f.x),mix(cHash(i+vec3(0,1,1)),cHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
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
vec2 cKnit(vec3 p){                                                                      // stockinette round the model's upright axis. x: height 0..1, y: the shade in the grooves
  float r = max(length(p.xz), .05), cols = max(8., floor(6.2832 * r * 9. / 4. + .5) * 4.);
  float u = atan(p.z, p.x) / 6.2832 * cols, v = p.y * 9., cu = abs(fract(u) - .5);
  float st = .5 + .5 * sin((v + cu * 1.3) * 6.2832), rib = 1. - smoothstep(.3, .5, cu);
  return vec2(st * .65 + rib * .35, 1. - rib * (.4 + .6 * st));
}
float cHeight(vec3 p, vec3 ax, vec2 pr, float px){
  if (uKnit > .5) return cKnit(p).x*1.5*(1.-smoothstep(.03,.1,px)) + cNoise(p*90.)*.12*(1.-smoothstep(.005,.015,px)) - smoothstep(.4, 1., vWeld)*.5;   // stitches, a little yarn fuzz, never a thumb dent
  float h = cNoise(p*6.)*.5*(1.-smoothstep(.06,.2,px)) + cNoise(p*15.)*.22*(1.-smoothstep(.025,.08,px));
  h += cNoise(p*52.)*.085*(1.-smoothstep(.01,.03,px));                                 // the grain of the clay itself
  float al = length(ax); vec3 a = al > .1 ? ax / al : vec3(0., 1., 0.); float s = dot(p, a);
  h += cNoise((p - a*s)*26. + a*s*4.)*(al > .1 ? .3 : .18)*(1.-smoothstep(.015,.05,px)); // palm ridges along a roll, thumb drags elsewhere
  h -= pr.x * 1.2 * (1.-smoothstep(.06,.16,px));                                       // thumb dents
  h += pr.y * .1 * (1.-smoothstep(.007,.016,px));                                   // fingerprint ridges
  h -= smoothstep(.4, 1., vWeld) * .7;                                                 // the pressed seam where lumps join
  return h;
}
vec3 cPerturb(vec3 sp, vec3 sn, float h, float fd){
  vec3 dx = dFdx(sp), dy = dFdy(sp), r1 = cross(dy,sn), r2 = cross(sn,dx);
  float det = dot(dx,r1)*fd;
  vec3 grad = sign(det)*(dFdx(h)*r1 + dFdy(h)*r2);
  return normalize(abs(det)*sn - grad);
}
`;
function compileClay(sh) {
  Object.assign(sh.uniforms, { uKnit: this.userData.knit, uBump: this.userData.bump, uPrints: U.prints, uColour: U.colour, uFuzz: U.fuzz, uWax: U.wax, uThumb: U.thumb, uAmb: U.amb,
    uBounce: U.bounce, uBouncePos: U.bouncePos, uBounceOn: U.bounceOn, uBounceVP: U.bounceVP, uBounceRes: U.bounceRes });
  // prints are measured in world units, so a thumbprint is the same size on a pebble and on a tower
  sh.vertexShader = GLSL + 'attribute vec3 clayAxis;\nattribute vec2 clayWeld;\n' + sh.vertexShader.replace('#include <morphtarget_vertex>', `#include <morphtarget_vertex>
    vec3 cs = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz)), co = vec3(0.);
    #ifdef USE_INSTANCING
      cs *= vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      co = vec3(float(gl_InstanceID % 97) * 3.71);
    #endif
    vClay = transformed * cs + co;
    vAxis = clayAxis; vWeld = clayWeld.x;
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
  sh.fragmentShader = GLSL + HEIGHT + sh.fragmentShader
    .replace('#include <color_fragment>', `#include <color_fragment>
      float ck = .6 / uThumb; vec3 cp = vClay*ck; float cpx = length(fwidth(cp)); vec2 cPr = uKnit > .5 ? vec2(0.) : cPress(vClay / uThumb, 1.);
      diffuseColor.rgb *= 1. + (cNoise(vClay*ck*1.3) - .5) * .14 * uPrints;
      // [realism] soft or glazed clay (low bump) stays clean. Kneaded streaks and uneven pigment, darker in dents, a dark crease at seams, lint and dust from the table
      float cFine = (1. - smoothstep(.01, .03, cpx)) * smoothstep(.01, .025, uBump), cSpk = cNoise(cp*30. + 9.), cMask = cNoise(cp*.5 + 11.);
      diffuseColor.rgb *= 1. + uColour * (sin(cMask*26. + dot(cp, vec3(.9, .4, .7))) * .045 * (1. - smoothstep(.04, .12, cpx))
        - smoothstep(.83, .88, cSpk) * .2 * cFine - cPr.x * .07 * uPrints * smoothstep(.01, .025, uBump));
      diffuseColor.rgb *= 1. - .3 * smoothstep(.45, 1., vWeld) * smoothstep(.01, .025, uBump);
      float cLint = (1. - smoothstep(0., .012, abs(cNoise(cp*4.) - .5))) * smoothstep(.84, .88, cMask) * .22 + smoothstep(.11, .08, cSpk) * smoothstep(.7, .76, cMask) * .18;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .83, .8), cLint * cFine * uFuzz);
      if (uKnit > .5) diffuseColor.rgb *= 1. - .34 * cKnit(cp).y * (1. - smoothstep(.03, .1, cpx));   // shade in the grooves between stitches
      diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3,.59,.11))), diffuseColor.rgb, uColour);`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = cPerturb(-vViewPosition, normal, cHeight(cp, vAxis, cPr, cpx) * uBump * uPrints / ck, faceDirection);`)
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
      float cRim = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 2.5);
      outgoingLight += diffuseColor.rgb * cRim * (.35 + cNoise(vClay*ck*34.)) * .42 * uFuzz * uAmb * (1. + 1.6 * uKnit);   // lint and fibres catching the light at the edge
      outgoingLight += diffuseColor.rgb * diffuseColor.rgb * .07 * uWax * uAmb;                      // waxy scatter: shadows stay coloured
      #include <opaque_fragment>`);
}
// A lump of clay. Options: rough, sheen, coat, bump (print depth), glow (colour), glowBy ('night' | 'always'), glowI.
// Named materials: mat: 'knit' (yarn, for hats, scarves and jumpers), 'cotton' (snow, cloud, fog), 'wet' (glazed), 'water'.
const PRESETS = { knit: { knit: true, rough: 0.96, sheen: 0.6, coat: 0, bump: 0.06 }, cotton: { rough: 1, sheen: 0.9, bump: 0.008 }, wet: { rough: 0.3, coat: 0.6, bump: 0.006 }, water: { rough: 0.45, coat: 0.18 } };
export const matOf = (m) => { if (typeof m !== 'string') return m ?? {}; if (!PRESETS[m]) throw new Error('claykit: no material ' + m + '. Materials: ' + Object.keys(PRESETS).join(', ')); return PRESETS[m]; };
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
  m.customProgramCacheKey = () => 'clay';
  MATS.set(id, m);
  return m;
}
const shade = (m) => { m.castShadow = m.receiveShadow = true; return m; };
const splitGlow = (lumps) => [lumps.filter((l) => !l.glow), lumps.filter((l) => l.glow)];
const litSets = (lit) => { const m = new Map(); lit.forEach((l) => { const k = (l.color ?? '') + (l.glow === true ? '' : l.glow); m.set(k, [...(m.get(k) ?? []), l]); }); return [...m.values()]; };   // one mesh per glow colour
const glowMat = (l) => clay(l.color ?? '#ffe3a3', { glow: l.glow === true ? '#ffbf57' : l.glow, bump: 0.005 });

// One hand-made object from a list of lumps. Lumps with `glow` light up at night.
export function model(lumps, { mat = {}, ...opts } = {}) {
  const [solid, lit] = splitGlow(lumps), g = new THREE.Group();
  if (solid.length) g.add(shade(new THREE.Mesh(mold(solid, opts), clay('#ffffff', { vc: true, ...matOf(mat) }))));
  for (const set of litSets(lit)) g.add(shade(new THREE.Mesh(mold(set.map((l) => ({ ...l, color: '#ffffff' })), opts), glowMat(set[0]))));
  g.lumps = lumps; g.mat = mat;                                                      // for capture.mjs: thin parts and colours
  return g;
}
// Many copies of one object in a single draw. items: [{ at, rot (y, or [x,y,z]), scale (number or [x,y,z]), color }]
// color multiplies the lumps' own colours, so paint what it should tint white.
export function scatter(lumps, items, { mat = {}, ...opts } = {}) {
  const [solid, lit] = splitGlow(lumps), g = new THREE.Group(), c = new THREE.Color();
  const put = (geometry, material, tint) => {
    const im = shade(new THREE.InstancedMesh(geometry, material, items.length));
    im.frustumCulled = false;
    if (geometry.morphAttributes.position) im.morphTargetInfluences = [0, 0, 0];      // r160 does not set this up for instances
    if (tint) items.forEach((it, i) => im.setColorAt(i, c.set(it.color ?? '#ffffff')));
    g.add(im);
  };
  if (solid.length) put(mold(solid, opts), clay('#ffffff', { vc: true, ...matOf(mat) }), items.some((i) => i.color));
  for (const set of litSets(lit)) put(mold(set.map((l) => ({ ...l, color: '#ffffff' })), opts), glowMat(set[0]), false);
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
export function face({ size = 1, gap = 0.3, cheeks = '#ff9eb1', sleepy = false } = {}) {
  const g = new THREE.Group();
  const ink = clay('#2b2233', { rough: 0.22, coat: 1, sheen: 0, bump: 0.002 }), white = clay('#ffffff', { glow: '#ffffff', glowBy: 'always', glowI: 0.5, bump: 0 });
  const bead = sculpt(new THREE.SphereGeometry(1, 14, 10), { seed: 9, boil: 0.5 });
  const add = (mat, x, y, z, sx, sy, sz, to = g) => { const m = new THREE.Mesh(bead, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); to.add(m); return m; };
  const eyes = [-1, 1].map((s) => { const e = new THREE.Group(); e.position.x = gap * s; g.add(e); add(ink, 0, 0, 0, 0.1, 0.11, 0.08, e); add(white, 0.03, 0.04, 0.066, 0.028, 0.028, 0.02, e); return e; });
  if (cheeks) [-1, 1].forEach((s) => add(clay(cheeks), (gap + 0.2) * s, -0.2, -0.05, 0.13, 0.075, 0.05));
  const mouth = new THREE.Mesh(sculpt(new THREE.TorusGeometry(0.09, 0.026, 6, 14, Math.PI), { seed: 4 }), clay('#6b3b4f'));
  mouth.rotation.z = Math.PI; mouth.position.y = -0.14; g.add(mouth);
  const yawn = add(clay('#5a2c40', { bump: 0.004 }), 0, -0.2, 0, 0.1, 0.13, 0.05); yawn.visible = false;
  const acting = { open: null };
  g.scale.setScalar(size);
  g.tick = (t) => {
    const open = sleepy ? 0.32 + wave(t, 5, 0.08) : 1, blink = ((t + gap * 7) % 3.4) < 0.16 ? 0.1 : open;
    eyes.forEach((e) => { e.scale.y = acting.open ?? blink; });
  };
  // act({ open: 0 shut .. 1 wide, mouth: 'smile' | 'sad' | 'flat' | 'o' }): hold an expression. act() goes back to blinking.
  g.act = ({ open, mouth: m = 'smile' } = {}) => {
    acting.open = open === undefined ? null : Math.max(0.07, open);
    mouth.rotation.z = m === 'sad' ? 0 : Math.PI; mouth.scale.set(1, m === 'flat' ? 0.15 : 1, 1); mouth.visible = m !== 'o'; yawn.visible = m === 'o';
  };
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
  const f = face({ size: 0.42, gap: 0.34, cheeks: '#e8705f' }); f.position.set(0, 0.66, 0.3); f.rotation.x = -0.2; body.add(f);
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
  low:    { rank: 0, dpr: 1.25, px: 0.9e6, msaa: 0, shadow: 2048, ao: 0,  aoRes: 1,   bloom: false },
  medium: { rank: 1, dpr: 1.5,  px: 2.1e6, msaa: 2, shadow: 2048, ao: 12, aoRes: 0.5, bloom: true },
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

  const look = { twos: !calm, boil: !calm, prints: true, lumps: true, fuzz: true, colour: true, lens: true, flicker: !calm, grain: true, soft: true };
  let W = 2, H = 2, clock = 0, composer, bokeh, gtao, bloom, grade;
  let sceneDepth = null;
  function build() {
    composer?.passes.forEach((p) => p.dispose?.()); composer?.dispose();
    const Q = exporting && T.rank < 2 ? TIERS.high : T;                              // a film is never made at less than high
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
      composer.addPass(gtao);
    }
    bokeh = new BokehPass(scene, camera, { focus: 10, aperture: 0.001, maxblur: 0.006 }); composer.addPass(bokeh);
    // The lens reads the depth the scene pass already drew, instead of drawing every triangle again.
    bokeh.materialBokeh.defines.DEPTH_PACKING = 0;
    bokeh.render = (r, wb, rb) => {
      const u = bokeh.uniforms;
      u.tDepth.value = sceneDepth; u.tColor.value = rb.texture; u.nearClip.value = camera.near; u.farClip.value = camera.far;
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
  const draw = () => { focusLens(); if (stage.final) stage.final(); else if (live.tracer) liveDraw(); else composer.render(); };   // stage.final: the slow optical render from clay-final.js

  const ticks = [], lates = [], lamps = [];
  const stage = {
    THREE, scene, camera, renderer, look, M, shots, t: 0, duration: o.duration, options: o, low, playing: false, focusAt: null,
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
    async still(opts) { return (await import('./clay-final.js')).still(stage, opts); },
    // add(object, tick?): tick(t, object) runs once per clay frame. An object with its own .tick is animated automatically.
    add(ob, tick) { scene.add(ob); if (tick) ticks.push((t) => tick(t, ob)); else if (ob.tick) ticks.push(ob.tick); if (ob.late) lates.push((t) => ob.late(t, stage)); return ob; },   // ob.late(t, stage) runs once the camera is in place
    tick(fn) { ticks.push(fn); },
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
    set(k, on) {
      look[k] = on;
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
      for (const f of ticks) f(stage.t);
      renderer.shadowMap.needsUpdate = true;                                          // the puppets may have moved
      setCamera(stage.t); for (const f of lates) f(stage.t); applyMood(n); boilAll(n); draw();
    },
    // Draw again without moving anything (a camera nudge, a benchmark).
    redraw() { draw(); },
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
      stage.playing = true;
      let last = performance.now(), shown = -1, drewAt = 0, skip = 3;
      if (auto) {                                                                     // one timed frame says more than the GPU's name
        const gl = renderer.getContext(), px = new Uint8Array(4), frame = () => { const t0 = performance.now(); draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t0; };
        frame(); const ms = frame(); auto = false; stage.probeMs = Math.round(ms);
        if (ms > 50 && T.rank > 0) stage.setQuality(T.rank > 1 ? 'medium' : 'low');
        else if (ms < 12 && tierName === 'medium') stage.setQuality('high');
      }
      live.allowed = T.rank >= 2 && o.liveBounce !== false && !q.has('nobounce');
      if (live.allowed && stage.bounce > 0) stage.traceLive();                         // desktop GPUs see the bounce light live
      // Frames that keep missing 1/24 s shrink the picture a notch (never back up, so it cannot flicker
      // between sizes). Exports are unaffected: record() and capture.mjs never run this loop.
      const watch = (ms) => {
        if (skip > 0) { skip--; return; }
        slow = ms > 1000 / 24 ? slow + 1 : Math.max(0, slow - 1);
        if (slow >= 10 && adapt > 0.6 && o.adapt !== false) { adapt *= 0.85; slow = 0; skip = 3; stage.fit(); stage.seek(clock); stage.onQuality?.(stage.quality); }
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
      };
      raf = requestAnimationFrame(loop);
    },
    // Free the GPU memory (geometry, materials, render targets) and stop. For pages that swap scenes.
    dispose() {
      stage.playing = false; cancelAnimationFrame(raf); removeEventListener('resize', onResize); removeEventListener('keydown', onKey); removeEventListener('keyup', onKey); io.disconnect(); controls.dispose();
      composer.passes.forEach((p) => p.dispose?.()); composer.dispose();
      scene.traverse((ob) => { ob.geometry?.dispose(); [ob.material].flat().forEach((m) => m?.dispose()); if (ob.isLight || ob.isInstancedMesh) ob.dispose(); });
      live.tracer?.dispose(); live.tracer = null; key.shadow.map?.dispose(); scene.environment?.dispose(); renderer.renderLists.dispose(); renderer.dispose(); ticks.length = 0; lates.length = 0;
    },
    // sound.ambience / cue / music / shot: sound laid out on film time (lib/clay-sound.js), made on first use
    get sound() { return this._sound ??= soundFor(stage, () => reel, () => cam); },
    // Film it: an H.264 MP4 Blob. 24 fps video with each clay frame held for two, like a real stop-motion print.
    // quality: 'final' (with samples) renders it the slow, photographic way; sound: false films it silent.
    async record({ seconds = stage.duration, fps = 24, width = 1920, height = 1080, from = 0, onProgress, sound = true, quality, samples } = {}) {
      if (!('VideoEncoder' in window)) throw new Error('This browser cannot encode video. Use a recent Chrome or Edge.');
      const { Muxer, ArrayBufferTarget } = await import('https://cdn.jsdelivr.net/npm/mp4-muxer@5.1.3/build/mp4-muxer.mjs');
      const was = { playing: stage.playing, W, H, clock };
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
  stage.fit();
  const onResize = () => { if (stage.playing) { stage.fit(); stage.seek(clock); } };   // named, so dispose can remove it
  addEventListener('resize', onResize);
  const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; }); io.observe(canvas);   // scrolled away: stop drawing
  return stage;
}

// The Director's saved edits: packed into the page by bundle.mjs, or director.json beside it, or this browser's copy.
// The newest wins. None: null.
async function direction() {
  const all = [];
  try { const el = document.getElementById('clay-direction'); if (el) all.push(JSON.parse(el.textContent)); } catch { /* not ours */ }
  if (location.protocol.startsWith('http')) try { const r = await fetch('director.json', { cache: 'no-store' }); if (r.ok) all.push(await r.json()); } catch { /* none */ }
  try { const s = localStorage.getItem('clay-direction:' + location.pathname); if (s) all.push(JSON.parse(s)); } catch { /* storage off */ }
  return all.filter((d) => d && typeof d === 'object').sort((a, b) => (b.saved ?? 0) - (a.saved ?? 0))[0] ?? null;
}

// Boot a page: build the scene, draw one frame, then play (unless ?hold, which capture.mjs uses).
export async function mount(canvas, scene, settings = {}) {
  const q = new URLSearchParams(location.search), stage = createStage(canvas, settings);
  window.__clay = stage;
  try {
    const t0 = performance.now();
    await scene(stage);
    const d = await direction();                                                     // the Director's edits (director.json), if any
    if (d) await import('./clay-director.js').then((m) => m.apply(stage, d));
    if (stage.shots[q.get('shot')]) stage.use(q.get('shot'));
    stage.seek(0);
    stage.buildMs = Math.round(performance.now() - t0); stage.ready = true;
    if (!q.has('hold')) stage.play();
  } catch (e) { stage.error = String(e.stack || e); console.error(e); }
  return stage;
}
