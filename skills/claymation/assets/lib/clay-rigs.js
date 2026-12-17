// clay-rigs.js: the sticks, arms and threads that hold up whatever flies, left in the picture on purpose, as if nobody had
// painted them out yet. stage.rigs({ ... }) in scene(), settings.rigs, the page's "Flying rigs" switch and
// capture.mjs --set rigs=1 all end up here. Loaded only when rigs are on; three or four draw calls however many things fly.
// It finds the fliers by itself: it runs the film once without drawing and keeps what moves and leaves the ground, so a
// thrown ball or a jumping dog gets a stick for just the frames it spends in the air.
import { THREE, rng } from './claykit.js';

const UP = new THREE.Vector3(0, 1, 0), TINY = 1e-4;
const WOOD = '#dcb07a', STEEL = '#9aa1a8', TACK = '#8fb3cf', THREAD = '#f3ede2';

// o: kind 'stick' (a wooden skewer from below) | 'arm' (a jointed steel arm from beside the set) | 'line' (two threads from above)
//    for    only these objects, or { ob, kind, n } each; left out, everything that flies
//    skip   objects to leave alone         shots   only while these shots are on screen, e.g. ['bts']
//    max    at most this many (8)          color   the stick's colour
export function install(stage, o = {}) {
  const { scene } = stage, T = stage.options.thumb, fps = stage.options.fps, R = stage.options.radius;
  const cell = T * 0.5, key = (x, z) => Math.round(x / cell) + ',' + Math.round(z / cell);
  const box = new THREE.Box3(), c = new THREE.Vector3(), s = new THREE.Vector3();
  const shown = (ob) => { for (let q = ob; q; q = q.parent) if (!q.visible) return false; return true; };
  const skip = new Set([].concat(o.skip ?? []));

  /* 1. who might fly: the scene's own objects, and the members of a plain group (a flock) */
  const asked = o.for && [].concat(o.for).map((f) => (f.isObject3D ? { ob: f } : f));
  const own = [], cord = (ob) => {                                                     // a string or a wire is not flying, it is holding something
    const m = ob.isMesh ? ob : ob.children.length === 1 && ob.children[0].isMesh ? ob.children[0] : null; if (!m) return false;
    m.geometry.boundingBox ?? m.geometry.computeBoundingBox(); const d = m.geometry.boundingBox.getSize(new THREE.Vector3()).multiply(ob.getWorldScale(new THREE.Vector3())).toArray().sort((a, b) => a - b);
    return d[1] < T * 0.3 && d[2] > d[1] * 8;
  };
  const gather = (ob) => {
    if (ob.isLight || ob.isCamera || ob.userData.backdrop || ob.userData.table || ob.userData.hung || skip.has(ob)) return;
    if (!ob.face && !ob.lumps && ob.isGroup && ob.children.filter((k) => k.face || k.tick).length > 1 && ob.children.every((k) => k.isGroup)) { ob.children.forEach(gather); return; }
    let crowd = false; ob.traverse((k) => { if (k.isInstancedMesh || k.isPoints) crowd = true; });
    if (!crowd && (ob.isGroup || ob.isMesh) && !cord(ob)) own.push(ob);
  };
  scene.children.forEach(gather);

  /* 2. run the film once, without drawing, and note where everything is */
  const frames = Math.min(288, Math.max(12, Math.round(stage.duration * fps))), was = stage.t;
  const all = [...new Set([...own, ...(asked ?? []).map((a) => a.ob)])].map((ob) => ({ ob, at: [], span: new THREE.Box3() }));
  for (let n = 0; n < frames; n++) {
    stage.pose(n / fps); scene.updateMatrixWorld(true);
    for (const a of all) {
      if (!shown(a.ob)) { a.at.push(null); continue; }
      box.setFromObject(a.ob); if (box.isEmpty()) { a.at.push(null); continue; }
      box.getCenter(c); box.getSize(s); a.span.expandByPoint(c); a.size = Math.max(a.size ?? 0, s.x, s.z); a.h = Math.max(a.h ?? 0, s.y);
      a.at.push([c.x, box.min.y, c.z]);
    }
  }
  stage.pose(was);
  const seen = all.filter((a) => a.at.some(Boolean));
  seen.forEach((a) => { a.moves = a.span.getSize(s).length() > T * 0.4; });

  /* 3. how high the ground is under each place they pass: one sweep over the triangles of everything that stands still */
  const spots = new Map(), area = new THREE.Box3();
  for (const a of seen) if (a.moves || asked) for (const p of a.at) if (p) { const k = key(p[0], p[2]); if (!spots.has(k)) spots.set(k, []); area.expandByPoint(c.set(p[0], 0, p[2])); }
  const movers = new Set(seen.filter((a) => a.moves).map((a) => a.ob)), V = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const sweep = (ob) => {
    if (movers.has(ob) || ob.userData.backdrop || !ob.visible || asked?.some((a) => a.ob === ob)) return;
    ob.children.forEach(sweep);
    const g = ob.geometry, P = g?.attributes.position;
    if (!ob.isMesh || ob.isInstancedMesh || !P || !spots.size) return;
    box.setFromObject(ob); if (box.max.x < area.min.x || box.min.x > area.max.x || box.max.z < area.min.z || box.min.z > area.max.z) return;
    const I = g.index, n = (I ? I.count : P.count) / 3;
    for (let t = 0; t < n; t++) {
      for (let j = 0; j < 3; j++) V[j].fromBufferAttribute(P, I ? I.getX(t * 3 + j) : t * 3 + j).applyMatrix4(ob.matrixWorld);
      const [a, b, d] = V, x0 = Math.max(area.min.x, Math.min(a.x, b.x, d.x)), x1 = Math.min(area.max.x, Math.max(a.x, b.x, d.x)), z0 = Math.max(area.min.z, Math.min(a.z, b.z, d.z)), z1 = Math.min(area.max.z, Math.max(a.z, b.z, d.z));
      if (x0 > x1 + cell || z0 > z1 + cell) continue;
      const D = (b.z - d.z) * (a.x - d.x) + (d.x - b.x) * (a.z - d.z); if (Math.abs(D) < 1e-9) continue;
      for (let i = Math.round(x0 / cell); i <= Math.round(x1 / cell); i++) for (let k = Math.round(z0 / cell); k <= Math.round(z1 / cell); k++) {
        const list = spots.get(i + ',' + k); if (!list) continue;
        const u = ((b.z - d.z) * (i * cell - d.x) + (d.x - b.x) * (k * cell - d.z)) / D, v = ((d.z - a.z) * (i * cell - d.x) + (a.x - d.x) * (k * cell - d.z)) / D;
        if (u > -1e-3 && v > -1e-3 && u + v < 1.001) list.push(a.y * u + b.y * v + d.y * (1 - u - v));
      }
    }
  };
  scene.updateMatrixWorld(true); scene.children.forEach(sweep);
  const desk = stage.table?.desk ?? 0;
  const under = (x, y, z) => { const l = spots.get(key(x, z)); let g = -Infinity; for (const h of l ?? []) if (h < y + T * 0.15 && h > g) g = h; return g > -Infinity ? g : l ? desk : null; };   // the highest thing below it; off the set, the desk

  /* 4. keep what really leaves the ground */
  const gapFor = (a) => Math.max(T * 0.35, Math.min(a.h * 0.18, T));
  let fliers = seen.filter((a) => {
    const spec = asked?.find((q) => q.ob === a.ob); if (asked) { Object.assign(a, spec); return !!spec; }
    if (!a.moves) return false;
    a.up = a.at.filter((p) => p && p[1] - (under(...p) ?? p[1]) > gapFor(a)).length; return a.up > 1;
  }).sort((a, b) => (b.up ?? 0) - (a.up ?? 0)).slice(0, o.max ?? 8);
  fliers.forEach((a, i) => {
    const r = rng('rig' + i); a.low = Math.min(...a.at.filter(Boolean).map((p) => under(...p) ?? p[1]));
    a.kind ??= o.kind ?? 'stick'; a.n ??= a.kind === 'stick' && a.size > T * 7 ? 2 : a.kind === 'line' ? 2 : 1;
    a.thick = T * Math.min(0.12, 0.048 + a.size / T * 0.0035); a.lean = r() * 6.283; a.tip = 0.06 + r() * 0.07;
  });

  /* 5. the hardware: one instanced mesh each for sticks, steel, joints and bases, so a whole flock is a few draws */
  const root = new THREE.Group(); root.name = 'flying rigs'; root.userData.table = true; scene.add(root);
  const pool = (geo, mat, n) => {
    const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, ...mat }), Math.max(1, n)); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.userData.table = m.material.userData.table = true; m.visible = n > 0; root.add(m); return m;
  };
  const count = (k) => fliers.filter((a) => a.kind === k).reduce((q, a) => q + a.n, 0), nS = count('stick'), nA = count('arm'), nL = count('line');
  const rod = new THREE.CylinderGeometry(1, 1, 1, 9, 1), ball = new THREE.SphereGeometry(1, 14, 10);
  const sticks = pool(rod, { color: o.color ?? WOOD, roughness: 0.75 }, nS), tack = pool(ball, { color: TACK, roughness: 0.9 }, nS);
  const steel = pool(rod, { color: STEEL, roughness: 0.32, metalness: 0.8, envMapIntensity: 0.9 }, nA * 2), joints = pool(ball, { color: STEEL, roughness: 0.28, metalness: 0.8, envMapIntensity: 0.9 }, nA * 3), bases = pool(new THREE.CylinderGeometry(1, 1.06, 1, 24), { color: '#4a4f57', roughness: 0.45, metalness: 0.5 }, nA);
  const lines = pool(rod, { color: THREAD, roughness: 0.6 }, nL);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), A = new THREE.Vector3(), B = new THREE.Vector3(), E = new THREE.Vector3(), D = new THREE.Vector3(), Z = new THREE.Vector3();
  const none = (m, i) => m.setMatrixAt(i, M.makeScale(TINY, TINY, TINY).setPosition(0, -R * 20, 0));
  const link = (m, i, a, b, r) => { D.copy(b).sub(a); const l = D.length(); Q.setFromUnitVectors(UP, D.divideScalar(l || 1)); m.setMatrixAt(i, M.compose(Z.copy(a).add(b).multiplyScalar(0.5), Q, s.set(r, l, r))); };
  const blob = (m, i, p, x, y = x) => m.setMatrixAt(i, M.compose(p, Q.identity(), s.set(x, y, x)));

  // an arm stands beside the set, on the side nearest the flier, and is long enough for its whole path
  const F = stage.table?.footprint, hx = F ? F.hx ?? F.r : R, hz = F ? F.hz ?? F.r : R, fx = F?.cx ?? 0, fz = F?.cz ?? 0;
  fliers.filter((a) => a.kind === 'arm').forEach((a) => {
    a.span.getCenter(c); const right = c.x >= fx;
    a.base = new THREE.Vector3(fx + (right ? 1 : -1) * (hx + T * 3), desk, Math.max(fz - hz, Math.min(fz + hz, c.z)) - T * 2);
    a.reach = Math.max(...a.at.filter(Boolean).map((p) => a.base.distanceTo(c.set(p[0], p[1], p[2])))) * 0.56;
  });

  /* 6. every clay frame, after everything else has moved */
  function place(t) {
    const on = stage.look.rigs && fliers.length > 0 && (!o.shots || [].concat(o.shots).includes(stage.shotNow));
    root.visible = on; if (!on) return;
    const n = Math.floor(t * fps + 1e-6); let iS = 0, iA = 0, iL = 0;
    for (const a of fliers) {
      const vis = shown(a.ob); if (vis) { a.ob.updateWorldMatrix(true, true); box.setFromObject(a.ob); box.getCenter(c); box.getSize(s); }
      const w = s.x, ground = vis ? under(c.x, box.min.y, c.z) ?? a.low : 0, up = vis && (asked || box.min.y - ground > gapFor(a)), C = c.clone(), top = box.max.y, j = rng(n * 31 + a.lean * 1000);
      for (let k = 0; k < a.n; k++) {
        const side = a.n > 1 ? (k / (a.n - 1) - 0.5) : 0;
        if (a.kind === 'stick') {
          if (!up) { none(sticks, iS); none(tack, iS++); continue; }
          const h = C.y - ground, l = a.lean + k * 2.4;                             // leans a little; the foot is set down again by hand each frame, never quite in the same place
          A.set(C.x + side * w * 0.5, C.y, C.z); B.set(A.x + Math.cos(l) * h * a.tip + (j() - 0.5) * T * 0.1, ground, A.z - Math.abs(Math.sin(l)) * h * a.tip + (j() - 0.5) * T * 0.1);
          link(sticks, iS, B, A, a.thick); blob(tack, iS++, B, a.thick * 4, a.thick * 2.4);
        } else if (a.kind === 'line') {
          if (!up) { none(lines, iL++); continue; }
          A.set(C.x + side * w * 0.5, top - (top - C.y) * 0.5, C.z); B.set(A.x + side * w * 0.5, top + R * 4, A.z - R * 0.2); link(lines, iL++, A, B, T * 0.022);
        } else {
          const i = iA++;
          if (!vis) { none(steel, i * 2); none(steel, i * 2 + 1); [0, 1, 2].forEach((q) => none(joints, i * 3 + q)); none(bases, i); continue; }
          const L = a.reach, foot = B.copy(a.base).setY(a.base.y + T * 0.9).clone(); D.copy(C).sub(foot); const d = Math.min(D.length(), L * 1.999), dir = D.normalize().clone();
          const rise = Math.sqrt(Math.max(0, L * L - d * d / 4)); E.copy(UP).addScaledVector(dir, -dir.y).normalize();   // two equal links: the elbow goes up
          const elbow = foot.clone().addScaledVector(dir, d / 2).addScaledVector(E, rise).clone();
          link(steel, i * 2, foot, elbow, a.thick * 2.2); link(steel, i * 2 + 1, elbow, C, a.thick * 1.7);
          blob(joints, i * 3, foot, a.thick * 4.6); blob(joints, i * 3 + 1, elbow, a.thick * 4.2); blob(joints, i * 3 + 2, C, a.thick * 3);
          bases.setMatrixAt(i, M.compose(Z.copy(a.base).setY(a.base.y + T * 0.4), Q.identity(), s.set(T * 1.7, T * 0.8, T * 1.7)));
        }
      }
    }
    [sticks, tack, steel, joints, bases, lines].forEach((m) => { m.instanceMatrix.needsUpdate = true; });
  }
  stage.tick(place);
  return { root, place, fliers: fliers.map((a) => ({ ob: a.ob, name: a.ob.name || 'unnamed', kind: a.kind, airborne: a.up })) };
}
