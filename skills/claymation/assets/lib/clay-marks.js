// clay-marks.js: what is left behind. Footprints that appear as each foot lands, a bun with bites out of it, a cushion that has been sat on.
//   stage.add(footprints(kid, { path, from: 0, to: 4, color: '#c9d4ee' }));       // the same path and seconds as kid.walkTo
//   const bun = stage.add(eaten(bread({ kind: 'bun' }), 3)); bun.eat(t, [2, 3.5, 5]);
// Each is a pure function of t: seek back and the snow is smooth again.
import { THREE, model, scatter, rng, clamp01, smoothNormals } from './claykit.js';
import { foot } from './clay-body.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const sole = (k = 1, y = 0.003, n = 16) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, z = Math.cos(a), waist = 1 - 0.3 * Math.exp(-(((z + 0.22) / 0.3) ** 2)) - (z < 0 ? 0.14 * -z : 0); return [Math.sin(a) * 0.082 * k * waist, y, z * 0.128 * (1 + (k - 1) * 0.7)]; });   // the outline of a boot: wide at the ball, narrow at the arch

/* ---------- footprints ---------- */
// Where and when every foot lands on a walk: [{ at, yaw, t, side }]. who: a person, cat or dog. walk: { path, from, to } as given to walkTo; nothing for someone who walks a `path` of their own.
export function footfalls(who, walk = null) {
  const w = walk?.path ? who.walkOn?.(walk.path, walk.from ?? 0, walk.to ?? (walk.from ?? 0) + 3) : who.walks;
  if (!w) throw new Error('clay-marks: footprints need someone who walks: person({ path }), or { path, from, to } as given to walkTo');
  const { R, G, size } = w, S = G.S * size, L = R.len, out = [], feet = w.paws ? w.paws.map(([x, z], i) => ({ x, z, off: i === 0 || i === 3 ? 0 : 0.5 })) : w.legs.map((l, i) => ({ x: l.hip.position.x, z: 0.035, off: i ? 0.5 : 0 }));
  for (const f of feet) {
    const seen = new Set(), n = Math.round(L / S) + (R.closed ? 0 : 1);
    for (let k = R.closed ? 0 : -1; k < n + (R.closed ? 0 : 1); k++) {
      const raw = (k + f.off) * S, s = R.closed ? raw : Math.min(L, Math.max(0, raw)), key = Math.round(s * 1e3); if (seen.has(key)) continue; seen.add(key);
      const h = R.at(s), c = Math.cos(h.yaw), q = Math.sin(h.yaw), x = f.x * size, z = f.z * size, lands = Math.min(L, Math.max(0, raw - G.down * S / 2));   // it is down a little before the body is over it
      const u = lands / L; out.push({ at: [h.p.x + c * x + q * z, h.p.y, h.p.z - q * x + c * z], yaw: h.yaw, side: Math.sign(f.x), t: R.closed ? ((raw - G.down * S / 2) / L - w.phase) * w.every : s <= 0 ? -Infinity : w.from + u * (w.to - w.from) });
    }
  }
  return Object.assign(out, { every: R.closed ? w.every : null, paws: !!w.paws, size });
}
// footprints(who, { path, from, to, color, rim, last, y }): prints that appear as each foot comes down.
//   color  the pressed ground, a shade darker than what they walk on.  rim: what was pushed up round it, a shade lighter (null: none).
//   last   seconds before the snow fills one in again. Someone going round and round needs it: by default a print is gone just before they step there again.
//   y      how far above the path the prints lie (0.004). seconds: [from, to] keeps only the prints made in between.
export function footprints(who, { path, from, to, color = '#b9c6e6', rim = '#f3f6ff', last = null, y = 0.004, seconds = null, seed = 1, mat = {} } = {}) {
  let list = footfalls(who, path ? { path, from, to } : null); const { every, paws, size } = list; if (seconds) list = list.filter((p) => p.t >= seconds[0] && p.t <= seconds[1]);
  if (!list.length) throw new Error('clay-marks: no footprints in those seconds');
  const lumps = paws ? [{ ball: [0.042, 0.012, 0.036], at: [0, 0.002, -0.012], color, detail: 0.7 }, ...[-1, 0, 1].map((k) => ({ ball: [0.016, 0.01, 0.02], at: [k * 0.028, 0.002, 0.036 - Math.abs(k) * 0.01], color, detail: 0.5 }))]
    : [{ ball: [0.078, 0.011, 0.076], at: [0, 0.001, 0.046], color, detail: 0.9 }, { ball: [0.062, 0.011, 0.052], at: [0, 0.001, -0.072], color, detail: 0.9 }, { ball: [0.05, 0.01, 0.05], at: [0, 0.001, -0.02], color, detail: 0.7 }, ...(rim ? [{ roll: [sole(1.03, 0.001), 0.0062, true], color: rim, detail: 0.8 }] : [])];
  const r = rng(seed), items = list.map((p) => ({ at: [p.at[0], p.at[1] + y, p.at[2]], rot: p.yaw + p.side * 0.1 + (r() - 0.5) * 0.12, scale: size * (0.95 + r() * 0.1), p }));
  const g = scatter(lumps, items, { wobble: 0.006, boil: 0, seed, mat }); g.name = who.name ? who.name + "'s footprints" : 'footprints'; g.userData.prop = 'footprints';
  const life = last ?? (every ? every * 0.82 : Infinity);
  g.tick = (t) => g.place((it) => {
    const age = every ? (((t - it.p.t) % every) + every) % every : t - it.p.t, gone = life < Infinity ? clamp01((age - life * 0.7) / (life * 0.3)) : 0, k = age < 0 || (life < Infinity && age >= life) ? 0 : 1 - gone * gone;   // it fills in slowly at the end
    return { scale: k > 0.02 ? [it.scale * (0.6 + 0.4 * k), it.scale * k, it.scale * (0.6 + 0.4 * k)] : 1e-4, at: [it.at[0], it.at[1] - (1 - k) * 0.012 * size, it.at[2]] };
  });
  g.footfalls = list; g.tick(0); return g;
}

/* ---------- bites and dents: one sculpt for each moment, swapped like a mouth ---------- */
// press(model, { at, r, dir, color, teeth }): push the clay away along `dir` until it is clear of a ball at `at` (both in the model's space): from above a dent, from the side a bite.
// color paints what it uncovers. Changes the model it is given.
export function press(ob, { at, r = 0.1, dir = [0, -1, 0], color = null, teeth = 0 } = {}) {
  const c = V(...at), v = V(), d = V(), n = V(...dir).normalize(), col = color && new THREE.Color(color);
  ob.traverse((m) => {
    if (!m.isMesh || m.isInstancedMesh) return;
    const g = m.geometry = m.geometry.clone(), P = g.attributes.position, C = g.attributes.color, inside = [], arrays = [P, ...(g.morphAttributes.position ?? [])];
    for (const A of arrays) for (let i = 0; i < A.count; i++) {
      v.fromBufferAttribute(A, i); d.subVectors(v, c); const len = d.length(), rr = r * (1 + (teeth ? Math.abs(Math.sin(Math.atan2(d.y, d.z) * teeth)) * 0.1 - 0.05 : 0)); if (len >= rr) continue;
      const along = d.dot(n), go = -along + Math.sqrt(along * along + rr * rr - len * len); A.setXYZ(i, v.x + n.x * go, v.y + n.y * go, v.z + n.z * go); if (A === P) inside.push(i);
    }
    if (!inside.length) return;
    if (col && C) for (const i of inside) C.setXYZ(i, col.r, col.g, col.b);
    smoothNormals(g); (g.morphAttributes.position ?? []).forEach((A, k) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', A); q.setIndex(g.index); smoothNormals(q); g.morphAttributes.normal[k] = q.attributes.normal; });
    g.computeBoundingSphere(); g.computeBoundingBox();
  });
  return ob;
}
const middleOf = (l) => { const p = Array.isArray(l.roll) ? l.roll[0] : null, a = l.at ?? [0, 0, 0]; return p ? p.reduce((q, x) => [q[0] + x[0] / p.length, q[1] + x[1] / p.length, q[2] + x[2] / p.length], a.slice()) : a; };   // a small lump whose middle is bitten goes with the bite
// worn(lumps, marks, o): the same thing before and after each mark. .show(i) puts sculpt i on the set, .at(t, [seconds]) swaps to the next at each second.
export function worn(lumps, marks, { detail = 2.4, ...o } = {}) {
  const fine = lumps.map((l) => ({ ...l, detail: (l.detail ?? 1) * detail })), g = new THREE.Group(), opts = { wobble: 0.006, boil: 0.1, ...lumps.opts, ...o };
  for (let n = 0; n <= marks.length; n++) { const gone = (l) => marks.slice(0, n).some((k) => fine.length > 1 && l !== fine[0] && V(...middleOf(l)).distanceTo(V(...k.at)) < (k.r ?? 0.1)); const m = model(fine.filter((l) => !gone(l)), opts); marks.slice(0, n).forEach((k) => press(m, k)); m.visible = n === 0; g.add(m); }
  g.stages = [...g.children]; g.userData.prop = opts.prop ?? 'worn';
  g.show = (i) => { g.stages.forEach((m, k) => { m.visible = k === i; }); return g; };
  g.at = (t, seconds) => { g.show(seconds.filter((s) => t >= s).length); return g; };
  return g;
}
// eaten(lumps, bites, o): bites is how many, or your own [{ at, r }]. .eat(t, [2, 3.5]) takes one at each second. crumb: the inside.
export function eaten(lumps, bites = 3, { crumb = '#fbe6bd', side = 1, ...o } = {}) {
  let marks = bites;
  if (typeof bites === 'number') {
    const b = new THREE.Box3().setFromObject(model(lumps, { boil: 0, ...lumps.opts })), s = b.getSize(V()), c = b.getCenter(V()), r = Math.max(s.y * 0.72, s.x * 0.24);
    marks = Array.from({ length: bites }, (_, i) => ({ dir: [-side, 0, 0], at: [side > 0 ? b.max.x - i * r * 0.6 + r * 0.2 : b.min.x + i * r * 0.6 - r * 0.2, c.y + s.y * 0.1, c.z + (bites > 1 ? (i % 2 ? -1 : 1) * s.z * 0.2 : 0)], r: r * (0.95 + 0.1 * (i % 2)) }));
  }
  const g = worn(lumps, marks.map((m) => ({ color: crumb, teeth: 4, ...m })), o); g.eat = (t, seconds) => g.at(t, seconds); return g;
}
// dented(lumps, { at, r }, o): a cushion, a snowdrift, a loaf: .at(t, [second]) presses it in. A big ball from above leaves the shape of someone who sat there.
export const dented = (lumps, mark, o) => worn(lumps, [].concat(mark), o);
