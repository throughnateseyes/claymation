// clay-grip.js: hands that hold things. A hand has a palm, a thumb and fingers that close, and a grip is found on the real surface of
// the thing, bumps and all, so nobody holds air. person() is built on it: a scene uses kid.reach, kid.take, pass() and carry().
// Everything here is a pure function of what it is given, so a film can be seeked.
import * as THREE from 'three';
import { bend, middle, spot } from './clay-body.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/* ---------- where the clay is ---------- */
// surface(thing, from, toward): the first point of the thing's own surface on the way from one place in the world toward another (and on
// through). { p, n }: the point, and the way the clay faces there. null when there is nothing in the way. What it finds is remembered in
// the thing's own space, so something that is only moved about is searched once.
const found = new WeakMap(), I = new THREE.Matrix4(), IM = new THREE.Matrix4(), sph = new THREE.Sphere(), ray = new THREE.Ray(), one = new THREE.Ray();
const a = V(), b = V(), c = V(), hit = V(), best = V(), bn = V(), bary = V(), nm = V(), O = V(), D = V();
const tidy = (x) => Math.round(x * 400) / 400;
export function surface(ob, from, toward) {
  ob.updateWorldMatrix(true, true); let memo = found.get(ob); if (!memo) found.set(ob, memo = new Map());
  ob.worldToLocal(O.copy(from)); ob.worldToLocal(D.copy(toward)); for (const v of [O, D]) v.set(tidy(v.x), tidy(v.y), tidy(v.z));
  const key = `${O.x},${O.y},${O.z},${D.x},${D.y},${D.z}`; let r = memo.get(key);
  if (r === undefined) { if (memo.size > 600) memo.clear(); memo.set(key, r = search(ob, O.clone(), D.clone())); }
  if (!r) return null;
  return { p: ob.localToWorld(r.p.clone()), n: r.n.clone().transformDirection(ob.matrixWorld) };
}
function search(ob, o, d) {
  d.sub(o); if (d.lengthSq() < 1e-9) return null; ray.set(o, d.normalize());
  I.copy(ob.matrixWorld).invert(); let near = Infinity;
  const mesh = (m, M4) => {
    const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, ix = g.index?.array; if (!P) return;
    if (!g.boundingSphere) g.computeBoundingSphere(); if (!ray.intersectsSphere(sph.copy(g.boundingSphere).applyMatrix4(M4))) return;
    one.copy(ray).applyMatrix4(IM.copy(M4).invert()); const count = ix ? ix.length : P.count, k = one.direction.length() || 1; one.direction.divideScalar(k);
    for (let i = 0; i < count; i += 3) {
      const i0 = ix ? ix[i] : i, i1 = ix ? ix[i + 1] : i + 1, i2 = ix ? ix[i + 2] : i + 2;
      a.fromBufferAttribute(P, i0); b.fromBufferAttribute(P, i1); c.fromBufferAttribute(P, i2);
      if (!one.intersectTriangle(a, b, c, true, hit)) continue;
      const far = hit.distanceTo(one.origin) / k; if (far >= near) continue; near = far;
      THREE.Triangle.getBarycoord(hit, a, b, c, bary); best.copy(hit).applyMatrix4(M4);
      if (N) { bn.set(0, 0, 0); [[i0, bary.x], [i1, bary.y], [i2, bary.z]].forEach(([q, w]) => bn.addScaledVector(nm.fromBufferAttribute(N, q), w)); } else THREE.Triangle.getNormal(a, b, c, bn);
      bn.transformDirection(M4);
    }
  };
  const M4 = new THREE.Matrix4(), T = new THREE.Matrix4();
  const walk = (q) => {
    if (!q.visible && q !== ob) return;
    if (q.isInstancedMesh) for (let i = 0; i < q.count; i++) { q.getMatrixAt(i, T); mesh(q, M4.multiplyMatrices(I, q.matrixWorld).multiply(T)); }
    else if (q.isMesh) mesh(q, M4.multiplyMatrices(I, q.matrixWorld));
    q.children.forEach(walk);
  };
  walk(ob);
  if (near === Infinity) return null;
  if (bn.dot(ray.direction) > 0) bn.negate(); return { p: best.clone(), n: bn.clone().normalize() };
}

// contact(who, i, thing, { from, high, by, both }): where hand i of someone would hold a thing. { p, n } in the world.
//   from: 'near' (the side by their shoulder), 'side' (round the outside of it, as you hold a cup), 'top', 'under', or the way to come in from as a direction [x, y, z]
//   high: how far up the thing, 0 its foot, 1 its top (0.5).   by: a place on it, [x, y, z] in its own space: a handle, the tail of a bow
//   both: one hand each side of it. When it is too wide for that, both palms go flat on the front.
export function contact(p, i, ob, { from = 'near', high = 0.5, by = null, both = false } = {}) {
  const j = p.joints[i]; p.body.updateWorldMatrix(true, false);
  const m = middle(ob), k = ob.getWorldScale(V()).x, at = by ? ob.localToWorld(V(...by)) : ob.localToWorld(m.at.clone()), sh = p.body.localToWorld(j.at.clone());
  if (!by) at.y += (high - 0.5) * m.tall * k;
  const X = p.body.localToWorld(V(1, 0, 0)).sub(p.body.localToWorld(V())).setY(0).normalize().multiplyScalar(j.side), F = p.body.localToWorld(V(0, 0, 1)).sub(p.body.localToWorld(V())).setY(0).normalize();
  const far = (m.half + m.tall) * k + 1, go = (dir, aim = at) => { const n = dir.clone().normalize(), s = surface(ob, aim.clone().addScaledVector(n, far), aim); return s ?? { p: aim.clone().addScaledVector(n, by ? 0 : m.half * k), n }; };
  if (Array.isArray(from)) return go(V(...from));
  if (from === 'side') return go(X.clone().multiplyScalar(0.85).addScaledVector(F, -0.5));
  if (from === 'top') return go(V(0, 1, 0)); if (from === 'under') return go(V(0, -1, 0));
  if (both) {
    const side = go(X.clone().addScaledVector(F, -0.55).addScaledVector(V(0, 1, 0), -0.15));
    if (Math.abs(side.p.clone().sub(p.body.localToWorld(V())).dot(X)) < 0.27 * p.size) return side;
    const aim = p.body.localToWorld(V(j.side * 0.17, 0, 0)); aim.y = at.y; return go(F.clone().negate(), aim.addScaledVector(F, at.clone().sub(aim).dot(F)));
  }
  return go(sh.clone().sub(at).setY(by ? 0.1 * p.size : 0));
}

/* ---------- a hand ---------- */
// In the wrist's space the fingers point down -y, the thumb is in front (+z) and the palm faces the body.
const G = 1.24;                                                            // how big a hand is: large enough to act with, as on any good puppet
export const WRIST = 0.128, PALM = 0.042 * G, DEEP = 0.03 * G;                       // elbow to wrist; wrist to the middle of the palm; the middle of the palm to its skin
const KNUCKLE = 0.072 * G;
export function hand(M, side, skin, O) {
  const wrist = new THREE.Group(), s = side, inn = -s; wrist.position.y = -WRIST;
  const roll = (z, len, r) => ({ roll: [[[0, 0.012, z], [inn * 0.004, -len * 0.5, z], [inn * 0.012, -len, z * 1.05]], r], color: skin, detail: 0.8 });
  const joint = (lumps) => { const g = new THREE.Group(); g.position.set(s * 0.004 * G, -KNUCKLE, 0); g.scale.setScalar(G); g.add(M(lumps, { ...O, wobble: 0.003 })); wrist.add(g); return g; };
  const flat = M([{ ball: [0.036, 0.05, 0.05], at: [0, -PALM, 0], color: skin }, { ball: [0.04, 0.034, 0.042], at: [0, -0.006, 0], color: skin },
    { roll: [[[inn * 0.008, -0.026, 0.034], [inn * 0.022, -0.05, 0.058], [inn * 0.034, -0.078, 0.06]], 0.0205], color: skin, detail: 0.8 }], { ...O, wobble: 0.004 }); flat.scale.setScalar(G); wrist.add(flat);
  const point = joint([roll(0.0325, 0.05, 0.0185)]), rest = joint([roll(0, 0.055, 0.0195), roll(-0.031, 0.046, 0.0185)]);
  return { wrist, fingers: [point, rest] };
}
const curlTo = (arm, x, k = 1, i = null) => arm.fingers?.forEach((f, q) => { if (i == null || i === q) f.rotation.z = f.rotation.z + (-arm.side * x - f.rotation.z) * k; });
export const HANDS = { open: [-0.12, -0.12], rest: [0.42, 0.55], cup: [0.85, 0.9], fist: [1.75, 1.8], point: [-0.05, 1.8] };
// shape(arm, name or how far closed, k): open, rest, cup, fist, point, or a number in radians
export function shape(arm, as, k = 1) {
  if (!arm.fingers) return; const to = typeof as === 'number' ? [as, as] : HANDS[as]; if (!to) throw new Error(`clay-grip: no hand called "${as}". Hands: ${Object.keys(HANDS).join(', ')}`);
  to.forEach((x, i) => curlTo(arm, x, clamp(k, 0, 1), i));
}
export function restHand(arm) { if (!arm.wrist) return; arm.wrist.rotation.set(0, 0, 0); shape(arm, 'rest'); }

// grasp(who, i, { p, n }, k, { thing, off, shape }): lay the palm of hand i on a surface at p that faces n, both in the world. The wrist bends to lie flat
// and the fingers close until they meet the clay (or as `shape` says). off: how far short of it the palm waits. Returns how far it still falls short.
const U = V(), F = V(), W = V(), f = V(), n = V(), p0 = V(), X = V(), Y = V(), Z = V(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), B = new THREE.Matrix4();
export function grasp(who, i, at, k = 1, { thing = null, off = 0, shape: as = null } = {}) {
  const j = who.joints[i], body = who.body; if (k <= 0) return 0; body.updateWorldMatrix(true, false);
  p0.copy(at.p); body.worldToLocal(p0); n.copy(at.n).transformDirection(I.copy(body.matrixWorld).invert()); p0.addScaledVector(n, off / who.size);
  if (!j.wrist) return bend(j, p0, k);
  const was = { q: j.sh.quaternion.clone(), p: j.sh.position.clone(), y: j.sh.scale.y, e: j.el.rotation.x }, fore = { ...j, l2: WRIST };
  const back = () => { j.sh.quaternion.copy(was.q); j.sh.position.copy(was.p); j.sh.scale.y = was.y; j.el.rotation.x = was.e; };
  f.copy(p0).sub(j.at).normalize(); let miss = 0;
  for (let q = 0; q < 3; q++) {                                             // the wrist's place depends on how the hand lies, and that on the forearm
    F.copy(f).addScaledVector(n, -f.dot(n)); const flat = F.length();
    U.set(0, 1, 0.15); U.addScaledVector(n, -U.dot(n)); if (U.lengthSq() < 0.05) U.set(0, 0, 1).addScaledVector(n, -n.z); F.addScaledVector(U.normalize(), Math.max(0, 0.55 - flat) * 1.4).normalize();   // pushing straight at a wall: fingers up
    W.copy(p0).addScaledVector(n, DEEP).addScaledVector(F, -PALM); back(); miss = bend(fore, W, 1);
    f.set(0, -1, 0).applyAxisAngle(X.set(1, 0, 0), j.el.rotation.x).applyQuaternion(j.sh.quaternion);
  }
  X.copy(n).multiplyScalar(j.side); Y.copy(F).negate(); Z.crossVectors(X, Y); Q.setFromRotationMatrix(B.makeBasis(X, Y, Z));
  back(); bend(fore, W, k); const w = clamp(k, 0, 1);
  Q2.copy(j.sh.quaternion).multiply(j.el.quaternion).invert().multiply(Q); j.wrist.quaternion.identity().slerp(Q2, w);
  if (as != null) shape(j, as, w);
  else if (thing) [0.03 * G, -0.012 * G].forEach((z, q) => {                        // how far the clay falls away under each finger is how far it closes
    const root0 = p0.clone().addScaledVector(F, KNUCKLE - PALM).addScaledVector(Z, z), tip = root0.clone().addScaledVector(F, 0.045 * G);
    const s = surface(thing, body.localToWorld(tip.clone().addScaledVector(n, 0.09)), body.localToWorld(tip.clone().addScaledVector(n, -0.2)));
    const deep = s ? tip.sub(body.worldToLocal(s.p)).dot(n) : 1; curlTo(j, deep > 0.12 ? 1.5 : clamp(Math.atan2(deep, 0.045 * G), -0.35, 1.5), w, q);
  });
  else shape(j, 0.1, w);
  if (thing && k > 0.98) (who.userData.grips ??= []).push({ thing, hand: i, off });
  return miss * who.size;
}
// the skin of the palm, in the world, and the way it faces
export function palmAt(who, i) {
  const j = who.joints[i]; who.updateWorldMatrix(true, true); const P = j.wrist.localToWorld(V(-j.side * DEEP, -PALM, 0));
  return { p: P, n: P.clone().sub(j.wrist.localToWorld(V(0, -PALM, 0))).normalize() };
}
// how far each hand that should be on something is from its clay right now: for capture.mjs, which looks at every moment of the film
export function gaps(who) {
  return (who.userData.grips ?? []).map(({ thing, hand: i, off }) => {
    const { p, n: way } = palmAt(who, i), s = 0.09 * who.size, h = surface(thing, p.clone().addScaledVector(way, -s), p.clone().addScaledVector(way, s * 3));
    return { hand: i, thing, gap: h ? h.p.clone().sub(p).dot(way) - off : s * 3 };
  });
}
