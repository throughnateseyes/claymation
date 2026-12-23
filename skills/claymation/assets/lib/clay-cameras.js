// clay-cameras.js: shots without guessing coordinates. Every call returns a plain shot spec for stage.shot(name, spec).
//   frame(stage, subject, opts)   fit any object, list of objects or box in a 16:9 AND a 9:16 frame, focus on it
//   establishing / threeQuarter / eyeLevel / lowHero / topDown / overShoulder / macro / tiltShift: named angles
//   pushIn / pullBack / orbit / crane / dolly / follow / rack / wobble: moves, pure functions of the shot's progress
//   coverage(stage, { hero, set }): five or six shots and a film that cuts them, in one line
// A subject is an Object3D, an array of them, a THREE.Box3, { min: [x,y,z], max: [x,y,z] }, { at: [x,y,z], size } or [x,y,z].
import { THREE, smooth, lerp, easeInOut, clamp01 } from './claykit.js';

const V = (a) => new THREE.Vector3(...a), D2R = Math.PI / 180, UP = new THREE.Vector3(0, 1, 0);
const SIDES = { front: 0, 'front-right': 40, right: 90, 'back-right': 140, back: 180, 'back-left': -140, left: -90, 'front-left': -40 };
const HEIGHTS = { ground: -14, low: -6, eye: 4, chest: 10, high: 28, bird: 52, top: 86 };   // degrees above the subject's centre

/* ---------- subjects ---------- */
// The set: every mesh but the sky and the tabletop (anything wider than the stage), kept inside the stage radius.
export function setBox(stage) {
  pose(stage);
  const b = new THREE.Box3(), o = stage.options, c = V(o.centre ?? [0, 0, 0]), R = o.radius;
  stage.scene.updateMatrixWorld(true);
  const one = new THREE.Box3();
  stage.scene.traverse((ob) => {
    if (!(ob.isMesh || ob.isInstancedMesh) || ob.userData.backdrop || !ob.visible) return;
    one.setFromObject(ob); if (ob.isInstancedMesh || Math.max(one.max.x - one.min.x, one.max.z - one.min.z) < R * 1.6) b.union(one);   // crowds always count
  });
  if (b.isEmpty()) return new THREE.Box3(c.clone().subScalar(R), c.clone().addScalar(R));
  return b.intersect(new THREE.Box3(new THREE.Vector3(c.x - R, -R, c.z - R), new THREE.Vector3(c.x + R, c.y + R, c.z + R)));
}
// Everything on the set, ground included and unclipped: where a camera may look without seeing off the edge.
export function landBox(stage) {
  pose(stage);
  const b = new THREE.Box3(), one = new THREE.Box3();
  stage.scene.updateMatrixWorld(true);
  stage.scene.traverse((ob) => { if ((ob.isMesh || ob.isInstancedMesh) && !ob.userData.backdrop && !ob.userData.table && ob.visible && !ob.isInstancedMesh) b.union(one.setFromObject(ob)); });
  return b;
}
// Moving things are only in place once their ticks have run, so pose the world once before the first measurement.
const pose = (stage) => { if (!stage.__posed) { stage.__posed = true; stage.seek(stage.t); } };
export function boxOf(stage, s) {
  pose(stage);
  if (s == null) return setBox(stage);
  if (s.isBox3) return s.clone();
  if (s.isObject3D) { s.updateWorldMatrix(true, true); return new THREE.Box3().setFromObject(s); }
  if (Array.isArray(s) && typeof s[0] === 'number') return boxOf(stage, { at: s });
  if (Array.isArray(s)) return s.reduce((b, x) => b.union(boxOf(stage, x)), new THREE.Box3());
  if (s.min) return new THREE.Box3(V(s.min), V(s.max));
  const h = (s.size ?? stage.options.thumb * 3) / 2;
  return new THREE.Box3(V(s.at).subScalar(h), V(s.at).addScalar(h));
}
// A point that may move: objects are read live (box centre), arrays are fixed.
const pointOf = (stage, p) => (p?.isObject3D ? boxOf(stage, p).getCenter(new THREE.Vector3()) : p?.isVector3 ? p.clone() : Array.isArray(p) && typeof p[0] === 'number' ? V(p) : boxOf(stage, p).getCenter(new THREE.Vector3()));

/* ---------- auto-framing ---------- */
// Half-angle tangents of the frame, matching focusLens: the lens is the short side; a tall frame widens to 0.62 at most.
const tans = (lens, aspect) => { const t = Math.tan(lens * D2R / 2); return aspect >= 1 ? [t * aspect, t] : [t / Math.max(aspect, 0.62) * aspect, t / Math.max(aspect, 0.62)]; };
const at = (stage, t, make) => { pose(stage); const was = stage.t; stage.pose(t); stage.scene.updateMatrixWorld(true); try { return make(); } finally { stage.pose(was); } };
const isIn = (ob, root) => { for (; ob; ob = ob.parent) if (ob === root) return true; return false; };
const vis = (ob) => { for (; ob; ob = ob.parent) if (!ob.visible) return false; return true; };

// Distance along dir so every corner of the box fits inside fill of the frame (exact for a pinhole aimed at the centre).
function fitDistance(box, c, dir, th, tv, fill, fillV = fill) {
  const f = dir.clone().negate(), right = new THREE.Vector3().crossVectors(f, UP).normalize(), up = new THREE.Vector3().crossVectors(right, f);
  let d = 0;
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(c);
    const z = p.dot(dir);
    d = Math.max(d, z + Math.abs(p.dot(right)) / (th * fill), z + Math.abs(p.dot(up)) / (tv * fillV));
  }
  return { d, up };
}
// Is the line from the subject to the camera blocked by something that is not the subject?
const ray = new THREE.Raycaster();
function blocked(stage, box, from, to, own) {
  const dir = to.clone().sub(from), far = dir.length(), grown = box.clone().expandByScalar(far * 0.01);
  ray.set(from, dir.normalize()); ray.far = far;
  return ray.intersectObject(stage.scene, true).some((h) => !h.object.userData.backdrop && vis(h.object) && !(own ? own.some((o) => isIn(h.object, o)) : grown.containsPoint(h.point)));
}

// frame(stage, subject, { fill: 0.6, from: 'front-left', height: 'eye', lens, turn, aim: [0, 0], focus, clear: true, ...extra })
//   fill    share of the frame the subject fills on its tighter side (1 touches the edges)
//   from    a name in SIDES or degrees round the subject (0 = from +z, 90 = from +x); turn adds degrees
//   height  a name in HEIGHTS or degrees above the subject's centre. The camera never goes under the subject's base.
//   aim     shift the subject on screen, [right, up] in half-frames. Tall frames lift it 0.06 to clear the caption strip.
//   clear   look for a nearby angle when something stands between the camera and the subject
//   tall    the 9:16 version's own { fill, from, height, turn, aim, ground }. By default a tall frame lets a wide subject
//           fill more of the width (it would be tiny otherwise) and tips down until the bottom of the frame lands on
//           the set, not past its edge; ground: false keeps the angle.
//   when    a second of the film: frame people where they stand then, not where they start
//   extra   anything else (move, seconds, lens, blur, roll, to) is copied onto the spec
export function frame(stage, subject, { when, ...o } = {}) {
  if (when != null) return at(stage, when, () => frame(stage, subject, o));
  const { fill = 0.6, from = 'front-left', height = 'eye', turn = 0, aim = [0, 0], focus, clear = true, floor, tall = {}, ...extra } = o;
  const box = boxOf(stage, subject), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  const far = (stage.options.haze?.[0] ?? stage.options.radius * 3) * 1.15;   // past the haze everything is washed out: crop instead
  const lens = extra.lens ?? stage.options.lens, base = floor ?? box.min.y + size.y * 0.04;
  const az0 = (SIDES[from] ?? from) + turn, el0 = HEIGHTS[height] ?? height;
  const tFrom = tall.from ?? from, tH = tall.height ?? height, azT = (SIDES[tFrom] ?? tFrom) + (tall.turn ?? turn), elT = HEIGHTS[tH] ?? tH, aimT = tall.aim ?? aim;
  const L0 = landBox(stage), onSet = !L0.isEmpty() && box.min.x >= L0.min.x && box.max.x <= L0.max.x && box.min.z >= L0.min.z && box.max.z <= L0.max.z && size.x * size.z < 0.4 * (L0.max.x - L0.min.x) * (L0.max.z - L0.min.z);   // a subject standing on the set, not the set itself
  const fillTW = tall.fill ?? (onSet ? Math.min(0.96, fill * 1.4) : fill), fillTV = tall.fill ?? fill, land = tall.ground === false || !onSet ? null : L0;
  const tries = clear ? [[0, 0], [0, 10], [20, 0], [-20, 0], [0, 22], [35, 8], [-35, 8], [0, 40]] : [[0, 0]];
  const own = subject?.isObject3D ? [subject] : Array.isArray(subject) && subject[0]?.isObject3D ? subject : null;   // an object is ignored by its own rays, a box by what is inside it
  let best;
  for (const [da, de] of tries) {
    const dirOf = (azD, elD) => { const az = azD * D2R, el = Math.min(88, elD) * D2R; return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)); };
    const make = (dir, aspect, lift, fw, fv, am) => {
      const [th, tv] = tans(lens, aspect), fit = fitDistance(box, c, dir, th, tv, fw, fv), d = Math.min(fit.d, far), up = fit.up;
      const right = new THREE.Vector3().crossVectors(dir.clone().negate(), UP).normalize();
      const tgt = c.clone().addScaledVector(right, -am[0] * th * d).addScaledVector(up, -(am[1] + lift) * tv * d);
      const pos = c.clone().addScaledVector(dir, d); pos.y = Math.max(pos.y, base);
      const low = tgt.clone().sub(pos).normalize().addScaledVector(up, -tv), k = low.y < -1e-3 ? (base - pos.y) / low.y : Infinity;   // where the bottom edge of the frame meets the ground
      return { pos, tgt, lands: [pos.x + low.x * k, pos.z + low.z * k] };
    };
    const dir = dirOf(az0 + da, el0 + de), w = make(dir, 16 / 9, 0, fill, fill, aim);
    let t = make(dirOf(azT + da, elT + de), 9 / 16, 0.06, fillTW, fillTV, aimT);
    const off = (m) => land && !(m.lands[0] > land.min.x && m.lands[0] < land.max.x && m.lands[1] > land.min.z && m.lands[1] < land.max.z);
    for (let up = 6; up <= 24 && off(t); up += 6) t = make(dirOf(azT + da, elT + de + up), 9 / 16, 0.06, fillTW, fillTV, aimT);   // a tall frame sees further down: tip until it lands on the set
    const depth = Math.abs(size.x * dir.x) + Math.abs(size.y * dir.y) + Math.abs(size.z * dir.z);
    const fp = focus ? pointOf(stage, focus) : c.clone().addScaledVector(dir, Math.min(depth * 0.2, w.pos.distanceTo(c) * 0.1));   // the near face, where the eye lands
    if (!clear) { best = { w, t, fp }; break; }
    const side = new THREE.Vector3().crossVectors(dir, UP).normalize().multiplyScalar(Math.max(size.x, size.z) * 0.35);
    const hits = [c, new THREE.Vector3(c.x, box.max.y, c.z), c.clone().add(side), c.clone().sub(side)].filter((p) => blocked(stage, box, p, w.pos, own)).length;
    if (!best || hits < best.hits) best = { w, t, fp, hits };                       // all blocked: the least blocked, the asked-for angle on a tie
    if (!hits) break;
  }
  const r = (v) => v.toArray().map((x) => Math.round(x * 1000) / 1000);
  const spec = { pos: r(best.w.pos), tgt: r(best.w.tgt), focus: r(best.fp), tall: { pos: r(best.t.pos), tgt: r(best.t.tgt), back: 1 }, ...extra };
  return framed(stage, spec, subject);
}
// Remember what each framed shot is of, so capture.mjs can tell when something walks in front of it. Matched by camera position.
function framed(stage, spec, subject) { (stage.framed ??= []).push({ pos: spec.pos, tall: spec.tall?.pos, subject }); return spec; }

/* ---------- a vocabulary of angles: each is frame() with taste baked in; any option still overrides ---------- */
export const establishing = (stage, set, o) => frame(stage, set, { fill: 1, from: 'front', height: 'high', clear: false, ...o });
export const threeQuarter = (stage, s, o) => frame(stage, s, { fill: 0.55, from: 'front-left', height: 14, ...o });
export const eyeLevel = (stage, s, o) => frame(stage, s, { fill: 0.7, from: 'front', height: 'eye', ...o });
export const lowHero = (stage, s, o) => frame(stage, s, { fill: 0.72, from: 'front-right', height: 'ground', lens: Math.max(22, stage.options.lens - 3), aim: [0, -0.1], ...o });
export const topDown = (stage, s, o) => frame(stage, s, { fill: 0.85, from: 'front', height: 'top', clear: false, ...o });
export const macro = (stage, s, o) => frame(stage, s, { fill: 0.95, from: 'front-left', height: 8, lens: Math.min(32, stage.options.lens + 4), blur: 1.6, ...o });
export const tiltShift = (stage, s, o) => frame(stage, s, { fill: 1.1, from: 'front', height: 46, lens: Math.min(32, stage.options.lens + 4), blur: 2.6, clear: false, ...o });
// Over a character's shoulder toward what it looks at. The shoulder stays soft in the foreground; focus is on the target.
export function overShoulder(stage, who, target, { side = 1, back = 1, fill = 0.55, lens, when, ...extra } = {}) {
  if (when != null) return at(stage, when, () => overShoulder(stage, who, target, { side, back, fill, ...(lens ? { lens } : {}), ...extra }));
  const a = boxOf(stage, who), ac = a.getCenter(new THREE.Vector3()), as = a.getSize(new THREE.Vector3());
  const tb = boxOf(stage, target), tc = tb.getCenter(new THREE.Vector3()), L = lens ?? stage.options.lens;
  const fwd = tc.clone().sub(ac).setY(0).normalize(), right = new THREE.Vector3().crossVectors(fwd, UP).normalize(), h = as.y;
  const w = Math.abs(as.x * right.x) + Math.abs(as.z * right.z), deep = Math.abs(as.x * fwd.x) + Math.abs(as.z * fwd.z);   // shoulder width, and depth along the look
  const S = ac.clone().setY(a.max.y - h * 0.15).addScaledVector(right, side * w * 0.55);   // just past the shoulder, so the line of sight grazes it
  const dir = S.clone().sub(tc).normalize(), r = (v) => v.toArray().map((x) => Math.round(x * 1000) / 1000);
  const make = (aspect) => {
    const [th, tv] = tans(L, aspect), near = S.distanceTo(tc) + (deep * 0.5 + Math.max(h, w * 0.5) / (tv * 1.8)) * back;   // the character fills about the frame's height
    const D = Math.max(near, Math.min(fitDistance(tb, tc, dir, th, tv, fill).d, near + (w + h) * back));   // the target fits, but the shoulder stays big
    return { pos: r(tc.clone().addScaledVector(dir, D).addScaledVector(UP, h * 0.08)), tgt: r(tc.clone().lerp(S, 0.12)) };
  };
  return framed(stage, { ...make(16 / 9), focus: r(tc), tall: { ...make(9 / 16), back: 1, focus: r(tc) }, ...(lens ? { lens } : {}), ...extra }, target);
}

/* ---------- moves: shot.move = one move or a list. Each gets (k 0..1 through the shot, t, rig {pos, tgt, focus}, stage) ---------- */
// ease: 'soft' (default, the kit's half ease), 'linear', 'in', 'out', 'snap' (hold, move in the middle, hold) or a function
const EASE = { soft: (k) => lerp(k, easeInOut(k), 0.5), linear: (k) => k, in: (k) => k * k, out: (k) => 1 - (1 - k) * (1 - k), snap: (k) => smooth(0.3, 0.7, k) };
const mv = (fn, ease = 'soft') => { const E = typeof ease === 'function' ? ease : EASE[ease]; return (k, t, rig, stage) => fn(E(clamp01(k)), rig, t, stage); };
const dist = (rig) => rig.pos.distanceTo(rig.tgt);
const rightOf = (rig) => new THREE.Vector3().crossVectors(rig.tgt.clone().sub(rig.pos), UP).normalize();

// push in: the camera creeps a share of the way to the subject (keep it under 0.15)
export const pushIn = (amount = 0.1, { ease } = {}) => mv((e, r) => r.pos.lerp(r.tgt, amount * e), ease);
// pull back to reveal: starts close (amount of the way in) and ends on the framed shot
export const pullBack = (amount = 0.3, { ease } = {}) => mv((e, r) => r.pos.lerp(r.tgt, amount * (1 - e)), ease);
// orbit: swing deg round the subject, centred on the framed angle; rise adds degrees of height over the move (an arc)
export const orbit = (deg = 16, { rise = 0, ease } = {}) => mv((e, r) => {
  const off = r.pos.clone().sub(r.tgt), len = off.length(), el = Math.asin(off.y / len) + rise * D2R * (e - 0.5);
  const az = Math.atan2(off.x, off.z) + deg * D2R * (e - 0.5), h = Math.cos(el) * len;
  r.pos.set(r.tgt.x + Math.sin(az) * h, r.tgt.y + Math.sin(el) * len, r.tgt.z + Math.cos(az) * h);
}, ease);
// crane: rise by a share of the distance, tilting down a little so the subject stays in
export const crane = (up = 0.2, { ease } = {}) => mv((e, r) => { const d = dist(r) * up * e; r.pos.y += d; r.tgt.y += d * 0.3; }, ease);
// dolly: slide sideways (positive is camera-right) by a share of the distance, centred on the framed shot. Near things slip past.
export const dolly = (side = 0.12, { ease } = {}) => mv((e, r) => { const s = rightOf(r).multiplyScalar(dist(r) * side * (e - 0.5)); r.pos.add(s); r.tgt.add(s); }, ease);
// follow a moving object: the camera keeps its offset and travels with it; pan: true keeps the camera put and only turns.
// amount below 1 lets the subject drift in the frame, like a slightly late operator.
export const follow = (ob, { amount = 1, pan = false } = {}) => (k, t, r, stage) => {
  const p = pointOf(stage, ob), d = p.clone().sub(r.tgt).multiplyScalar(amount);
  r.tgt.add(d); if (!pan) r.pos.add(d); r.focus.copy(p);
};
// rack focus: the sharp plane slides from a to b between at[0] and at[1] of the shot while the camera holds. blur: a shallower lens, so it shows
export const rack = (a, b, { at = [0.35, 0.65], blur = 1.8 } = {}) => (k, t, r, stage) => { r.blur = blur; r.focus.copy(pointOf(stage, a).lerp(pointOf(stage, b), smooth(at[0], at[1], k))); };
// wobble: someone keeps nudging the tripod. Steps every ~every seconds, a fraction of a percent of the distance.
const h1 = (n, s) => { const x = Math.sin(n * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x) - 0.5; };
export const wobble = (size = 1, { every = 0.8 } = {}) => (k, t, r) => {
  const n = Math.floor(t / every + h1(Math.floor(t / every), 9) * 0.6), d = dist(r) * 0.006 * size;
  r.pos.add(new THREE.Vector3(h1(n, 1), h1(n, 2) * 0.6, h1(n, 3)).multiplyScalar(d)); r.tgt.add(new THREE.Vector3(h1(n, 4), h1(n, 5), h1(n, 6)).multiplyScalar(d * 0.4));
};

/* ---------- coverage: a watchable film for one line ---------- */
// coverage(stage, { hero, set, other, detail, prefix: '', film: true, seconds }) registers wide, medium, close, detail, top, orbit
// (plus 'over' when other is given: over its shoulder toward the hero) and films them in that order, about 20 seconds,
// or `seconds` long in all. A shot you already named (stage.shot('close', ...) before this call) is kept as yours.
export function coverage(stage, { hero, set, other, detail, prefix = '', film = true, seconds } = {}) {
  const hb = boxOf(stage, hero), hs = hb.getSize(new THREE.Vector3()), hc = hb.getCenter(new THREE.Vector3());
  const part = detail ?? new THREE.Box3(new THREE.Vector3(hc.x - hs.x * 0.3, hb.min.y + hs.y * 0.55, hc.z), new THREE.Vector3(hc.x + hs.x * 0.3, hb.max.y, hb.max.z));   // upper front: usually the face
  const around = hb.clone().expandByVector(new THREE.Vector3(hs.y * 2.5, 0, hs.y * 2.5)).intersect(setBox(stage));   // the hero and its neighbourhood
  const list = [
    ['wide', () => establishing(stage, set, { move: pushIn(0.06) }), 4.5],
    ['medium', () => threeQuarter(stage, hero), 3],
    other && other !== hero && ['over', () => overShoulder(stage, other, hero), 3],
    ['close', () => eyeLevel(stage, hero, { fill: 0.8, from: 'front-right', turn: -15, move: wobble(0.6) }), 3],
    ['detail', () => macro(stage, part), 2],
    ['top', () => topDown(stage, around), 3],
    ['orbit', () => frame(stage, hero, { fill: 0.5, from: 'front-left', height: 18, move: orbit(26) }), 4.5],
  ].filter(Boolean);
  for (const [n, make, sec] of list) if (!stage.shots[prefix + n]) stage.shot(prefix + n, { ...make(), seconds: sec });
  const cuts = list.map(([n, , sec]) => ({ shot: prefix + n, seconds: stage.shots[prefix + n].seconds ?? sec }));
  const k = seconds ? seconds / cuts.reduce((a, c) => a + c.seconds, 0) : 1, fps = stage.options.fps;
  if (film) stage.film(cuts.map((c) => ({ ...c, seconds: Math.max(1, Math.round(c.seconds * k * fps) / fps) })));   // whole clay frames, a second at least
  return list.map(([n]) => prefix + n);
}
