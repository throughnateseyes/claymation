// clay-body.js: the armature inside a clay person or animal. Arms that bend to reach a point, feet that stay where they are
// put down, a gaze that lands on something. clay-props.js builds person(), cat() and dog() on it; a scene never needs to import it.
// Everything here is a pure function of what it is given, so a film can be seeked.
import { THREE, track, lerp } from './claykit.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), V = () => new THREE.Vector3();
const n = V(), e = V(), u = V(), f = V(), X = V(), Y = V(), Z = V(), D = V(), F = V(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), BOX = new THREE.Box3();

/* ---------- where something is ---------- */
// The middle of an object in its own space, half its width there, and how tall it is. Measured once: a crowd of kids looking at one mug costs nothing.
const middles = new WeakMap();
export function middle(ob) {
  let m = middles.get(ob);
  if (!m) {
    ob.updateWorldMatrix(true, true); BOX.setFromObject(ob);
    if (BOX.isEmpty()) m = { at: V(), half: 0, tall: 0 };
    else { const s = BOX.getSize(V()), k = ob.getWorldScale(V()).x || 1; m = { at: ob.worldToLocal(BOX.getCenter(V())), half: Math.min(s.x, s.z) / 2 / k, tall: s.y / k }; }
    middles.set(ob, m);
  }
  return m;
}
// A target is [x, y, z] in the world, a Vector3, or a thing: a character means its face, anything else its middle.
export function spot(target, out = V()) {
  if (Array.isArray(target)) return out.set(...target);
  if (target.isVector3) return out.copy(target);
  if (!target.isObject3D) throw new Error('clay-body: a target is [x, y, z], or an object in the scene');
  const ob = target.head?.isObject3D ? target.head : target;
  ob.updateWorldMatrix(true, false);
  return ob === target ? ob.localToWorld(out.copy(middle(ob).at)) : ob.getWorldPosition(out);
}

/* ---------- arms ---------- */
// An arm hangs down its own -y from the shoulder; the elbow is a hinge that brings the forearm forward (rotation.x below 0).
// bend(arm, p, k): bring the palm to p (in the space the shoulder sits in), k 0 to 1 of the way from where the arm is now.
// Clay gives: the shoulder rolls out a little and the arm stretches by up to a fifth. Returns how far short the palm still falls.
const GIVE = 0.05, STRETCH = 1.2, TIGHT = 2.5;
export function bend(arm, p, k = 1) {
  const { sh, el, at, side } = arm;
  n.copy(p).sub(at); let d = n.length() || 1e-6; n.divideScalar(d);
  const full = arm.l1 + arm.l2, roll = clamp(d - full, 0, GIVE); d -= roll;
  const s = clamp(d / full, 1, STRETCH), short = Math.max(0, d - full * STRETCH), l1 = arm.l1 * s, l2 = arm.l2 * s;
  d = clamp(d, Math.sqrt(l1 * l1 + l2 * l2 + 2 * l1 * l2 * Math.cos(TIGHT)), (l1 + l2) * 0.9995);
  const c = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  e.set(side * 0.7, -1, -0.45); e.addScaledVector(n, -e.dot(n)); if (e.lengthSq() < 1e-6) e.set(side, 0, 0); e.normalize();   // the elbow points down, out and back
  u.copy(n).multiplyScalar(c).addScaledVector(e, Math.sqrt(1 - c * c));
  f.copy(n).multiplyScalar(d).addScaledVector(u, -l1).normalize();
  const cb = clamp(u.dot(f), -1, 1);
  Y.copy(u).negate(); Z.copy(f).addScaledVector(u, -cb); if (Z.lengthSq() < 1e-6) Z.copy(e).negate().addScaledVector(u, e.dot(u)); Z.normalize(); X.crossVectors(Y, Z);
  Q.setFromRotationMatrix(M.makeBasis(X, Y, Z));
  const w = clamp(k, 0, 1);
  sh.quaternion.slerp(Q, k); sh.position.copy(at).addScaledVector(n, roll * w); sh.scale.y = lerp(1, s, w);
  el.rotation.x = lerp(el.rotation.x, -Math.acos(cb), k);
  return short;
}
export function restArm(arm, z = 0.2, elbow = 0.22) {
  arm.sh.position.copy(arm.at); arm.sh.scale.y = 1; arm.sh.rotation.set(0, 0, arm.side * z); arm.el.rotation.set(-elbow, 0, 0);
}

/* ---------- legs ---------- */
// plant(body, legs, feet): put each ankle at feet[i] = { x, y, z, pitch, yaw } in the space the body sits in, whatever the body does:
// knees bend when it dips, and nobody sinks through the floor.
export function plant(body, legs, feet) {
  body.updateMatrix(); M.copy(body.matrix).invert();
  legs.forEach((l, i) => {
    const t = feet[i]; F.set(t.x, t.y, t.z).applyMatrix4(M).sub(l.hip.position);
    const lie = Math.hypot(F.y, F.z) || 1e-6, d = clamp(lie, 0.06, (l.l1 + l.l2) * 0.9995), k = clamp(lie / (l.l1 + l.l2), 1, 1.25);   // a leg pulled long is clay too
    const a = Math.acos(clamp((l.l1 ** 2 + d * d - l.l2 ** 2) / (2 * l.l1 * d), -1, 1)), b = Math.PI - Math.acos(clamp((l.l1 ** 2 + l.l2 ** 2 - d * d) / (2 * l.l1 * l.l2), -1, 1));
    const th = Math.atan2(-F.z, -F.y) - a;
    l.hip.rotation.set(th, 0, Math.atan2(F.x, Math.max(0.05, -F.y))); l.hip.scale.y = k; l.knee.rotation.set(b, 0, 0);
    l.ankle.rotation.set((t.pitch ?? 0) - th - b - body.rotation.x, t.yaw ?? 0, 0);
  });
}
export const restLegs = (legs) => legs.forEach((l) => { l.hip.rotation.set(0, 0, 0); l.hip.scale.y = 1; l.knee.rotation.set(0, 0, 0); l.ankle.rotation.set(0, 0, 0); });

/* ---------- walking ---------- */
// route(points, closed): a path measured in units walked. at(s): the place and heading after s units.
export function route(points, closed = false) {
  const pts = points.map((p) => (p.length === 2 ? [p[0], 0, p[1]] : p)), dense = [];
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], m = closed || i < pts.length - 1 ? Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[2] - p[2]) / 1.2)) : 1; for (let k = 0; k < m; k++) dense.push(p.map((v, j) => lerp(v, q[j], k / m))); });
  const tr = track(dense, closed), len = tr.curve.getLength();
  return { len, closed, at: (s) => { const o = { position: V(), rotation: { y: 0 } }; tr.at(s / len, o); return { p: o.position, yaw: o.rotation.y }; } };
}
// A stride is two steps. It grows with speed, as real ones do, and a whole number of them fits the path, so a lap loops and a walk ends feet together.
// speed and lengths are in body units (a person of size 1 is 1.1 tall). down: the share of a stride each foot is on the ground; under a half is a run.
export function strideOf(len, speed, closed, { base = 0.36, grow = 0.33, min = 0.4, max = 1.15, reach = 0.34 } = {}) {
  const want = clamp(base + grow * speed, min, max), S = closed ? len / Math.max(1, Math.round(len / want)) : len * 2 / Math.max(1, Math.round(len * 2 / want));
  return { S, down: Math.min(0.62, reach / S) };
}
// foot(s, off, G, len, closed): one foot after s units. from, to: where along the path it left and where it lands; w: how far through the air, 0 while it is down.
export function foot(s, off, { S, down }, len, closed) {
  const q = s / S - off, k = Math.floor(q + down / 2), put = (i) => { const v = (i + off) * S; return closed ? v : clamp(v, 0, len); };
  let a = (k + off + down / 2) * S, b = (k + 1 + off - down / 2) * S; if (!closed) { a = clamp(a, 0, len); b = clamp(b, 0, len); }
  return { from: put(k), to: put(k + 1), w: s <= a || b - a < 1e-6 ? (s >= b && b > a ? 1 : 0) : clamp((s - a) / (b - a), 0, 1) };
}
const TOE = 0.1;                                                            // how far the ball of the foot is in front of the ankle
// stride(R, s, G, legs, size, ankle): the feet of someone s units along route R, in root's space, and how far the hips drop and the body hops.
// back: they face the way they came from, so each foot lands toe first. yaw: the body turned another way than the path goes.
export function stride(R, s, G, legs, size, ankle, back = false, yaw = null) {
  const here = R.at(s); if (yaw != null) here.yaw = yaw;
  const c = Math.cos(here.yaw), sn = Math.sin(here.yaw), L = R.len;
  const local = (at, x) => {                                               // a place on the path, x to the side, seen from the walker
    const h = R.at(at); D.set(h.p.x + Math.cos(h.yaw) * x * size, h.p.y, h.p.z - Math.sin(h.yaw) * x * size).sub(here.p).divideScalar(size);
    return { x: D.x * c - D.z * sn, y: D.y, z: D.x * sn + D.z * c, yaw: Math.atan2(Math.sin(h.yaw - here.yaw), Math.cos(h.yaw - here.yaw)) };
  };
  let drop = 0, air = true;
  const feet = legs.map((l, i) => {
    const o = foot(s, i ? 0.5 : 0, { S: G.S * size, down: G.down }, L, R.closed), x = l.hip.position.x * (back ? -1 : 1), a = local(o.from, x);
    if (o.w <= 0) {                                                        // down: flat, then up on its toe as the body passes over
      const heel = back ? 0 : clamp((-a.z - 0.05) / 0.12, 0, 1) * 0.6; air = false;
      const t = { x: a.x, y: a.y + ankle * Math.cos(heel) + TOE * Math.sin(heel), z: a.z + TOE * (1 - Math.cos(heel)) + ankle * Math.sin(heel), pitch: heel, yaw: a.yaw };   // it turns about the toe, so the toe does not move
      const reach = (l.l1 + l.l2) * 1.05; drop = Math.max(drop, l.hip.position.y - t.y - Math.sqrt(Math.max(0.012, reach * reach - t.z * t.z)));
      return t;
    }
    const b = local(o.to, x), w = o.w * o.w * (3 - 2 * o.w), up = Math.sin(o.w * Math.PI), start = back ? 0 : clamp((-a.z - 0.05) / 0.12, 0, 1) * 0.6;
    return { x: lerp(a.x, b.x, w), y: lerp(a.y, b.y, w) + ankle + up * (0.035 + 0.06 * G.S) * (Math.abs(o.to - o.from) > 1e-4 ? 1 : 0) + Math.sin(start) * TOE * (1 - w), z: lerp(a.z + TOE * (1 - Math.cos(start)) + ankle * Math.sin(start), b.z, w), pitch: start * (1 - w) - up * 0.12, yaw: lerp(a.yaw, b.yaw, w) };
  });
  if (back) feet.forEach((o) => { o.x = -o.x; o.z = -o.z; });                  // seen by someone facing the other way
  const half = (((s / (G.S * size)) * 2) % 1 + 1) % 1, fly = G.down < 0.5 && air ? Math.sin(clamp((half - G.down) / (1 - 2 * G.down), 0, 1) * Math.PI) : 0;
  if (air) { const r = (legs[0].l1 + legs[0].l2) * 1.05, z = G.down * G.S / 2; drop = legs[0].hip.position.y - ankle - Math.sqrt(Math.max(0.012, r * r - z * z)); }
  return { here, feet, y: -Math.max(0, drop) + fly * (0.5 - G.down) * 0.4 };
}

/* ---------- looking ---------- */
// gaze(head, face, target, k): the eyes go first and the head follows, as far as a neck turns. k 0 to 1.
export function gaze(head, face, target, k = 1, { yaw = 1.15, pitch = 0.6 } = {}) {
  head.parent.updateWorldMatrix(true, false);
  D.copy(spot(target, D)); head.parent.worldToLocal(D).sub(head.position);
  const y = clamp(Math.atan2(D.x, D.z), -yaw, yaw), p = clamp(-Math.atan2(D.y, Math.hypot(D.x, D.z)), -pitch, pitch), eyes = clamp(k * 2.5, 0, 1);
  head.rotation.y = lerp(head.rotation.y, y * 0.82, k); head.rotation.x = lerp(head.rotation.x, p * 0.75, k);
  face.look((y - head.rotation.y) * eyes, (p - head.rotation.x) * eyes);
}
// glance(t, ph): what someone does while nothing happens: looks one way, holds, then looks another in three frames. Radians.
export function glance(t, ph = 0, every = 2.6, size = 0.28) {
  const q = t / every + ph * 3.7, i = Math.floor(q), at = (j) => { const h = Math.sin(j * 12.9898 + ph * 78.233) * 43758.5453; return (h - Math.floor(h) - 0.5) * 2 * size; };
  const w = clamp((q - i) * every / 0.25, 0, 1); return lerp(at(i - 1), at(i), w * w * (3 - 2 * w));
}
