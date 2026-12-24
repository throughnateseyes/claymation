// clay-duet.js: two people doing one thing together. Hand something over, high five, hug, hold hands, carry a box, stroke a dog.
// One person's acting lives on person(); this is for what needs both. Call these in one tick, after BOTH have had their tick(t):
//
//   stage.add(kid); stage.add(gran);
//   stage.tick((t) => {
//     pass(t, mug, [{ who: kid, at: 1.2 }, { who: gran, at: 3.4 }, { at: 7, to: [0.4, 0.52, 0] }]);
//     hug(kid, gran, act(t).hug);
//   });
//
// Everything is a pure function of t (or of k, 0 to 1, a beats() channel), so a film can be seeked.
// Distances come from the people's sizes: place(a, b, 'hug') stands b where it works, arrive(a, b, 'hug', from) is a path for walkTo that ends there.
import { THREE, lerp, smooth, clamp01 } from './claykit.js';
import { snap } from './clay-acting.js';
import { spot, middle, route } from './clay-body.js';
import { contact, grasp, surface, palmAt, shape } from './clay-grip.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const who = (p, fn) => { if (!p?.joints || !p.reach) throw new Error(`clay-duet: ${fn} needs two people made with person()`); return p; };
const mean = (a, b) => (a.size + b.size) / 2;
const rootAt = (p) => { p.updateWorldMatrix(true, false); return p.getWorldPosition(V()); };
const shoulder = (p, i) => { p.body.updateWorldMatrix(true, false); return p.body.localToWorld(p.joints[i].at.clone()); };
const inBody = (p, x, y, z) => { p.body.updateWorldMatrix(true, false); return p.body.localToWorld(V(x, y, z)); };
const flat = (v) => v.setY(0).normalize();

/* ---------- standing in the right place ---------- */
// How far apart two people of size 1 stand, middle to middle, and how: face to face, side by side, or beside an animal and turned to it.
export const GAPS = { hug: [0.62, 'front'], give: [0.84, 'front'], five: [0.66, 'front'], talk: [1.05, 'front'], hands: [0.66, 'side'], pat: [0.68, 'side'], stroke: [0.5, 'flank'] };
const gapOf = (how) => { const g = GAPS[how]; if (!g) throw new Error(`clay-duet: no way to stand called "${how}". One of: ${Object.keys(GAPS).join(', ')}`); return g; };
function beside(a, b, how, side) {
  const [gap, way] = gapOf(how), p = rootAt(a), y = a.rotation.y, d = gap * mean(a, b), front = way === 'front', h = front ? y : y + side * Math.PI / 2;
  if (way === 'flank') { const f = 0.2 * a.size; return { at: [p.x + Math.sin(h) * d + Math.sin(y) * f, p.y, p.z + Math.cos(h) * d + Math.cos(y) * f], yaw: h + Math.PI }; }
  return { at: [p.x + Math.sin(h) * d, p.y, p.z + Math.cos(h) * d], yaw: front ? y + Math.PI : y };
}
// place(a, b, how, { side }): stand b where the two can do it. a stays. side: 1 is a's left, -1 their right (side by side only).
export function place(a, b, how = 'talk', { side = 1 } = {}) { const s = beside(a, b, how, side); b.position.set(...s.at); b.rotation.y = s.yaw; return s; }
// arrive(a, b, how, from): the path for b.walkTo(t, path, ...) from [x, z] to that place, coming in facing the right way. a must already stand where it will be.
export function arrive(a, b, how, from, { side = 1 } = {}) {
  const { at, yaw } = beside(a, b, how, side), start = from.length === 2 ? [from[0], at[1], from[1]] : from, far = Math.hypot(at[0] - start[0], at[2] - start[2]), back = Math.min(0.7 * b.size, far * 0.4);
  return [start, [at[0] - Math.sin(yaw) * back, at[1], at[2] - Math.cos(yaw) * back], [at[0] - Math.sin(yaw) * back * 0.4, at[1], at[2] - Math.cos(yaw) * back * 0.4], at];
}

/* ---------- one thing, several hands ---------- */
const LEAD = 0.35, BOTH = 0.25;                                              // seconds a hand takes to get there; seconds both hold on at a handover
const quick = { move: LEAD, back: 0, over: 0 };
const halfOf = (ob) => middle(ob).half * ob.getWorldScale(V()).x;
const note = (p, k, miss) => { if (k > 0.98 && miss > 0.02) p.userData.short = Math.max(p.userData.short ?? 0, miss); };

// pass(t, thing, steps): the whole journey of one thing through several hands.
//   { who, at, hand, hold }   who has it from second `at`. No `at` on the first: they are holding it when the film starts.
//                             hand: 0, 1, or 'both' (a big box, a baby). Left out: the one nearer. hold: [side, height, front] from the body, as in take().
//                             by: [x, y, z] on the thing, in its own space, where they hold it: a handle, the tail of a bow.
//   { at, to }                put down at `to` (in the space the thing lives in) by second `at`. The next step can pick it up again.
// The giver looks at the face they give it to, the taker at the thing: eyes: false leaves their heads to you.
export function pass(t, ob, steps, { eyes = true } = {}) {
  const par = ob.parent; if (!par) throw new Error('clay-duet: add the thing to the stage before passing it');
  const lies = ob.userData.lies ??= ob.position.clone(); par.updateWorldMatrix(true, false); ob.position.copy(lies); ob.updateWorldMatrix(true, false);
  const mid0 = middle(ob).at.clone().applyMatrix4(ob.matrixWorld), off = mid0.clone().sub(ob.getWorldPosition(V())), half = halfOf(ob);   // off: from where it stands to its middle
  const rest = (to) => par.localToWorld(to.isVector3 ? to.clone() : V(...to)).add(off);
  // where each holder would carry it now
  const S = steps.map((s, i) => {
    if (!s.who) return { ...s, spot: rest(s.to ?? lies) };
    const p = who(s.who, 'pass'), from = i || s.at != null ? steps[i - 1] ?? { to: lies } : null, next = steps[i + 1];
    let hand = s.hand; if (hand == null) { const far = (h) => [from, next].reduce((a, n) => a + (n ? shoulder(p, h).distanceTo(n.who ? rootAt(n.who) : rest(n.to ?? lies)) : 0), 0); hand = far(1) <= far(0) + 1e-3 ? 1 : 0; }   // the arm nearer where it comes from and where it goes
    const both = hand === 'both', h = s.hold ?? (both ? [0, 0.52, 0.3 + half / p.size * 0.6] : [0.18, 0.56, 0.28]), side = both ? 1 : p.joints[hand].side;
    return { ...s, p, hand, both, spot: inBody(p, h[0] * side, h[1], h[2]), h: h[1] * p.size };
  });
  const meet = (a, b) => { const A = rootAt(a.p), B = rootAt(b.p), k = a.p.size / (a.p.size + b.p.size), m = A.clone().lerp(B, k); m.y = (inBody(a.p, 0, 0, 0).y + a.h + inBody(b.p, 0, 0, 0).y + b.h) / 2; return m; };   // nearer the smaller one, whose arms are shorter
  const c = S[0].who ? (S[0].at == null ? S[0].spot.clone() : mid0.clone()) : mid0.clone(); let owner = null;
  const hands = [];                                                         // [holder, how much their hand is on it]
  for (let i = 0; i < S.length; i++) {
    const s = S[i], prev = S[i - 1], next = S[i + 1];
    if (!s.p) { const w = snap(t, s.at, quick); c.y += w * (1 - w) * 0.25; c.lerp(s.spot, w); if (t >= s.at) owner = null; continue; }
    const given = !!prev?.p, near = s.at == null ? 1 : snap(t, s.at, quick);
    if (given) { const w = snap(t, s.at - BOTH, { ...quick, move: 0.42 }), u = snap(t, s.at + BOTH + LEAD, quick), m = meet(prev, s); c.lerp(m, w).lerp(s.spot, u); }
    else if (s.at != null) { const w = snap(t, s.at + 0.17 + LEAD, quick); c.y += w * (1 - w) * 0.8 * s.p.size * 0.25; c.lerp(s.spot, w); }
    const away = !next ? 0 : next.p ? snap(t, next.at + BOTH + 0.3, { ...quick, move: 0.3 }) : snap(t, next.at + 0.17 + LEAD, quick);
    if (t >= (s.at ?? -Infinity)) owner = s;
    if (near > 0 && away < 1) hands.push([s, near * (1 - away)]);
    if (given && eyes) {                                                    // the giver offers it, then looks up; the taker sees it coming
      const a = prev.p, b = s.p, T = s.at, look = (p, target, k) => k > 0 && p.watch(target, k);
      look(a, c, snap(t, T - 0.9, quick) * (1 - snap(t, T - 0.35, quick))); look(a, b, snap(t, T - 0.35, quick) * (1 - smooth(T + 1.1, T + 1.5, t)));
      look(b, c, snap(t, T - 0.5, quick) * (1 - snap(t, T + 0.75, quick))); look(b, a, snap(t, T + 0.75, quick) * (1 - smooth(T + 1.6, T + 2, t)));
    }
  }
  const putAt = () => { ob.position.copy(par.worldToLocal(c.clone().sub(off))); ob.updateWorldMatrix(true, true); }; putAt();
  const lay = (s, k, i) => { const on = contact(s.p, i, ob, { from: 'side', by: s.by, both: s.both }); note(s.p, k, grasp(s.p, i, on, k, { thing: ob, shape: s.shape })); return on; };
  if (owner && hands.length === 1 && !owner.both && hands[0][1] > 0.999) {   // one hand has it: it sits in the palm, whatever the arm did
    const on = lay(owner, 1, owner.hand); c.add(palmAt(owner.p, owner.hand).p.sub(on.p));
  } else for (const [s, k] of hands) for (const i of s.both ? [0, 1] : [s.hand]) lay(s, k, i);
  ob.position.copy(par.worldToLocal(c.sub(off))); return owner?.who ?? null;
}

/* ---------- touching ---------- */
// hug(a, b, k): both lean in and put their arms round each other, heads side by side, eyes shut. k 0 to 1. Stand them with place(a, b, 'hug').
// side: which way the faces turn. If the smaller one's face is hidden from the lens, use -1.
export function hug(a, b, k, { feel = true, side: turn = 1 } = {}) {
  who(a, 'hug'); who(b, 'hug'); if (k <= 0) return;
  const A = rootAt(a), B = rootAt(b), dir = flat(B.clone().sub(A)), gap = Math.hypot(B.x - A.x, B.z - A.z), touch = 0.24 * (a.size + b.size), pull = Math.max(0, gap - touch) / 2;
  const small = a.size < b.size ? a : b, big = small === a ? b : a, low = small.size / big.size < 0.86, base = Math.max(A.y, B.y);
  const lean = [[a, dir, b], [b, dir.clone().negate(), a]];
  for (const [p, d] of lean) {
    const y = p.rotation.y, mv = pull * Math.min(k, 1.05) / p.size, bend = p === big && low ? 0.3 * (1 - small.size / big.size) * 2 : 0;
    p.body.position.x += (d.x * Math.cos(y) - d.z * Math.sin(y)) * mv; p.body.position.z += (d.x * Math.sin(y) + d.z * Math.cos(y)) * mv;
    p.strike({ lean: (0.05 + bend) * k, sway: (low ? 0 : 0.1) * k * turn, tilt: (p === small && low ? 0.12 : 0.24) * k * turn, nod: (p === big && low ? 0.12 : 0) * k });
    p.head.rotation.y = lerp(p.head.rotation.y, (p === small && low ? 0.95 : -0.32) * turn, clamp01(k));
  }
  for (const [p, d, q] of lean) {                                           // one pair of arms high, the other low, so they do not share the same space
    const r = 0.3 * q.size, side = V(d.z, 0, -d.x), high = p === small ? (low ? 0.5 : 0.63) : (low ? 0.5 : 0.48), own = p.rotation.y;
    const qb = inBody(q, 0, 0, 0), h = low ? (p === big ? small.size * 0.56 : small.size * 0.7) : high * Math.min(p.size, q.size);
    for (const i of [0, 1]) {
      const s = V(Math.cos(own), 0, -Math.sin(own)).multiplyScalar(p.joints[i].side), out = Math.sign(s.dot(side)) || 1;
      const at = V(qb.x, base + h + (i ? 0.03 : -0.03) * p.size, qb.z).addScaledVector(d, 0.05 * q.size), way = side.clone().multiplyScalar(out).addScaledVector(d, low && p === small ? -0.45 : 0.25).normalize();   // short arms reach the near side of a big coat, long ones go round
      const from = shoulder(p, i), arm = (p.joints[i].l1 + p.joints[i].l2) * p.size * 0.97; let on;
      for (const back of low ? [0] : [0, 0.08, 0.16, 0.24, 0.32]) {                       // flat on the coat, as far round it as this arm goes: somebody your own size you hold by the sides
        const c = at.clone().addScaledVector(d, -back * q.size); on = (q.torso && surface(q.torso, c.clone().addScaledVector(way, 1.5 * q.size), c)) ?? { p: c.addScaledVector(way, r), n: way.clone() };
        if (on.p.distanceTo(from) < arm) break;
      }
      grasp(p, i, on, clamp01(k), { thing: q.torso, shape: 0.35 });
    }
    p.userData.short = 0;                                                   // arms round a wide coat never quite meet: that is a hug, not a miss
  }
  if (feel && k > 0.55) for (const p of [a, b]) p.face.act({ lids: 'shut', mouth: 'smile' });
}
// highFive(t, a, b, at): hands go up, wait two frames, and clap at second `at`. Face to face: place(a, b, 'five'). hand: which of a's.
export function highFive(t, a, b, at = 1, { hand = 0 } = {}) {
  who(a, 'highFive'); who(b, 'highFive');
  const up = snap(t, at - 0.33, { move: 0.33, back: 0, over: 0.1 }), hit = snap(t, at, { move: 0.17, back: 0.35, over: 0 }), down = snap(t, at + 0.7, { move: 0.35, back: 0, over: 0 }), k = clamp01(up) * (1 - down);
  if (k <= 0) return false;
  const pair = [[a, hand, b], [b, 1 - hand, a]], sh = pair.map(([p, i]) => shoulder(p, i)), m = sh[0].clone().lerp(sh[1], a.size / (a.size + b.size)), small = Math.min(a.size, b.size), big = Math.max(a.size, b.size);
  m.y = Math.min(sh[0].y + 0.27 * a.size, sh[1].y + 0.27 * b.size) + 0.1 * (big - small);
  const u = t - at, spring = u > 0 ? Math.exp(-u * 7) * Math.sin(Math.min(1, u / 0.17) * Math.PI) * 0.05 : 0;
  pair.forEach(([p, i, q], n) => {
    p.watch(q, k); if (u >= 0 && u < 0.18) p.strike({ squash: 0.07 });
    const back = flat(sh[n].clone().sub(m)), raised = sh[n].clone().add(V(0, 0.34 * p.size, 0)).addScaledVector(back, 0.02);
    p.reach(raised.lerp(m.clone().addScaledVector(back, (0.004 + spring) * p.size), hit), k, i, { palm: back.clone().negate(), shape: 'open' });
  });
  return u >= 0;
}
// holdHands(a, b, k): side by side, the near hands meet between them. Works standing and walking: place(a, b, 'hands'), and give both paths the same shape.
export function holdHands(a, b, k = 1, { t = null, swing = 0.05 } = {}) {
  who(a, 'holdHands'); who(b, 'holdHands'); if (k <= 0) return;
  const A = rootAt(a), B = rootAt(b), ia = shoulder(a, 1).distanceTo(B) < shoulder(a, 0).distanceTo(B) ? 1 : 0, ib = shoulder(b, 1).distanceTo(A) < shoulder(b, 0).distanceTo(A) ? 1 : 0;
  const sa = shoulder(a, ia), sb = shoulder(b, ib), m = sa.clone().lerp(sb, 0.5); m.y = (sa.y + sb.y) / 2 - 0.29 * Math.min(a.size, b.size);
  const fwd = V(Math.sin(a.rotation.y), 0, Math.cos(a.rotation.y)); m.addScaledVector(fwd, 0.05 * mean(a, b) + (t == null ? 0 : Math.sin(t * Math.PI * 2 / 1.1) * swing * mean(a, b)));
  const gap = flat(sb.clone().sub(sa)); a.reach(m.clone().addScaledVector(gap, -0.035 * a.size), k, ia, { shape: 'cup' }); b.reach(m.clone().addScaledVector(gap, 0.035 * b.size), k, ib, { shape: 'cup' });
}
// pat(t, a, b, k): a's near hand goes to b's near shoulder and pats it, on twos. Side by side or face to face.
export function pat(t, a, b, k = 1, { taps = true } = {}) {
  who(a, 'pat'); who(b, 'pat'); if (k <= 0) return;
  const B = rootAt(b), i = shoulder(a, 1).distanceTo(B) < shoulder(a, 0).distanceTo(B) ? 1 : 0, A = rootAt(a), j = shoulder(b, 1).distanceTo(A) < shoulder(b, 0).distanceTo(A) ? 1 : 0;
  const on = shoulder(b, j).add(V(0, 0.09 * b.size + (taps && Math.floor(t * 6) % 2 ? 0.05 : 0) * a.size, 0)); a.watch(b, k); a.reach(on, k, i, { palm: [0, -1, 0], shape: 0.5 });
}
// stroke(t, who, animal, k): crouch and stroke a cat or a dog, who shuts its eyes and pushes back. Stand them with place(pet, who, 'stroke').
export function stroke(t, p, pet, k = 1, { hand = null } = {}) {
  who(p, 'stroke'); if (k <= 0) return; if (!pet?.head) throw new Error('clay-duet: stroke needs an animal with a head');
  const w = Math.sin(t * Math.PI * 2 / 0.9), kk = clamp01(k), P0 = rootAt(p), H = spot(pet), i = hand ?? (shoulder(p, 1).distanceTo(H) <= shoulder(p, 0).distanceTo(H) ? 1 : 0);
  const low = clamp01((0.75 * p.size - (H.y - P0.y)) / (0.5 * p.size)); p.body.position.y -= 0.15 * low * kk; p.strike({ lean: 0.55 * low * kk }); p.watch(pet, kk);
  pet.head.rotation.x -= 0.12 * kk + w * 0.05 * kk; pet.head.rotation.z += 0.14 * kk; if (k > 0.6) pet.face.act({ lids: 'shut', mouth: 'grin' });
  pet.updateWorldMatrix(true, true); const c = pet.head.getWorldPosition(V()), back = V(-Math.sin(pet.rotation.y), 0, -Math.cos(pet.rotation.y));
  const top = V(c.x, c.y + 0.15 * (pet.size ?? 1) + 0.03 * p.size, c.z).addScaledVector(back, (0.02 + w * 0.05) * (pet.size ?? 1)); p.reach(top, kk, i, { palm: [0, -1, 0], shape: 0.55 });
}

/* ---------- carrying something big between them ---------- */
// carry(t, a, b, thing, { path, at, until, height, walk: [from, to] }): a and b pick a thing up between them at second `at`, walk it along `path`
// (the way its middle goes, [[x, z], ...], starting where it lies) and put it down at the end by `until`. a walks forward behind it; b leads, walking backwards. They must be
// standing at its two ends by `at`: carrySpots(a, b, thing, path) says where. No path: it is only lifted. Returns true while it is off the ground.
const carried = new WeakMap();
function plan(a, b, ob, path) {
  let c = carried.get(ob); const key = JSON.stringify(path ?? null); if (c?.key === key) return c;
  const lies = ob.userData.lies ??= ob.position.clone(), at = [lies.x, lies.z], pts = (path ?? [at]).map((p) => (p.length === 2 ? p : [p[0], p[2]]));
  ob.updateWorldMatrix(true, true); const box = new THREE.Box3().setFromObject(ob), s = box.getSize(V()), d0 = pts.length > 1 ? Math.atan2(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) : (s.x > s.z ? Math.PI / 2 : 0);
  const long = (Math.abs(Math.sin(d0)) * s.x + Math.abs(Math.cos(d0)) * s.z) / 2, wide = (Math.abs(Math.cos(d0)) * s.x + Math.abs(Math.sin(d0)) * s.z) / 2, tall = s.y;
  const R = pts.length > 1 ? route(pts) : null, end = pts[pts.length - 1], d1 = R ? R.at(R.len).yaw : d0;
  // how each of them can hold their end: slim enough to clasp between two hands, or both hands under the edge of it
  const D0 = V(Math.sin(d0), 0, Math.cos(d0)), S0 = V(D0.z, 0, -D0.x), C0 = box.getCenter(V()), reach = wide + tall + 1;
  const hold = (p, sgn) => {
    const inn = 0.1 * p.size, at = C0.clone().addScaledVector(D0, sgn * (long - inn)), l = surface(ob, at.clone().addScaledVector(S0, reach), at), slim = l && Math.abs(l.p.clone().sub(at).dot(S0)) < 0.16 * p.size;
    const ways = [1, -1].map((q) => (slim ? { at: at.clone().addScaledVector(D0, sgn * (q > 0 ? 0.02 : -0.02) * p.size), from: S0.clone().multiplyScalar(q).add(V(0, -0.55, 0)).normalize(), q }
      : { at: C0.clone().addScaledVector(D0, sgn * (long - 0.05 * p.size)).addScaledVector(S0, q * Math.min(wide * 0.8, 0.17 * p.size)), from: V(0, -1, 0), q }));
    const on = ways.map((w) => { const h = surface(ob, w.at.clone().addScaledVector(w.from, reach), w.at) ?? { p: w.at, n: w.from }; return { q: w.q, p: ob.worldToLocal(h.p.clone()), n: h.n.clone().transformDirection(ob.matrixWorld.clone().invert()), y: h.p.y }; });
    return { on, slim, y: (on[0].y + on[1].y) / 2, gap: (slim ? 0.25 : 0.3) * p.size };
  };
  const ha = hold(a, -1), hb = hold(b, 1);
  const gap = (p) => long + (p === a ? ha : hb).gap, ends = (p, sgn) => (R ? Array.from({ length: 17 }, (_, i) => { const h = R.at(R.len * i / 16); return [h.p.x + Math.sin(h.yaw) * sgn * gap(p), 0, h.p.z + Math.cos(h.yaw) * sgn * gap(p)]; }) : [[at[0] + Math.sin(d0) * sgn * gap(p), 0, at[1] + Math.cos(d0) * sgn * gap(p)]]);
  const y = box.min.y; c = { key, lies, d0, d1, long, wide, tall, R, end, a: ends(a, -1).map((q) => [q[0], y, q[2]]), b: ends(b, 1).map((q) => [q[0], y, q[2]]), q0: ob.quaternion.clone(), mid: C0.y - ob.getWorldPosition(V()).y, ha, hb, y };
  const even = (q) => { const far = [0]; for (let i = 1; i < q.length; i++) far.push(far[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][2] - q[i - 1][2])); const all = far[far.length - 1] || 1; return (u) => { const x = u * (q.length - 1), i = Math.min(q.length - 2, Math.floor(x)); return i < 0 ? 0 : lerp(far[i], far[i + 1], x - i) / all; }; };   // round a bend the outer one walks faster, so the two stay the same distance apart
  c.ga = even(c.a); c.gb = even(c.b); carried.set(ob, c); return c;
}
export function carrySpots(a, b, ob, path) { const c = plan(who(a, 'carry'), who(b, 'carry'), ob, path); return { a: { at: c.a[0], yaw: c.d0 }, b: { at: c.b[0], yaw: c.d0 + Math.PI } }; }
export function carry(t, a, b, ob, { path = null, at = 1, until = 5, height = 0.56, level = false, walk = [at + 0.9, until - 0.9] } = {}) {
  who(a, 'carry'); who(b, 'carry'); const c = plan(a, b, ob, path), o = { move: 0.45, back: 0, over: 0.05 };
  if (t < at - 0.6) { ob.position.copy(c.lies); ob.quaternion.copy(c.q0); return false; }
  const k = c.R ? clamp01((t - walk[0]) / (walk[1] - walk[0])) : 0;
  if (c.R) {                                                                // they face each other over it all the way, whatever the path does
    const pt = (q, g) => { const w = q.walkOn(q === a ? c.a : c.b, walk[0], walk[1]); return w.R.at(g(k) * w.R.len).p; }, pa = pt(a, c.ga), pb = pt(b, c.gb), yaw = Math.atan2(pb.x - pa.x, pb.z - pa.z);
    a.walkTo(t, c.a, walk[0], walk[1], { progress: c.ga, yaw }); b.walkTo(t, c.b, walk[0], walk[1], { back: true, progress: c.gb, yaw });
  }
  const near = snap(t, at, o), up = snap(t, at + 0.55, o) * (1 - snap(t, until, o)), away = snap(t, until + 0.5, o), on = near * (1 - away), crouch = on * (1 - up);
  const A = rootAt(a), B = rootAt(b), dir = flat(B.clone().sub(A));
  const M = c.R ? A.clone().lerp(B, (c.long + c.ha.gap) / (2 * c.long + c.ha.gap + c.hb.gap)) : V(c.lies.x, 0, c.lies.z), carrying = t >= at;
  const put = V(c.lies.x, c.lies.y, c.lies.z), yaw = new THREE.Quaternion(), tip = new THREE.Quaternion(); if (carrying && c.R) { put.x = M.x; put.z = M.z; yaw.setFromAxisAngle(V(0, 1, 0), Math.atan2(dir.x, dir.z) - c.d0); if (t >= until && k >= 1) { put.x = c.end[0]; put.z = c.end[1]; } }
  // each end goes to the height its own holder likes, so a small one's end rides lower. level: true keeps it flat (a cake)
  // something tall is carried lower, on bent knees, so it does not hide the face behind it
  const level0 = (p, h) => (h.slim ? height : Math.min(height, Math.max(0.36, 0.84 - (c.tall - (h.y - c.y)) / p.size))), hs = [[a, c.ha, A], [b, c.hb, B]].map(([p, h, at]) => Math.max(0, at.y + level0(p, h) * p.size - h.y)), rise = up * (hs[0] + hs[1]) / 2, tilt = level ? 0 : up * Math.max(-0.2, Math.min(0.2, Math.atan2(hs[1] - hs[0], 2 * c.long)));
  tip.setFromAxisAngle(dir.clone().cross(V(0, 1, 0)).normalize(), tilt); ob.quaternion.copy(tip).multiply(yaw).multiply(c.q0);
  ob.position.copy(put.add(V(0, c.mid + rise, 0)).sub(V(0, c.mid, 0).applyQuaternion(tip))); ob.updateWorldMatrix(true, true);
  const side = V(dir.z, 0, -dir.x);
  for (const [p, h] of [[a, c.ha], [b, c.hb]]) {
    p.body.position.y -= 0.17 * crouch + Math.max(0, height - level0(p, h)) * 0.6 * up; p.strike({ lean: 0.5 * crouch + 0.03 * up }); p.watch(crouch > up ? ob : p === a ? b : a, on * 0.9);
    for (const i of [0, 1]) {
      const s = V(Math.cos(p.rotation.y), 0, -Math.sin(p.rotation.y)).multiplyScalar(p.joints[i].side), q = Math.sign(s.dot(side)) || 1, w = h.on.find((o) => o.q === q);
      note(p, clamp01(on), grasp(p, i, { p: ob.localToWorld(w.p.clone()), n: w.n.clone().transformDirection(ob.matrixWorld) }, clamp01(on), { thing: ob }));
    }
  }
  return up > 0;
}
