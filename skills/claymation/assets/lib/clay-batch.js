// clay-batch.js: draws the set in a few calls instead of a few hundred, and gives small things fewer triangles.
// claykit.js uses it by itself. A scene never needs it, and the scene graph is never changed: every model keeps its own mesh, place,
// tick, name and visibility, so picking, walking, export, the checks and the bounce tracer see the set exactly as it was written.
// Only while the renderer is drawing, the meshes that can be drawn together are swapped for one that holds them all:
//   - a batch: the shapes of many models in one buffer, each with its own matrix (a row of a small texture), so puppets still move.
//     The three boil poses are three sets of points, swapped whole, instead of a morph texture read for every point.
//   - a crowd (a scatter): the same copies, but only those the lens can see, the near ones in full and the far ones simplified.
//     Crowds are only split up on the low and medium tiers; batches look the same at every tier.
// A mesh that does something a batch cannot (its own material, a colour change, see-through, mirrored, "lumps" switched off) is
// simply drawn by itself for as long as it does.
import * as THREE from 'three';

const PLAIN = { normal: 1, clayAxis: 1 };                                             // stored in 16 bits: directions do not need more
const SHARES = [0.08, 0.2, 0.5], FINE = SHARES.length;                                // simplified versions: how far the surface may move, as a share of the distance between its points

const ids = new WeakMap(); let nextId = 1;
const idOf = (x) => { let i = ids.get(x); if (!i) ids.set(x, i = nextId++); return i; };
// Everything about a material except its colour, as text: materials with the same text can be drawn together.
const SKIP = new Set(['uuid', 'id', 'name', 'version', 'color', 'vertexColors', 'type', '_listeners']);
function lookOf(m) {
  let s = m.type;
  for (const k of Object.keys(m)) {
    const v = m[k]; if (SKIP.has(k) || v === null || v === undefined) continue;
    s += '|' + k + ':' + (v.isColor ? v.getHex() + ',' + v.r : v.isVector2 ? v.x + ',' + v.y : k === 'userData' || k === 'defines' ? JSON.stringify(v) : k === 'customProgramCacheKey' ? m.customProgramCacheKey() : typeof v === 'object' || typeof v === 'function' ? '#' + idOf(v) : v);
  }
  return s;
}
// the parts of a look that a scene or a mood may change while it runs, as numbers
const LIVE = ['emissiveIntensity', 'roughness', 'sheen', 'clearcoat', 'envMapIntensity', 'opacity'];
const sameNow = (a, b) => { for (const k of LIVE) if (a[k] !== b[k]) return false; for (const k in a.userData) if (a.userData[k]?.value !== b.userData[k]?.value) return false; return a.clippingPlanes === b.clippingPlanes && a.visible === b.visible && a.transparent === b.transparent && a.emissive.equals(b.emissive); };
const seenVersion = new WeakMap();
function follow(to, from) {                                                           // carry those over to our copy of the material
  if (seenVersion.get(to) !== from.version) { if (seenVersion.has(to)) to.needsUpdate = true; seenVersion.set(to, from.version); }   // the kit asked for this clay's shader to be made again
  for (const k of LIVE) if (to[k] !== from[k]) to[k] = from[k];
  to.emissive.copy(from.emissive); to.clipShadows = from.clipShadows;
  if (to.clippingPlanes !== from.clippingPlanes) { to.clippingPlanes = from.clippingPlanes; to.needsUpdate = true; }
}

// Fewer triangles for a shape seen from far away. Edges are folded away, flattest places first, for as long as the surface moves less
// than a given share of `size`; a fold that would turn a triangle over is refused, so thin rolls stay rolls, and so is one that would
// stretch a change of shading or colour over a longer way (a flat wall would light up from its round corner inwards). No point is
// moved or made, only left out, so colours, seams and boil poses need nothing. Returns one index a level, finest first.
// Plain arrays in and out and no outside names: it runs in a worker (made from its own text), or in slices here when there is none.
function* simplify(P, I, size, shares, N, C, cs) {
  const n = P.length / 3, Q = new Float64Array(n * 10), w = new Float64Array(n), edge = new Uint8Array(n), out = [], first = new Uint32Array(n + 1), lock = new Uint8Array(n), to = new Uint32Array(n);
  let T = Uint32Array.from(I), m = T.length, ring = new Uint32Array(m), steps = 0;
  const nrm = (a, b, c) => { a *= 3; b *= 3; c *= 3; const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; nx = uy * vz - uz * vy; ny = uz * vx - ux * vz; nz = ux * vy - uy * vx; return Math.sqrt(nx * nx + ny * ny + nz * nz); };
  let nx = 0, ny = 0, nz = 0;
  const adj = () => { first.fill(0); for (let i = 0; i < m; i++) first[T[i] + 1]++; for (let i = 0; i < n; i++) first[i + 1] += first[i]; const at = first.slice(0, n); for (let i = 0; i < m; i++) ring[at[T[i]]++] = i - i % 3; };
  for (let i = 0; i < m; i += 3) {
    const l = nrm(T[i], T[i + 1], T[i + 2]); if (!l) continue;
    const a = nx / l, b = ny / l, c = nz / l, p = T[i] * 3, d = -(a * P[p] + b * P[p + 1] + c * P[p + 2]), q = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d];
    for (let k = 0; k < 3; k++) { const v = T[i + k]; w[v] += l; for (let t = 0; t < 10; t++) Q[v * 10 + t] += q[t] * l; }
    if (++steps % 4000 === 0) yield;
  }
  const cost = (a, b) => { const q = a * 10, x = P[b * 3], y = P[b * 3 + 1], z = P[b * 3 + 2]; return Math.abs(Q[q] * x * x + 2 * Q[q + 1] * x * y + 2 * Q[q + 2] * x * z + 2 * Q[q + 3] * x + Q[q + 4] * y * y + 2 * Q[q + 5] * y * z + 2 * Q[q + 6] * y + Q[q + 7] * z * z + 2 * Q[q + 8] * z + Q[q + 9]) / (w[a] || 1); };
  adj();
  for (let i = 0; i < m; i++) { const a = T[i], b = T[i % 3 === 2 ? i - 2 : i + 1]; let c = 0; for (let r = first[a]; r < first[a + 1]; r++) { const t = ring[r]; if (T[t] === b || T[t + 1] === b || T[t + 2] === b) c++; } if (c !== 2) edge[a] = edge[b] = 1; if (++steps % 8000 === 0) yield; }   // an open rim stays where it is
  const smear = (a, b) => {                                                          // how much the look changes between two points, times the way between them
    const i = a * 3, j = b * 3, k = a * cs, l = b * cs; let s = N ? Math.hypot(N[i] - N[j], N[i + 1] - N[j + 1], N[i + 2] - N[j + 2]) : 0;
    if (C) s += 2 * Math.hypot(C[k] - C[l], C[k + 1] - C[l + 1], C[k + 2] - C[l + 2]);
    return s * Math.hypot(P[i] - P[j], P[i + 1] - P[j + 1], P[i + 2] - P[j + 2]);
  };
  for (const share of shares) {
    const far = size * share * 5;
    for (let pass = 0; pass < 8; pass++) {
      const most = (size * share * Math.min(1, (pass + 1) / 5)) ** 2; let gone = 0; if (pass || out.length) adj();
      lock.fill(0); for (let i = 0; i < n; i++) to[i] = i;
      for (let i = 0; i < m; i++) {
        if (++steps % 6000 === 0) yield;
        let a = T[i], b = T[i % 3 === 2 ? i - 2 : i + 1]; if (lock[a] || lock[b]) continue;
        if (edge[a] || (!edge[b] && cost(b, a) < cost(a, b))) { const t = a; a = b; b = t; }
        if (edge[a] || cost(a, b) > most) continue;
        let ok = smear(a, b) < far;
        for (let r = first[a]; r < first[a + 1] && ok; r++) {
          const t = ring[r], x = T[t], y = T[t + 1], z = T[t + 2]; if (x === b || y === b || z === b) continue;
          if ((x !== a && smear(x, b) > far) || (y !== a && smear(y, b) > far) || (z !== a && smear(z, b) > far)) { ok = false; break; }
          const l0 = nrm(x, y, z), ox = nx, oy = ny, oz = nz, l1 = nrm(x === a ? b : x, y === a ? b : y, z === a ? b : z); if (ox * nx + oy * ny + oz * nz < 0.4 * l0 * l1 || l1 < 1e-12) ok = false;
        }
        if (!ok) continue;
        for (let r = first[a]; r < first[a + 1]; r++) { const t = ring[r]; lock[T[t]] = lock[T[t + 1]] = lock[T[t + 2]] = 1; }
        for (let r = first[b]; r < first[b + 1]; r++) { const t = ring[r]; lock[T[t]] = lock[T[t + 1]] = lock[T[t + 2]] = 1; }
        to[a] = b; w[b] += w[a]; for (let t = 0; t < 10; t++) Q[b * 10 + t] += Q[a * 10 + t]; gone++;
      }
      let k = 0; for (let i = 0; i < m; i += 3) { const a = to[T[i]], b = to[T[i + 1]], c = to[T[i + 2]]; if (a !== b && b !== c && a !== c) { T[k++] = a; T[k++] = b; T[k++] = c; } }
      m = k; if (pass > 4 && gone < m / 300) break;
    }
    out.push(T.slice(0, m));
  }
  return out;
}

const gaps = new WeakMap();
function gapOf(g) {                                                                   // the usual distance between a shape's points
  let d = gaps.get(g); if (d) return d;
  const P = g.attributes.position.array, I = g.index.array, step = Math.max(1, Math.floor(I.length / 3 / 2000)) * 3; let n = 0; d = 0;
  for (let i = 0; i < I.length; i += step) { const a = I[i] * 3, b = I[i + 1] * 3; d += Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]); n++; }
  gaps.set(g, d = d / n || 1e-6); return d;
}
// Which version of a shape to use: the coarsest that moves the surface by less than `px` pixels.
const pick = (size, perUnit, px) => { for (let l = FINE; l > 0; l--) if (size * SHARES[l - 1] * perUnit < px) return l; return 0; };

export function batcher({ renderer, scene, height, detail, boiling }) {
  const raw = renderer.render, rawCompile = renderer.compile, items = new Map(), crowds = new Map(), batches = [], flat = [], hidden = [], NONE = [];
  let on = false, strays = 0, calm = 0, off = 0, work = null, lastLook = new Map();
  let known = new WeakSet();                                                          // meshes looked at in the last build: the rest are newcomers
  const fine = new WeakMap(), frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), sphere = new THREE.Sphere(), tmp4 = new THREE.Matrix4(), eye = new THREE.Vector3(), col = new THREE.Color();
  const stats = { batches: 0, batched: 0, crowds: 0, buildMs: 0, rebuilds: 0 };

  /* ---------- what can be drawn together ---------- */
  const okMat = (m) => m && m.isMeshPhysicalMaterial && m.userData.bump && !m.transparent && !m.wireframe && m.side === THREE.FrontSide && m.depthWrite && m.depthTest && m.colorWrite && !m.map && !m.alphaTest && !m.transmission && m.blending === THREE.NormalBlending;
  const okGeo = (g) => {
    if (!g.index || !g.attributes.normal || g.drawRange.start !== 0 || g.drawRange.count !== Infinity || g.groups.length > 1) return false;
    for (const k in g.attributes) { const a = g.attributes[k]; if (a.isInterleavedBufferAttribute || !(a.array instanceof Float32Array)) return false; }
    const p = g.morphAttributes.position; return !p || (p.length === 3 && g.morphAttributes.normal?.length === 3 && !g.morphAttributes.color && !g.morphTargetsRelative);
  };
  const okMesh = (o) => o.isMesh && !o.isSkinnedMesh && !o.isBatchedMesh && !Array.isArray(o.material) && okMat(o.material) && o.layers.mask === 1 && !o.renderOrder && !o.customDepthMaterial
    && o.onBeforeRender === THREE.Object3D.prototype.onBeforeRender && !o.userData.alone && okGeo(o.geometry);
  // the boil pose a mesh is in: 0 as made, 1 or 2 touched again, -1 anything else (the clean shape, or a scene's own mix)
  const poseOf = (o) => { const a = o.morphTargetInfluences; if (!o.geometry.morphAttributes.position) return 0; return !a || a[2] !== 0 ? -1 : a[0] === 1 && a[1] === 0 ? 1 : a[0] === 0 ? (a[1] === 1 ? 2 : a[1] === 0 ? 0 : -1) : -1; };

  /* ---------- building ---------- */
  function rebuild() {
    const t0 = performance.now();
    for (const b of batches) b.free(); for (const c of crowds.values()) c?.free();
    batches.length = 0; items.clear(); crowds.clear(); work = null; strays = calm = off = 0; stats.rebuilds++;
    const groups = new Map(), looks = new Map(); let turn = null; known = new WeakSet();
    const gather = (o, seen) => {
      if (o.isGroup && o.renderOrder) return;
      seen = seen && o.visible; if (o.isMesh) known.add(o);
      if (o.isInstancedMesh) { if (okMesh(o)) crowds.set(o, null); }
      else if (okMesh(o)) {
        let look = looks.get(o.material); if (!look) looks.set(o.material, look = lookOf(o.material));
        const morph = !!o.geometry.morphAttributes.position, sig = Object.keys(o.geometry.attributes).filter((k) => k !== 'uv' && k !== 'color').sort().map((k) => k + o.geometry.attributes[k].itemSize).join();
        const key = look + o.castShadow + o.receiveShadow + morph + sig; let g = groups.get(key); if (!g) groups.set(key, g = { morph, list: [] });
        const pose = poseOf(o); if (morph && seen && pose >= 0) turn ??= ((pose - (boiling() ? o.id % 3 : 0)) % 3 + 3) % 3;
        g.list.push({ o, pose, seen });
      }
      for (const c of o.children) gather(c, seen);
    };
    gather(scene, true);
    for (const g of groups.values()) {
      if (g.list.length < 2) continue;                                                // alone: nothing to save
      for (const it of g.list) it.phase = !g.morph ? 0 : it.seen && it.pose >= 0 ? it.pose : ((boiling() ? it.o.id % 3 : 0) + (turn ?? 0)) % 3;   // someone hidden joins in step with the rest
      batches.push(batch(g.list, g.morph));
    }
    stats.batches = batches.length; stats.batched = items.size; stats.crowds = crowds.size; stats.buildMs = Math.round(performance.now() - t0);
    return stats;
  }

  // One buffer for a list of meshes. Points are kept in each model's own space: the clay shader measures prints there.
  function batch(list, morph) {
    const first = list[0].o, src = first.material, names = Object.keys(first.geometry.attributes).filter((k) => k !== 'uv' && k !== 'color' && k !== 'position' && k !== 'normal');
    let nv = 0, ni = 0; for (const it of list) { it.v0 = nv; it.i0 = ni; nv += it.o.geometry.attributes.position.count; ni += it.o.geometry.index.count; }
    const poses = morph ? 3 : 1, done = function () { this.array = new this.array.constructor(0); };   // once it is on the GPU, our copy of the numbers goes
    const attr = (a, size, norm) => { const b = new THREE.BufferAttribute(a, size, norm); b.onUploadCallback = done; return b; };
    const pos = [], nor = [], extra = {}, color = new Float32Array(nv * 3), id = new Float32Array(nv), index = new Uint32Array(ni);
    for (let p = 0; p < poses; p++) { pos.push(new Float32Array(nv * 3)); nor.push(new Int16Array(nv * 4)); }
    for (const k of names) { const z = first.geometry.attributes[k].itemSize; extra[k] = PLAIN[k] && z === 3 ? { a: new Int16Array(nv * 4), z: 4, n: true } : { a: new Float32Array(nv * z), z, n: false }; }
    const pack = (from, to, at, w = 4) => { for (let i = 0, j = at * w; i < from.length; i += 3, j += 4) { to[j] = from[i] * 32767; to[j + 1] = from[i + 1] * 32767; to[j + 2] = from[i + 2] * 32767; } };
    list.forEach((it, slot) => {
      const { o, v0, i0 } = it, g = o.geometry, A = g.attributes, M = g.morphAttributes, n = A.position.count, I = g.index.array, c = o.material.color;
      for (let p = 0; p < poses; p++) { const k = (p + it.phase) % 3; pos[p].set((k ? M.position[k - 1] : A.position).array, v0 * 3); pack((k ? M.normal[k - 1] : A.normal).array, nor[p], v0); }
      for (const k of names) { const e = extra[k]; if (e.n) pack(A[k].array, e.a, v0); else e.a.set(A[k].array, v0 * e.z); }
      const C = o.material.vertexColors && A.color ? A.color : null, z = C?.itemSize ?? 3;
      for (let i = 0, j = v0 * 3; i < n; i++, j += 3) { color[j] = C ? C.array[i * z] * c.r : c.r; color[j + 1] = C ? C.array[i * z + 1] * c.g : c.g; color[j + 2] = C ? C.array[i * z + 2] * c.b : c.b; }
      id.fill(slot, v0, v0 + n);
      for (let i = 0; i < I.length; i++) index[i0 + i] = I[i] + v0;
      if (!g.boundingSphere) g.computeBoundingSphere();
      Object.assign(it, { slot, g, mat: o.material, color: c.clone(), gap: gapOf(g) / (g.boundingSphere.radius || 1), start: [i0, 0, 0], count: [I.length, 0, 0], centre: new THREE.Vector3(), r: 0, show: false, z: 0 });
    });
    const shared = { color: attr(color, 3), batchId: attr(id, 1) }; for (const k of names) shared[k] = attr(extra[k].a, extra[k].z, extra[k].n);
    const ix = attr(index, 1);
    const geos = pos.map((p, i) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', attr(p, 3)); g.setAttribute('normal', attr(nor[i], 4, true)); for (const k in shared) g.setAttribute(k, shared[k]); g.setIndex(ix); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9); g.boundingBox = new THREE.Box3(); return g; });
    const side = Math.max(4, Math.ceil(Math.sqrt(list.length * 4) / 4) * 4), data = new Float32Array(side * side * 4), tex = new THREE.DataTexture(data, side, side, THREE.RGBAFormat, THREE.FloatType);
    const mat = ours(src, 'batch', (vs) => vs.replace(/\bmodelMatrix\b/g, 'batchingMatrix')
      // the exact normal for any mix of turns and uneven scales (three's own line is only right when nothing is sheared)
      .replace('#include <defaultnormal_vertex>', 'mat3 bN = mat3( batchingMatrix ); vec3 transformedNormal = normalMatrix * ( objectNormal.x * cross( bN[1], bN[2] ) + objectNormal.y * cross( bN[2], bN[0] ) + objectNormal.z * cross( bN[0], bN[1] ) );'));
    mat.vertexColors = true; mat.color = new THREE.Color(1, 1, 1);
    const mesh = new THREE.Mesh(geos[0], mat); mesh.isBatchedMesh = true; mesh.frustumCulled = false; mesh.castShadow = first.castShadow; mesh.receiveShadow = first.receiveShadow;
    const starts = new Int32Array(list.length), counts = new Int32Array(list.length), seen = [];
    Object.assign(mesh, { _matricesTexture: tex, _multiDrawStarts: starts, _multiDrawCounts: counts, _multiDrawCount: 0 }); mesh.name = 'clay batch'; mesh.renderOrder = -0.5;
    const aim = (camera, perUnit, flatView, sort) => {                               // what this camera sees of it, nearest first so hidden clay is never shaded
      const px = detail(); seen.length = 0; look(camera);
      for (const it of list) {
        if (!it.show) continue; sphere.center.copy(it.centre); sphere.radius = it.r; if (!frustum.intersectsSphere(sphere)) continue;
        it.d = eye.distanceTo(it.centre); it.z = flatView ? 0 : Math.max(0.01, it.d - it.r); it.l = px && it.count[1] ? pick(it.gap * it.r, flatView ? perUnit : perUnit / it.z, px) : 0; seen.push(it);
      }
      if (sort) seen.sort((a, b) => a.d - b.d);
      let n = 0, end = -1;
      for (const it of seen) { const s = it.start[it.l], c = it.count[it.l]; if (!c) continue; if (s === end) counts[n - 1] += c; else { starts[n] = s * 4; counts[n++] = c; } end = s + c; }
      mesh._multiDrawCount = n;
    };
    mesh.onBeforeRender = (r, s, camera) => aim(camera, camera.projectionMatrix.elements[5] * height() / 2, false, true);
    mesh.onBeforeShadow = (r, o, camera, sc) => aim(sc, sc.projectionMatrix.elements[5] * shadowPx / 2, true, false);
    const b = { list, mesh, mat, src, geos, tex, data, morph, pose: 0, any: false, free() { geos.forEach((g) => g.dispose()); tex.dispose(); } };
    for (const it of list) { it.b = b; items.set(it.o, it); }
    return b;
  }
  // our own copy of a clay material: same shader, with one thing changed in its vertex half
  const copies = new Map();                                                           // kept while the stage lives: throwing the last one away throws its shader away too, and the next picture waits for a new one
  function ours(src, tag, change) {
    const had = copies.get(tag)?.get(src); if (had) return had;
    const m = src.clone(); if (!copies.has(tag)) copies.set(tag, new Map()); copies.get(tag).set(src, m); m.userData = src.userData; m.defines = { ...src.defines };
    m.onBeforeCompile = function (sh, r) { src.onBeforeCompile.call(this, sh, r); sh.vertexShader = change(sh.vertexShader); };
    m.customProgramCacheKey = () => src.customProgramCacheKey() + ' ' + tag;
    return m;
  }

  /* ---------- crowds: which copies to draw, and how finely ---------- */
  function crowd(o) {
    const g = o.geometry, tris = g.index.count / 3; if (o.count < 2 || tris * o.count < 3000) return undefined;   // too small to matter: drawn as it is
    const morph = g.morphAttributes, n = o.count, gap = gapOf(g), idx = fine.get(g);
    if (!g.boundingSphere) g.computeBoundingSphere();
    const mat = ours(o.material, 'crowd', (vs) => 'attribute float clayCopy;\n' + vs.replace(/\bgl_InstanceID\b/g, 'int(clayCopy + .5)'));
    const poses = morph.position ? [0, 1, 2] : [0], index = [g.index, ...(idx ?? []).map((a) => new THREE.BufferAttribute(a, 1))];
    const part = (l, shadow) => {
      const no = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); no.setUsage(THREE.DynamicDrawUsage);
      const geos = poses.map((k) => { const q = new THREE.BufferGeometry(); for (const a in g.attributes) if (a !== 'uv') q.setAttribute(a, g.attributes[a]); if (k) { q.setAttribute('position', morph.position[k - 1]); q.setAttribute('normal', morph.normal[k - 1]); } q.setAttribute('clayCopy', no); q.setIndex(index[l]); q.boundingSphere = g.boundingSphere; return q; });
      const m = new THREE.InstancedMesh(geos[0], mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.matrixAutoUpdate = false; m.receiveShadow = o.receiveShadow; m.castShadow = shadow;
      if (o.instanceColor) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      return { m, geos, no, n: 0 };
    };
    const near = index.map((_, l) => part(l, false)), dark = o.castShadow ? part(0, true) : null;
    if (dark) { dark.m.onBeforeShadow = () => { dark.m.count = dark.n; }; dark.m.onBeforeRender = () => { dark.m.count = 0; }; }   // seen by the lamp only
    const put = (p, i) => { const k = p.n++, a = o.instanceMatrix.array, b = p.m.instanceMatrix.array; for (let t = 0; t < 16; t++) b[k * 16 + t] = a[i * 16 + t]; p.no.array[k] = i; if (o.instanceColor) { const c = o.instanceColor.array, d = p.m.instanceColor.array; d[k * 3] = c[i * 3]; d[k * 3 + 1] = c[i * 3 + 1]; d[k * 3 + 2] = c[i * 3 + 2]; } };
    const ready = (p) => { for (const a of [p.m.instanceMatrix, p.no, p.m.instanceColor]) if (a) a.needsUpdate = true; p.m.count = p.n; };
    const all = [...near, dark].filter(Boolean);
    return {
      g, mat, src: o.material, count: n, plain: !idx,
      free() { all.forEach((p) => { p.geos.forEach((q) => { for (const a in q.attributes) if (a !== 'clayCopy') q.deleteAttribute(a); q.setIndex(null); q.dispose(); }); p.m.dispose(); }); },   // the rest belongs to the scene's own geometry
      draw(pose, camera, perUnit, shadowCamera) {
        const c = g.boundingSphere.center, r = g.boundingSphere.radius, W = o.matrixWorld.elements, A = o.instanceMatrix.array, px = detail(); follow(mat, o.material); mat.color.copy(o.material.color);
        for (const p of all) { p.n = 0; p.m.geometry = p.geos[pose] ?? p.geos[0]; p.m.matrix.copy(o.matrixWorld); p.m.matrixWorld.copy(o.matrixWorld); }
        look(camera);
        for (let i = 0; i < n; i++) {
          tmp4.fromArray(A, i * 16).premultiply(o.matrixWorld); sphere.center.copy(c).applyMatrix4(tmp4); sphere.radius = r * tmp4.getMaxScaleOnAxis(); if (!sphere.radius) continue;
          if (!frustum.intersectsSphere(sphere)) continue;
          put(near[idx ? pick(gap * sphere.radius / r, perUnit / Math.max(0.01, eye.distanceTo(sphere.center) - sphere.radius), px) : 0], i);
        }
        near.forEach(ready); for (const p of near) if (p.n) flat.push(p.m);
        if (!dark || !shadowCamera) return;
        let l = 0, big = 0; for (let i = 0; i < n; i++) { tmp4.fromArray(A, i * 16); const s = tmp4.getMaxScaleOnAxis(); if (s > big) big = s; put(dark, i); }
        l = !idx ? 0 : pick(gap * big * o.matrixWorld.getMaxScaleOnAxis(), shadowCamera.projectionMatrix.elements[5] * shadowPx / 2, px * 1.5); for (const q of dark.geos) if (q.index !== index[l]) q.setIndex(index[l]);
        ready(dark); flat.push(dark.m);
      },
    };
  }

  /* ---------- simplified versions, made out of the way once the picture is up ---------- */
  // Biggest saving first. In a worker when the browser allows one made from text, else a slice at a time between frames.
  let helper = null, asked = null, slice = null;
  function queue() {
    const win = new Map(), add = (g, n) => win.set(g, (win.get(g) ?? 0) + n * g.index.count);
    for (const o of crowds.keys()) add(o.geometry, o.count); for (const b of batches) for (const it of b.list) add(it.g, 1);
    return [...win].filter(([g, n]) => !fine.has(g) && g.index.count > 150 && n > 600).sort((a, b) => a[1] - b[1]).map(([g]) => g);
  }
  const job = (g) => { const { position: p, normal: n, color: c } = g.attributes, ok = (a) => a && !a.isInterleavedBufferAttribute && !a.normalized; return [p.array, g.index.array, gapOf(g), SHARES, ok(n) ? n.array : null, ok(c) ? c.array : null, c?.itemSize ?? 3]; };
  function hire() {
    try {
      const url = URL.createObjectURL(new Blob(['const f = ' + simplify.toString() + '; onmessage = (e) => { const g = f(...e.data); let r; do r = g.next(); while (!r.done); postMessage(r.value, r.value.map((a) => a.buffer)); };'], { type: 'text/javascript' }));
      const w = new Worker(url); URL.revokeObjectURL(url);
      w.onmessage = (e) => { if (asked) fine.set(asked, e.data); asked = null; }; w.onerror = (e) => { e.preventDefault?.(); if (asked) work?.push(asked); asked = null; helper = false; };
      return w;
    } catch { return false; }
  }
  function lighter(budget) {
    work ??= queue(); helper ??= work.length ? hire() : null;
    if (asked) return true;
    if (work.length && helper) { asked = work.pop(); helper.postMessage(job(asked)); return true; }
    const t0 = performance.now();
    while (work.length || slice) {
      slice ??= { g: work[work.length - 1], run: simplify(...job(work.pop())) };
      for (let r; performance.now() - t0 < budget;) if ((r = slice.run.next()).done) { fine.set(slice.g, r.value); slice = null; break; }
      if (performance.now() - t0 >= budget) return true;
    }
    if (helper) { helper.terminate(); helper = null; }
    for (const b of batches) {                                                        // all versions in one index, one batch a step
      if (b.fine) continue; b.fine = true; let n = 0; for (const it of b.list) { n += it.g.index.count; for (const a of fine.get(it.g) ?? []) n += a.length; }
      const out = new Uint32Array(n); let at = 0; const put = (it, a, l) => { it.start[l] = at; it.count[l] = a.length; for (let i = 0; i < a.length; i++) out[at++] = a[i] + it.v0; };
      for (const it of b.list) put(it, it.g.index.array, 0);
      for (let l = 1; l <= FINE; l++) for (const it of b.list) { const f = fine.get(it.g); if (f) put(it, f[l - 1], l); else { it.start[l] = it.start[0]; it.count[l] = it.count[0]; } }
      const ix = new THREE.BufferAttribute(out, 1); ix.onUploadCallback = function () { this.array = new Uint32Array(0); }; b.geos.forEach((g) => g.setIndex(ix)); return true;
    }
    return false;
  }

  /* ---------- every draw ---------- */
  let shadowPx = 2048;
  const look = (camera) => { pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pv); eye.setFromMatrixPosition(camera.matrixWorld); };
  function walk(o) {
    if (!o.visible) return;
    const it = items.get(o);
    if (it) {
      const b = it.b, pose = b.morph ? poseOf(o) : 0;
      if (o.geometry === it.g && o.material === it.mat && o.castShadow === b.mesh.castShadow && o.receiveShadow === b.mesh.receiveShadow && it.fits && (!b.morph || (pose >= 0 && (pose - it.phase + 3) % 3 === (b.any ? b.pose : (pose - it.phase + 3) % 3)))) {
        const e = o.matrixWorld.elements, at = it.slot * 16, D = b.data;
        if (o.matrixWorld.determinant() > 0) {
          if (!b.any) { b.any = true; b.pose = b.morph ? (pose - it.phase + 3) % 3 : 0; }
          let same = true; for (let i = 0; i < 16; i++) if (D[at + i] !== Math.fround(e[i])) { same = false; D[at + i] = e[i]; }
          if (!same) { b.tex.needsUpdate = true; it.r = 0; }
          if (!it.r) { it.centre.copy(it.g.boundingSphere.center).applyMatrix4(o.matrixWorld); it.r = it.g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() || 1e-6; }
          it.show = true; for (const c of o.children) walk(c); return;
        }
      } else if (b.morph && pose >= 0 && it.fits && o.material === it.mat) off++;
    } else if (o.isInstancedMesh && crowds.has(o) && detail() && o.material.visible) {
      let c = crowds.get(o); if (c === null || (c && (c.g !== o.geometry || c.src !== o.material || c.count !== o.count || (c.plain && fine.has(c.g))))) { c?.free(); crowds.set(o, c = okMesh(o) ? crowd(o) : undefined); }
      const pose = c ? poseOf(o) : -1;
      if (c && pose >= 0) { later.push(c, pose); for (const k of o.children) walk(k); return; }
    } else if (o.isMesh && !known.has(o) && okMesh(o)) strays++;
    if (o.isGroup && o.renderOrder) { flat.push(o); return; }                          // drawn in its own order: leave the whole group to three
    if (o.isMesh || o.isLine || o.isPoints || o.isSprite || o.isLight || o.isLOD || o.isSkinnedMesh) {
      flat.push(o);
      if (o.isLOD) return;
      if (o.children.length) { hidden.push(o, o.children); for (const c of o.children) walk(c); o.children = NONE; }
      return;
    }
    for (const c of o.children) walk(c);
  }
  const later = [], order = [];
  function swap(camera, draw) {
    scene.updateMatrixWorld(); if (!camera.parent) camera.updateMatrixWorld();
    flat.length = hidden.length = later.length = 0; strays = off = 0;
    let shadow = null;
    for (const b of batches) {
      b.any = false; const lead = b.src; follow(b.mat, lead); lastLook.clear();
      for (const it of b.list) { it.show = false; let ok = lastLook.get(it.mat); if (ok === undefined) lastLook.set(it.mat, ok = it.mat === lead || sameNow(it.mat, lead)); it.fits = ok && it.color.equals(it.mat.color); }
    }
    const kids = scene.children; for (const c of kids) walk(c);
    for (const o of flat) if (o.isLight && o.castShadow) { shadow = o.shadow.camera; shadowPx = o.shadow.mapSize.y; }
    look(camera); order.length = 0;
    for (const b of batches) if (b.any) {
      b.mesh.geometry = b.geos[b.pose] ?? b.geos[0]; flat.push(b.mesh); order.push(b);
      let a = 0, w = 0; for (const it of b.list) if (it.show && frustum.intersectsSphere(sphere.set(it.centre, it.r))) { const d = Math.max(it.r * 0.5, eye.distanceTo(it.centre)), k = (it.r / d) ** 2; a += k; w += k * d; }   // how far off most of it is
      b.far = a ? w / a : 1e9;
    }
    order.sort((a, b) => a.far - b.far); for (let i = 0; i < order.length; i++) order[i].mesh.renderOrder = -0.5 + i * 1e-4;                                                  // the nearest batch first: what it hides is then never shaded
    const perUnit = camera.projectionMatrix.elements[5] * height() / 2, redraw = renderer.shadowMap.needsUpdate || renderer.shadowMap.autoUpdate;
    for (let i = 0; i < later.length; i += 2) later[i].draw(later[i + 1], camera, perUnit, redraw ? shadow : null);
    scene.children = flat;
    try { return draw(); } finally { scene.children = kids; for (let i = 0; i < hidden.length; i += 2) hidden[i].children = hidden[i + 1]; }
  }
  renderer.render = function (s, camera) {
    if (!on || s !== scene) return raw.call(renderer, s, camera);
    if (strays > 12 || off > items.size / 3) { if (++calm > 24) rebuild(); } else calm = 0;   // the set has grown, or the boil was switched: gather it again, once it settles
    return swap(camera, () => raw.call(renderer, s, camera));
  };
  renderer.compile = function (s, camera, target) { return on && s === scene ? swap(camera, () => rawCompile.call(renderer, s, camera, target)) : rawCompile.call(renderer, s, camera, target); };
  const restored = () => { if (on) rebuild(); }; renderer.domElement.addEventListener('webglcontextrestored', restored);

  return {
    stats,
    start() { if (!on) { on = true; if (!batches.length) rebuild(); } return stats; },
    stop() { on = false; },
    get on() { return on; },
    // lighter(): make the simplified versions, a few milliseconds at a time. True while there is more to do.
    lighter: (budget = 4) => on && detail() > 0 && lighter(budget),
    dispose() { on = false; for (const c of copies.values()) c.forEach((m) => m.dispose()); copies.clear(); if (helper) helper.terminate(); helper = asked = null; renderer.render = raw; renderer.compile = rawCompile; renderer.domElement.removeEventListener('webglcontextrestored', restored); for (const b of batches) b.free(); for (const c of crowds.values()) c?.free(); batches.length = 0; items.clear(); crowds.clear(); },
  };
}
