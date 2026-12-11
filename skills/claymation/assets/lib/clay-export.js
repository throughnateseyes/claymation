// clay-export.js: save the set as a 3D model (.glb) for Blender, game engines and 3D viewers.
//
// The clay finish (prints, fuzz, grain, lens) is a shader and cannot travel in a file, so the model carries:
//   shape      the lumpy geometry exactly as sculpted, frozen in one boil pose (or the two boil poses as morph targets)
//   colour     vertex colours (COLOR_0) as the base colour; crowd tints too
//   surface    PBR with clay roughness (0.72 or more) and KHR_materials_sheen for the fuzz; glossy eyes and water stay glossy
//   glow       emissive, at the strength it has at the exported moment
//   crowds     real instances (EXT_mesh_gpu_instancing, tint in _COLOR_0) or expanded into plain meshes
//   cameras    one per named shot (on by default); lights: the key, fill and lamps (off by default)
//   left out   the sky dome and anything marked userData.backdrop, points, lines and custom shader materials
// Everything is placed as it stands at time t, flattened to world space, one node per piece.
import * as THREE from 'three';

const CDN = 'three/addons/exporters/GLTFExporter.js';

// exportGLB(stage, { t, pose, boil, instances, cameras, lights, scale }) -> Promise<Blob> (model/gltf-binary)
//   t          moment to freeze (default: the stage's current time)
//   pose       0 sculpted shape (default), 1 or 2 one of the boil poses
//   boil       true keeps both boil poses as morph targets 'boil-a', 'boil-b' on single pieces (bigger file; crowds stay frozen)
//   instances  'gpu' (default, small, needs EXT_mesh_gpu_instancing) or 'expand' (plain meshes, opens anywhere)
//   cameras    true (default) adds one camera per shot; lights false (default) adds key, fill and lamps
//   scale      multiply every size (default 1)
export async function exportGLB(stage, o = {}) {
  const { GLTFExporter } = await import(CDN);
  const opt = { t: stage.t, pose: 0, boil: false, instances: 'gpu', cameras: true, lights: false, scale: 1, ...o };
  if (opt.t !== stage.t) stage.seek(opt.t);
  stage.scene.updateMatrixWorld(true);
  const out = new THREE.Scene(), geos = new Map(), crowdGeos = new Map(), mats = new Map(), stats = { meshes: 0, instances: 0, triangles: 0, skipped: 0 };
  out.name = 'clay-scene';
  const root = new THREE.Group(); root.name = 'set'; root.scale.setScalar(opt.scale); out.add(root);
  const tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;

  stage.scene.traverseVisible((ob) => {
    if (ob.userData.backdrop) return;
    if (!ob.isMesh) { if (ob.isPoints || ob.isLine || ob.isSprite) stats.skipped++; return; }
    if (ob.parent && hidden(ob)) return;
    const mat = material(ob.material, mats);
    if (!mat) { stats.skipped++; return; }
    const g = ob.isInstancedMesh ? geometry(ob.geometry, { ...opt, boil: false }, crowdGeos) : geometry(ob.geometry, opt, geos), name = label(ob);   // three r160 cannot draw morphing instances it loads, so crowds stay frozen
    if (ob.isInstancedMesh && opt.instances === 'expand') {
      const m = new THREE.Mesh(expand(ob, g), mat.vertexColors ? mat : withVC(mat, mats));
      m.name = name; root.add(m); stats.meshes++; stats.instances += ob.count; stats.triangles += tris(m.geometry); return;
    }
    const m = ob.isInstancedMesh ? new THREE.InstancedMesh(g, mat, ob.count) : new THREE.Mesh(g, mat);
    if (ob.isInstancedMesh) {
      m.instanceMatrix.copy(ob.instanceMatrix);
      if (ob.instanceColor) m.instanceColor = ob.instanceColor.clone();
      stats.instances += ob.count; stats.triangles += tris(g) * ob.count;
    } else stats.triangles += tris(g);
    if (opt.boil && g.morphAttributes.position) m.morphTargetInfluences = [0, 0];
    ob.matrixWorld.decompose(m.position, m.quaternion, m.scale);
    m.name = name; root.add(m); stats.meshes++;
  });

  if (opt.cameras) for (const [n, s] of Object.entries(stage.shots)) {
    const c = new THREE.PerspectiveCamera(stage.options.lens, 16 / 9, stage.camera.near, stage.camera.far);
    c.position.fromArray(s.pos); c.lookAt(new THREE.Vector3(...s.tgt)); c.name = 'shot-' + n; root.add(c);
  }
  if (opt.lights) stage.scene.traverseVisible((l) => {
    if (!(l.isDirectionalLight || l.isPointLight || l.isSpotLight) || l.intensity <= 0) return;
    const c = l.clone(false); c.name = l.isPointLight ? 'lamp' : 'sun';
    l.getWorldPosition(c.position);
    if (l.isDirectionalLight || l.isSpotLight) {                                   // glTF lights shine down their own -Z
      c.lookAt(l.target.getWorldPosition(new THREE.Vector3()));
      c.target = new THREE.Object3D(); c.target.position.set(0, 0, -1); c.add(c.target);
    }
    c.castShadow = false; root.add(c);
  });

  const buf = await new GLTFExporter().parseAsync(out, { binary: true, onlyVisible: true });
  [...geos.values(), ...crowdGeos.values()].forEach((g) => g.dispose());
  const blob = new Blob([buf], { type: 'model/gltf-binary' });
  blob.stats = stats;
  return blob;
}

// saveGLB(stage, filename, options): export and hand the file to the browser as a download.
export async function saveGLB(stage, filename = 'clay-scene.glb', o = {}) {
  const blob = await exportGLB(stage, o), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return blob;
}

const hidden = (ob) => { for (let p = ob.parent; p; p = p.parent) if (!p.visible) return true; return false; };
const label = (ob) => ob.name || ob.parent?.name || (ob.isInstancedMesh ? 'crowd' : 'clay');

// Geometry with one frozen pose: position, normal, colour (and uv if there is one). Shared geometry stays shared.
function geometry(src, opt, cache) {
  if (cache.has(src)) return cache.get(src);
  const g = new THREE.BufferGeometry(), mp = src.morphAttributes.position, mn = src.morphAttributes.normal;
  const usePose = opt.pose > 0 && mp?.[opt.pose - 1] && !src.morphTargetsRelative;
  g.setAttribute('position', (usePose ? mp[opt.pose - 1] : src.attributes.position).clone());
  const n = usePose ? mn?.[opt.pose - 1] : src.attributes.normal;
  if (n) g.setAttribute('normal', n.clone()); else g.computeVertexNormals();
  for (const k of ['color', 'uv']) if (src.attributes[k]) g.setAttribute(k, src.attributes[k].clone());
  if (src.index) g.setIndex(src.index.clone());
  if (opt.boil && mp?.length >= 2) {                                                 // the two hand-touched poses, for a boil in the other app
    g.morphAttributes.position = [mp[0].clone(), mp[1].clone()];
    if (mn?.length >= 2) g.morphAttributes.normal = [mn[0].clone(), mn[1].clone()];
    g.morphTargetsRelative = src.morphTargetsRelative;
    g.userData.targetNames = ['boil-a', 'boil-b'];
  }
  cache.set(src, g);
  return g;
}

// A crowd baked into one plain mesh: every copy placed and tinted into its vertex colours.
function expand(im, g) {
  const parts = [], m = new THREE.Matrix4(), c = new THREE.Color(), n = g.attributes.position.count;
  for (let i = 0; i < im.count; i++) {
    const p = new THREE.BufferGeometry();
    p.setAttribute('position', g.attributes.position.clone());
    p.setAttribute('normal', g.attributes.normal.clone());
    const col = new Float32Array(n * 3), base = g.attributes.color;
    if (im.instanceColor) c.fromArray(im.instanceColor.array, i * 3); else c.setRGB(1, 1, 1);
    for (let v = 0; v < n; v++) {
      col[v * 3] = (base ? base.getX(v) : 1) * c.r; col[v * 3 + 1] = (base ? base.getY(v) : 1) * c.g; col[v * 3 + 2] = (base ? base.getZ(v) : 1) * c.b;
    }
    p.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (g.index) p.setIndex(g.index.clone());
    im.getMatrixAt(i, m); p.applyMatrix4(m.premultiply(im.matrixWorld));
    parts.push(p);
  }
  return mergeAll(parts);
}
function mergeAll(parts) {                                                           // small local merge so this file needs no other addon
  let nv = 0, ni = 0; parts.forEach((p) => { nv += p.attributes.position.count; ni += p.index ? p.index.count : p.attributes.position.count; });
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = new Uint32Array(ni);
  let ov = 0, oi = 0;
  for (const p of parts) {
    const c = p.attributes.position.count;
    pos.set(p.attributes.position.array, ov * 3); nor.set(p.attributes.normal.array, ov * 3); col.set(p.attributes.color.array, ov * 3);
    if (p.index) for (let k = 0; k < p.index.count; k++) idx[oi++] = p.index.array[k] + ov; else for (let k = 0; k < c; k++) idx[oi++] = k + ov;
    ov += c; p.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

// A plain PBR stand-in for a clay material. Returns null for materials a file cannot hold (custom shaders).
function material(src, cache) {
  if (Array.isArray(src)) src = src[0];
  if (!src || src.isShaderMaterial || !(src.isMeshStandardMaterial || src.isMeshBasicMaterial || src.isMeshLambertMaterial || src.isMeshPhongMaterial)) return null;
  if (cache.has(src)) return cache.get(src);
  let m;
  if (src.isMeshStandardMaterial) {
    const glossy = src.roughness < 0.4 || src.transparent || src.transmission > 0;       // eyes, water, wet things keep their shine
    m = new THREE.MeshPhysicalMaterial({
      color: src.color, vertexColors: src.vertexColors, metalness: src.metalness ?? 0,
      roughness: glossy ? src.roughness : Math.max(0.72, src.roughness),               // no fingerprint bump in the file, so a little rougher to stay matte
      sheen: src.userData.sheen ?? src.sheen ?? 0, sheenRoughness: src.sheenRoughness ?? 0.75, sheenColor: src.sheenColor ?? new THREE.Color('#fff'),
      clearcoat: (src.clearcoat ?? 0) >= 0.3 ? src.clearcoat : 0, clearcoatRoughness: src.clearcoatRoughness ?? 0,
      emissive: src.emissive, emissiveIntensity: src.emissiveIntensity,
      transparent: src.transparent, opacity: src.opacity, side: src.side, map: src.map ?? null,
    });
  } else m = new THREE.MeshStandardMaterial({ color: src.color, vertexColors: src.vertexColors, roughness: 0.8, map: src.map ?? null, transparent: src.transparent, opacity: src.opacity });
  m.name = src.name || (src.vertexColors ? 'clay' : 'clay-#' + src.color.getHexString());
  cache.set(src, m);
  return m;
}
function withVC(m, cache) {                                                          // an expanded crowd always carries colours
  const k = 'vc:' + m.uuid;
  if (!cache.has(k)) { const c = m.clone(); c.vertexColors = true; c.name = m.name + '-vc'; cache.set(k, c); }
  return cache.get(k);
}
