// Runs inside the scene page (capture.mjs loads it). The checks a stranger's eye makes that the brightness numbers miss:
//   __audit.blocked(W, H)    over the whole film: is the shot's subject hidden behind something nearer the lens?
//   __audit.build(palette)   on the set: floating or sunk things, characters inside each other, parts too thin for clay, off colours
//   __audit.direct(W, H)     each cut against stage.plan(): is the action seen, does it land, does anyone react, and a better camera if not
//   __audit.hands()         over the whole film: does every hand that holds something really touch it? .draw: a close-up of each hold
//   __audit.turn(names, W, H) each hand-made piece from four sides, then beside the kit's own person and dog
// Every function leaves the scene, camera and renderer as it found them.
(() => {
  const C = __clay, T = C.THREE, S = C.scene, R = C.renderer, v = new T.Vector3(), box = new T.Box3();
  const r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100;
  const shown = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
  const isChar = (o) => !!(o.face && o.head);
  const skip = (o) => o.userData.backdrop || o.userData.table;

  /* ---------- things: what a mesh belongs to, and what to call it ---------- */
  // The innermost character or named object above a mesh, else the object added to the set directly.
  const ownerOf = (m) => { let top = m; for (let q = m; q && q !== S; q = q.parent) { if (isChar(q) || q.name) return q; top = q; } return top; };
  const meshes = () => { const out = []; S.traverse((o) => { if ((o.isMesh || o.isInstancedMesh) && !skip(o) && !o.isPoints) { let s = false; for (let q = o; q; q = q.parent) if (skip(q)) s = true; if (!s) out.push(o); } }); return out; };
  const setSize = () => { box.makeEmpty(); for (const m of meshes()) if (!m.isInstancedMesh && shown(m)) box.union(new T.Box3().setFromObject(m)); const s = box.getSize(new T.Vector3()); return Math.max(s.x, s.z) || 1; };
  const kindOf = (o) => o.name || o.userData.kind || (isChar(o) ? (o.arms ? 'person' : 'animal') : null);
  const say = (o) => {
    const b = new T.Box3().setFromObject(o), c = b.getCenter(new T.Vector3()), s = b.getSize(new T.Vector3()), k = kindOf(o);
    let inst = false; o.traverse((q) => { if (q.isInstancedMesh) inst = true; });
    return (k ? (o.name ? `"${k}"` : 'a ' + k) : inst ? 'a crowd or scatter' : `a model ${r1(s.y)} tall`) + ` at ${r1(c.x)}, ${r1(c.z)}`;
  };

  /* ---------- an ID picture: every thing in its own flat colour, nothing else ---------- */
  let rt = null; const mats = new Map();
  const idMat = (i) => { if (!mats.has(i)) mats.set(i, new T.MeshBasicMaterial({ color: new T.Color().setRGB((i & 255) / 255, ((i >> 8) & 255) / 255, ((i >> 16) & 255) / 255, T.LinearSRGBColorSpace), fog: false, toneMapped: false })); return mats.get(i); };
  function idPass(list, idOf, w, h, only) {
    if (!rt || rt.width !== w || rt.height !== h) { rt?.dispose(); rt = new T.WebGLRenderTarget(w, h); }
    const keep = [], hid = [], bg = S.background, cc = R.getClearColor(new T.Color()), ca = R.getClearAlpha(), auto = R.shadowMap.autoUpdate, old = R.getRenderTarget();
    S.traverse((o) => { if (o.visible && (o.isPoints || o.isLine || o.isSprite || skip(o))) { o.visible = false; hid.push(o); } });
    for (const m of list) {
      if (only && !only(m)) { if (m.visible) { m.visible = false; hid.push(m); } continue; }
      keep.push([m, m.material, m.instanceColor]); m.material = idMat(idOf(m)); if (m.isInstancedMesh) m.instanceColor = null;
    }
    S.background = null; R.shadowMap.autoUpdate = false;                                   // the flat materials ignore fog; the scene keeps it (the table's hooks need it) R.setClearColor(0x000000, 0);
    R.setRenderTarget(rt); R.clear(); R.render(S, C.camera);
    const px = new Uint8Array(w * h * 4); R.readRenderTargetPixels(rt, 0, 0, w, h, px);
    R.setRenderTarget(old); R.setClearColor(cc, ca); R.shadowMap.autoUpdate = auto; S.background = bg;
    for (const [m, mat, ic] of keep) { m.material = mat; m.instanceColor = ic; }
    hid.forEach((o) => { o.visible = true; });
    const ids = new Uint32Array(w * h); for (let i = 0; i < ids.length; i++) ids[i] = px[i * 4 + 3] < 128 ? 0 : px[i * 4] | (px[i * 4 + 1] << 8) | (px[i * 4 + 2] << 16);
    return ids;
  }

  /* ---------- blocked: the subject of every cut, sampled through the film ---------- */
  // The subject is what frame() or overShoulder() was asked to frame, else the thing at the shot's focus.
  function subjectOf(spec, owners, ownerBox, wide) {
    const near = (a, b) => a && b && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-3;
    const f = C.framed ?? [];
    const rec = [...f].reverse().find((x) => near(x.pos, spec.pos) || near(x.tall, spec.tall?.pos) || near(x.tall, spec.pos));
    const big = (b) => { const s = b.getSize(v); return Math.max(s.x, s.z) > wide * 0.45; };
    const pick = new Set();
    if (rec) {
      const s = rec.subject;
      if (s == null) return null;                                                          // the whole set: an establishing shot
      const list = Array.isArray(s) ? (typeof s[0] === 'number' ? [{ at: s }] : s) : [s];   // (an array has .at too: test it first)
      for (const x of list) {
        if (x?.isObject3D) { for (const o of owners) { let up = false; for (let q = o; q; q = q.parent) if (q === x) up = true; let down = false; for (let q = x; q; q = q.parent) if (q === o) down = true; if (up || down) pick.add(o); } continue; }
        const P = (a) => (a?.isVector3 ? a.clone() : a?.isObject3D ? new T.Box3().setFromObject(a).getCenter(new T.Vector3()) : Array.isArray(a) ? new T.Vector3(...a) : a && typeof a.x === 'number' ? new T.Vector3(a.x, a.y, a.z) : null);
        if (!x?.isBox3 && !(x?.min && P(x.min) && P(x.max)) && !(x?.at && P(x.at))) continue;
        const b = x?.isBox3 ? x : x?.min ? new T.Box3(P(x.min), P(x.max)) : x?.at ? new T.Box3().setFromCenterAndSize(P(x.at), new T.Vector3(1, 1, 1).multiplyScalar(x.size ?? C.options.thumb * 3)) : null;
        if (!b || big(b)) continue;
        for (const o of owners) { const ob = ownerBox(o); if (!big(ob) && b.containsPoint(ob.getCenter(v))) pick.add(o); }
      }
      return pick.size ? pick : null;
    }
    const p = C.focusAt; if (!p) return null;                                              // no record: the smallest thing that holds the focus point
    let best = null, size = Infinity, dmin = Infinity, nearest = null;
    for (const o of owners) {
      const b = ownerBox(o); if (b.isEmpty() || big(b)) continue;
      const s = b.getSize(v).length(), d = b.distanceToPoint(p);
      if (d < 1e-3 && s < size) { best = o; size = s; }
      if (d < dmin) { dmin = d; nearest = o; }
    }
    const o = best ?? (dmin < C.camera.position.distanceTo(p) * 0.08 ? nearest : null);
    return o ? new Set([o]) : null;
  }

  function blocked(W, H) {
    const w = 192, h = Math.max(48, Math.round(192 * H / W)), list = meshes(), owner = new Map(), id = new Map(), back = [null];
    for (const m of list) { const o = ownerOf(m); owner.set(m, o); if (!id.has(o)) { id.set(o, back.length); back.push(o); } }
    const owners = back.slice(1), wide = setSize(), fps = C.options.fps;
    const ownerBox = (o) => new T.Box3().setFromObject(o);
    const film = C.hasFilm, cuts = film ? C.cuts : Object.keys(C.shots).map((n) => ({ shot: n, from: 0, seconds: Math.min(C.duration, 12) }));
    const found = [], t0 = C.t, total = cuts.reduce((a, c) => a + c.seconds, 0), every = Math.max(1, Math.ceil(total * fps / 400));   // every clay frame, up to 400 in all
    for (const [ci, cut] of cuts.entries()) {
      const spec = C.shots[cut.shot]; if (!spec || /^(bts|desk)/.test(cut.shot)) continue;                // the desk shots show the whole table on purpose
      C.use(film ? 'film' : cut.shot);
      const f0 = Math.ceil(cut.from * fps - 1e-6), f1 = Math.ceil((cut.from + cut.seconds) * fps - 1e-6), rows = [];
      let subject = null;
      for (let fr = f0, k = 0; fr < f1; fr += every, k++) {
        const t = (fr + 0.01) / fps;
        C.seek(t); S.updateMatrixWorld(true);
        if (k === 0) { subject = subjectOf(spec, owners, ownerBox, wide); if (!subject) break; }
        const want = new Set([...subject].map((o) => id.get(o)));
        const all = idPass(list, (m) => id.get(owner.get(m)), w, h), alone = idPass(list, (m) => id.get(owner.get(m)), w, h, (m) => subject.has(owner.get(m)));
        let n0 = 0, seen = 0; const by = new Map();
        for (let i = 0; i < all.length; i++) {
          if (!want.has(alone[i])) continue; n0++;
          if (want.has(all[i])) seen++; else if (all[i]) by.set(all[i], (by.get(all[i]) ?? 0) + 1);
        }
        const top = [...by.entries()].sort((a, b) => b[1] - a[1])[0];
        rows.push({ t, share: n0 / all.length, hidden: n0 ? 1 - seen / n0 : 0, by: top && top[1] > n0 * 0.08 ? top[0] : 0 });
      }
      if (!subject || !rows.length) continue;
      const what = [...subject].slice(0, 2).map(say).join(' and ') + (subject.size > 2 ? ` and ${subject.size - 2} more` : '');
      const label = `cut ${film ? ci + 1 + ' ' : ''}${cut.shot}`;
      if (rows.every((r) => r.share < 0.0015)) { found.push(`${label}: its subject (${what}) is out of frame or too small to see`); continue; }
      const bad = rows.filter((r) => r.share >= 0.0015 && r.hidden >= 0.3);
      if (!bad.length) continue;
      const groups = new Map(); for (const r of bad) { const g = groups.get(r.by) ?? []; g.push(r); groups.set(r.by, g); }
      for (const [b, g] of groups) {
        const worst = Math.max(...g.map((r) => r.hidden)), from = Math.min(...g.map((r) => r.t)), to = Math.max(...g.map((r) => r.t));
        const span = g.length === 1 ? `at ${r1(from)} s` : `from ${r1(from)} to ${r1(to)} s`;
        const all = g.length >= rows.length - 1, whom = b ? say(back[b]) : 'several things';
        if ((all || !b) && worst < 0.55) continue;                                          // something standing in front all along is layering, unless it hides most of it
        found.push(`${label}: ${what} is up to ${Math.round(worst * 100)}% hidden ${span}, by ${whom}${b ? (all ? ', for the whole cut: move it, or the camera' : ': it passes in front. Move its path or cut around it') : ''}`);
      }
    }
    C.seek(t0);
    return found;
  }

  /* ---------- build: the set itself, at three moments ---------- */
  const thick = (p) => {                                                                  // how wide a rod is, before scale: rolls, rings and long drums. Flat slabs are fine in clay
    const s = Math.min(...[].concat(p.scale ?? 1).map(Math.abs));
    const t = Array.isArray(p.roll) ? 2 * p.roll[1] : Array.isArray(p.ring) ? 2 * p.ring[1]
      : Array.isArray(p.drum) && p.drum[2] > 3 * 2 * Math.max(p.drum[0], p.drum[1]) ? 2 * Math.max(p.drum[0], p.drum[1]) : null;
    return t != null && Number.isFinite(t) ? t * s : null;
  };
  const lab = (hex) => { const c = new T.Color(hex); const l = 0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b, m = 0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b, s = 0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b;
    const [a, b, d] = [l, m, s].map(Math.cbrt); return [0.2104542553 * a + 0.793617785 * b - 0.0040720468 * d, 1.9779984951 * a - 2.428592205 * b + 0.4505937099 * d, 0.0259040371 * a + 0.7827717662 * b - 0.808675766 * d]; };
  function build(palette, times) {
    const out = [], list = meshes(), wide = setSize(), t0 = C.t, ray = new T.Raycaster(), down = new T.Vector3(0, -1, 0);
    const chars = []; S.traverse((o) => { if (isChar(o) && !skip(o)) chars.push(o); });
    // things that should rest on something: characters, and models placed on the set that are not crowds
    const solids = S.children.filter((o) => !skip(o) && !o.isLight && !isChar(o) && !o.tick && !o.items && o.isGroup && o.children.length > 0 && o.children.every((c) => c.isMesh && !c.isInstancedMesh));   // one placed model, not a crowd
    const tests = [...chars.map((o) => ({ o, char: true })), ...solids.filter((o) => !chars.includes(o)).map((o) => ({ o, char: false }))];
    const flags = new Map(), mark = (o, k, text) => { const key = k + '|' + o.uuid; const f = flags.get(key) ?? { o, n: 0, text }; f.n++; f.text = text; flags.set(key, f); };
    const lift = /fly|swim|jump|hop|hang|climb|ride|float|swing/;
    for (const t of times) {
      C.seek(t); S.updateMatrixWorld(true);
      const boxes = list.filter(shown).map((m) => ({ m, b: new T.Box3().setFromObject(m), own: ownerOf(m) }));
      const ground = boxes.filter((x) => { const s = x.b.getSize(v); return Math.max(s.x, s.z) > wide * 0.45 && !x.m.isInstancedMesh; });
      const cast = (from, pool, self) => {
        let best = null;
        for (const x of pool) {
          if (x.b.min.y > from.y || from.x < x.b.min.x || from.x > x.b.max.x || from.z < x.b.min.z || from.z > x.b.max.z) continue;
          let mine = false; for (let q = x.m; q; q = q.parent) if (q === self) mine = true; if (mine) continue;
          ray.set(from, down); ray.far = 1e4; const hit = ray.intersectObject(x.m, false)[0];
          if (hit && (!best || hit.point.y > best.y)) best = hit.point;
        }
        return best;
      };
      for (const { o, char } of tests) {
        if (!shown(o) || (char && lift.test(o.pose ?? ''))) continue;
        const b = new T.Box3().setFromObject(o); if (b.isEmpty()) continue;
        const c = b.getCenter(new T.Vector3()), hgt = b.max.y - b.min.y;
        if (hgt > wide * 0.3 || Math.max(b.max.x - b.min.x, b.max.z - b.min.z) > wide * 0.3) continue;   // buildings and big sets are the ground
        const g = cast(new T.Vector3(c.x, b.max.y + 0.01, c.z), ground, o);
        if (g && g.y - b.min.y > Math.max(0.35 * hgt, 0.08)) { mark(o, 'sunk', `sunk ${Math.round((g.y - b.min.y) / hgt * 100)}% into the ground`); continue; }
        if (g && b.min.y - g.y > wide * 0.2) continue;                                       // up in the sky: clouds and birds may hang
        const under = cast(new T.Vector3(c.x, b.min.y + 0.5 * hgt, c.z), boxes, o), gap = under ? b.min.y - under.y : Infinity;
        if (gap > Math.max(0.04, 0.06 * hgt)) {
          const pad = b.clone().expandByScalar(Math.max(0.02, 0.03 * hgt));
          const held = boxes.some((x) => { if (ground.includes(x)) return false; for (let q = x.m; q; q = q.parent) if (q === o) return false; return pad.intersectsBox(x.b); });
          if (!held) mark(o, 'float', gap === Infinity ? 'over nothing: off the edge of the set' : `floating ${r2(gap)} above what is under it`);
        }
      }
      for (let i = 0; i < chars.length; i++) for (let j = i + 1; j < chars.length; j++) {
        const a = chars[i], d = chars[j]; if (!shown(a) || !shown(d)) continue;
        let nest = false; for (let q = a; q; q = q.parent) if (q === d) nest = true; for (let q = d; q; q = q.parent) if (q === a) nest = true; if (nest) continue;
        const A = new T.Box3().setFromObject(a), B = new T.Box3().setFromObject(d), I = A.clone().intersect(B); if (I.isEmpty()) continue;
        const fa = (A.max.x - A.min.x) * (A.max.z - A.min.z), fb = (B.max.x - B.min.x) * (B.max.z - B.min.z), fi = (I.max.x - I.min.x) * (I.max.z - I.min.z);
        const hy = Math.min(A.max.y - A.min.y, B.max.y - B.min.y);
        if (fi > 0.45 * Math.min(fa, fb) && I.max.y - I.min.y > 0.5 * hy) mark(a, 'inside|' + d.uuid, `and ${say(d)} stand inside each other`);
      }
    }
    C.seek(t0); S.updateMatrixWorld(true);
    for (const f of flags.values()) if (f.n === times.length) out.push(`${say(f.o)}: ${f.text}`);
    S.traverse((o) => { if (o.userData.short > 0.05 && !o.gaps) out.push(`${say(o)}: a hand stops ${r2(o.userData.short)} short of what it reaches for. Stand them closer, or lean them in`); });   // clay-props.js notes it as the film plays
    // thin parts and colours, from the lumps every model keeps
    const thumb = C.options.thumb, limit = thumb * 0.03, thin = new Map(), cols = new Map(), ws = new T.Vector3();
    const add = (hex, w, o, soft) => { const k = '#' + new T.Color(hex).getHexString(); const c = cols.get(k) ?? { w: 0, o, soft: true }; c.w += w; c.soft &&= soft; cols.set(k, c); };   // soft: only on cotton (snow, cloud, fog), which may be white
    S.traverse((g) => {
      if (!g.lumps || skip(g) || !shown(g)) return;
      g.getWorldScale(ws); const k = Math.min(Math.abs(ws.x), Math.abs(ws.y), Math.abs(ws.z)), n = g.items?.length ?? 1, o = ownerOf(g.children[0] ?? g), cotton = g.mat === 'cotton';
      const tints = g.items ? [...new Set(g.items.map((i) => i.color ?? '#ffffff'))].slice(0, 12) : ['#ffffff'];
      for (const p of g.lumps) {
        if (p.glow) continue;
        const d = thick(p); if (d != null && d * k < limit) { const x = thin.get(o) ?? { n: 0, min: Infinity }; x.n += n; x.min = Math.min(x.min, d * k); thin.set(o, x); }
        const vol = n / tints.length;
        for (const tnt of tints) { const c = new T.Color(p.color ?? '#ffffff').multiply(new T.Color(tnt)); add(c, vol, o, cotton); }
      }
    });
    if (thin.size) {
      const worst = [...thin.entries()].sort((a, b) => a[1].min - b[1].min).slice(0, 3);
      out.push(`${[...thin.values()].reduce((a, x) => a + x.n, 0)} rolls or rods thinner than a clay roll (under ${r2(limit)} across, a thirtieth of a thumb): ${worst.map(([o, x]) => `${say(o)} (${r2(x.min)})`).join('; ')}. Thicken them, or they read as wire`);
    }
    const harsh = [];
    for (const [hex, c] of cols) {
      const srgb = new T.Color(hex).convertLinearToSRGB();
      const smx = Math.max(srgb.r, srgb.g, srgb.b), smn = Math.min(srgb.r, srgb.g, srgb.b);
      const what = smx < 0.09 ? 'near black' : smn > 0.96 && !c.soft ? 'pure white' : smx - smn < 0.035 && smx > 0.18 && smx < 0.92 ? 'grey' : null;
      if (what) harsh.push({ hex, what, ...c });
    }
    harsh.sort((a, b) => b.w - a.w);
    if (harsh.length) out.push(`no black, pure white or grey in clay (law 5): ${harsh.slice(0, 4).map((x) => `${x.what} ${x.hex} on ${say(x.o)}`).join('; ')}. Use ink, cream or stone`);
    if (palette?.length) {
      const P = palette.map(lab); let all = 0, off = 0; const offs = [];
      for (const [hex, c] of cols) {
        const L = lab(hex), d = Math.min(...P.map((p) => Math.hypot(p[0] - L[0], p[1] - L[1], p[2] - L[2])));
        if (L[0] < 0.32) continue;                                                            // inks and darks: eyes, mouths, shadows
        all += c.w; if (d > 0.11) { off += c.w; offs.push({ hex, d, ...c }); }
      }
      offs.sort((a, b) => b.w - a.w);
      if (all && off / all > 0.3) out.push(`${Math.round(off / all * 100)}% of the clay (by lump count) is far from the spec's PALETTE, most of all ${offs.slice(0, 3).map((x) => `${x.hex} on ${say(x.o)}`).join('; ')}. Pass the palette to usePalette, or recolour these`);
    }
    return out;
  }

  /* ---------- turned away: a big face with its back to the lens ---------- */
  function away() {
    const out = [], cam = C.camera, f = C.focusAt; if (!f) return out;
    const fd = cam.position.distanceTo(f);
    S.traverse((o) => {
      if (!isChar(o) || !o.face?.isObject3D || !shown(o)) return;
      const hb = new T.Box3().setFromObject(o.head); if (hb.isEmpty()) return;
      const hc = hb.getCenter(new T.Vector3()), fc = new T.Box3().setFromObject(o.face).getCenter(new T.Vector3());
      const d = cam.position.distanceTo(hc); if (d < fd * 0.9 || d > fd * 1.35) return;         // nearer than the focus: an over-the-shoulder, on purpose. Far behind it: soft
      const a = hc.clone().setY(hc.y + (hb.max.y - hb.min.y) / 2).project(cam), b = hc.clone().setY(hc.y - (hb.max.y - hb.min.y) / 2).project(cam);
      if (Math.abs(a.x) > 1 || Math.abs(a.y) > 1 || a.z > 1 || Math.abs(a.y - b.y) / 2 < 0.07) return;   // off frame, or a small head in a crowd
      const fwd = fc.sub(hc).setY(0), to = cam.position.clone().sub(hc).setY(0);
      if (fwd.length() < 1e-4 || to.length() < 1e-4) return;
      const dot = fwd.normalize().dot(to.normalize());
      if (dot < -0.5) out.push(`${say(o)}: its back is to the lens, sharp and big in frame. Fine for an over-the-shoulder; otherwise turn it toward the camera`);
    });
    return out;
  }

  /* ---------- turnaround: one piece alone from four sides, then beside the kit's person and dog ---------- */
  async function turn(names, W, H, tSec) {
    C.seek(tSec); S.updateMatrixWorld(true);
    const all = []; S.traverse((o) => { if (!skip(o)) all.push(o); });
    let targets = [];
    if (names.length) for (const n of names) {
      const hit = all.filter((o) => o.name === n); const kind = hit.length ? hit : all.filter((o) => o.userData.kind === n);
      if (!kind.length) throw new Error(`turnaround: nothing called "${n}". Name it in scene.js: thing.name = '${n}'`);
      targets.push(...kind.slice(0, 1));
    } else {
      targets = all.filter((o) => (o.name && (isChar(o) || o.tick || o.lumps)) || (isChar(o) && !o.userData.kind));
      targets = targets.filter((o, i) => !targets.some((p, j) => j !== i && p !== o && (() => { for (let q = o.parent; q; q = q.parent) if (q === p) return true; return false; })()));
      if (!targets.length) throw new Error('turnaround: nothing hand-made to show. Name what you sculpted (thing.name = \'kite\') and run turnaround=kite');
    }
    targets = targets.slice(0, 6);
    const props = await import(new URL('lib/clay-props.js', location.href).href);
    const cell = 300, cols = 5, gap = 6, Wc = cols * (cell + gap) + gap, Hc = targets.length * (cell + gap) + gap;
    const cv = document.createElement('canvas'); cv.width = Wc; cv.height = Hc; const g = cv.getContext('2d');
    g.fillStyle = '#2a2230'; g.fillRect(0, 0, Wc, Hc); g.font = 'bold 15px system-ui, sans-serif'; g.textBaseline = 'middle';
    const label = (s, x, y) => { const tw = g.measureText(s).width; g.fillStyle = 'rgba(30,20,40,.78)'; g.fillRect(x + 5, y + 5, tw + 14, 24); g.fillStyle = '#fff0dc'; g.fillText(s, x + 12, y + 17); };
    const cam = new T.PerspectiveCamera(28, W / H, 0.01, 500), bg = S.background, side = Math.min(W, H), sx = (W - side) / 2, sy = (H - side) / 2;
    const vis = new Map(); S.traverse((o) => vis.set(o, o.visible));
    const report = [];
    const shoot = (keepers, c, rad, az, el, front) => {
      S.traverse((o) => { if (o.isLight || o === S) return; let k = false; for (const p of keepers) { for (let q = o; q; q = q.parent) if (q === p) k = true; for (let q = p; q; q = q.parent) if (q === o) k = true; } o.visible = k && vis.get(o); });
      const a = Math.atan2(front.x, front.z) + az, e = el * Math.PI / 180, d = rad / Math.sin(14 * Math.PI / 180) * 1.08;
      cam.aspect = W / H; cam.updateProjectionMatrix();
      cam.position.set(c.x + Math.sin(a) * Math.cos(e) * d, c.y + Math.sin(e) * d, c.z + Math.cos(a) * Math.cos(e) * d); cam.lookAt(c);
      S.background = new T.Color('#d8c6ae'); R.render(S, cam);
    };
    try {
      for (const [i, o] of targets.entries()) {
        const b = new T.Box3().setFromObject(o), c = b.getCenter(new T.Vector3()), s = b.getSize(new T.Vector3()), rad = Math.max(s.length() / 2, 0.05);
        let front = new T.Vector3(); o.getWorldDirection(front);
        if (isChar(o) && o.face?.isObject3D) { const hc = new T.Box3().setFromObject(o.head).getCenter(new T.Vector3()), fc = new T.Box3().setFromObject(o.face).getCenter(new T.Vector3()); const f = fc.sub(hc).setY(0); if (f.length() > 1e-4) front = f.normalize(); }
        front.setY(0); if (front.length() < 1e-4) front.set(0, 0, 1); front.normalize();
        const y = gap + i * (cell + gap), name = kindOf(o) ?? 'piece ' + (i + 1);
        ['front', 'right side', 'back', 'left side'].forEach((lab, k) => { shoot([o], c, rad, k * Math.PI / 2, 8, front); const x = gap + k * (cell + gap); g.drawImage(R.domElement, sx, sy, side, side, x, y, cell, cell); label(k ? lab : `${name}  ${lab}`, x, y); });
        // the line-up: the kit's own person and dog beside it, on the same ground, facing the same way
        const right = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), front).normalize().negate(), stand = Math.atan2(front.x, front.z);
        const p = props.person({ seed: 4 }), d = props.dog({ seed: 5 }); const temp = [p, d];
        const w = Math.max(s.x, s.z);
        p.position.copy(c).addScaledVector(right, w / 2 + 0.45).setY(b.min.y); d.position.copy(c).addScaledVector(right, w / 2 + 1.05).setY(b.min.y);
        p.rotation.y = d.rotation.y = stand; temp.forEach((x) => { S.add(x); x.traverse((q) => vis.set(q, true)); x.tick?.(tSec); }); S.updateMatrixWorld(true);
        const u = b.clone(); temp.forEach((x) => u.union(new T.Box3().setFromObject(x)));
        const uc = u.getCenter(new T.Vector3()), us = u.getSize(new T.Vector3());
        shoot([o, ...temp], uc, Math.max(us.x, us.z, us.y) / 2 * 1.05, 0, 6, front);
        const x = gap + 4 * (cell + gap); g.drawImage(R.domElement, sx, sy, side, side, x, y, cell, cell); label('beside the kit', x, y);
        const ph = new T.Box3().setFromObject(p).getSize(new T.Vector3()).y, dh = new T.Box3().setFromObject(d).getSize(new T.Vector3()).y;
        report.push({ name, tall: r2(s.y), wide: r2(w), person: r2(ph), dog: r2(dh), at: [r1(c.x), r1(c.z)] });
        temp.forEach((x) => { S.remove(x); x.traverse((q) => { q.geometry?.dispose(); vis.delete(q); }); });
      }
    } finally {
      S.traverse((o) => { if (vis.has(o)) o.visible = vis.get(o); }); S.background = bg; C.seek(C.t);
    }
    let q = 0.85, d = cv.toDataURL('image/jpeg', q); while (d.length * 0.75 > 340000 && q > 0.45) d = cv.toDataURL('image/jpeg', q -= 0.08);
    return { d, report, w: Wc, h: Hc };
  }

  /* ---------- direct: the footage against stage.plan() ---------- */
  async function direct(W, H) {
    const plan = C.planned; if (!Array.isArray(plan) || !plan.length) throw new Error('direct: scene.js has no stage.plan([...]). One entry a cut: { who, does, at, react }. See references/directing.md');
    if (!C.hasFilm) throw new Error('direct: there is no film to direct. Give the scene a stage.film([...]) first');
    const cams = await import(new URL('lib/clay-cameras.js', location.href).href), cuts = C.cuts, fps = C.options.fps, first = 1 / fps + 0.005, tall = W < H, t0 = C.t, w = tall ? 144 : 240, h = Math.round(w * H / W), list = meshes(), rows = [], general = [];
    const arr = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]), cast = [...new Set(plan.flatMap((p) => (p ? [...arr(p.who), ...arr(p.react), ...arr(p.eye)] : [])))];
    for (const o of cast) if (!o?.isObject3D) throw new Error('direct: who, react and eye must be things on the set (kid, mug), not names');
    const under = (m, o) => { for (let q = m; q; q = q.parent) if (q === o) return true; return false; };
    const name = (o) => (o.name ? `"${o.name}"` : isChar(o) ? 'the ' + (kindOf(o) ?? 'character') : 'the ' + (o.userData.prop ?? 'thing'));
    const key = new Map(), ids = new Map(); for (const m of list) { const o = cast.find((c) => under(m, c)) ?? ownerOf(m); key.set(m, o); if (!ids.has(o)) ids.set(o, ids.size + 1); }
    const back = [null, ...ids.keys()], r1s = (x) => r1(x) + ' s';
    /* what everyone does, frame by frame, without drawing */
    const movers = [...new Set([...cast, ...S.children.filter((o) => !skip(o) && !o.isLight && !o.isCamera && !o.isInstancedMesh && !o.items)])], size = new Map(), parts = new Map();
    for (const o of movers) { const n = []; o.traverse((q) => { if (!q.isInstancedMesh && !q.isLight) n.push(q); }); parts.set(o, n); const b = new T.Box3().setFromObject(o).getSize(new T.Vector3()); size.set(o, Math.max(b.x, b.y, b.z) || 1); }
    const look = (o) => { let s = ''; o.face?.traverse?.((q) => { if (q.isMesh) s += q.visible ? q.geometry.uuid.slice(0, 6) : '-'; }); return s; };
    const again = new Map(cuts.map((c, i) => [Math.floor(Math.min(plan[i]?.at ?? c.from + c.seconds / 2, C.duration - 0.1) * fps), null]));   // moments looked at twice: on the way through, and after the end
    const film = []; { const last = new Map(); for (let f = 0; f < Math.round(C.duration * fps); f++) { C.pose((f + 0.01) / fps); S.updateMatrixWorld(true); const now = new Map();
      for (const o of movers) { let d = 0; for (const q of parts.get(o)) { const e = q.matrixWorld.elements, p = last.get(q), a = [e[12], e[13], e[14], e[0], e[1], e[2], e[4], e[5], e[6]]; if (p) d = Math.max(d, Math.hypot(a[0] - p[0], a[1] - p[1], a[2] - p[2]) + 0.25 * Math.hypot(a[3] - p[3], a[4] - p[4], a[5] - p[5], a[6] - p[6], a[7] - p[7], a[8] - p[8])); last.set(q, a); }
        now.set(o, { d: d / size.get(o), face: isChar(o) ? look(o) : '' }); } film.push(now); if (again.has(f)) again.set(f, new Map(last)); }
      const told = new Set(); for (const [f, was] of again) { if (!was) continue; C.pose((C.duration * fps - 1) / fps); C.pose((f + 0.01) / fps); S.updateMatrixWorld(true);
        for (const o of movers) { if (told.has(o)) continue; let d = 0; for (const q of parts.get(o)) { const e = q.matrixWorld.elements, p = was.get(q); if (p) d = Math.max(d, Math.hypot(e[12] - p[0], e[13] - p[1], e[14] - p[2])); } if (d > 0.05 * size.get(o)) { told.add(o); general.push(`${name(o)} is somewhere else at ${r1s(f / fps)} the second time the film plays: something is left over from a later moment. Place it on every tick, not only in some seconds, and move a thing before anyone looks at it or takes it`); } } } }
    const span = (a, b) => { const out = []; for (let f = Math.max(1, Math.ceil(a * fps)); f <= Math.min(film.length - 1, Math.floor(b * fps)); f++) out.push(f); return out; };
    const most = (o, a, b) => Math.max(0, ...span(a, b).map((f) => film[f].get(o)?.d ?? 0)), swaps = (o, a, b) => span(a, b).some((f) => film[f].get(o)?.face !== film[f - 1].get(o)?.face);
    /* what the lens sees of the planned people at one moment */
    const see = (objs) => {
      S.updateMatrixWorld(true); C.camera.updateMatrixWorld(); const all = idPass(list, (m) => ids.get(key.get(m)), w, h), out = new Map();
      for (const o of objs) {
        const me = ids.get(o), alone = idPass(list, () => me, w, h, (m) => key.get(m) === o); let n = 0, vis = 0, y0 = h, y1 = -1, x0 = w, x1 = -1; const by = new Map();
        for (let i = 0; i < all.length; i++) { if (alone[i] !== me) continue; n++; const y = (i / w) | 0, x = i % w; y0 = Math.min(y0, y); y1 = Math.max(y1, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); if (all[i] === me) vis++; else if (all[i]) by.set(all[i], (by.get(all[i]) ?? 0) + 1); }
        const top = [...by].sort((a, b) => b[1] - a[1])[0], at = isChar(o) ? o.head.getWorldPosition(new T.Vector3()) : new T.Box3().setFromObject(o).getCenter(new T.Vector3()), p = at.clone().project(C.camera);
        let facing = null; if (isChar(o) && o.face?.isObject3D) { const fw = new T.Vector3(0, 0, 1).applyQuaternion(o.face.getWorldQuaternion(new T.Quaternion())), to = C.camera.position.clone().sub(at).normalize(); facing = fw.dot(to); }
        out.set(o, { n, hidden: n ? 1 - vis / n : 0, by: top ? back[top[0]] : null, high: n ? (y1 - y0 + 1) / h : 0, x: p.x, y: p.y, behind: p.z > 1, facing });
      }
      return out;
    };
    const faults = (P, on, after) => {                                                        // everything wrong with the framing at the action, worst first
      const out = [], who = arr(P.who), react = arr(P.react), eye = arr(P.eye);
      for (const o of [...new Set([...who, ...eye, ...react])]) {
        const s = on.get(o), small = eye.includes(o) && !who.includes(o) ? 0.035 : react.includes(o) && !who.includes(o) ? 0.1 : isChar(o) ? 0.2 : 0.08, inside = Math.abs(s.x) < 0.97 && Math.abs(s.y) < 0.97 && !s.behind;
        if (!s.n || !inside) { out.push([3, `${name(o)} is out of frame at the action`]); continue; }
        if (s.hidden >= 0.35) out.push([2 + s.hidden, `${name(o)} is ${Math.round(s.hidden * 100)}% hidden at the action${s.by ? ', by ' + name(s.by) : ''}`]);
        if (s.high < small) out.push([1 + (small - s.high) / small, `${name(o)} is small: ${Math.round(s.high * 100)}% of the frame's height at the action. Go closer`]);
        const f = react.includes(o) && !who.includes(o) ? after.get(o)?.facing : s.facing; if (f != null && f < -0.2) out.push([1.8, `${name(o)} has their back to us ${react.includes(o) && !who.includes(o) ? 'when they react' : 'at the action'}`]);
        if (tall && isChar(o) && (s.y > 0.8 || s.y < -0.62)) out.push([1, `${name(o)}'s face sits where the app puts its ${s.y > 0 ? 'bar' : 'caption'}: move it to the middle of the tall frame`]);
      }
      return out.sort((a, b) => b[0] - a[0]);
    };
    C.use('film');
    if (plan.length !== cuts.length) general.push(`the plan has ${plan.length} ${plan.length === 1 ? 'entry' : 'entries'} and the film ${cuts.length} cuts: one entry a cut, null where nobody acts`);
    for (const [i, cut] of cuts.entries()) {
      const P = plan[i], end = cut.from + cut.seconds; if (!P) continue;
      const who = arr(P.who), react = arr(P.react), eye = arr(P.eye), at = P.at ?? cut.from + cut.seconds / 2, fix = [], tries = [], all = [...new Set([...who, ...eye, ...react])];
      const row = { cut: i + 1, shot: cut.shot, does: `${who.map(name).join(' and ')} ${P.does ?? 'acts'}`, react: react.map(name).join(' and '), eye: eye.map(name).join(' and '), why: P.why ?? '', at, from: cut.from, to: end, fix, tries }; rows.push(row);
      if (!who.length) { fix.push('the plan does not say who acts'); continue; }
      if (at < cut.from || at >= end) { fix.push(`the action is planned for ${r1s(at)}, but this cut runs from ${r1(cut.from)} to ${r1s(end)}`); continue; }
      const tOn = Math.min(end - 0.05, at + 0.04), tAfter = Math.min(end - 0.05, at + 0.8);
      C.seek(tAfter); const after = see(react); C.seek(tOn); const on = see(all), bad = faults(P, on, after); bad.forEach((b) => fix.push(b[1]));
      // the acting
      const acts = Math.max(...who.map((o) => most(o, at - 0.65, at + 0.2))), faceOnly = who.some((o) => swaps(o, at - 0.4, at + 0.25)); if (acts < 0.012 && !faceOnly) fix.push(`nothing happens at ${r1s(at)}: ${who.map(name).join(' and ')} ${who.length > 1 ? 'are' : 'is'} still from ${r1(Math.max(0, at - 0.65))} to ${r1s(at + 0.2)}`);
      if (at - cut.from < 0.4 && i) fix.push(`the action comes ${r1s(at - cut.from)} into the cut: nobody has found ${name(who[0])} yet. Start the cut sooner, or land it later`);
      if (end - at < 0.6) fix.push(`the cut ends ${r1s(end - at)} after the action: hold it to ${r1s(at + 0.9)}, or land it sooner`);
      for (const o of react) { if (who.includes(o)) continue; const does = (a, b) => most(o, a, b) > 0.012 || swaps(o, a, b); if (!does(at - 0.1, Math.min(end, at + 1.3))) fix.push(`${name(o)} does not react: no move and no change of face before ${r1s(Math.min(end, at + 1.3))}${does(at - 1, at - 0.1) ? '. They moved before the action, not after it' : ''}`); }
      // who else pulls the eye
      const reach = (o) => most(o, at - 0.35, at + 0.35) * size.get(o) / C.camera.position.distanceTo(new T.Box3().setFromObject(o).getCenter(new T.Vector3())), mine = Math.max(...who.map(reach), ...eye.map(reach)), box = new T.Box3(); who.forEach((o) => box.union(new T.Box3().setFromObject(o)));
      let loud = null, l = mine * 1.8 + 0.004; for (const o of movers) { if (all.includes(o) || !shown(o) || cast.some((c) => c !== o && under(c, o))) continue; const b = new T.Box3().setFromObject(o); if (b.isEmpty() || box.intersectsBox(b)) continue; const p = b.getCenter(new T.Vector3()).project(C.camera); if (Math.abs(p.x) > 0.95 || Math.abs(p.y) > 0.95 || p.z > 1) continue; const k = reach(o); if (k > l) { l = k; loud = o; } }
      if (loud) fix.push(`${say(loud)} moves more than ${name(who[0])} at the action. Hold it still from ${r1(at - 0.5)} to ${r1s(at + 0.5)}`);
      // a better camera
      if (bad.length) {
        const cost = (m, a) => faults(P, m, a).reduce((s, b) => s + b[0], 0) + [...m.values()].reduce((s, q) => s + (q.facing == null ? 0 : Math.max(0, 0.35 - q.facing) * 0.8) + q.hidden * 0.6, 0), now = cost(on, after), keep = C.framed?.length ?? 0; let best = null;
        for (const el of [6, 16]) for (let az = -165; az <= 180; az += 30) {
          C.pose(tOn); const o = { from: az, height: el, fill: 0.72 }, spec = cams.frame(C, all, { ...o, clear: false }); C.shot('__try', spec); C.use('__try'); C.seek(tOn);
          const m = see(all); C.seek(tAfter); const c = cost(m, see(react)) + el * 0.004; if (!best || c < best.c) best = { c, o, m };
        }
        delete C.shots.__try; if (C.framed) C.framed.length = keep; C.use('film');
        if (best && best.c < now - 0.25) { const left = faults(P, best.m, after).filter((b) => b[0] >= 1); tries.push(`frame(stage, [${all.map((o) => o.name || 'it').join(', ')}], { from: ${best.o.from}, height: ${best.o.height}, fill: ${best.o.fill}, when: ${r1(at)} })${left.length ? ': better, still ' + left[0][1] : ': everyone in it is seen'}`); }
        else tries.push('no camera angle fixes this: move the people. Turn them three-quarters to the lens, or stand them further apart');
      }
    }
    // from cut to cut
    let prev = null; for (const [i, cut] of cuts.entries()) {
      const row = rows.find((r) => r.cut === i + 1), eyes = (t) => { C.seek(t); C.camera.updateMatrixWorld(); const d = C.camera.getWorldDirection(new T.Vector3()), at = new Map(); for (const o of cast.filter(isChar)) { const p = o.head.getWorldPosition(new T.Vector3()).project(C.camera); if (Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1) at.set(o, p.x); } return { d, far: C.camera.position.distanceTo(C.focusAt ?? new T.Vector3()), f: (C.focusAt ?? new T.Vector3()).clone(), at }; };
      const a = eyes(cut.from + first);
      if (prev) { const turn = Math.acos(Math.min(1, a.d.dot(prev.d))) * 180 / Math.PI, k = a.far / prev.far, to = row?.fix ?? general;
        if (turn < 25 && k > 0.77 && k < 1.3 && a.f.distanceTo(prev.f) < prev.far * 0.15) to.push(`it looks like the cut before it (${Math.round(turn)} degrees round, nearly the same distance): a jump, not a cut. Go much closer, or 40 degrees round`);
        for (const [o, x] of a.at) { const b = prev.at.get(o); if (b != null && x * b < 0 && Math.abs(x) > 0.25 && Math.abs(b) > 0.25) to.push(`${name(o)} jumps from the ${b < 0 ? 'left' : 'right'} of the frame to the ${x < 0 ? 'left' : 'right'}: keep the camera on the same side of them`); } }
      prev = eyes(cut.from + cut.seconds - 0.05);
    }
    if (cuts.length) { C.seek(0.3); if (Math.max(0, ...movers.filter((o) => shown(o)).map((o) => { const p = new T.Box3().setFromObject(o).getCenter(new T.Vector3()).project(C.camera); return Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1 ? most(o, 0, 0.6) : 0; })) < 0.012) general.push('nothing moves in the first half second. That is when people decide to keep watching: start with something already happening'); }
    // the picture: before, on and after
    const seen = rows.filter((r) => r.at >= r.from && r.at < r.to), gap = 6, cw = Math.floor(Math.min((tall ? 900 : 1560) / 3, (3000 / Math.max(1, seen.length)) * W / H)), ch = Math.round(cw * H / W), bar = 30, cv = document.createElement('canvas'); cv.width = 3 * (cw + gap) + gap; cv.height = Math.max(1, seen.length) * (ch + bar + gap) + gap;
    const g = cv.getContext('2d'); g.fillStyle = '#2a2230'; g.fillRect(0, 0, cv.width, cv.height); g.imageSmoothingQuality = 'high'; g.textBaseline = 'middle'; C.use('film');
    seen.forEach((r, k) => { const y = gap + k * (ch + bar + gap); g.font = 'bold 16px system-ui, sans-serif'; g.fillStyle = '#fff0dc'; const s = `${r.cut}  ${r.does.replaceAll('"', '')}, ${r1(r.at)} s${r.react ? '.  ' + r.react.replaceAll('"', '') + ' reacts' : ''}`; g.fillText(s, gap + 4, y + bar / 2, cv.width - gap * 3);
      [Math.max(r.from + first, r.at - 0.7), Math.min(r.to - 0.05, r.at + 0.04), Math.min(r.to - 0.05, r.at + 0.8)].forEach((t, c) => { C.seek(t); g.drawImage(R.domElement, gap + c * (cw + gap), y + bar, cw, ch); }); });
    let q = 0.85, d = cv.toDataURL('image/jpeg', q); while (d.length * 0.75 > 500000 && q > 0.45) d = cv.toDataURL('image/jpeg', q -= 0.08);
    C.seek(t0); return { d, rows, general, w: cv.width, h: cv.height };
  }

  /* ---------- hands: every hold in the film, measured and photographed ---------- */
  // Every sixth of a second, how far each palm is from the clay it should be on (person().gaps(), clay-grip.js). A hold that is off by more than half a finger is noted.
  function hands({ draw = false, max = 12 } = {}) {
    const t0 = C.t, people = [], holds = new Map(), D = C.duration; S.traverse((o) => { if (o.gaps && !skip(o)) people.push(o); });
    for (let n = 0; n <= Math.floor(D * 6 - 0.5); n++) {
      const t = n / 6 + 0.02; C.seek(t);
      for (const p of people) if (shown(p)) for (const { hand, thing, gap } of p.gaps()) if (shown(thing)) {                      // a bun that is eaten is not held any more
        const key = p.uuid + '|' + thing.uuid, h = holds.get(key) ?? holds.set(key, { p, thing, times: [], bad: [] }).get(key); if (h.times.at(-1) !== t) h.times.push(t);
        const off = Math.abs(gap) / p.size; if (off > 0.045) h.bad.push({ t, hand, gap });
      }
    }
    const nameOf = (o) => { for (let q = o; q && q !== S; q = q.parent) if (q.name) return q.name; return say(o); }, list = [...holds.values()].sort((a, b) => a.times[0] - b.times[0]);
    const notes = list.filter((h) => h.bad.length).map((h) => { const w = h.bad.reduce((a, b) => (Math.abs(b.gap) > Math.abs(a.gap) ? b : a)), a = h.bad[0].t, z = h.bad.at(-1).t;
      return `${nameOf(h.p)}'s hand is ${r2(Math.abs(w.gap))} ${w.gap > 0 ? 'short of' : 'inside'} ${nameOf(h.thing)} ${z - a > 0.2 ? `between ${r1(a)} and ${r1(z)} s` : `at ${r1(a)} s`}. Stand them closer, lean them in, or give it a place to hold: by, high, from`; });
    const rows = list.map((h) => ({ who: nameOf(h.p), thing: nameOf(h.thing), from: r1(h.times[0]), to: r1(h.times.at(-1)), ok: !h.bad.length }));
    if (!draw || !list.length) { C.seek(t0); return { notes, rows }; }
    const pics = list.slice(0, max), w = 520, hh = 400, cols = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(pics.length * 2) / 2) * 2)), cv = document.createElement('canvas'), g = cv.getContext('2d'), cam = new T.PerspectiveCamera(30, w / hh, 0.05, 200);
    cv.width = cols * w; cv.height = Math.ceil(pics.length * 2 / cols) * hh; g.font = '600 18px system-ui, sans-serif'; g.textBaseline = 'middle';
    pics.forEach((h, i) => {
      const t = h.bad.length ? h.bad[Math.floor(h.bad.length / 2)].t : h.times[Math.floor(h.times.length / 2)]; C.use(C.hasFilm ? 'film' : Object.keys(C.shots)[0]); C.seek(t);
      const at = new T.Vector3(...h.p.handAt(0)).lerp(new T.Vector3(...h.p.handAt(1)), 0.5), one = h.p.gaps().filter((q) => q.thing === h.thing); if (one.length === 1) at.set(...h.p.handAt(one[0].hand));
      const d = C.camera.position.clone().sub(at), yaw = Math.atan2(d.x, d.z), far = 2.1 * h.p.size;
      [[yaw, 0.16], [yaw + 1.1, 0.6]].forEach(([y, e], k) => {                                 // from where the film stands, and from round the side and above
        cam.position.set(at.x + Math.sin(y) * Math.cos(e) * far, at.y + Math.sin(e) * far, at.z + Math.cos(y) * Math.cos(e) * far); cam.lookAt(at); cam.updateMatrixWorld(); R.setRenderTarget(null); R.render(S, cam);
        const n = i * 2 + k, x = (n % cols) * w, yy = Math.floor(n / cols) * hh, c = R.domElement, cw = Math.min(c.width, c.height * w / hh), ch = cw * hh / w; g.drawImage(c, (c.width - cw) / 2, (c.height - ch) / 2, cw, ch, x, yy, w, hh);
        const tag = `${nameOf(h.p)} · ${nameOf(h.thing)}  ${r1(t)}s${h.bad.length ? '  FIX' : ''}`; g.fillStyle = h.bad.length ? '#b3261e' : 'rgba(30,20,40,.78)'; g.fillRect(x + 6, yy + 6, g.measureText(tag).width + 16, 28); g.fillStyle = '#fff0dc'; g.fillText(tag, x + 14, yy + 21);
      });
    });
    const url = cv.toDataURL('image/jpeg', 0.84); C.seek(t0); return { notes, rows, d: url, more: list.length - pics.length };
  }

  window.__audit = { blocked, build, away, turn, direct, hands };
  return true;
})()
