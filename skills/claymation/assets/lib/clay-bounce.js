// clay-bounce.js: light bounced off nearby clay, ray traced on the GPU.
// A real set is lit twice: by the lamps, then by everything the lamps hit. A red awning tints the cat under it, a lantern
// lights the stall, the floor warms the underside of a chin. Without this the kit fakes it with one even "ground" colour.
// Here, for every point the camera sees, rays go out over its hemisphere; where one hits clay, the light on that clay
// (the key with its shadow, the fill, the sky, the lamps, and its own glow) comes back in that clay's colour.
// The clay shader adds the result under its own surface, so prints, seams and lint stay exactly as they are.
//
// Cheap where it counts: the set is split in two. What never moves (ground, buildings, most props) is packed once; only
// what moves (puppets, boats, doors) is repacked each frame. A piece joins the moving half the first time it moves.
// The tracer times itself once and gives up rays, then resolution, until a frame fits its budget, so a weak GPU gets a
// softer bounce instead of a much slower render.
// Uses three-mesh-bvh (MIT) from the CDN. Use: const b = await bounce(stage); b.update() before each frame; b.dispose().
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { bounceLight } from './claykit.js';

// three-mesh-bvh is fetched only when something asks for bounce light, so pages that never trace never download it.
const BVH_URL = 'https://cdn.jsdelivr.net/npm/three-mesh-bvh@0.9.18/build/index.module.js';
let lib = null;
export const ready = () => (lib ??= import(BVH_URL));

const quadVS = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const LAMPS = 8, ROW = 1024;                                                         // ROW: glow table width, one texel a piece

// What the camera sees: world position (w = 1 where there is a surface) and world normal, from the centre of the lens.
const gbufVS = /* glsl */`
#include <common>
#include <batching_pars_vertex>
#include <morphtarget_pars_vertex>
varying vec3 vW, vN;
void main() {
  #include <batching_vertex>
  #include <beginnormal_vertex>
  #include <morphnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  vec4 p = vec4(transformed, 1.); vec3 n = objectNormal;
  #ifdef USE_INSTANCING
    p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
  #endif
  #ifdef USE_BATCHING
    mat3 b = mat3(batchingMatrix); p = batchingMatrix * p; n = n.x * cross(b[1], b[2]) + n.y * cross(b[2], b[0]) + n.z * cross(b[0], b[1]);
  #endif
  vec4 w = modelMatrix * p; vW = w.xyz; vN = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

// The tracer: uRays cosine-weighted rays a pixel a pass, against both halves of the set; the average light they bring back.
const traceFS = (BVHShaderGLSL) => /* glsl */`
precision highp isampler2D; precision highp usampler2D;
#include <packing>
${BVHShaderGLSL.common_functions}
${BVHShaderGLSL.bvh_struct_definitions}
${BVHShaderGLSL.bvh_ray_functions}
uniform BVH bvhS, bvhD; uniform sampler2D tAlbS, tAlbD, tGlow, tPos, tNor;
uniform vec3 uKeyDir, uKeyCol, uFillDir, uFillCol, uSky, uGround; uniform float uPass, uSeed;
uniform vec3 uLampPos[${LAMPS}], uLampCol[${LAMPS}]; uniform float uLampReach[${LAMPS}], uLampDecay[${LAMPS}]; uniform int uLamps;
uniform int uRays; uniform float uGlow;
uniform sampler2D tShadow; uniform mat4 uShadowM; uniform float uShadowOn, uShadowBias, uShadowNormal; uniform vec2 uShadowTexel;
varying vec2 u;
// Is the key light reaching p? Read from the key's own shadow map (already drawn), not traced: a texture read, not a second ray.
float keyLit(vec3 p, vec3 n) {
  if (uShadowOn < .5) return 1.;
  vec4 c = uShadowM * vec4(p + n * uShadowNormal, 1.); vec3 s = c.xyz / c.w;
  if (s.x < 0. || s.y < 0. || s.x > 1. || s.y > 1. || s.z > 1.) return 1.;
  float lit = 0.;
  for (int j = 0; j < 4; j++) { vec2 o = (vec2(float(j % 2), float(j / 2)) - .5) * uShadowTexel * 2.; lit += step(s.z + uShadowBias, unpackRGBAToDepth(texture2D(tShadow, s.xy + o))); }
  return lit * .25;
}
float rnd(inout uint s) { s = s * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return float((w >> 22u) ^ w) / 4294967295.; }
// the nearest hit in either half; moving: which half it was in
bool hit(vec3 o, vec3 d, out uvec4 fi, out vec3 fn, out vec3 bc, out float dist, out bool moving) {
  uvec4 fi2; vec3 fn2, bc2; float side, side2, d2;
  bool a = bvhIntersectFirstHit(bvhS, o, d, fi, fn, bc, side, dist), b = bvhIntersectFirstHit(bvhD, o, d, fi2, fn2, bc2, side2, d2);
  moving = b && (!a || d2 < dist);
  if (moving) { fi = fi2; fn = fn2; bc = bc2; dist = d2; }
  return a || b;
}
void main() {
  vec4 P = texture2D(tPos, u); vec3 N = normalize(texture2D(tNor, u).xyz);
  if (P.w < .5) { gl_FragColor = vec4(0.); return; }
  uint s = uint(gl_FragCoord.x) * 1973u + uint(gl_FragCoord.y) * 9277u + uint(uPass) * 26699u + uint(uSeed) * 111u;
  vec3 T = normalize(abs(N.y) < .99 ? cross(N, vec3(0., 1., 0.)) : cross(N, vec3(1., 0., 0.))), B = cross(N, T), sum = vec3(0.);
  float eps = 1e-3 * (1. + length(P.xyz));
  for (int r = 0; r < 64; r++) {
    if (r >= uRays) break;
    float a = rnd(s) * 6.2831853, q = rnd(s), rr = sqrt(q);
    vec3 d = normalize(T * cos(a) * rr + B * sin(a) * rr + N * sqrt(1. - q));
    uvec4 fi; vec3 fn, bc; float dist; bool moving;
    if (!hit(P.xyz + N * eps, d, fi, fn, bc, dist, moving)) continue;                // the sky: the sky light already covers it
    vec3 h = P.xyz + N * eps + d * dist, n = normalize(fn) * (dot(fn, d) > 0. ? -1. : 1.);
    vec4 AP = moving ? textureSampleBarycoord(tAlbD, bc, fi.xyz) : textureSampleBarycoord(tAlbS, bc, fi.xyz);   // albedo, and which piece
    vec3 A = AP.rgb; int id = int(AP.a + .5);
    vec3 G = texelFetch(tGlow, ivec2(id % ${ROW}, id / ${ROW}), 0).rgb, E = vec3(0.);
    float k = dot(n, uKeyDir);
    if (k > 0.) E += uKeyCol * k * keyLit(h, n);
    E += uFillCol * max(0., dot(n, uFillDir)) + mix(uGround, uSky, .5 + .5 * n.y);
    for (int i = 0; i < ${LAMPS}; i++) {
      if (i >= uLamps) break;
      vec3 l = uLampPos[i] - h; float ld = length(l), c = dot(n, l / ld);
      if (c > 0.) E += uLampCol[i] * c / max(pow(ld, uLampDecay[i]), .01) * pow(clamp(1. - pow(ld / uLampReach[i], 4.), 0., 1.), 2.);
    }
    sum += A * E * .31830989 + G * uGlow;                                             // light leaving the hit: Lambert (albedo / π) plus its glow
  }
  gl_FragColor = vec4(sum / float(uRays), 1.);
}`;

// A wide, edge-aware blur: neighbours count only if they are on nearly the same surface.
const blurFS = /* glsl */`
uniform sampler2D tIn, tPos, tNor; uniform vec2 uStep; uniform float uPasses, uScale; varying vec2 u;
void main() {
  vec4 P = texture2D(tPos, u); vec3 N = texture2D(tNor, u).xyz;
  if (P.w < .5) { gl_FragColor = vec4(0.); return; }
  vec3 sum = vec3(0.); float wsum = 0.;
  for (int j = -3; j <= 3; j++) for (int i = -3; i <= 3; i++) {
    vec2 o = u + vec2(float(i), float(j)) * uStep;
    vec4 Q = texture2D(tPos, o); if (Q.w < .5) continue;
    float w = exp(-float(i * i + j * j) / 8.) * pow(max(0., dot(N, texture2D(tNor, o).xyz)), 8.) * exp(-abs(dot(Q.xyz - P.xyz, N)) / uScale - distance(Q.xyz, P.xyz) / (uScale * 6.));
    sum += texture2D(tIn, o).rgb * w; wsum += w;
  }
  gl_FragColor = vec4(sum / max(wsum, 1e-5) / uPasses, 1.);
}`;

// A coarse stand-in for a shape: its points snapped to a grid a tenth of its size (never coarser than a fiftieth of the
// set, so the ground keeps its hills) and merged. Bounce light is
// soft, so the tracer cannot tell, and it has roughly a tenth of the triangles to pack, move and search.
const proxies = new WeakMap();
function proxy(g, most) {
  if (proxies.has(g) && proxies.get(g).seen === g.attributes.color?.version) return proxies.get(g);   // a recoloured shape (Edit mode) is looked at again
  const src = g.attributes.position, col = g.attributes.color, idx = g.index?.array, n = idx ? idx.length : src.count;
  let out;
  if (n < 300) out = { pos: src.array, col: col ? col : null, idx: idx ?? null, v: src.count, i: n };
  else {
    g.computeBoundingBox(); const b = g.boundingBox, size = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) || 1, cs = Math.min(size / 10, most);
    const map = new Map(), sum = [], cnt = [], csum = [], remap = new Int32Array(src.count);
    for (let i = 0; i < src.count; i++) {
      const x = src.getX(i), y = src.getY(i), z = src.getZ(i), k = Math.floor((x - b.min.x) / cs) + ',' + Math.floor((y - b.min.y) / cs) + ',' + Math.floor((z - b.min.z) / cs);
      let c = map.get(k); if (c === undefined) { c = cnt.length; map.set(k, c); cnt.push(0); sum.push(0, 0, 0); csum.push(0, 0, 0); }
      cnt[c]++; sum[c * 3] += x; sum[c * 3 + 1] += y; sum[c * 3 + 2] += z;
      if (col) { csum[c * 3] += col.getX(i); csum[c * 3 + 1] += col.getY(i); csum[c * 3 + 2] += col.getZ(i); }
      remap[i] = c;
    }
    const v = cnt.length, pos = new Float32Array(v * 3), cc = col ? new Float32Array(v * 3) : null, tri = [];
    for (let c = 0; c < v; c++) for (let a = 0; a < 3; a++) { pos[c * 3 + a] = sum[c * 3 + a] / cnt[c]; if (cc) cc[c * 3 + a] = csum[c * 3 + a] / cnt[c]; }
    for (let t = 0; t < n; t += 3) { const a = remap[idx ? idx[t] : t], b2 = remap[idx ? idx[t + 1] : t + 1], c = remap[idx ? idx[t + 2] : t + 2]; if (a !== b2 && b2 !== c && a !== c) tri.push(a, b2, c); }
    out = { pos, col: cc && new THREE.BufferAttribute(cc, 3), idx: new Uint32Array(tri), v, i: tri.length };
  }
  out.seen = col?.version; proxies.set(g, out); return out;
}

// bounce(stage, { rays, passes, scale, strength, glow, budget })
//   rays a pass, passes a frame, and the size of the traced picture (a share of the render): the most it will spend.
//   budget: milliseconds a frame the tracing may take on this GPU; over it, the tracer drops passes, then resolution.
//   strength: how much of it to add (default stage.bounce, else 1). glow: how brightly glowing clay lights its
//   neighbours; a lantern looks far brighter than its colour (bloom), so 2.5 makes the light it throws match it.
// update() traces the current frame. show() hands the last trace to the clay again (after something else used it).
// off() stops adding it; dispose() lets it go. info: what it settled on.
export async function bounce(stage, o) {
  const m = await ready();
  return make(stage, o, m);
}
function make(stage, { rays = 8, passes = 4, scale = 0.3, strength, glow = 2.5, budget = 60 } = {}, { MeshBVH, MeshBVHUniformStruct, FloatVertexAttributeTexture, BVHShaderGLSL, CENTER }) {
  const { renderer, camera } = stage, { scene, key, hemi, fill } = stage.rig;
  const rt = (filter = THREE.NearestFilter, depth = false) => new THREE.WebGLRenderTarget(2, 2, { type: THREE.FloatType, minFilter: filter, magFilter: filter, depthBuffer: depth });
  const seenBy = new THREE.WebGLMultipleRenderTargets(2, 2, 2, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });   // place and facing, drawn in one go
  const pos = { texture: seenBy.texture[0] }, nor = { texture: seenBy.texture[1] }, out = rt(THREE.LinearFilter);
  const acc = [rt()];
  const seenMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: gbufVS, fragmentShader: 'in vec3 vW, vN; layout(location = 0) out vec4 oP; layout(location = 1) out vec4 oN; void main(){ oP = vec4(vW, 1.); oN = vec4(normalize(vN) * (gl_FrontFacing ? 1. : -1.), 1.); }' });
  const half = () => ({ u: new MeshBVHUniformStruct(), alb: new FloatVertexAttributeTexture(), geo: null, bvh: null, parts: [] });
  const S = half(), D = half();
  const glowData = new Float32Array(ROW * 4 * 4), glowTex = new THREE.DataTexture(glowData, ROW, 4, THREE.RGBAFormat, THREE.FloatType);
  const lampU = { pos: Array.from({ length: LAMPS }, () => new THREE.Vector3()), col: Array.from({ length: LAMPS }, () => new THREE.Vector3()), reach: new Array(LAMPS).fill(1), decay: new Array(LAMPS).fill(2) };
  const trace = new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: quadVS, fragmentShader: traceFS(BVHShaderGLSL), uniforms: {
    bvhS: { value: S.u }, bvhD: { value: D.u }, tAlbS: { value: S.alb }, tAlbD: { value: D.alb }, tGlow: { value: glowTex },
    tPos: { value: pos.texture }, tNor: { value: nor.texture },
    uKeyDir: { value: new THREE.Vector3() }, uKeyCol: { value: new THREE.Vector3() }, uFillDir: { value: new THREE.Vector3() }, uFillCol: { value: new THREE.Vector3() },
    uSky: { value: new THREE.Vector3() }, uGround: { value: new THREE.Vector3() }, uPass: { value: 0 }, uSeed: { value: 0 }, uRays: { value: rays },
    tShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uShadowOn: { value: 0 }, uShadowBias: { value: 0 }, uShadowNormal: { value: 0 }, uShadowTexel: { value: new THREE.Vector2(1e-3, 1e-3) },
    uLampPos: { value: lampU.pos }, uLampCol: { value: lampU.col }, uLampReach: { value: lampU.reach }, uLampDecay: { value: lampU.decay }, uLamps: { value: 0 }, uGlow: { value: glow } }, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false }));
  const blur = new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: quadVS, fragmentShader: blurFS, uniforms: {
    tIn: { value: null }, tPos: { value: pos.texture }, tNor: { value: nor.texture }, uStep: { value: new THREE.Vector2() }, uPasses: { value: passes }, uScale: { value: 0.1 } } }));

  // The traced world: every clay mesh that casts or catches a shadow (the ground too), instances unrolled. Each piece remembers where it was, so a piece
  // that moves can be moved to the half that is repacked every frame.
  let pieces = [], sig = '', W = 2, H = 2, timed = 0, frames = 0;
  const moving = new Set(), tmpM = new THREE.Matrix4(), col = new THREE.Color(), ic = new THREE.Color();
  const casters = () => { const l = []; scene.traverseVisible((o) => { if ((o.isMesh || o.isInstancedMesh) && (o.castShadow || o.receiveShadow) && o.geometry?.attributes.position && !o.userData.backdrop && o.material && !Array.isArray(o.material)) l.push(o); }); return l; };
  const snap = (p) => { p.m = p.o.matrixWorld.elements.slice(); p.ver = p.o.isInstancedMesh ? p.o.instanceMatrix.version : 0; };
  const moved = (p) => { const e = p.o.matrixWorld.elements; if (p.o.isInstancedMesh && p.o.instanceMatrix.version !== p.ver) return true; for (let i = 0; i < 16; i++) if (Math.abs(e[i] - p.m[i]) > 1e-5) return true; return false; };
  function pack(Hf, list) {                                                           // one half: geometry, albedo, piece ids, and its BVH
    Hf.parts = list; let nv = 0, ni = 0;
    for (const p of list) { p.g = proxy(p.o.geometry, (stage.options.radius ?? 10) / 50); p.n = p.o.isInstancedMesh ? p.o.count : 1; p.v = p.g.v; p.i = p.g.i; p.at = nv; nv += p.v * p.n; ni += p.i * p.n; }
    if (!nv) {                                                                         // nothing here: one speck far below the set, so the shader still has a tree
      Hf.geo?.dispose(); Hf.geo = new THREE.BufferGeometry();
      Hf.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1e5, 0, 1e-3, -1e5, 0, 0, -1e5, 1e-3]), 3));
      Hf.geo.setAttribute('albedo', new THREE.BufferAttribute(new Float32Array(12), 4));
      Hf.geo.setIndex(new THREE.BufferAttribute(new Uint32Array([0, 1, 2]), 1));
    } else {
      const P = new Float32Array(nv * 3), Al = new Float32Array(nv * 4), I = new Uint32Array(ni);
      let k = 0;
      for (const p of list) {
        const idx = p.g.idx, c = p.g.col, m = p.o.material;
        for (let j = 0; j < p.n; j++) {
          const base = p.at + j * p.v;
          for (let t = 0; t < p.i; t++) I[k++] = base + (idx ? idx[t] : t);
          if (p.o.isInstancedMesh && p.o.instanceColor) p.o.getColorAt(j, ic); else ic.setRGB(1, 1, 1);
          const mc = m.color ?? col.setRGB(1, 1, 1), r0 = mc.r * ic.r, g0 = mc.g * ic.g, b0 = mc.b * ic.b, vc = c && m.vertexColors;
          for (let t = 0; t < p.v; t++) { const o = (base + t) * 4;
            Al[o] = vc ? r0 * c.getX(t) : r0; Al[o + 1] = vc ? g0 * c.getY(t) : g0; Al[o + 2] = vc ? b0 * c.getZ(t) : b0; Al[o + 3] = p.id; }
        }
      }
      Hf.geo?.dispose(); Hf.geo = new THREE.BufferGeometry();
      Hf.geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); Hf.geo.setAttribute('albedo', new THREE.BufferAttribute(Al, 4));
      Hf.geo.setIndex(new THREE.BufferAttribute(I, 1));
      place(Hf);
    }
    Hf.bvh = new MeshBVH(Hf.geo, { strategy: CENTER, targetLeafSize: 8 }); info[Hf === S ? 'stillTris' : 'movingTris'] = ni / 3;
    Hf.alb.updateFrom(Hf.geo.attributes.albedo); Hf.u.updateFrom(Hf.bvh);
  }
  function place(Hf) {                                                                // world positions for this frame
    const P = Hf.geo.attributes.position.array;
    for (const p of Hf.parts) {
      const a = p.g.pos;
      for (let j = 0; j < p.n; j++) {
        if (p.o.isInstancedMesh) { p.o.getMatrixAt(j, tmpM); tmpM.premultiply(p.o.matrixWorld); } else tmpM.copy(p.o.matrixWorld);
        const e = tmpM.elements, base = (p.at + j * p.v) * 3;
        for (let t = 0; t < p.v; t++) { const x = a[t * 3], y = a[t * 3 + 1], z = a[t * 3 + 2], o = base + t * 3;
          P[o] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
      }
    }
    Hf.geo.attributes.position.needsUpdate = true;
  }
  function world() {
    scene.updateMatrixWorld();                                                        // once for everyone: where each piece is this frame
    const list = casters(), s = list.map((o) => o.uuid + (o.isInstancedMesh ? o.count : '')).join();
    let still = false;
    if (s !== sig) {                                                                  // a new cast: number the pieces, pack both halves
      sig = s; pieces = list.slice(0, ROW * 4).map((o, id) => ({ o, id }));
      pieces.forEach(snap);
      still = true;
    } else {
      for (const p of pieces) if (!moving.has(p.o.uuid) && moved(p)) { moving.add(p.o.uuid); still = true; }
    }
    if (still) { pack(S, pieces.filter((p) => !moving.has(p.o.uuid))); pack(D, pieces.filter((p) => moving.has(p.o.uuid))); }
    else if (D.parts.length) { place(D); D.bvh.refit(); D.u.updateFrom(D.bvh); }
    glowData.fill(0);                                                                 // glow: one texel a piece, so lamps can dim without repacking anything
    for (const p of pieces) { const m = p.o.material; if (m.emissive && m.emissiveIntensity > 0) { glowData[p.id * 4] = m.emissive.r * m.emissiveIntensity; glowData[p.id * 4 + 1] = m.emissive.g * m.emissiveIntensity; glowData[p.id * 4 + 2] = m.emissive.b * m.emissiveIntensity; } }
    glowTex.needsUpdate = true;
    return still;
  }

  const sync = () => { const gl = renderer.getContext(), px = new Float32Array(4); renderer.readRenderTargetPixels(acc[0], 0, 0, 1, 1, px); return gl; };
  function update() {
    const repacked = world();
    W = Math.max(2, Math.round(renderer.domElement.width * scale)); H = Math.max(2, Math.round(renderer.domElement.height * scale));
    for (const t of [seenBy, ...acc, out]) if (t.width !== W || t.height !== H) t.setSize(W, H);
    // what the centre of the lens sees
    const keep = { o: scene.overrideMaterial, bg: scene.background, rt: renderer.getRenderTarget(), cc: renderer.getClearColor(new THREE.Color()), ca: renderer.getClearAlpha(), sm: renderer.shadowMap.autoUpdate, sn: renderer.shadowMap.needsUpdate };
    const hidden = []; scene.traverse((o) => { if (o.userData.backdrop && o.visible) { o.visible = false; hidden.push(o); } });
    renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = keep.sn; scene.background = null; renderer.setClearColor(0, 0);
    scene.overrideMaterial = seenMat; renderer.setRenderTarget(seenBy); renderer.clear(); renderer.render(scene, camera); renderer.shadowMap.needsUpdate = false;
    hidden.forEach((o) => { o.visible = true; });
    scene.overrideMaterial = keep.o; scene.background = keep.bg; renderer.setClearColor(keep.cc, keep.ca);
    renderer.shadowMap.autoUpdate = keep.sm; renderer.shadowMap.needsUpdate = keep.sn;
    // the lights, as they are now
    const T = trace.material.uniforms;
    T.uKeyDir.value.subVectors(key.position, key.target.position).normalize(); T.uKeyCol.value.set(key.color.r, key.color.g, key.color.b).multiplyScalar(key.intensity);
    T.uFillDir.value.subVectors(fill.position, fill.target.position).normalize(); T.uFillCol.value.set(fill.color.r, fill.color.g, fill.color.b).multiplyScalar(fill.intensity);
    T.uSky.value.set(hemi.color.r, hemi.color.g, hemi.color.b).multiplyScalar(hemi.intensity); T.uGround.value.set(hemi.groundColor.r, hemi.groundColor.g, hemi.groundColor.b).multiplyScalar(hemi.intensity);
    let nl = 0; scene.traverseVisible((o) => { if (o.isPointLight && o.intensity > 0 && nl < LAMPS) { o.getWorldPosition(lampU.pos[nl]); lampU.col[nl].set(o.color.r, o.color.g, o.color.b).multiplyScalar(o.intensity); lampU.reach[nl] = o.distance || 1e6; lampU.decay[nl] = o.decay; nl++; } });
    const sm = key.shadow.map; T.uShadowOn.value = key.castShadow && sm ? 1 : 0;
    if (sm) { T.tShadow.value = sm.texture; T.uShadowM.value.copy(key.shadow.matrix); T.uShadowBias.value = key.shadow.bias; T.uShadowNormal.value = key.shadow.normalBias; T.uShadowTexel.value.set(1 / sm.width, 1 / sm.height); }
    T.uLamps.value = nl; T.uSeed.value = 0;                                          // the same rays every frame: the noise stays put instead of crawling
    // On the second frame (shaders compiled, set packed), time one pass and fit the work to the budget.
    const timeIt = !timed && !repacked && ++frames > 1;                              // not the first frame (shaders compile) nor one that repacked (uploads)
    let t0 = 0, done = 0; if (timeIt) { sync(); t0 = performance.now(); timed = 1; }
    renderer.setRenderTarget(acc[0]); renderer.setClearColor(0, 0); renderer.clear(true, false, false); renderer.setClearColor(keep.cc, keep.ca);
    for (let i = 0; i < passes; i++, done++) {                                       // each pass adds its light on top of the last
      T.uPass.value = i; trace.render(renderer);
      if (timeIt && i === 0) { sync(); fit(performance.now() - t0); renderer.setRenderTarget(acc[0]); }
    }
    const Bu = blur.material.uniforms; Bu.tIn.value = acc[0].texture; Bu.uStep.value.set(1 / W, 1 / H); Bu.uPasses.value = done; Bu.uScale.value = Math.max(0.01, key.shadow.camera.right * 0.012);   // about a thumb on a typical set
    renderer.setRenderTarget(out); blur.render(renderer);
    renderer.setRenderTarget(keep.rt);
    camera.updateMatrixWorld(); bounceLight.vp.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    show();
  }
  // One pass took ms. Keep as many passes as fit the budget; if even one does not, trace fewer rays, then a smaller picture.
  function fit(ms) {
    info.passMs = Math.round(ms * 10) / 10;
    if (ms * passes <= budget) return;
    passes = Math.max(1, Math.floor(budget / ms));
    let over = ms / budget;
    if (over > 1 && rays > 2) { const r = Math.max(2, Math.floor(rays / over)); over *= r / rays; rays = r; trace.material.uniforms.uRays.value = rays; }
    if (over > 1) scale = Math.max(0.18, scale / Math.sqrt(over));
    Object.assign(info, { rays, passes, scale: Math.round(scale * 100) / 100 });
  }
  function show() {
    bounceLight.tex.value = out.texture; bounceLight.pos.value = pos.texture; bounceLight.res.value.set(W, H);
    bounceLight.on.value = typeof strength === 'number' ? strength : stage.bounce ?? 1;
  }
  function dispose() {
    off(); bounceLight.tex.value = bounceLight.pos.value = null;
    [seenBy, ...acc, out].forEach((t) => t.dispose()); [seenMat, trace.material, blur.material].forEach((m) => m.dispose()); trace.dispose(); blur.dispose();
    for (const Hf of [S, D]) { Hf.u.dispose(); Hf.alb.dispose(); Hf.geo?.dispose(); }
    glowTex.dispose();
  }
  const off = () => { bounceLight.on.value = 0; };
  const info = { rays, passes, scale };
  return { update, show, off, dispose, info, get moving() { return moving.size; } };
}
