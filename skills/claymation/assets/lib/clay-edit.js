// clay-edit.js: Edit mode. Click a thing in the scene to move, turn, resize, recolour, hide, duplicate or delete it; swap a
// colour of clay everywhere, change the time of day and the sound levels. Undo, redo, put one thing back, put it all back.
// Edits never touch scene.js: they are saved in director.json beside the Director's cuts, under `edits`, and every page load,
// capture, final film and bundle lays them over the set that scene.js made.
//   apply(stage, edits)  lay saved edits over the set (mount() does this). Returns a line for each edit that found nothing
//   editor(stage, o)     open the drawer; o.onClose runs when it closes
//
// How an edit stays on top of what the scene animates: while the scene's own ticks run, every object reads exactly as scene.js
// left it. The edit is added only when a matrix is worked out for drawing, from that frame's own pose, so nothing builds up
// from frame to frame and the same t always gives the same picture.
import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { MOODS } from './claykit.js';
import { CSS as DRAWER, ICON, remember, onSaved } from './clay-director.js';

const V3 = THREE.Vector3, D2R = Math.PI / 180, r3 = (x) => Math.round(x * 1000) / 1000, lim = (x, a, b) => Math.min(b, Math.max(a, x));
const isHex = (s) => typeof s === 'string' && /^#[0-9a-f]{6}$/.test(s), own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/* ---------- saved edits are untrusted input: only known keys, right types, sane ranges get through ---------- */
const num = (x, a, b) => (typeof x === 'number' && Number.isFinite(x) ? lim(x, a, b) : undefined);
const vec = (a, m) => (Array.isArray(a) && a.length === 3 && a.every((x) => typeof x === 'number' && Number.isFinite(x)) ? a.map((x) => r3(lim(x, -m, m))) : undefined);
const dyes = (o) => { const out = {}; if (o && typeof o === 'object' && !Array.isArray(o)) for (const [k, v] of Object.entries(o).slice(0, 64)) if (isHex(k) && isHex(v) && k !== v) out[k] = v; return Object.keys(out).length ? out : undefined; };
const tidy = (o) => { for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k]; return o; };
export function clean(d, reach = 100) {
  const S = { things: [] }; if (!d || typeof d !== 'object' || Array.isArray(d)) return S;
  if (typeof d.mood === 'string' && own(MOODS, d.mood)) S.mood = d.mood;
  if (dyes(d.colors)) S.colors = dyes(d.colors);
  if (d.sound && typeof d.sound === 'object') { const m = tidy({ music: num(d.sound.music, 0, 2), ambience: num(d.sound.ambience, 0, 2), cues: num(d.sound.cues, 0, 2), voices: num(d.sound.voices, 0, 2) }); if (Object.keys(m).length) S.sound = m; }
  let twins = 0;
  for (const e of Array.isArray(d.things) ? d.things.slice(0, 1000) : []) {
    const o = e?.on; if (!o || typeof o !== 'object') continue;
    const on = tidy({ name: typeof o.name === 'string' ? o.name.slice(0, 120) : '', shape: typeof o.shape === 'string' && /^[0-9a-z]{1,16}$/.test(o.shape) ? o.shape : '', n: num(o.n, 0, 1e6) ?? -1, of: num(o.of, 1, 1e6) ?? 1,
      at: vec(o.at, 1e5), box: vec(o.box, 1e5), copy: Number.isInteger(o.copy) && o.copy >= 0 ? o.copy : undefined, copyAt: vec(o.copyAt, 1e5) });
    if (!on.at || (on.copy !== undefined && !on.copyAt)) continue;
    const t = Number.isInteger(e.twin) && e.twin > 0 && e.twin < 1e6 ? e.twin : undefined; if (t && ++twins > 200) continue;
    S.things.push(tidy({ on, twin: t, move: vec(e.move, reach), turn: num(e.turn, -360, 360), size: num(e.size, 0.1, 10), pivot: vec(e.pivot, 1e5), colors: dyes(e.colors), hidden: e.hidden === true || undefined, gone: (e.gone === true && !t) || undefined }));
  }
  return S;
}

/* ---------- colours: a shade made from a colour (tone() in clay-props.js) follows it ---------- */
const ints = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)], C = new THREE.Color();
const shade = (hex, k) => '#' + ints(hex).map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)).toString(16).padStart(2, '0')).join('');
const lin = (hex) => { C.set(hex); return [C.r, C.g, C.b]; }, hexOf = (r, g, b) => '#' + C.setRGB(lim(r, 0, 1), lim(g, 0, 1), lim(b, 0, 1)).getHexString();
function shadeOf(h, b) {                                                              // k such that h is b mixed towards white (k > 0) or darkened (k < 0); null if it is not
  if (h === b) return 0;
  const H = ints(h), B = ints(b); let best = null;
  for (const up of [true, false]) {
    let n = 0, d = 0; for (let i = 0; i < 3; i++) { const a = up ? 255 - B[i] : B[i]; n += a * (H[i] - B[i]); d += a * a; }
    const k = d ? n / d : 0; if ((up ? k <= 0 : k >= 0) || Math.abs(k) > 0.36) continue;
    if (H.every((v, i) => Math.abs(v - (up ? B[i] + (255 - B[i]) * k : B[i] * (1 + k))) <= 1.6) && (best === null || Math.abs(k) < Math.abs(best))) best = k;
  }
  return best;
}
// the closest base a colour belongs to: { base, k }
const kin = (hex, bases) => { let best = null; for (const b of bases) { const k = shadeOf(hex, b); if (k !== null && (!best || Math.abs(k) < Math.abs(best.k))) best = { base: b, k }; } return best; };
// mapper(own, all): what a colour of scene.js turns into, the thing's own changes first, then the ones for the whole scene
function mapper(...maps) {
  const ms = maps.filter(Boolean), memo = new Map(); if (!ms.length) return null;
  const f = (hex) => { if (!memo.has(hex)) { let out = hex; for (const m of ms) { const k = kin(hex, Object.keys(m)); if (k) { out = shade(m[k.base], k.k); break; } } memo.set(hex, out); } return memo.get(hex); };
  f.key = JSON.stringify(ms); return f;
}
function families(weights) {                                                          // Map(hex -> how much of it) -> [{ hex, w }], shades folded into their colour
  const out = []; for (const [hex, w] of [...weights].sort((a, b) => b[1] - a[1])) { const k = kin(hex, out.map((f) => f.hex)); if (k) out.find((f) => f.hex === k.base).w += w; else out.push({ hex, w }); }
  return out.sort((a, b) => b.w - a.w);
}
function colourName(hex) {
  C.set(hex); const { h, s, l } = C.getHSL({}, THREE.SRGBColorSpace), a = h * 360;
  if (s < 0.12 || l > 0.95) return l > 0.82 ? 'white' : l > 0.6 ? 'light grey' : l > 0.25 ? 'grey' : 'ink';
  if (l < 0.16) return 'ink';
  if (a >= 8 && a < 50) { if (l > 0.82) return 'cream'; if (a < 32 && l > 0.62 && s > 0.4) return 'peach'; if ((a >= 32 && l > 0.62 && s < 0.75) || (a >= 22 && l > 0.66)) return 'sand'; if (l < 0.42 || s < 0.5) return l > 0.6 ? 'sand' : l > 0.47 ? 'tan' : l < 0.24 ? 'dark brown' : 'brown'; if (a >= 15) return a >= 38 ? 'yellow' : s < 0.62 ? 'tan' : 'orange'; }
  if (a >= 50 && a < 75 && l < 0.52) return 'olive';
  const n = a < 15 || a >= 345 ? (l > 0.72 ? 'pink' : 'red') : a < 68 ? (l > 0.8 ? 'cream' : 'yellow') : a < 165 ? 'green' : a < 195 ? 'teal' : a < 250 ? 'blue' : a < 290 ? 'purple' : 'pink';
  return (l < 0.36 ? 'dark ' : l > 0.74 && n !== 'cream' && n !== 'pink' ? 'pale ' : '') + n;
}

/* ---------- painting: clay colours live on the vertices, with a smear of the neighbour where two lumps meet ---------- */
// study(geometry, hexes): which clay each vertex is, and how much of which neighbour is smeared into it, so one colour can
// change and take its smears along. Worked out once, from the colours the kit baked.
const STUDY = new WeakMap();
function study(geo, hint) {
  if (STUDY.has(geo)) return STUDY.get(geo);
  const at = geo.attributes.color, src = at.array, n = at.count, orig = Float32Array.from(src);
  let hexes = hint && [...new Set(hint)].slice(0, 200);
  if (!hexes) {                                                                        // no lumps to ask (a landscape, a merged mesh): the colours that come up most
    const seen = new Map(); let last = '';
    for (let i = 0; i < n; i++) { const a = orig[i * 3], b = orig[i * 3 + 1], c = orig[i * 3 + 2]; if (!i || a !== orig[i * 3 - 3] || b !== orig[i * 3 - 2] || c !== orig[i * 3 - 1]) last = hexOf(a, b, c); seen.set(last, (seen.get(last) ?? 0) + 1); }
    const top = [...seen].sort((a, b) => b[1] - a[1]); hexes = top.filter(([, k], i) => !i || k > Math.max(3, n * 0.004)).slice(0, 48).map(([h]) => h);
  }
  const P = hexes.map(lin), a = new Uint8Array(n), count = new Float64Array(hexes.length), mi = [], mq = [], mw = [];
  for (let i = 0; i < n; i++) {
    const r = orig[i * 3], g = orig[i * 3 + 1], b = orig[i * 3 + 2];
    if (i && r === orig[i * 3 - 3] && g === orig[i * 3 - 2] && b === orig[i * 3 - 1] && mi[mi.length - 1] !== i - 1) { a[i] = a[i - 1]; count[a[i]]++; continue; }
    let p = 0, d = 9; for (let c = 0; c < P.length; c++) { const e = (r - P[c][0]) ** 2 + (g - P[c][1]) ** 2 + (b - P[c][2]) ** 2; if (e < d) { d = e; p = c; } }
    a[i] = p; count[p]++; if (d < 4e-7) continue;
    let q = p, w = 0, best = d;                                                        // between which two clays does it lie?
    for (let c = 0; c < P.length; c++) { if (c === p) continue; const x = P[c][0] - P[p][0], y = P[c][1] - P[p][1], z = P[c][2] - P[p][2], l = x * x + y * y + z * z; if (l < 1e-9) continue;
      const u = lim(((r - P[p][0]) * x + (g - P[p][1]) * y + (b - P[p][2]) * z) / l, 0, 0.5), e = (r - P[p][0] - x * u) ** 2 + (g - P[p][1] - y * u) ** 2 + (b - P[p][2] - z * u) ** 2; if (e < best) { best = e; q = c; w = u; } }
    mi.push(i); mq.push(q); mw.push(w);
  }
  const s = { orig, hexes, P, a, count, mi, mq, mw }; STUDY.set(geo, s); return s;
}
// write the colours back, each clay through f(hex); tint: a crowd copy's own tint, baked in when it leaves the crowd
function writeColours(geo, s, f, tint) {
  const at = geo.attributes.color, out = at.array, T = tint ? lin(tint) : [1, 1, 1];
  const N = s.hexes.map((h, i) => { const white = tint && pale(h), to = f ? f(white ? tint : h) : null; if (white) return to ? lin(to) : T; const l = to && to !== h ? lin(to) : s.P[i]; return [l[0] * T[0], l[1] * T[1], l[2] * T[2]]; });
  const same = s.hexes.map((h, i) => s.P[i].every((v, k) => v === N[i][k]));
  out.set(s.orig);
  for (let i = 0; i < s.a.length; i++) { const p = s.a[i]; if (same[p]) continue; const o = i * 3; out[o] = N[p][0]; out[o + 1] = N[p][1]; out[o + 2] = N[p][2]; }
  for (let m = 0; m < s.mi.length; m++) {
    const o = s.mi[m] * 3, p = s.a[s.mi[m]], q = s.mq[m], w = s.mw[m]; if (same[p] && same[q]) continue;
    for (let k = 0; k < 3; k++) { const was = s.P[p][k] + (s.P[q][k] - s.P[p][k]) * w; out[o + k] = Math.max(0, N[p][k] + (N[q][k] - N[p][k]) * w + (s.orig[o + k] - was) * T[k]); }
  }
  at.needsUpdate = true;
}
const pale = (h) => Math.min(...ints(h)) > 244;                                       // white clay in a crowd takes the copy's tint
// the same shape with colours of its own: everything but the colours is shared
function split(geo, s, colour = new THREE.BufferAttribute(Float32Array.from(s.orig), 3)) {
  const g = new THREE.BufferGeometry(); Object.assign(g.attributes, geo.attributes); g.index = geo.index; g.groups = geo.groups; g.drawRange = geo.drawRange;
  g.morphAttributes = geo.morphAttributes; g.morphTargetsRelative = geo.morphTargetsRelative; g.boundingBox = geo.boundingBox; g.boundingSphere = geo.boundingSphere; g.userData = geo.userData;
  g.attributes.color = colour; STUDY.set(g, s); return g;
}
// A clay in another colour that goes on following the one it came from: its glow at night, its fuzz switch, its finish.
const DYED = new WeakMap();
function dyed(mat, hex) {
  if (!DYED.has(mat)) DYED.set(mat, new Map()); const m = DYED.get(mat);
  if (!m.has(hex)) { const t = new THREE.Material(); m.set(hex, Object.create(mat, { id: { value: t.id }, uuid: { value: t.uuid }, color: { value: new THREE.Color(hex) }, ...(mat.userData.glow ? { emissive: { value: new THREE.Color(hex) } } : {}) })); }
  return m.get(hex);
}
const RAWMAT = new WeakMap(), RAWTINT = new WeakMap(), RAWGEO = new WeakMap(), OWNGEO = new WeakMap(), matOf = (m) => RAWMAT.get(m) ?? m.material;
const onVerts = (m) => !!(matOf(m)?.vertexColors && m.geometry.attributes.color?.itemSize === 3);
const solidHex = (m) => { const a = matOf(m); if (!a?.color || Array.isArray(a) || a.isShaderMaterial) return null; const h = '#' + a.color.getHexString(); return a.userData.glow && h === '#ffffff' ? null : h; };   // white glints in eyes are not clay to paint
const lumpsOf = (m) => { for (let o = m; o; o = o.parent) if (o.lumps) return o.lumps.filter((l) => !l.glow).map((l) => { const c = l.color ?? '#ffffff'; return isHex(c) ? c : '#' + C.set(c).getHexString(); }); return null; };
const studyOf = (m) => study(m.geometry, lumpsOf(m));
const tintsOf = (im) => { if (!im.instanceColor) return null; if (!RAWTINT.has(im)) RAWTINT.set(im, Float32Array.from(im.instanceColor.array)); return RAWTINT.get(im); };
const tintHex = (im, i) => { const t = tintsOf(im); return t ? hexOf(t[i * 3], t[i * 3 + 1], t[i * 3 + 2]) : null; };

/* ---------- the set as a list of things ---------- */
const shown = (ob) => { for (let q = ob; q; q = q.parent) if (!q.visible) return false; return true; };
const isCrowd = (ob) => (typeof ob.place === 'function' && ob.isGroup) || ob.isInstancedMesh;
const skip = (ob) => ob.isLight || ob.isCamera || ob.userData.backdrop || ob.userData.table || ob.userData.edit;
const WORLDS = new WeakMap();

function print(parts) { let h = 2166136261; for (const s of parts) for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); }
// The fingerprint of a shape: the lumps it was written as, without their colours, so neither a recolour nor a better kit changes it.
const ink = new Set(['color', 'glow', 'detail', 'geo']);
const write = (v) => (typeof v === 'number' ? String(r3(v) + 0) : Array.isArray(v) ? '[' + v.map(write).join() + ']' : v && typeof v === 'object' ? Object.keys(v).filter((k) => !ink.has(k)).sort().map((k) => k + ':' + write(v[k])).join(';') : String(v));
function shapeOf(ob, stop) {
  const parts = [], walk = (o, told) => {
    if (o !== ob && (stop.has(o) || skip(o))) return;
    if (o.lumps) { parts.push(...o.lumps.map((l) => write(l) + '|')); told = true; }
    else if (o.isMesh && !told) { const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); const s = g.boundingBox.getSize(new V3()); parts.push('m' + [s.x, s.y, s.z].map((v) => v.toPrecision(2)).join()); }
    o.children.forEach((c) => walk(c, told));
  };
  walk(ob, false); return print(parts);
}

function world(stage) {
  if (WORLDS.has(stage)) return WORLDS.get(stage);
  const W = { stage, S: { things: [] }, things: [], byOb: new Map(), twins: new Map(), raw: false, spot: new Map(), lost: [], attic: new THREE.Group(), mood: null, sound: '', painted: new WeakMap(), wet: new Set() };
  WORLDS.set(stage, W); W.attic.visible = false; const rigged = stage.rigged;
  const was = stage.t; stage.pose(0); stage.scene.updateMatrixWorld(true);            // everything is told apart by where it stands at the start
  const add = (ob) => { const T = { ob, n: W.things.length, name: ob.name || '', parent: ob.parent, edit: null, units: [], meshes: [], lights: [] }; W.things.push(T); W.byOb.set(ob, T); return T; };
  const visit = (ob) => {
    if (skip(ob)) return; let any = false; ob.traverse((k) => { if (k.isMesh || k.isPoints || k.isLine || k.isSprite) any = true; }); if (!any) return;
    // a plain group of living things (a flock) is its members, not one thing
    if (!ob.face && !ob.lumps && !ob.place && ob.isGroup && ob.children.filter((k) => k.face || k.tick).length > 1 && ob.children.every((k) => k.isGroup)) { ob.children.forEach(visit); return; }
    add(ob); const dig = (k) => { if (isCrowd(k)) { if (k !== ob) add(k).in = ob; return; } k.children.forEach(dig); }; dig(ob);
  };
  [...stage.scene.children].forEach(visit);
  const R = stage.options.radius;
  for (const T of W.things) {
    const { ob } = T; T.crowd = isCrowd(ob); T.late = !!ob.late;
    const inner = new Set(W.things.filter((o) => o.in === ob).map((o) => o.ob));
    (function walk(o) { if (o !== ob && (inner.has(o) || skip(o))) return; if (o.isMesh) T.meshes.push(o); o.children.forEach(walk); })(ob);
    if (T.crowd) {
      const nodes = new Map(); T.meshes.filter((m) => m.isInstancedMesh).forEach((m) => { const k = m === ob ? m : m.parent; nodes.set(k, [...(nodes.get(k) ?? []), m]); });
      let first = 0; for (const [node, ims] of nodes) { T.units.push({ T, node, ims, first, idx: node.idx, n: ims[0].count, rest: Float32Array.from(ims[0].instanceMatrix.array), raw: null, stands: new Map(), edits: new Map() }); first += ims[0].count; }
      T.count = first;
      const c = new V3(), lo = new V3(0, Infinity, 0); let k = 0;
      for (const u of T.units) for (let i = 0; i < u.n; i++) { const e = u.rest, o = i * 16 + 12; c.x += e[o]; c.z += e[o + 2]; lo.y = Math.min(lo.y, e[o + 1]); k++; }
      T.pivot = [r3(c.x / (k || 1)), r3(k ? lo.y : 0), r3(c.z / (k || 1))]; T.box = null;
    } else {
      const b = new THREE.Box3(), one = new THREE.Box3(); T.meshes.forEach((m) => { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); b.union(one.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld)); });
      const s = b.getSize(new V3()), p = new V3().setFromMatrixPosition(ob.matrixWorld); T.box = b;
      const inside = p.x > b.min.x - s.x * 0.05 && p.x < b.max.x + s.x * 0.05 && p.z > b.min.z - s.z * 0.05 && p.z < b.max.z + s.z * 0.05;
      if (!(ob.face && ob.head) && !inside && !b.isEmpty()) T.pivot = new V3((b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2).applyMatrix4(ob.matrixWorld.clone().invert()).toArray().map(r3);   // sculpted away from its own origin: turn it about its middle
      T.floor = s.y < 0.25 * Math.min(s.x, s.z) && Math.min(s.x, s.z) > R * 0.8;
    }
    T.home = ob.position.toArray().map(r3); T.size = T.box ? T.box.getSize(new V3()).toArray().map(r3) : undefined; T.shape = shapeOf(ob, inner);
  }
  const same = new Map(); for (const T of W.things) { const k = T.name + '|' + T.shape; same.set(k, (same.get(k) ?? 0) + 1); } for (const T of W.things) T.of = same.get(T.name + '|' + T.shape);
  for (const l of stage.scene.children) if (l.isPointLight) {                        // a lamp's light goes where the lamp goes
    const p = l.position, near = W.things.filter((T) => T.box && !T.floor && Math.max(T.size[0], T.size[2]) < R * 0.8 && T.box.distanceToPoint(p) < stage.options.thumb * 0.8).sort((a, b) => a.size[0] * a.size[1] * a.size[2] - b.size[0] * b.size[1] * b.size[2])[0];
    if (near) { near.lights.push(l); hook(W, l, () => near.edit, near); }
  }
  for (const T of W.things) hook(W, T.ob, () => T.edit, T);
  // While the scene poses its things they must read as scene.js left them; from our tick on (the last of the scene's) they are edited.
  for (const k of ['seek', 'pose']) { const f = stage[k]; stage[k] = (t) => { W.raw = true; try { return f.call(stage, t); } finally { W.raw = false; } }; }
  stage.tick(() => { W.raw = false; W.twins.forEach((w) => w.sync?.()); for (const T of W.things) for (const u of T.units) if (u.dirty) settle(u); rigged?.place?.(stage.t); });   // rigs put up before Edit opened: set them again under what moved
  stage.pose(was); return W;
}

/* ---------- laying a change over a matrix: move + turn and size about the thing's own foot ---------- */
const A = new THREE.Matrix4(), B4 = new THREE.Matrix4(), Q = new V3(), UP = new V3(0, 1, 0), QT = new THREE.Quaternion(), K = new V3();
function warp(m, e, foot) {                                                           // m: the pose of this frame, in place
  const [x, y, z] = e.move ?? [0, 0, 0], k = e.size ?? 1;
  A.compose(Q.set(foot.x + x, foot.y + y, foot.z + z), QT.setFromAxisAngle(UP, (e.turn ?? 0) * D2R), K.set(k, k, k)).multiply(B4.makeTranslation(-foot.x, -foot.y, -foot.z));
  return m.premultiply(A);
}
const FOOT = new V3(), RAW = new THREE.Matrix4();
const footOf = (m, e) => (e.pivot ? FOOT.fromArray(e.pivot).applyMatrix4(m) : FOOT.setFromMatrixPosition(m));
function hook(W, ob, get, T) {
  const was = ob.updateMatrix;
  ob.updateMatrix = function () {
    was.call(this); const e = W.raw ? null : get(); if (!e) return;
    if (this.isLight && (e.hidden || e.gone)) { this.matrix.elements[13] -= 1e4; return; }
    warp(this.matrix, e, this === T.ob ? footOf(this.matrix, e) : footOf(RAW.compose(T.ob.position, T.ob.quaternion, T.ob.scale), e));
  };
}

/* ---------- crowds: a change to one copy ---------- */
const M = new THREE.Matrix4();
function watch(u) {                                                                    // keep what the scene asked for, next to what is drawn
  if (u.raw) return; const im = u.ims[0]; u.raw = Float32Array.from(im.instanceMatrix.array);
  if (typeof u.node.place === 'function') { const f = u.node.place; u.node.place = (fn) => { f(fn); u.raw.set(im.instanceMatrix.array); settle(u, true); return u.node; }; }
  else { const f = im.setMatrixAt; im.setMatrixAt = function (i, m) { f.call(this, i, m); u.raw.set(m.elements, i * 16); u.dirty = true; }; }
}
function settle(u, fresh = false) {
  u.dirty = false; if (!u.raw) return;
  for (const im of u.ims) { const a = im.instanceMatrix.array; if (!fresh) a.set(u.raw);
    u.edits.forEach((e, j) => { M.fromArray(u.raw, j * 16); if (e.hidden || e.gone || u.stands.has('c' + j)) { FOOT.setFromMatrixPosition(M); M.makeScale(1e-5, 1e-5, 1e-5).setPosition(FOOT); } else warp(M, e, footOf(M, e)); M.toArray(a, j * 16); });
    im.instanceMatrix.needsUpdate = true; im.boundingSphere = im.boundingBox = null; }
  u.stands.forEach((s) => { M.fromArray(u.raw, s.j * 16); warp(M, s.e, footOf(M, s.e)); s.group.visible = !s.e.hidden; s.meshes.forEach((m) => { m.matrix.copy(M); m.matrixWorldNeedsUpdate = true; }); });
}
// A copy with colours of its own, or a duplicate of one, cannot be drawn with its crowd: it gets a stand-in that moves with it.
function standIn(W, u, key, j, e) {
  if (!u.holder) {
    const h = u.holder = new THREE.Group(), { node } = u; h.userData.edit = true;
    h.updateMatrix = function () { node.updateMatrix(); this.matrix.copy(node.matrix); this.matrixWorldNeedsUpdate = true; };
    Object.defineProperty(h, 'visible', { get: () => node.visible, set() {} }); (node === u.T.ob ? u.T.ob.parent : node.parent).add(h);
  }
  let s = u.stands.get(key);
  if (!s) {
    const group = new THREE.Group(); group.userData.edit = true;
    const meshes = u.ims.map((im) => { const vc = onVerts(im), m = new THREE.Mesh(vc ? split(im.geometry, studyOf(im)) : im.geometry, matOf(im)); m.castShadow = im.castShadow; m.receiveShadow = im.receiveShadow; m.matrixAutoUpdate = false; m.userData.edit = true; m.like = im; group.add(m); return m; });
    u.holder.add(group); s = { key, j, group, meshes }; u.stands.set(key, s);
  }
  s.j = j; s.e = e; return s;
}

/* ---------- duplicates: a second set of meshes that takes every pose of the first ---------- */
function twinOf(W, T, e) {
  const pairs = [], to = new Map(), copy = (o) => {
    if (o !== T.ob && skip(o)) return null;
    const c = o.isInstancedMesh ? new THREE.InstancedMesh(o.geometry, matOf(o), o.count) : o.isMesh ? new THREE.Mesh(o.geometry, matOf(o)) : o.isPoints || o.isLine || o.isSprite ? o.clone(false) : new THREE.Group();
    if (o.isInstancedMesh) { const u = W.things.flatMap((t) => t.units).find((x) => x.ims.includes(o)); c.frustumCulled = false; c.unit = u; if (o.morphTargetInfluences) c.morphTargetInfluences = [0, 0, 0]; if (tintsOf(o)) c.instanceColor = new THREE.InstancedBufferAttribute(Float32Array.from(tintsOf(o)), 3); }
    if (o.isMesh && onVerts(o)) c.geometry = split(o.geometry, studyOf(o));
    Object.assign(c, { name: o.name, castShadow: o.castShadow, receiveShadow: o.receiveShadow, renderOrder: o.renderOrder, lumps: o.lumps, mat: o.mat, like: o }); c.frustumCulled &&= o.frustumCulled; if (o.userData.kind) c.userData.kind = o.userData.kind;
    pairs.push([o, c]); to.set(o, c); o.children.forEach((k) => { const n = copy(k); if (n) c.add(n); }); return c;
  };
  const root = copy(T.ob), t = { T, e, root, meshes: [] };
  for (const k of ['face', 'head', 'body']) if (to.has(T.ob[k])) root[k] = to.get(T.ob[k]);   // so the checks still count it as one of the cast
  if (T.ob.arms) root.arms = true; if (T.name) root.name = T.name + ' copy';
  root.userData.edit = true; root.traverse((m) => { if (m.isMesh) t.meshes.push(m); });
  t.sync = () => pairs.forEach(([a, b]) => {
    b.position.copy(a.position); b.rotation.copy(a.rotation); b.quaternion.copy(a.quaternion); b.scale.copy(a.scale); b.visible = a.visible;
    if (b.isInstancedMesh) { const u = b.unit; if (u?.raw) { if (b.instanceMatrix === a.instanceMatrix || b.instanceMatrix.count !== a.count) b.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(a.count * 16), 16); b.instanceMatrix.array.set(u.raw); b.instanceMatrix.needsUpdate = true; } else b.instanceMatrix = a.instanceMatrix; b.boundingSphere = b.boundingBox = null; }
  });
  hook(W, root, () => t.e, { ob: root }); t.sync(); T.parent.add(root); return t;
}

/* ---------- finding a thing again ---------- */
const away = (a, b) => (a && b ? Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) : Infinity);
function find(W, on) {
  const tol = Math.max(0.03, W.stage.options.thumb * 0.5), named = W.things.filter((T) => T.name === on.name);
  if (on.name && named.length === 1) return named[0];                                  // a name nobody else has is enough
  const same = named.filter((T) => T.shape === on.shape), near = same.filter((T) => away(T.home, on.at) < tol);
  if (near.length === 1) return near[0];
  if (near.length > 1) return near.find((T) => T.n === on.n) ?? null;                  // twins on one spot: only the same place in the build order is sure
  if (same.length === 1 && on.of === 1) return same[0];                                // the only one of its shape, then and now: scene.js moved it
  if (same.length) return null;
  const like = (T) => (T.size && on.box ? T.size.every((v, i) => Math.abs(v - on.box[i]) < 0.15 * Math.max(v, on.box[i]) + 0.02) : T.crowd && !!on.copyAt);
  const alike = named.filter((T) => away(T.home, on.at) < tol && T.n === on.n && like(T));   // its shape was touched up in scene.js, but it stands where it stood and is as big
  return alike.length === 1 ? alike[0] : null;
}
function findCopy(W, T, on) {                                                          // -> { u, j } or null
  if (!T.crowd) return null; const tol = Math.max(0.03, W.stage.options.thumb * 0.35); let hit = null, best = tol, next = Infinity;
  for (const u of T.units) for (let j = 0; j < u.n; j++) { const o = j * 16 + 12, d = away([u.rest[o], u.rest[o + 1], u.rest[o + 2]], on.copyAt), id = numberOf(u, j); if (id === on.copy && d < tol) return { u, j }; if (d < best) { next = best; best = d; hit = { u, j }; } else if (d < next) next = d; }
  return hit && next > best * 2 + 0.01 ? hit : null;
}
const numberOf = (u, j) => (u.idx ? u.idx[j] : u.first + j);
const keyOf = (t) => t.T.n + (t.u ? ':' + numberOf(t.u, t.j) : '') + (t.twin ? '~' + t.twin : '');
function idOf(t) {
  const { T } = t, on = { name: T.name, shape: T.shape, n: T.n, of: T.of, at: T.home }; if (T.size) on.box = T.size;
  if (t.u) { const o = t.j * 16 + 12, r = t.u.rest; on.copy = numberOf(t.u, t.j); on.copyAt = [r3(r[o]), r3(r[o + 1]), r3(r[o + 2])]; }
  return on;
}

/* ---------- making the set match the saved edits ---------- */
const describe = (on) => (on.name || (on.copy !== undefined ? 'one of a crowd' : 'an unnamed piece')) + ` at ${(on.copyAt ?? on.at).map((v) => Math.round(v * 10) / 10).join(', ')}`;
function put(W, live = false) {                                                        // live: mid-drag, so colours that did not change are not looked at twice
  const { S, stage } = W, ones = new Map(), twins = new Map(), copies = new Map(); W.lost = []; W.where = new Map();
  for (const e of S.things) {
    const k = JSON.stringify(e.on); if (!W.spot.has(k)) { const T = find(W, e.on); W.spot.set(k, T && (e.on.copy === undefined ? { T } : ((c) => c && { T, ...c })(findCopy(W, T, e.on)))); }
    const at = W.spot.get(k); if (!at || (at.T.crowd && e.on.copy === undefined && e.on.copyAt)) { W.lost.push(e); continue; }
    const t = { ...at, twin: e.twin }, key = keyOf(t); if (W.where.has(key)) continue; W.where.set(key, { e, t });
    if (t.u) copies.set(key, { e, t }); else if (t.twin) twins.set(key, { e, t }); else ones.set(t.T, e);
  }
  const { attic } = W;
  for (const T of W.things) {
    const e = ones.get(T) ?? null, off = !!(e?.hidden || e?.gone), tops = [T.ob, ...T.units.filter((u) => u.node === T.ob && u.holder).map((u) => u.holder)];
    if (e !== T.edit) { T.edit = e; if (!T.ob.matrixAutoUpdate) { T.ob.updateMatrix(); T.ob.updateMatrixWorld(true); } }
    if (off !== !!T.off) {                                                             // out of the set altogether: nothing draws, lights, counts or exports it
      if (off) { T.slot = T.parent.children.indexOf(T.ob); attic.add(...tops); }
      else { T.parent.add(...tops); const l = T.parent.children, i = l.indexOf(T.ob); l.splice(i, 1); l.splice(Math.min(T.slot, l.length), 0, T.ob); }
      T.off = off;
    }
    for (const u of T.units) u.want = new Map();
  }
  W.twins.forEach((t, k) => { if (!twins.has(k)) { t.root.removeFromParent(); W.twins.delete(k); } });
  twins.forEach(({ e, t }, k) => { if (!W.twins.has(k)) W.twins.set(k, twinOf(W, t.T, e)); const w = W.twins.get(k); w.e = e; if (e.hidden) w.root.removeFromParent(); else if (!w.root.parent) t.T.parent.add(w.root); });
  copies.forEach(({ e, t }) => t.u.want.set(t.twin ? 't' + t.twin : 'c' + t.j, { e, j: t.j, twin: !!t.twin }));
  for (const T of W.things) for (const u of T.units) {
    if (!u.want.size && !u.raw) continue; watch(u); u.edits.clear();
    u.stands.forEach((s, k) => { const w = u.want.get(k); if (!w || (!w.twin && !w.e.colors)) { s.group.removeFromParent(); u.stands.delete(k); (u.old ??= new Map()).set(k + '/' + s.j, s); } });
    u.want.forEach((w, k) => { if (!w.twin) u.edits.set(w.j, w.e); if (w.twin || (w.e.colors && !w.e.gone)) { const o = u.old?.get(k + '/' + w.j); if (o) { u.old.delete(k + '/' + w.j); u.stands.set(k, o); u.holder.add(o.group); } standIn(W, u, k, w.j, w.e); } });
    settle(u);
  }
  paint(W, ones);
  const mood = S.mood ?? null; if (mood !== W.mood) { stage.mood(mood ?? W.mood0, true); W.mood = mood; }
  const mix = JSON.stringify(S.sound ?? {}); if (mix !== W.sound && (W.sound || mix !== '{}')) { if (stage.sound?.active) stage.sound.mix?.({ music: 1, ambience: 1, cues: 1, voices: 1, ...S.sound }); W.sound = mix; }
  if (!live) stage.editNotes = W.lost.map((e) => `an edit no longer finds its thing and was left out: ${describe(e.on)}`);
  return W;
}
function paint(W, ones) {
  const { S } = W, done = (key, f) => { const k = f?.key ?? ''; if ((W.painted.get(key) ?? '') === k) return true; W.painted.set(key, k); return false; };
  const floor = [];
  for (const T of W.things) {
    const e = ones.get(T), f = mapper(e?.colors, S.colors); if (T.floor && e?.colors) floor.push(e.colors);
    if (!done(T, f)) T.meshes.forEach((m) => colour(W, m, f, T));
    for (const u of T.units) u.stands.forEach((s) => { const g = mapper(s.e.colors, S.colors); if (!done(s, g) || !s.drawn) { s.drawn = true; s.meshes.forEach((m) => colour(W, m, g, s, tintsOf(m.like) && tintHex(m.like, s.j))); } });
  }
  W.twins.forEach((t) => { const f = mapper(t.e.colors, S.colors); if (!done(t, f)) t.meshes.forEach((m) => colour(W, m, f, t)); });
  const f = mapper(...floor, S.colors);                                                // the clay rim and spare lumps on the desk wear the ground's colours
  if (W.rim || f) { W.rim ??= W.stage.scene.children.filter((m) => m.userData.table).flatMap((o) => { const l = []; o.traverse((m) => { if (m.isMesh && m.material.isMeshPhysicalMaterial && onVerts(m)) l.push(m); }); return l; });
    if (!done(W.rim, f)) { const ground = [...new Set(W.things.filter((T) => T.floor).flatMap((T) => T.meshes.filter(onVerts).flatMap((m) => studyOf(m).hexes)))];
      if (ground.length) W.rim.forEach((m) => { if (!STUDY.has(m.geometry) && !lumpsOf(m)) study(m.geometry, ground.slice(0, 200)); colour(W, m, f, W.rim); }); } }
}
function colour(W, m, f, who, tint = null) {
  if (onVerts(m)) {
    if (!RAWGEO.has(m)) RAWGEO.set(m, m.geometry); const made = RAWGEO.get(m), s = STUDY.get(made) ?? studyOf(m);   // the shape as it was made is never written to: others may share it, or have packed it up for speed
    if (!f && !tint) m.geometry = made; else { if (m.geometry === made) m.geometry = OWNGEO.get(m) ?? split(made, s); OWNGEO.set(m, m.geometry); writeColours(m.geometry, s, f, tint); } W.wet.add(m);
    if (m.instanceColor && !tint) { const raw = RAWTINT.get(m.like ?? m) ?? tintsOf(m), a = m.instanceColor.array; a.set(raw); if (f && s.hexes.some(pale)) for (let i = 0; i < raw.length; i += 3) { const h = hexOf(raw[i], raw[i + 1], raw[i + 2]), to = f(h); if (to !== h) a.set(lin(to), i); } m.instanceColor.needsUpdate = true; }
  } else { const h = solidHex(m); if (!h) return; if (!RAWMAT.has(m)) RAWMAT.set(m, m.material); const to = f ? f(h) : h; m.material = to === h ? RAWMAT.get(m) : dyed(RAWMAT.get(m), to); if (to === h) delete m.userData.alone; else m.userData.alone = true; }
  m.uuid = THREE.MathUtils.generateUUID();                                             // the bounce light tells pieces apart by this: a new one makes it look again
}
// how much of the surface each clay covers, from a few thousand of its triangles: a window frame has more points than the wall round it
function cover(geo, s) {
  if (s.cover) return s.cover; const p = geo.attributes.position.array, ix = geo.index?.array, n = Math.floor((ix ? ix.length : p.length / 3) / 3), step = Math.max(1, Math.floor(n / 4000)), out = s.hexes.map((h, i) => (s.count[i] ? 1e-6 : 0));
  for (let t = 0; t < n; t += step) {
    const a = ix ? ix[t * 3] : t * 3, b = ix ? ix[t * 3 + 1] : t * 3 + 1, c = ix ? ix[t * 3 + 2] : t * 3 + 2, o = a * 3, q = b * 3, r = c * 3;
    const x = p[q] - p[o], y = p[q + 1] - p[o + 1], z = p[q + 2] - p[o + 2], u = p[r] - p[o], v = p[r + 1] - p[o + 1], w = p[r + 2] - p[o + 2]; out[s.a[a]] += Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u) * 0.5 * step;
  }
  return (s.cover = out);
}
// the clays of one thing: Map(hex in scene.js -> how much of it)
function clays(t) {
  const w = new Map(), add = (h, k) => h && w.set(h, (w.get(h) ?? 0) + k), ms = t.u ? t.u.ims : t.T.meshes;
  for (const m of ms) {
    if (!onVerts(m)) { const h = solidHex(m); if (!h) continue; if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); add(h, (m.geometry.boundingSphere.radius * Math.max(m.scale.x, m.scale.y, m.scale.z)) ** 2 * 4 * (m.isInstancedMesh && !t.u ? m.count : 1)); continue; }
    const s = studyOf(m), tints = tintsOf(m), white = s.hexes.some(pale);
    const area = cover(m.geometry, s), many = m.isInstancedMesh && !t.u ? m.count : 1, plain = s.hexes.reduce((a, h, i) => a + (pale(h) ? area[i] : 0), 0);
    s.hexes.forEach((h, i) => { if (s.count[i] && !(tints && pale(h))) add(h, area[i] * many); });
    if (tints && white) { if (t.u) add(tintHex(m, t.j), plain); else for (let i = 0; i < m.count; i++) add(tintHex(m, i), plain); }
  }
  return w;
}

// apply(stage, edits): called by mount() before the first picture. A bad file can never stop a scene from opening.
export function apply(stage, edits) {
  try {
    const W = world(stage); const asked = own(MOODS, new URLSearchParams(location.search).get('mood') ?? '');
    W.mood0 ??= asked ? stage.options.mood : stage.moodName; W.S = clean(edits, stage.options.radius * 8); if (asked) W.mood = W.S.mood ?? null;   // ?mood= (a capture's --mood) wins
    put(W);
    stage.editNotes.forEach((n) => console.warn('clay-edit: ' + n)); return stage.editNotes;
  } catch (e) { console.warn('clay-edit: the saved edits could not be used (' + e.message + ')'); return []; }
}

/* ---------- the outline ---------- */
class Halo extends Pass {
  constructor() {
    super(); this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false; this.list = [];
    this.white = new THREE.MeshBasicMaterial({ color: '#fff', side: THREE.DoubleSide, fog: false, toneMapped: false });
    this.mask = new THREE.WebGLRenderTarget(2, 2);
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tPic: { value: null }, tMask: { value: null }, uPx: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `uniform sampler2D tPic, tMask; uniform vec2 uPx; varying vec2 u;
        void main(){ vec4 c = texture2D(tPic, u); float m = texture2D(tMask, u).r, a = 0., b = 0.;
          for (int i = 0; i < 16; i++) { float t = float(i) * .3926991; vec2 d = vec2(cos(t), sin(t)) * uPx; a = max(a, texture2D(tMask, u + d).r); b = max(b, texture2D(tMask, u + d * 1.75).r); }
          c.rgb = mix(c.rgb, vec3(1., .98, .95), b * (1. - m)); c.rgb = mix(c.rgb, vec3(.478, .361, 1.), a * (1. - m)); gl_FragColor = vec4(c.rgb, 1.); }`,
    }));
  }
  setSize(w, h) { const k = Math.min(1, 1400 / Math.max(w, h)); this.mask.setSize(Math.ceil(w * k), Math.ceil(h * k)); this.size = [w, h]; }
  // what to draw round: [{ mesh, j }], j: one instance of a crowd
  set(list) {
    this.scene.clear();
    this.list = list.map(({ mesh, j }) => { const all = mesh.isInstancedMesh && j === undefined, p = all ? new THREE.InstancedMesh(mesh.geometry, this.white, mesh.count) : new THREE.Mesh(mesh.geometry, this.white);
      p.frustumCulled = false; p.matrixAutoUpdate = false; this.scene.add(p); return { mesh, j, p }; });
  }
  follow() { for (const { mesh, j, p } of this.list) { p.visible = shown(mesh) && live(mesh, this.root); if (mesh.morphTargetInfluences) p.morphTargetInfluences = mesh.morphTargetInfluences; p.geometry = mesh.geometry; if (p.isInstancedMesh) p.instanceMatrix = mesh.instanceMatrix; p.matrixWorld.copy(mesh.matrixWorld); if (j !== undefined) p.matrixWorld.multiply(M.fromArray(mesh.instanceMatrix.array, j * 16)); } }
  render(r, wb, rb) {
    this.follow(); const was = r.getRenderTarget(), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
    r.setRenderTarget(this.mask); r.setClearColor(0, 0); r.clear(); if (this.list.length) r.render(this.scene, this.camera); r.setClearColor(cc, ca);
    const q = this.quad.material.uniforms, s = Math.max(1.5, Math.min(...this.size) / 420); q.tPic.value = rb.texture; q.tMask.value = this.mask.texture; q.uPx.value.set(s / this.size[0], s / this.size[1]);
    r.setRenderTarget(this.renderToScreen ? null : wb); this.quad.render(r); r.setRenderTarget(was);
  }
  dispose() { this.mask.dispose(); }
}
const live = (ob, root) => { let q = ob; while (q.parent) q = q.parent; return q === root; };

/* ---------- the drawer ---------- */
const CSS = `.ce .ce-pick{flex:1 1 150px;min-width:0;max-width:300px;text-overflow:ellipsis}
.ce-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}
.ce-do{display:flex;flex-wrap:wrap;gap:8px;margin-left:auto}
.ce-sws{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.cd button.ce-sw{width:36px;min-height:36px;padding:0;border-radius:50%;box-shadow:inset 0 0 0 2px #fffaf3,0 0 0 1px #35204a40;position:relative;flex:none}
.cd button.ce-sw[aria-pressed=true]{box-shadow:inset 0 0 0 3px #fffaf3,0 0 0 3px #7a5cff}
.cd button.ce-sw.ce-new::after{content:'';position:absolute;right:-1px;top:-1px;width:11px;height:11px;border-radius:50%;background:#7a5cff;box-shadow:0 0 0 2px #fffaf3}
.ce output{min-width:40px;font-variant-numeric:tabular-nums;color:#352a40}.ce .cd-len output{min-width:52px}
.ce-any{position:relative;min-height:36px;padding:6px 12px;border-radius:10px;background:#35204a0f;cursor:pointer;color:#352a40!important;font-weight:500!important}
.ce-any:hover{background:#35204a1c}.ce-any:focus-within{outline:3px solid #7a5cff;outline-offset:2px}.ce-any input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
.ce-list{display:flex;flex-direction:column;gap:2px;max-height:min(30vh,220px);overflow:auto;width:100%}
.ce-list>div{display:flex;align-items:center;gap:8px;padding:2px 4px 2px 8px;border-radius:10px}.ce-list>div:hover{background:#35204a0d}.ce-list span{flex:1;min-width:0}.ce-list small{color:#6d6078;font-weight:400;font-size:13px}
.ce-tag{position:fixed;z-index:5;transform:translate(-50%,-100%);margin-top:-10px;padding:3px 9px;border-radius:8px;background:#352a40;color:#fffaf3;font:500 13px/1.4 system-ui,sans-serif;pointer-events:none;white-space:nowrap;max-width:60vw;overflow:hidden;text-overflow:ellipsis}
.ce-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.ce [hidden],.ce-tag[hidden]{display:none!important}
@media (max-width:640px){.ce{max-height:56vh;overflow:auto}.ce .ce-pick{max-width:none}.ce .cd-insp{gap:6px}.ce-sws{flex:1 1 180px;flex-wrap:nowrap;overflow-x:auto;padding:4px;margin:-4px;min-width:0;max-width:100%;scrollbar-width:none}.ce .cd-insp>.cd-sep{display:none}.ce-do{margin:0;gap:6px}.ce label.ce-slide{flex:1 1 140px}.ce label.ce-slide input[type=range]{flex:1;min-width:40px;width:40px}.ce output{min-width:34px}.ce button{padding:6px 10px}}`;
const cap = (s) => s[0].toUpperCase() + s.slice(1).replace(/-/g, ' '), noun = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

export function editor(stage, { onClose } = {}) {
  if (stage._editor) return stage._editor;
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const btn = (label, icon, on, cls = '') => { const b = el('button', { type: 'button', className: cls, title: label, onclick: on }); b.setAttribute('aria-label', label); if (icon) { b.innerHTML = ICON[icon]; b.classList.add('cd-icon'); } else b.textContent = label; return b; };
  for (const [id, css] of [['cd-css', DRAWER], ['ce-css', CSS]]) if (!document.getElementById(id)) document.head.append(el('style', { id, textContent: css }));

  const W = world(stage), canvas = stage.renderer.domElement, { radius: R, thumb } = stage.options, coarse = matchMedia('(pointer:coarse)').matches;
  W.mood0 ??= stage.options.mood; stage.direction ??= {};
  let S = W.S, sel = [], view = '', adding = false, gone = false, before = null, dirty = false, warm = false;   // view: '' | 'colour' | 'list'
  let colourAt = null;                                                                  // { t: target or null for the whole scene, hex }
  const past = [], future = [];
  const was = { mode: stage.camMode, shot: stage.shotNow, playing: stage.playing, controls: stage.controls.enabled };
  const soft = stage.options.focus; stage.options.focus = soft * 0.25;                   // a nearly sharp lens while editing: you cannot click what you cannot see
  const packed = stage.batch?.on; if (packed) stage.batch.stop(); W.wet.clear();         // a kit that draws many models in one call: one by one while they change
  stage.playing = false; stage.free(stage.view); stage.controls.enabled = true;

  /* names */
  const main = (t) => { const f = families(clays(t)); return f.length ? colourName(f[0].hex) : ''; }, called = new Map();
  const propOf = (ob) => ob.userData.prop ?? ob.children.find((c) => c.userData.prop)?.userData.prop, many = new Map(), nth = new Map();   // ready-made props know what they are
  const kindName = (T) => { const { ob } = T; return T.name ? cap(T.name) : ob.userData.kind ? cap(ob.userData.kind) : ob.face && ob.head ? (ob.arms ? 'Person' : 'Animal') : T.late ? 'Weather' : propOf(ob) ? cap(propOf(ob)) : T.crowd ? 'Crowd' : T.floor ? 'Ground' : 'Piece'; };
  for (const T of W.things) if (!T.name) many.set(kindName(T), (many.get(kindName(T)) ?? 0) + 1);
  for (const T of W.things) { const k = kindName(T), no = T.name ? 0 : (nth.set(k, (nth.get(k) ?? 0) + 1), nth.get(k)), up = T.in && W.byOb.get(T.in); called.set(T, (up ? kindName(up) + ': ' : '') + (T.name ? k : `${k}${many.get(k) > 1 ? ' ' + no : ''}, ${main({ T })}`) + (T.crowd ? ` (${T.count})` : '')); }
  const nameOf = (t) => (t.u ? called.get(t.T).replace(/ \(\d+\)$/, '') + `, no. ${numberOf(t.u, t.j) + 1} of ${t.T.count}` : called.get(t.T)) + (t.twin ? ' (copy)' : '');

  /* the state: change it, show it, save it */
  const entry = (t) => W.where?.get(keyOf(t))?.e, BARE = (e) => !e.twin && !['move', 'turn', 'size', 'colors', 'hidden', 'gone'].some((k) => e[k] !== undefined);
  function ensure(t) { let e = entry(t); if (!e) { e = { on: idOf(t) }; if (!t.u && t.T.pivot) e.pivot = t.T.pivot; S.things.push(e); (W.where ??= new Map()).set(keyOf(t), { e, t }); } return e; }
  function set(t, k, v) { const e = ensure(t); const none = v === undefined || (k === 'turn' && !v) || (k === 'size' && v === 1) || (k === 'move' && !v.some(Boolean)) || (k === 'colors' && !Object.keys(v).length) || v === false; if (none) delete e[k]; else e[k] = v; }
  function show(live) { W.S = S; put(W, live); dirty = true; }
  function save() { S.things = S.things.filter((e) => !BARE(e)); const d = structuredClone(S); if (!d.things.length) delete d.things; if (Object.keys(d).length) stage.direction.edits = d; else delete stage.direction.edits; remember(stage); }
  function edit(fn) { past.push(before ?? JSON.stringify(S)); before = null; if (past.length > 200) past.shift(); future.length = 0; fn?.(); save(); show(); settleSel(); warm = true; draw(); }
  function slide(fn) { before ??= JSON.stringify(S); fn(); show(true); if (view === 'colour') ring(); }                 // while a slider or a drag moves; edit() ends it
  function travel(from, to) { if (!from.length) return; to.push(JSON.stringify(S)); S = JSON.parse(from.pop()); save(); show(); settleSel(); warm = true; draw(); }
  const undo = () => travel(past, future), redo = () => travel(future, past);
  const ok = (t) => { const e = entry(t); return t.twin ? !!e && !e.hidden : !(e?.hidden || e?.gone || t.u && (entry({ T: t.T })?.hidden || entry({ T: t.T })?.gone)); };
  function settleSel() { sel = sel.filter(ok); if (view === 'colour' && colourAt?.t && !sel.some((t) => keyOf(t) === keyOf(colourAt.t))) view = ''; ring(); }

  /* what is chosen */
  const same = (a, b) => keyOf(a) === keyOf(b), flat = (t) => !t.u && t.T.floor;
  function meshesOf(t) {
    if (t.twin && !t.u) return W.twins.get(keyOf(t))?.meshes.map((mesh) => ({ mesh })) ?? [];
    if (t.u) { const s = t.u.stands.get(t.twin ? 't' + t.twin : 'c' + t.j); return s ? s.meshes.map((mesh) => ({ mesh })) : t.u.ims.map((mesh) => ({ mesh, j: t.j })); }
    return [...t.T.meshes.map((mesh) => ({ mesh })), ...W.things.filter((o) => o.in === t.T.ob).flatMap((o) => o.meshes.map((mesh) => ({ mesh }))), ...t.T.units.flatMap((u) => [...u.stands.values()].filter((s) => s.key[0] === 'c').flatMap((s) => s.meshes.map((mesh) => ({ mesh }))))];
  }
  const halo = new Halo(); halo.root = stage.scene; halo.camera = stage.camera;
  const ring = () => { halo.set(sel.flatMap(meshesOf)); dirty = true; };
  function choose(list) { sel = list; view = ''; colourAt = null; ring(); draw(); say.textContent = sel.length ? sel.map(nameOf).join(' and ') + ' selected' : 'Nothing selected'; }

  /* ---- pieces of the drawer */
  const root = el('div', { className: 'cd ce cd-out' }); root.setAttribute('role', 'region'); root.setAttribute('aria-label', 'Edit');
  const say = el('span', { className: 'ce-sr' }); say.setAttribute('role', 'status');
  const playB = btn('Play', 'play', () => toggle()), undoB = btn('Undo', 'undo', undo), redoB = btn('Redo', 'redo', redo), closeB = btn('Close Edit', 'close', () => close());
  const list = el('select', { className: 'ce-pick' }); list.setAttribute('aria-label', 'What to edit');
  const changesB = btn('Changes', null, () => { view = view === 'list' ? '' : 'list'; draw(); }), status = el('span', { className: 'cd-status' });
  const head = el('div', { className: 'cd-row' }, playB, el('span', { className: 'cd-title cd-wide', textContent: 'Edit' }), list, el('span', { className: 'cd-grow cd-wide' }), status, changesB, undoB, redoB, closeB);
  const insp = el('div', { className: 'cd-insp' }), tag = el('div', { className: 'ce-tag', hidden: true });
  tag.setAttribute('aria-hidden', 'true'); root.append(head, insp, say); document.body.append(root, tag);
  requestAnimationFrame(() => root.classList.remove('cd-out'));
  const toggle = () => { stage.playing = !stage.playing; };
  list.onchange = () => { const v = list.value; if (v === 'all') choose([]); else if (v !== 'many') choose([picks.get(v)]); };
  const picks = new Map();
  function fill() {
    picks.clear(); const opt = (v, t) => el('option', { value: v, textContent: t }), o = [opt('all', 'The whole scene')];
    if (sel.length > 1) o.push(opt('many', `${sel.length} things`));
    const add = (t) => { const k = keyOf(t); if (picks.has(k) || !ok(t)) return; picks.set(k, t); o.push(opt(k, nameOf(t))); };
    W.things.forEach((T) => add({ T })); W.where?.forEach(({ t }) => { if (t.twin) add(t); }); sel.forEach(add);
    list.replaceChildren(...o); list.value = !sel.length ? 'all' : sel.length > 1 ? 'many' : keyOf(sel[0]);
  }
  const slider = (label, min, max, step, value, text, live, end) => {
    const i = el('input', { type: 'range', min, max, step, value }), out = el('output', { textContent: text(value) }); i.setAttribute('aria-label', label); i.setAttribute('aria-valuetext', text(value));
    i.oninput = () => { out.textContent = text(+i.value); i.setAttribute('aria-valuetext', out.textContent); live(+i.value); }; i.onchange = () => end(+i.value); return el('label', { className: 'ce-slide' }, label, i, out);
  };
  const told = () => { const n = new Map(); return (s) => { const k = (n.get(s) ?? 0) + 1; n.set(s, k); return k > 1 ? `${s} ${k}` : s; }; };   // 'orange', 'orange 2': no two swatches share a name
  const swatch = (hex, label, on, pressed, changed) => { const b = btn(label, null, on, 'ce-sw' + (changed ? ' ce-new' : '')); b.textContent = ''; b.style.backgroundColor = hex; if (pressed !== undefined) b.setAttribute('aria-pressed', String(pressed)); return b; };

  let pal = null;                                                                     // every clay in the set, the most used first
  function palette() {
    if (pal) return pal; const w = new Map(); for (const T of W.things) if (!T.late) clays({ T }).forEach((k, h) => w.set(h, (w.get(h) ?? 0) + Math.sqrt(k)));
    return (pal = families(w).slice(0, 18));
  }
  const now = (t, hex) => (mapper(t && entry(t)?.colors, S.colors)?.(hex) ?? hex);
  const familiesOf = (t) => families(clays(t)).slice(0, 10);

  function draw() {
    if (gone) return; const inside = root.contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') : null;
    fill(); undoB.disabled = !past.length; redoB.disabled = !future.length;
    const n = S.things.filter((e) => !BARE(e)).length + Object.keys(S.colors ?? {}).length + (S.mood ? 1 : 0) + (S.sound ? 1 : 0); changesB.textContent = n ? `Changes (${n})` : 'Changes'; changesB.disabled = !n && view !== 'list'; changesB.setAttribute('aria-pressed', String(view === 'list'));
    insp.replaceChildren(...(view === 'list' ? changes() : view === 'colour' && colourAt ? chooser() : sel.length ? thing() : scene()));
    if (inside && !root.contains(document.activeElement)) [...root.querySelectorAll('button,input,select')].find((b) => b.getAttribute('aria-label') === inside && !b.disabled)?.focus({ preventScroll: true });   // redrawing must not lose the keyboard's place
  }
  const tap = coarse ? 'Tap' : 'Click';
  function scene() {
    const nth = told();
    const out = [el('span', { className: 'cd-hint', textContent: `${tap} a thing in the picture to change it.` }), el('span', { className: 'cd-sep' }), el('span', { className: 'cd-hint', textContent: 'Change a colour everywhere:' }),
      el('div', { className: 'ce-sws ce-palette' }, ...palette().map(({ hex }) => { const c = now(null, hex); return swatch(c, `Change ${nth(colourName(c))} everywhere`, () => { colourAt = { t: null, hex }; view = 'colour'; draw(); }, undefined, c !== hex); })), el('span', { className: 'cd-sep' })];
    const mood = el('select'); mood.setAttribute('aria-label', 'Time of day'); Object.keys(MOODS).forEach((m) => mood.append(el('option', { value: m, textContent: cap(m) }))); mood.value = stage.moodName;
    mood.onchange = () => edit(() => { if (mood.value === W.mood0) delete S.mood; else S.mood = mood.value; if (W.mood === (S.mood ?? null)) stage.mood(mood.value, true); }); out.push(mood);
    const snd = stage._sound?.active && stage._sound.mix?.(), pct = (v) => (v ? `${Math.round(v * 100)}%` : 'Off');
    if (snd) for (const [k, name] of [['music', 'Music'], ['ambience', 'Ambience'], ['cues', 'Sounds'], ['voices', 'Voices']]) if (snd.has[k]) out.push(slider(name, 0, 2, 0.1, S.sound?.[k] ?? 1, pct, () => {}, (v) => edit(() => { S.sound = { ...S.sound, [k]: v }; if (v === 1) delete S.sound[k]; if (!Object.keys(S.sound).length) delete S.sound; })));
    return out;
  }
  function thing() {
    const nth = told(), t = sel[0], one = sel.length === 1, e = entry(t) ?? {}, out = [], fixed = sel.some(flat);
    if (one && t.T.crowd && !t.twin) {
      const who = el('select'); who.setAttribute('aria-label', 'One copy or all of them'); who.append(...(t.u ? [el('option', { value: 'one', textContent: 'This one' })] : []), el('option', { value: 'all', textContent: `All ${t.T.count}` })); who.value = t.u ? 'one' : 'all';
      who.onchange = () => choose([{ T: t.T }]); out.push(who); if (!t.u) out.push(el('span', { className: 'cd-hint cd-wide', textContent: `${tap} one to change only that one.` }));
    }
    if (fixed) out.push(el('span', { className: 'cd-hint', textContent: 'The ground stays where it is. Its colours can change.' }));
    const turn0 = new Map(), size0 = new Map(); sel.forEach((x) => { turn0.set(x, entry(x)?.turn ?? 0); size0.set(x, entry(x)?.size ?? 1); });
    const wrapT = (a) => { const b = ((a % 360) + 540) % 360 - 180; return Math.round(b === -180 ? 180 : b); };
    const turn = (v) => sel.forEach((x) => set(x, 'turn', wrapT(one ? v : turn0.get(x) + v))), size = (v) => sel.forEach((x) => set(x, 'size', r3(lim((one ? 1 : size0.get(x)) * 2 ** v, 0.1, 10))));
    if (!fixed) out.push(slider('Turn', -180, 180, 5, one ? e.turn ?? 0 : 0, (v) => `${Math.round(v)}°`, (v) => slide(() => turn(v)), (v) => edit(() => turn(v))));
    if (!fixed) out.push(slider('Size', -2, 2, 0.05, one ? Math.log2(e.size ?? 1) : 0, (v) => `${(2 ** v).toFixed(2).replace(/\.?0+$/, '')}×`, (v) => slide(() => size(v)), (v) => edit(() => size(v))));
    if (!fixed) { const y = Math.round((e.move?.[1] ?? 0) * 100) / 100, up = el('output', { textContent: y ? (y > 0 ? '+' : '−') + Math.abs(y) : 'Height' }), low = btn('Lower', null, () => nudge(0, 0, -1)), hi = btn('Higher', null, () => nudge(0, 0, 1)); low.textContent = '−'; hi.textContent = '+'; out.push(el('span', { className: 'cd-len' }, low, up, hi)); }
    if (one) out.push(el('span', { className: 'cd-sep' }), el('div', { className: 'ce-sws' }, ...familiesOf(t).map(({ hex }) => { const c = now(t, hex); return swatch(c, `Change ${nth(colourName(c))}`, () => { colourAt = { t, hex }; view = 'colour'; draw(); }, undefined, c !== hex); })));
    const add = btn(adding ? 'Adding: tap another' : 'Select more', null, () => { adding = !adding; draw(); }); add.setAttribute('aria-pressed', String(adding)); add.title = 'Move several things together (or hold Shift and click)';
    const back = btn('Put it back', null, () => edit(() => sel.forEach((x) => { const i = entry(x); if (i && !x.twin) ['move', 'turn', 'size', 'colors', 'hidden', 'gone'].forEach((k) => delete i[k]); }))); back.disabled = !sel.some((x) => !x.twin && entry(x) && !BARE(entry(x)));
    out.push(el('div', { className: 'ce-do' }, add, ...(fixed ? [] : [btn('Duplicate', null, duplicate)]), btn('Hide', null, () => off('hidden')), btn('Delete', null, () => off('gone')), back));
    return out;
  }
  function chooser() {
    const nth = told(), { t, hex } = colourAt, c = now(t, hex), where = t ? nameOf(t) : 'everywhere';
    const dye = (to) => { const o = { ...(t ? entry(t)?.colors : S.colors) }; if (to && to !== hex) o[hex] = to; else delete o[hex]; if (t) set(t, 'colors', o); else if (Object.keys(o).length) S.colors = o; else delete S.colors; };
    const any = el('input', { type: 'color', value: c }); any.setAttribute('aria-label', 'Any colour'); let soon = 0;
    any.oninput = () => { if (!soon) soon = requestAnimationFrame(() => { soon = 0; if (before !== null || any.value !== c) slide(() => dye(any.value)); }); };
    any.onchange = () => { cancelAnimationFrame(soon); soon = 0; edit(() => dye(any.value)); };
    const back = btn('As it was', null, () => edit(() => dye(null))); back.disabled = !(t ? entry(t)?.colors : S.colors)?.[hex];
    return [el('span', { className: 'cd-title', textContent: t ? `Make this ${colourName(c)}` : `Make every ${colourName(c)}` }), swatchStill(c), el('div', { className: 'ce-sws ce-palette' }, ...palette().map((p) => { const to = now(null, p.hex); return swatch(to, `${cap(nth(colourName(to)))}, for ${where}`, () => edit(() => dye(to)), to === c); })),
      el('label', { className: 'ce-any' }, 'Any colour', any), el('span', { className: 'cd-grow' }), back, btn('Done', null, () => { view = ''; draw(); }, 'cd-main')];
  }
  const swatchStill = (c) => { const s = el('span', { className: 'ce-still' }); s.style.cssText = `width:20px;height:20px;border-radius:50%;box-shadow:0 0 0 1px #35204a40;background:${isHex(c) ? c : '#fff'}`; return s; };
  function changes() {
    const rows = [], row = (text, small, ...b) => rows.push(el('div', {}, el('span', {}, text, ' ', el('small', { textContent: small })), ...b));
    const lost = new Set(W.lost), put1 = (label, what, fn) => { const b = btn(label, null, () => edit(fn)); b.setAttribute('aria-label', `${label}: ${what}`); return b; };
    for (const e of S.things) {
      if (lost.has(e)) { row(describe(e.on).replace(/^./, (c) => c.toUpperCase()), 'not found in the scene any more, so left out', put1('Forget it', describe(e.on), () => { S.things.splice(S.things.indexOf(e), 1); })); continue; }
      const w = [...W.where.values()].find((x) => x.e === e); if (!w || BARE(e)) continue; const n = nameOf(w.t);
      const did = [e.twin && 'a duplicate', e.gone && 'deleted', e.hidden && 'hidden', e.move && 'moved', e.turn && 'turned', e.size && 'resized', e.colors && 'recoloured'].filter(Boolean).join(', ');
      const see = e.hidden ? [put1('Show', n, () => { delete e.hidden; })] : e.gone ? [] : [(() => { const b = btn('Select', null, () => choose([w.t])); b.setAttribute('aria-label', `Select: ${n}`); return b; })()];
      row(n, did, ...see, e.twin ? put1('Remove', n, () => { S.things.splice(S.things.indexOf(e), 1); }) : put1('Put it back', n, () => { S.things.splice(S.things.indexOf(e), 1); }));
    }
    for (const [a, b] of Object.entries(S.colors ?? {})) row(`Every ${colourName(a)}`, `now ${colourName(b)}`, put1('Put it back', `every ${colourName(a)}`, () => { delete S.colors[a]; if (!Object.keys(S.colors).length) delete S.colors; }));
    if (S.mood) row('Time of day', cap(S.mood), put1('Put it back', 'time of day', () => { delete S.mood; }));
    if (S.sound) row('Sound levels', Object.entries(S.sound).map(([k, v]) => `${k === 'cues' ? 'sounds' : k} ${Math.round(v * 100)}%`).join(', '), put1('Put it back', 'sound levels', () => { delete S.sound; }));
    if (!rows.length) return [el('span', { className: 'cd-hint', textContent: 'Nothing is changed: this is the set as it was made.' }), el('span', { className: 'cd-grow' }), btn('Done', null, () => { view = ''; draw(); }, 'cd-main')];
    return [el('div', { className: 'ce-list' }, ...rows), btn('Put everything back', null, () => edit(() => { S = { things: [] }; })), el('span', { className: 'cd-grow' }), btn('Done', null, () => { view = ''; draw(); }, 'cd-main')];
  }

  /* ---- doing things to what is chosen */
  const frameOf = (t) => (t.u ? t.u.node : t.T.parent).matrixWorld;
  const inFrame = (t, v) => { const m = new THREE.Matrix3().setFromMatrix4(frameOf(t)).invert(); return v.clone().applyMatrix3(m); };
  function middle(t) {                                                                // its foot on screen now, in the world
    const b = new THREE.Box3(), o = new THREE.Box3(); for (const { mesh, j } of meshesOf(t)) { if (mesh.isInstancedMesh && j === undefined) continue; if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox(); o.copy(mesh.geometry.boundingBox); if (j !== undefined) o.applyMatrix4(M.fromArray(mesh.instanceMatrix.array, j * 16)); b.union(o.applyMatrix4(mesh.matrixWorld)); }
    if (b.isEmpty()) { b.makeEmpty(); b.expandByPoint(new V3(...(t.T.pivot ?? [0, 0, 0])).applyMatrix4(t.T.ob.matrixWorld)); } return b;
  }
  const ray = new THREE.Raycaster(), floors = W.things.filter((T) => T.floor);
  function ground(x, z, y, climb) {                                                    // the top of the ground under (x, z), no higher than a step above y
    ray.set(new V3(x, y + climb, z), new V3(0, -1, 0)); ray.near = 0; ray.far = R * 4; let g = null;
    for (const T of floors) if (!T.off) for (const h of ray.intersectObjects(T.meshes, false)) if (g === null || h.point.y > g) g = h.point.y;
    return g;
  }
  // a move in progress: each thing keeps its own start, height follows the ground if it stands on it
  const grip = () => sel.filter((t) => t.u || !t.T.floor).map((t) => { const b = middle(t), c = b.getCenter(new V3()), g = ground(c.x, c.z, b.min.y, thumb * 0.6); return { t, from: entry(t)?.move ?? [0, 0, 0], x: c.x, y: b.min.y, z: c.z, g0: g, g, low: g !== null && b.min.y - g < Math.max(thumb * 3, R * 0.07) }; });
  function shift(hold, dx, dz, dy = 0) {
    for (const h of hold) {
      let up = dy; if (h.low && !dy) { const x = h.x + dx, z = h.z + dz, far = Math.hypot(x - (h.lx ?? h.x), z - (h.lz ?? h.z)), g = ground(x, z, h.g, thumb + far * 1.6); if (g !== null) { h.g = g; h.lx = x; h.lz = z; } up = h.g - h.g0; }
      const d = inFrame(h.t, new V3(dx, up, dz)); set(h.t, 'move', [h.from[0] + d.x, h.from[1] + d.y, h.from[2] + d.z].map((v) => r3(lim(v, -R * 8, R * 8))));
    }
  }
  function nudge(right, fwd, up = 0, big = false) {                                    // arrow keys: across and into the picture
    if (!sel.length) return; const s = thumb * (big ? 1 : 0.25), d = stage.camera.getWorldDirection(new V3()).setY(0).normalize();
    const x = (-d.z * right + d.x * fwd) * s, z = (d.x * right + d.z * fwd) * s; edit(() => shift(grip(), x, z, up * s));
  }
  function off(k) { const t = sel; edit(() => { for (const x of t) if (x.twin && k === 'gone') S.things = S.things.filter((e) => e !== entry(x)); else set(x, k, true); }); choose([]); say.textContent = t.map(nameOf).join(' and ') + (k === 'gone' ? ' deleted' : ' hidden'); }
  function duplicate() {
    if (sel.some(flat)) return;
    const made = [], d = stage.camera.getWorldDirection(new V3()).setY(0).normalize();
    const side = (b, w) => { const c = b.getCenter(new V3()), at = (k) => Math.abs(c.clone().add(new V3(-d.z * w * k, 0, d.x * w * k)).project(stage.camera).x); return at(1) < 0.9 || at(1) <= at(-1) ? w : -w; };   // to the right, or to the left if that would be out of the picture
    edit(() => { for (const t of sel) { const old = entry(t), b = middle(t), w = side(b, t.u || !t.T.crowd ? lim(Math.max(b.max.x - b.min.x, b.max.z - b.min.z) * 1.05, thumb * 0.5, R * 0.5) : thumb * 2), [h] = sel.length === 1 && !t.T.floor ? grip() : [null];
      const twin = 1 + S.things.reduce((a, e) => Math.max(a, e.twin ?? 0), 0), e = structuredClone(old ?? { on: idOf(t), ...(!t.u && t.T.pivot ? { pivot: t.T.pivot } : {}) }); delete e.hidden; delete e.gone; e.twin = twin; S.things.push(e);
      const n = { ...t, twin }; W.where.set(keyOf(n), { e, t: n }); made.push(n);
      if (h) { h.t = n; shift([h], -d.z * w, d.x * w); } else { const v = inFrame(t, new V3(-d.z * w, 0, d.x * w)), m = e.move ?? [0, 0, 0]; e.move = [m[0] + v.x, m[1] + v.y, m[2] + v.z].map(r3); } } });
    choose(made);
  }

  /* ---- the picture: click to choose, drag what is chosen, drag anything else to look around */
  const spot = (x, y) => { const r = canvas.getBoundingClientRect(); let { width: w, height: h } = r; const a = canvas.width / canvas.height; if (getComputedStyle(canvas).objectFit === 'contain') { if (w / h > a) w = h * a; else h = w / a; } return new THREE.Vector2((x - r.left - (r.width - w) / 2) / w * 2 - 1, 1 - (y - r.top - (r.height - h) / 2) / h * 2); };
  function targetOf(hit) {
    const { object: o, instanceId: i } = hit;
    for (const t of W.where?.values() ?? []) if (t.t.twin || t.t.u) { const ms = meshesOf(t.t); if (ms.some((m) => m.mesh === o && m.j === undefined)) return t.t; }
    for (let q = o; q; q = q.parent) { const T = W.byOb.get(q); if (T) { const u = T.units.find((k) => k.ims.includes(o)); return u && i !== undefined ? { T, u, j: i } : { T }; } } return null;
  }
  function cast(x, y) {
    const p = spot(x, y); if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1) return null; ray.setFromCamera(p, stage.camera); ray.near = stage.camera.near; ray.far = Infinity;
    const obs = []; (function walk(o) { if (!o.visible || o.isLight || o.userData.backdrop || o.late) return; if (o.isMesh) { if (o.isInstancedMesh) o.boundingSphere = null; obs.push(o); } o.children.forEach(walk); })(stage.scene);
    for (const h of ray.intersectObjects(obs, false)) { if (h.object.userData.table || tabled(h.object)) return null; const t = targetOf(h); if (t) return { t, p: h.point }; } return null;
  }
  const tabled = (o) => { for (let q = o; q; q = q.parent) if (q.userData.table) return true; return false; };
  function pick(x, y, finger) {                                                       // a fingertip is wide: if it lands on the ground, look around it. A mouse gets a little of the same help
    const h = cast(x, y); if (h && !h.t.T.floor) return h;
    for (const [r, need] of finger ? [[9, 1], [18, 1], [30, 5]] : [[5, 1], [14, 5], [26, 5]]) {   // need 5 of the 8: a gap in the thing, between the tubes of a bike
      const n = new Map(); for (let i = 0; i < 8; i++) { const k = cast(x + Math.cos(i * 0.785) * r, y + Math.sin(i * 0.785) * r); if (!k || k.t.T.floor) continue; const id = keyOf(k.t), c = (n.get(id) ?? 0) + 1; n.set(id, c); if (c >= need) return k; }
    } return h;
  }
  // a drag: the foot of the thing goes over its own level with the pointer. Seen nearly edge on, where a pixel is metres, it goes by the size of the picture instead
  function leash(F, x, y) {
    const cam = stage.camera, o = cam.position.clone(), to = F.clone().sub(o), D = to.length(), steep = Math.abs(to.y) / D, up = to.y > 0 ? 1 : -1, at = F.clone().project(cam), p0 = spot(x, y);
    const fwd = cam.getWorldDirection(new V3()).setY(0).normalize(), right = new V3(-fwd.z, 0, fwd.x), k = Math.tan(cam.fov * D2R / 2) * D;
    return (x, y) => {
      const q = spot(x, y).sub(p0); if (steep < 0.1 || Math.abs(at.z) > 1) return right.clone().multiplyScalar(q.x * k * cam.aspect).addScaledVector(fwd, q.y * k * 2.5);
      ray.setFromCamera(q.add(at), cam); const d = ray.ray.direction; return o.clone().addScaledVector(d, to.y / (up * Math.max(up * d.y, steep * 0.3))).sub(F).setY(0);   // near the horizon it is eased, so nothing flies off
    };
  }
  let down = null, drag = null;
  const press = (e) => {
    if (e.target !== canvas) return; if (drag) { e.stopPropagation(); e.preventDefault(); return; } if (down) { down = null; return; } if (e.button > 0) return;   // a second finger is the camera's
    document.activeElement?.blur?.(); down = { id: e.pointerId, x: e.clientX, y: e.clientY, more: e.shiftKey };
    if (!sel.length || e.shiftKey || e.ctrlKey || e.metaKey) return;
    const h = pick(e.clientX, e.clientY, e.pointerType === 'touch'); if (!h || (!h.t.u && h.t.T.floor)) return;
    const t = sel.find((s) => same(s, h.t) || (!s.u && !s.twin && !h.t.twin && (s.T === h.t.T || h.t.T.in === s.T.ob))); if (!t) return;
    e.stopPropagation(); e.preventDefault(); canvas.setPointerCapture(e.pointerId); const hold = grip(), own = hold.find((g) => g.t === t) ?? hold[0]; if (!own) return; drag = { to: leash(new V3(own.x, own.y, own.z), e.clientX, e.clientY), hold, moved: false };
  };
  const move = (e) => {
    if (!down || e.pointerId !== down.id) return; const far = Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5; if (far) down.far = true;
    if (!drag || (!far && !drag.moved)) return; e.stopPropagation(); drag.moved = true; canvas.style.cursor = 'grabbing'; const p = drag.to(e.clientX, e.clientY); slide(() => shift(drag.hold, p.x, p.z));
  };
  const lift = (e) => {
    if (!down || e.pointerId !== down.id) return; const d = down, g = drag; down = drag = null; canvas.style.cursor = '';
    if (g?.moved) { e.stopPropagation(); if (e.type === 'pointercancel') { S = JSON.parse(before); before = null; show(); ring(); draw(); } else edit(); return; }
    if (d.far || e.type === 'pointercancel') return;
    const h = pick(d.x, d.y, e.pointerType === 'touch');
    if (d.more || adding) { if (!h) return; const i = sel.findIndex((s) => same(s, h.t)); choose(i >= 0 ? sel.filter((_, k) => k !== i) : [...sel, h.t]); }
    else if (g && h && sel.length === 1 && h.t.u && !sel[0].u) choose([h.t]);             // all of a crowd is chosen: a click narrows it to one
    else if (!g || !h || sel.length > 1) choose(h ? [h.t] : []);
  };
  addEventListener('pointerdown', press, true); addEventListener('pointermove', move, true); addEventListener('pointerup', lift, true); addEventListener('pointercancel', lift, true);

  const keys = (e) => {
    if (gone || e.target.closest?.('input:not([type=range]),textarea')) return; const field = e.target.closest?.('input,select'), mod = e.ctrlKey || e.metaKey, k = e.key;
    const act = (f) => { e.preventDefault(); f(); };
    if (k === 'Escape') act(() => (view ? ((view = ''), draw()) : sel.length ? choose([]) : close()));
    else if (mod && k.toLowerCase() === 'z') act(e.shiftKey ? redo : undo); else if (mod && k.toLowerCase() === 'y') act(redo);
    else if (field) return;
    else if (k === ' ' && !e.target.closest?.('button')) act(toggle);
    else if (!sel.length) return;
    else if (mod && k.toLowerCase() === 'd') act(duplicate); else if (mod) return;
    else if (k === 'ArrowLeft') act(() => nudge(-1, 0, 0, e.shiftKey)); else if (k === 'ArrowRight') act(() => nudge(1, 0, 0, e.shiftKey)); else if (k === 'ArrowUp') act(() => nudge(0, 1, 0, e.shiftKey)); else if (k === 'ArrowDown') act(() => nudge(0, -1, 0, e.shiftKey));
    else if (k === 'PageUp') act(() => nudge(0, 0, 1, e.shiftKey)); else if (k === 'PageDown') act(() => nudge(0, 0, -1, e.shiftKey));
    else if ((k === '[' || k === ']') && !sel.some(flat)) act(() => edit(() => sel.forEach((t) => { const a = (entry(t)?.turn ?? 0) + (k === ']' ? 15 : -15); set(t, 'turn', ((a + 540) % 360) - 180); })));
    else if ((k === '-' || k === '+' || k === '=') && !sel.some(flat)) act(() => edit(() => sel.forEach((t) => set(t, 'size', r3(lim((entry(t)?.size ?? 1) * (k === '-' ? 1 / 1.1 : 1.1), 0.1, 10))))));
    else if (k === 'Delete' || k === 'Backspace') act(() => off('gone'));
  };
  addEventListener('keydown', keys);

  /* ---- each screen frame: draw what changed, keep the name above the thing */
  let raf = 0, idle = 0; const P = new V3();
  const tick = () => {
    raf = requestAnimationFrame(tick); const { composer } = stage.rig;
    if (!composer.passes.includes(halo)) { composer.addPass(halo); dirty = true; }     // the passes are made anew when the window changes size
    if (dirty) { dirty = false; stage.seek(stage.t); idle = 0; }
    else if (warm && !drag && before === null && ++idle > 6) { warm = false; stage.setBounce(stage.bounce); }   // at rest: let the bounce light catch up
    else if (!stage.playing && stage.controls.update()) stage.redraw();
    const label = stage.playing ? 'Pause' : 'Play'; if (playB.title !== label) { playB.title = label; playB.setAttribute('aria-label', label); playB.innerHTML = ICON[stage.playing ? 'pause' : 'play']; }
    const t = sel.length === 1 && (sel[0].u || !sel[0].T.crowd) && !sel[0].T.floor ? sel[0] : null; tag.hidden = !t; if (!t) return;
    const seen = meshesOf(t).some((m) => shown(m.mesh) && live(m.mesh, stage.scene)), b = middle(t); P.set((b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2).project(stage.camera);
    const r = canvas.getBoundingClientRect(), a = canvas.width / canvas.height, fit = getComputedStyle(canvas).objectFit === 'contain', w = fit ? Math.min(r.width, r.height * a) : r.width, h = fit ? w / a : r.height;
    tag.textContent = nameOf(t) + (seen ? '' : ' (not in the picture now)'); tag.style.left = `${lim(r.left + r.width / 2 + P.x * w / 2, 60, innerWidth - 60)}px`; tag.style.top = `${lim(r.top + r.height / 2 - P.y * h / 2, 44, root.getBoundingClientRect().top - 4)}px`;
  };
  const offSaved = onSaved((where) => { status.textContent = { none: 'Changes save as you go', file: 'Saved to director.json', browser: 'Saved in this browser', nowhere: 'Not saved: this browser blocks storage' }[where]; });

  function close() {
    if (gone) return; if (before !== null) edit(); gone = true; cancelAnimationFrame(raf); offSaved(); tag.remove(); canvas.style.cursor = '';
    removeEventListener('pointerdown', press, true); removeEventListener('pointermove', move, true); removeEventListener('pointerup', lift, true); removeEventListener('pointercancel', lift, true); removeEventListener('keydown', keys);
    const { composer } = stage.rig; if (composer.passes.includes(halo)) composer.removePass(halo); halo.dispose(); stage._editor = null; stage.controls.enabled = was.controls; stage.options.focus = soft;
    for (const m of W.wet) { const g = OWNGEO.get(m); if (g && m.geometry === g) { m.geometry = split(g, STUDY.get(g), g.attributes.color); OWNGEO.set(m, m.geometry); } } W.wet.clear(); if (packed) stage.batch.start();   // a new wrapper, so whatever packed the old colours up sees that they changed
    const t = stage.t; if (was.mode === 'film' || was.mode === 'shot') { stage.use(was.mode === 'film' ? 'film' : was.shot); stage.goto(t); } else stage.seek(t);
    stage.playing = was.playing; root.classList.add('cd-out'); setTimeout(() => root.remove(), 230); onClose?.();
  }
  W.where ??= new Map(); S = W.S = clean(stage.direction.edits ?? W.S, R * 8); show(); draw(); tick();
  if (W.lost.length) { view = 'list'; draw(); say.textContent = `${noun(W.lost.length, 'change')} did not find its thing`; }
  return (stage._editor = { el: root, close, get world() { return W; }, get selected() { return sel.map(nameOf); } });
}
