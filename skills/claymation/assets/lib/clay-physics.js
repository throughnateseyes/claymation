// clay-physics.js: things that fall, bounce, roll, knock each other and splat.
// The whole motion is simulated ONCE while the scene builds and kept on a tape; the film then reads the tape, so every
// frame is still a pure function of t and any moment can be filmed. Balls only: a clay lump is close enough to one.
//
//   const sim = physics([{ obj: ball, r: 0.13, at: [x, y, z], v: lob(from, to, 0.75), from: 0.7 }], { seconds: 5, blocks: [{ min, max }] });
//   stage.tick((t) => sim.play(t % 5));
//   sim.hits        [{ t, body, at, speed }]: every landing, for sound cues and for starting a burst where it hit
//   sim.at(i, t)    { at, rot, scale } of body i, for a scatter: g.place((it, i) => sim.at(i, t))
import { THREE, rng } from './claykit.js';

// The throw that leaves `from` and arrives at `to` after `seconds`.
export function lob(from, to, seconds = 0.7, gravity = 9.8) {
  return [(to[0] - from[0]) / seconds, (to[1] - from[1] + 0.5 * gravity * seconds * seconds) / seconds, (to[2] - from[2]) / seconds];
}
// n small bodies thrown out from one point: a splat, a spill, crumbs. Spread them over a scatter with sim.at.
export function burst(n, at, { speed = 1.4, up = 2, r = 0.05, from = 0, push = [0, 0, 0], stick = true, seed = 1 } = {}) {
  const q = rng(seed);
  return Array.from({ length: n }, (_, i) => { const a = (i + q()) / n * 6.283, s = speed * (0.4 + q() * 0.9);
    return { r: r * (0.7 + q() * 0.6), at: [...at], v: [Math.cos(a) * s + push[0], up * (0.4 + q() * 0.9) + push[1], Math.sin(a) * s + push[2]], from, stick }; });
}

// bodies: [{ obj?, r, at, v, from (seconds: let go then; hidden before unless show: true), bounce?, stick? (stays where it first lands, like snow) }]
// options: seconds to simulate, floor (a height or (x, z) => height), bounce 0 to 1, grip 0 to 1 (how fast rolling stops),
//          gravity, blocks (things in the way: { at, r } balls and { min, max } boxes).
export function physics(bodies, { seconds = 6, floor = 0, bounce = 0.35, grip = 0.5, gravity = 9.8, blocks = [], rate = 24 } = {}) {
  const fl = typeof floor === 'function' ? floor : () => floor, dt = 1 / 240, n = bodies.length, frames = Math.ceil(seconds * rate) + 1;
  const B = bodies.map((b) => ({ p: new THREE.Vector3(...b.at), v: new THREE.Vector3(...(b.v ?? [0, 0, 0])), q: new THREE.Quaternion(), r: b.r ?? 0.1, from: b.from ?? 0, m: (b.r ?? 0.1) ** 3, e: b.bounce ?? bounce, stick: !!b.stick, rest: false }));
  const tape = B.map(() => new Float32Array(frames * 7)), hits = [];                     // per frame: x y z, then the turn as a quaternion
  const N = new THREE.Vector3(), T = new THREE.Vector3(), ax = new THREE.Vector3(), dq = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Vector3(), eu = new THREE.Euler();
  const land = (b, i, nrm, t) => {                                                       // meet a surface: lose the speed into it, keep some of the rest
    const vn = b.v.dot(nrm); if (vn >= 0) return;
    if (-vn > 0.6) hits.push({ t: Math.round(t * 1000) / 1000, body: i, at: b.p.toArray(), speed: -vn });
    if (b.stick) { b.v.set(0, 0, 0); b.rest = true; return; }
    T.copy(b.v).addScaledVector(nrm, -vn).multiplyScalar(1 - grip * 0.4);
    b.v.copy(T).addScaledVector(nrm, -vn > 0.5 ? -vn * b.e : 0);
  };
  for (let s = 0, f = 0, steps = Math.round(seconds / dt); s <= steps; s++) {
    const t = s * dt;
    if (t + 1e-9 >= f / rate && f < frames) { B.forEach((b, i) => tape[i].set([b.p.x, b.p.y, b.p.z, b.q.x, b.q.y, b.q.z, b.q.w], f * 7)); f++; }
    for (let i = 0; i < n; i++) {
      const b = B[i]; if (t < b.from || b.rest) continue;
      b.v.y -= gravity * dt; b.p.addScaledVector(b.v, dt);                     // no air drag, so lob() lands where it says
      for (const k of blocks) {
        if (k.r) { N.copy(b.p).sub(C.set(...k.at)); const d = N.length(); if (d < k.r + b.r && d > 1e-6) { N.divideScalar(d); b.p.copy(C).addScaledVector(N, k.r + b.r); land(b, i, N, t); } }
        else { C.set(Math.min(Math.max(b.p.x, k.min[0]), k.max[0]), Math.min(Math.max(b.p.y, k.min[1]), k.max[1]), Math.min(Math.max(b.p.z, k.min[2]), k.max[2])); N.copy(b.p).sub(C); const d = N.length();
          if (d < b.r) { if (d > 1e-6) N.divideScalar(d); else N.copy(UP); b.p.copy(C).addScaledVector(N, b.r); land(b, i, N, t); } }
      }
      const y0 = fl(b.p.x, b.p.z) + b.r;
      if (b.p.y <= y0) {
        b.p.y = y0; land(b, i, UP, t);
        const sp = Math.hypot(b.v.x, b.v.z), slow = Math.max(0, 1 - grip * 4 * dt); b.v.x *= slow; b.v.z *= slow;
        if (sp > 1e-3) { ax.set(b.v.z, 0, -b.v.x).normalize(); b.q.premultiply(dq.setFromAxisAngle(ax, sp * dt / b.r)); }   // it rolls as far as it travels
        if (sp < 0.04 && Math.abs(b.v.y) < 0.25) { b.v.set(0, 0, 0); b.rest = true; }
      }
    }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {                        // balls push each other apart
      const a = B[i], b = B[j]; if (t < a.from || t < b.from || (a.rest && b.rest)) continue;
      N.copy(b.p).sub(a.p); const d = N.length(), over = a.r + b.r - d; if (over <= 0 || d < 1e-6) continue;
      N.divideScalar(d); const wa = a.stick && a.rest ? 0 : 1 / a.m, wb = b.stick && b.rest ? 0 : 1 / b.m, w = wa + wb; if (!w) continue;
      a.p.addScaledVector(N, -over * wa / w); b.p.addScaledVector(N, over * wb / w);
      const vr = T.copy(b.v).sub(a.v).dot(N); if (vr >= 0) continue;
      const J = -(1 + Math.min(a.e, b.e)) * vr / w; a.v.addScaledVector(N, -J * wa); b.v.addScaledVector(N, J * wb);
      if (wa) a.rest = false; if (wb) b.rest = false;
    }
  }
  const frame = (t) => Math.max(0, Math.min(frames - 1, Math.floor(t * rate + 1e-6))) * 7;
  return {
    hits, seconds,
    play(t) { const k = frame(t); bodies.forEach((b, i) => { if (!b.obj) return; const a = tape[i]; b.obj.visible = !!b.show || t >= B[i].from; b.obj.position.set(a[k], a[k + 1], a[k + 2]); b.obj.quaternion.set(a[k + 3], a[k + 4], a[k + 5], a[k + 6]); }); },
    at(i, t) { const k = frame(t), a = tape[i]; eu.setFromQuaternion(dq.set(a[k + 3], a[k + 4], a[k + 5], a[k + 6])); return { at: [a[k], a[k + 1], a[k + 2]], rot: [eu.x, eu.y, eu.z], scale: bodies[i].show || t >= B[i].from ? 1 : 1e-4 }; },
  };
}
