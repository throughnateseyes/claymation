// clay-table.js: put the clay set on a real table. Call it LAST in scene(), after the shots:
//   import { tabletop } from './lib/clay-table.js';
//   tabletop(stage, { surface: 'desk', base: 'board', backdrop: 'room', clutter: 0.6 });
// The set is cut to a base with an edge, the base sits on a table at true size (a thumbprint is about 18 mm), a soft
// room stands behind and the maker's mess lies around. Only clay is clay: wood, paper, metal and ceramic are plain
// materials with small painted textures, and that contrast is what sells "tiny and handmade". Adds shots 'bts' and 'desk-level'.
import { model, clay, rng, noise, MOODS, THREE } from './claykit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const SURFACES = {           // light, dark, planks, stains
  desk:    ['#caa47c', '#94704f', 3, 0],      // oiled oak
  bench:   ['#cdb08a', '#9a7a55', 2, 1],      // worn beech, paint and glue marks
  kitchen: ['#eadcc4', '#c4a983', 6, 0],      // pale scrubbed pine planks
};
const BASES = {              // thickness mm, margin mm past the clay, round, top colours, edge colours, roughness, metalness
  board: [12, 14, false, ['#e8d2ab', '#c9a676'], ['#f0dcb8', '#9c7b55'], 0.7, 0],     // plywood, layers on the edge
  mat:   [3, 40, false, ['#2f6f5a', '#2a6553'], ['#24584a', '#1d4a3e'], 0.85, 0],      // self-healing cutting mat
  cake:  [12, 0, true, ['#e4e1da', '#b9b5ad'], ['#d9d5cc', '#a9a49b'], 0.32, 0.75],  // foil cake board
  card:  [2.5, 10, false, ['#c9a77c', '#b38f63'], ['#a98a64', '#8c6f4d'], 0.9, 0],   // kraft card
};
const hexRGB = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mixRGB = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

// A small painted texture. fn(g, w, h) draws on a 2D canvas.
function paint(w, h, fn) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  fn(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// Wood grain into a rectangle of a canvas: planks run along x.
function wood(g, x0, y0, w, h, light, dark, planks, seed, fine = 1) {
  const img = g.createImageData(w, h), d = img.data, A = hexRGB(light), B = hexRGB(dark), ph = h / planks;
  for (let y = 0; y < h; y++) {
    const p = Math.floor(y / ph), v = (y - p * ph) / ph, edge = Math.min(v, 1 - v) * ph, tone = (noise(p * 3.1, 0, 0, seed) - 0.5) * 0.35;
    for (let x = 0; x < w; x++) {
      const u = x / w * fine, warp = noise(u * 1.4 + p * 9, v * 2.2, 0, seed) * 2.6;
      const ring = 0.5 + 0.5 * Math.sin((v * 22 + warp * 3) * Math.PI * 2);
      let k = Math.pow(ring, 6) * 0.3 + noise(u * 120, v * 30, p, seed + 5) * 0.22 + noise(u * 4, v * 3, p, seed + 9) * 0.3 + tone;
      if (planks > 1 && edge < 1.5) k = 1.5;                                          // the seam between planks
      const c = mixRGB(A, B, Math.max(0, Math.min(1.6, k))), i = (y * w + x) * 4;
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    }
  }
  g.putImageData(img, x0, y0);
}
const blob = (g, x, y, rx, ry, color, a) => {
  const gr = g.createRadialGradient(x, y, 0, x, y, rx);
  gr.addColorStop(0, color.replace(')', `,${a})`).replace('rgb', 'rgba')); gr.addColorStop(1, color.replace(')', ',0)').replace('rgb', 'rgba'));
  g.save(); g.translate(x, y); g.scale(1, ry / rx); g.translate(-x, -y); g.fillStyle = gr; g.beginPath(); g.arc(x, y, rx, 0, 7); g.fill(); g.restore();
};
const rgbStr = (c) => `rgb(${c.map((v) => Math.round(v)).join(',')})`;

// Geometry bins: plain three.js shapes, merged so each material is one draw call.
function bins() {
  const B = {}, col = new THREE.Color(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3();
  const add = (kind, geo, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1, color = '#ffffff', uv, vc } = {}) => {
    uv ??= [0.3, 0.6, 0.7, 0.65];                                                      // plain colour unless a part asks for grain, paper or marks
    let g = geo.index ? geo.toNonIndexed() : geo;
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', ...(vc ? ['color'] : [])].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.position.count;
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
    if (uv) { const U = g.attributes.uv; for (let i = 0; i < n; i++) U.setXY(i, uv[0] + (uv[2] - uv[0]) * (uv.length > 4 ? U.getX(i) : 0.5), uv[1] + (uv[3] - uv[1]) * (uv.length > 4 ? U.getY(i) : 0.5)); }
    if (!vc) { const C = new Float32Array(n * 3); col.set(color); for (let i = 0; i < n; i++) col.toArray(C, i * 3); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); }
    g.applyMatrix4(m4.compose(new THREE.Vector3(...at), q.setFromEuler(e.set(...rot)), Array.isArray(scale) ? s.set(...scale) : s.setScalar(scale)));
    (B[kind] ??= []).push(g); return g;
  };
  return { add, B };
}
// A lathe profile with tight bevels at each corner, so flat faces shade flat.
const lathe = (pts, segs = 28, e = 0.6) => {
  const out = [];
  pts.forEach((p, i) => {
    const a = pts[i - 1], b = pts[i + 1];
    if (!a || !b) { out.push(p); return; }
    const to = (q) => { const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1, k = Math.min(e, l / 3) / l; return [p[0] + dx * k, p[1] + dy * k]; };
    out.push(to(a), to(b));
  });
  return new THREE.LatheGeometry(out.map(([x, y]) => new THREE.Vector2(Math.max(0, x), y)), segs);
};
const cyl = (r, h, segs = 14, r2 = r) => new THREE.CylinderGeometry(r2, r, h, segs);

// The colours of the scene's own clay, most used first: spare clay comes from the same blocks.
function palette(meshes) {
  const bins = new Map(), c = new THREE.Color(), hsl = {};
  const vote = (r, g, b, w) => {
    c.setRGB(r, g, b); c.getHSL(hsl); if (hsl.l < 0.06 || hsl.l > 0.93) return;
    const k = `${Math.round(hsl.h * 14) % 14},${Math.round(hsl.s * 3)},${Math.round(hsl.l * 4)}`, o = bins.get(k) ?? { n: 0, c: c.clone() };
    o.n += w; bins.set(k, o);
  };
  for (const m of meshes) {
    const C = m.geometry.attributes.color, I = m.instanceColor;
    if (C) { const step = Math.max(1, Math.floor(C.count / 3000)); for (let i = 0; i < C.count; i += step) vote(C.getX(i), C.getY(i), C.getZ(i), step / (m.isInstancedMesh ? 1 : 4)); }
    if (I) for (let i = 0; i < I.count; i++) vote(I.getX(i), I.getY(i), I.getZ(i), 40);
  }
  const out = [...bins.values()].sort((a, b) => b.n - a.n).map((o) => o.c);
  return out.length ? out.slice(0, 8) : [new THREE.Color('#e8573f'), new THREE.Color('#45aed2'), new THREE.Color('#f0c98a')];
}

export function tabletop(stage, opts = {}) {
  const o = { surface: 'desk', base: 'board', backdrop: 'room', clutter: 0.5, lamp: opts.backdrop !== 'sky', seed: 3, size: null, yaw: null, paper: '#e9ddcc', ...opts };   // under a sky shell the arm lamp would hang in the sky of every low shot
  const S = stage.options, T = S.thumb, k = T / 18, R = S.radius, scene = stage.scene;      // k: scene units per millimetre
  const [baseMm, marginMm, round, baseTop, baseEdge, baseRough, baseMetal] = BASES[o.base] ?? BASES.board;
  const [wl, wd, planks, stains] = SURFACES[o.surface] ?? SURFACES.desk;
  const r = rng(o.seed), rr = (a, b) => a + (b - a) * r();
  scene.updateMatrixWorld(true);
  const t0 = performance.now(), ms = {}, mark = (n) => { ms[n] = Math.round(performance.now() - t0); };

  /* 1. what is there: the clay set, and the ground that runs off to the horizon */
  const meshes = [];
  scene.traverse((m) => { if ((m.isMesh || m.isPoints) && !m.userData.backdrop && !m.userData.table && m.geometry?.attributes.position) meshes.push(m); });
  const box = new THREE.Box3(), mb = new THREE.Box3(), content = new THREE.Box3();
  for (const m of meshes) {
    if (m.isInstancedMesh) { m.computeBoundingBox(); mb.copy(m.boundingBox).applyMatrix4(m.matrixWorld); }
    else { m.geometry.boundingBox ?? m.geometry.computeBoundingBox(); mb.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld); }
    m.userData.tb = mb.clone();
    const sz = mb.getSize(box.min.clone());
    if (Math.max(sz.x, sz.z) < R * 2.5 && isFinite(sz.x)) content.union(mb);
  }
  if (content.isEmpty()) content.set(new THREE.Vector3(-R, 0, -R), new THREE.Vector3(R, R * 0.3, R));

  /* 2. which way is front: where the scene's own cameras stand, snapped to a quarter turn */
  let fx = 0, fz = 0;
  for (const s of Object.values(stage.shots)) { const dx = s.pos[0] - s.tgt[0], dz = s.pos[2] - s.tgt[2], l = Math.hypot(dx, dz) || 1; fx += dx / l; fz += dz / l; }
  const turn = o.yaw ?? (fx || fz ? Math.round(Math.atan2(fx, fz) / (Math.PI / 2)) : 0), yaw = turn * Math.PI / 2, odd = Math.abs(turn) % 2 === 1;

  /* 3. the footprint the clay is cut to (world, axis aligned) */
  const pad = Math.max(T * 0.9, 0.05 * Math.max(content.max.x - content.min.x, content.max.z - content.min.z));
  const cx = (content.min.x + content.max.x) / 2, cz = (content.min.z + content.max.z) / 2;
  let hx = Math.min(R * 1.6, Math.max(R * 0.5, (content.max.x - content.min.x) / 2 + pad)), hz = Math.min(R * 1.6, Math.max(R * 0.5, (content.max.z - content.min.z) / 2 + pad));
  if (o.size) [hx, hz] = odd ? [o.size[1] / 2, o.size[0] / 2] : [o.size[0] / 2, o.size[1] / 2];
  const rad = round ? (hx + hz) / 2 * 1.1 : 0;
  const inside = round ? (x, z) => Math.hypot(x - cx, z - cz) < rad : (x, z) => Math.abs(x - cx) < hx && Math.abs(z - cz) < hz;
  const triHits = round
    ? (x0, x1, z0, z1) => Math.hypot(Math.max(x0 - cx, 0, cx - x1), Math.max(z0 - cz, 0, cz - z1)) < rad
    : (x0, x1, z0, z1) => x1 > cx - hx && x0 < cx + hx && z1 > cz - hz && z0 < cz + hz;
  const contains = round ? (b) => [[b.min.x, b.min.z], [b.max.x, b.min.z], [b.min.x, b.max.z], [b.max.x, b.max.z]].every(([x, z]) => inside(x, z))
    : (b) => b.min.x > cx - hx && b.max.x < cx + hx && b.min.z > cz - hz && b.max.z < cz + hz;

  // points round the edge, each with its outward normal
  const edge = [], step = Math.max(T * 0.3, (round ? 6.3 * rad : 4 * (hx + hz)) / 420);
  if (round) { const n = Math.ceil(6.283 * rad / step); for (let i = 0; i < n; i++) { const a = i / n * 6.283; edge.push({ x: cx + Math.cos(a) * rad, z: cz + Math.sin(a) * rad, nx: Math.cos(a), nz: Math.sin(a) }); } }
  else {
    const C = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    for (let s = 0; s < 4; s++) {
      const [ax, az] = C[s], [bx, bz] = C[(s + 1) % 4], len = Math.hypot((bx - ax) * hx, (bz - az) * hz), n = Math.max(2, Math.ceil(len / step));
      const nx = s === 3 ? 1 : s === 1 ? -1 : 0, nz = s === 0 ? 1 : s === 2 ? -1 : 0;
      for (let f = 0; f < 3; f++) { const a = Math.atan2(az, ax) - Math.PI / 4 + f * Math.PI / 4 - Math.PI / 4; edge.push({ x: cx + ax * hx, z: cz + az * hz, nx: Math.cos(a + Math.PI / 4), nz: Math.sin(a + Math.PI / 4) }); }   // round the corner
      for (let i = 1; i < n; i++) edge.push({ x: cx + (ax + (bx - ax) * i / n) * hx, z: cz + (az + (bz - az) * i / n) * hz, nx, nz });
    }
  }
  edge.forEach((e) => { e.h = -Infinity; e.c = null; });
  const cell = step * 2, grid = new Map(), key = (i, j) => i * 73856 + j;
  edge.forEach((e, i) => { const kk = key(Math.floor(e.x / cell), Math.floor(e.z / cell)); grid.set(kk, [...(grid.get(kk) ?? []), i]); });

  /* 4. trim the ground: drop triangles off the base (cheaper, and keeps the lens and shadow passes clean), and read its height round the edge */
  const used = new Map(); meshes.forEach((m) => used.set(m.geometry, (used.get(m.geometry) ?? 0) + 1));
  const v = new THREE.Vector3(), colA = new THREE.Color();
  for (const m of meshes) {
    const b = m.userData.tb, sz = b.getSize(new THREE.Vector3());
    if (m.isInstancedMesh || m.isPoints || contains(b) || !triHits(b.min.x, b.max.x, b.min.z, b.max.z)) continue;
    const ground = sz.x > hx * 1.2 || sz.z > hz * 1.2;
    if (!ground) continue;                                                            // a building over the edge is only clipped
    const g = m.geometry, P = g.attributes.position, Cc = g.attributes.color, I = g.index, n = P.count, W = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld).toArray(W, i * 3);
    const tris = I ? I.count / 3 : n / 3, keep = [];
    for (let t = 0; t < tris; t++) {
      const a = I ? I.getX(t * 3) : t * 3, bb = I ? I.getX(t * 3 + 1) : t * 3 + 1, c = I ? I.getX(t * 3 + 2) : t * 3 + 2;
      const ax = W[a * 3], ay = W[a * 3 + 1], az = W[a * 3 + 2], bx = W[bb * 3], by = W[bb * 3 + 1], bz = W[bb * 3 + 2], qx = W[c * 3], qy = W[c * 3 + 1], qz = W[c * 3 + 2];
      const x0 = Math.min(ax, bx, qx), x1 = Math.max(ax, bx, qx), z0 = Math.min(az, bz, qz), z1 = Math.max(az, bz, qz);
      if (!triHits(x0 - T, x1 + T, z0 - T, z1 + T)) continue;
      keep.push(a, bb, c);
      const ux = bx - ax, uy = by - ay, uz = bz - az, wx = qx - ax, wy = qy - ay, wz = qz - az, ny = uz * wx - ux * wz, nl = Math.hypot(uy * wz - uz * wy, ny, ux * wy - uy * wx);
      if (!nl || Math.abs(ny / nl) < 0.2) continue;                                   // only the top of the ground
      for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++) for (let j = Math.floor(z0 / cell); j <= Math.floor(z1 / cell); j++) {
        for (const ei of grid.get(key(i, j)) ?? []) {
          const e = edge[ei], d = ux * wz - uz * wx, s1 = ((e.x - ax) * wz - (e.z - az) * wx) / d, s2 = (ux * (e.z - az) - uz * (e.x - ax)) / d;
          if (s1 < -1e-4 || s2 < -1e-4 || s1 + s2 > 1 + 1e-4) continue;
          const y = ay + uy * s1 + wy * s2;
          if (y > e.h) {
            e.h = y;
            if (Cc) { const w0 = 1 - s1 - s2; e.c = [0, 1, 2].map((ch) => Cc.getComponent(a, ch) * w0 + Cc.getComponent(bb, ch) * s1 + Cc.getComponent(c, ch) * s2); }
          }
        }
      }
    }
    if (used.get(g) === 1 && keep.length < tris * 3) { g.setIndex(keep); g.computeBoundingSphere(); }
  }
  // fill gaps, then a running median so one odd bump does not raise a wall
  const hs = edge.map((e) => e.h), ok = hs.filter(isFinite), floorGuess = ok.length ? Math.min(...ok) : content.min.y;
  const med = hs.map((_, i) => { const w = []; for (let d = -4; d <= 4; d++) { const h = hs[(i + d + hs.length) % hs.length]; if (isFinite(h)) w.push(h); } w.sort((a, b) => a - b); return w.length ? w[w.length >> 1] : floorGuess; });
  edge.forEach((e, i) => { e.h = med[i]; });
  const top = Math.min(floorGuess, ...med) - T * 0.45, desk = top - baseMm * k;          // base top, then the table top, in scene units

  mark('trim');
  /* 5. cut every clay material to the footprint (shadows too). Ours stay whole. */
  const planes = round
    ? Array.from({ length: 32 }, (_, i) => { const a = i / 32 * 6.283, nx = -Math.cos(a), nz = -Math.sin(a); return new THREE.Plane(new THREE.Vector3(nx, 0, nz), rad * 1.003 - (nx * cx + nz * cz)); })
    : [new THREE.Plane(new THREE.Vector3(1, 0, 0), hx - cx), new THREE.Plane(new THREE.Vector3(-1, 0, 0), hx + cx), new THREE.Plane(new THREE.Vector3(0, 0, 1), hz - cz), new THREE.Plane(new THREE.Vector3(0, 0, -1), hz + cz)];
  const never = planes.map(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e9));            // same count, never cuts: our clay reuses the scene's program
  stage.renderer.localClippingEnabled = true;
  const cutAll = () => scene.traverse((m) => {
    if (m.userData.table || m.userData.backdrop || !m.material) return;
    for (const mat of [].concat(m.material)) if (mat.clippingPlanes !== planes && !mat.userData.table) { mat.clippingPlanes = planes; mat.clipShadows = true; mat.needsUpdate = true; }
  });
  cutAll();

  /* 6. our pieces, built in millimetres in the table's own frame (front is +z) */
  const holder = new THREE.Group(); holder.userData.table = true;
  holder.position.set(cx, desk, cz); holder.rotation.y = yaw; holder.scale.setScalar(k); holder.updateMatrixWorld(true);
  const HW = (odd ? hz : hx) / k + marginMm, HD = (odd ? hx : hz) / k + marginMm, RAD = rad / k + 6;   // base half sizes, mm
  const front = Math.max(220, HD * 0.6), sideW = Math.max(260, HW * 0.75), backD = Math.max(260, HD * 0.7);
  const deskW = 2 * (HW + sideW) + 200, deskZ1 = HD + front, deskZ0 = -HD - backD, deskD = deskZ1 - deskZ0, deskX = -HW * 0.08;
  const toWorld = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(holder.matrixWorld);
  const { add, B } = bins(), FLAT = [0.3, 0.6, 0.7, 0.65], WOOD = [0, 0.75, 0.5, 1, 1], PAPER = [0.5, 0.75, 1, 1, 1];
  const pal = palette(meshes), hexOf = (c) => '#' + c.getHexString(), spare = [];

  // the table top: one slab with a painted top, as wide as the shot needs
  const deskTex = paint(1024, 512, (g, w, h) => {
    wood(g, 0, 0, w, h, wl, wd, planks, o.seed, deskW / 600);
    const px = w / deskW, X = (x) => (x - deskX + deskW / 2) * px, Z = (z) => (z - deskZ0) * h / deskD;
    for (let i = 0; i < 14; i++) blob(g, X(rr(-HW - sideW, HW + sideW)), Z(rr(deskZ0, deskZ1)), rr(10, 28) * px, rr(8, 20) * px, 'rgb(255,250,240)', 0.08);   // dusty fingerprints
    g.strokeStyle = 'rgba(70,45,30,0.06)'; g.lineWidth = 1;
    for (let i = 0; i < 5; i++) { const x = X(rr(-HW - sideW, HW + sideW)), y = Z(rr(deskZ0, deskZ1)); for (let j = 1; j < 6; j++) { g.beginPath(); g.ellipse(x, y, j * 1.6 * px, j * 2 * px, 0.3, 0, 6.3); g.stroke(); } }
    for (let i = 0; i < 26; i++) { const c = pal[i % pal.length]; blob(g, X(rr(-HW - sideW * 0.8, HW + sideW * 0.8)), Z(rr(-HD - 60, HD + front * 0.7)), rr(3, 9) * px, rr(2, 6) * px, rgbStr(hexRGB(hexOf(c)).map((x) => x * 0.9)), 0.35); }   // clay smears
    if (stains) for (let i = 0; i < 7; i++) blob(g, X(rr(-HW - sideW, HW + sideW)), Z(rr(deskZ0, deskZ1)), rr(15, 60) * px, rr(10, 40) * px, i % 2 ? 'rgb(90,60,40)' : 'rgb(240,240,235)', 0.18);
  });
  const deskGeo = new THREE.BoxGeometry(deskW, 36, deskD); deskGeo.translate(deskX, -18, (deskZ0 + deskZ1) / 2);
  const white = (g) => { g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g; };
  const deskMesh = new THREE.Mesh(white(deskGeo), new THREE.MeshStandardMaterial({ map: deskTex, roughness: 0.6, vertexColors: true, side: THREE.DoubleSide, fog: false }));
  deskMesh.receiveShadow = true; holder.add(deskMesh);

  // the base the clay sits on, with a slightly rough edge
  mark('desk');
  let baseMat;
  const baseTex = paint(1024, 1024, (g, w, h) => {
    const T0 = hexRGB(baseTop[0]), T1 = hexRGB(baseTop[1]), E0 = hexRGB(baseEdge[0]), E1 = hexRGB(baseEdge[1]), th = 768;
    if (o.base === 'board') wood(g, 0, 0, w, th, baseTop[0], baseTop[1], 1, o.seed + 4, 2 * HW / 400);
    else {
      const img = g.createImageData(w, th), d = img.data;
      for (let y = 0; y < th; y++) for (let x = 0; x < w; x++) {
        const n = o.base === 'cake' ? noise(x * 0.09, y * 0.05, 0, 3) * 0.6 + noise(x * 0.4, y * 0.3, 0, 4) * 0.4 : noise(x * 0.5, y * 0.5, 0, 5) * 0.5 + noise(x * 0.03, y * 0.03, 0, 6) * 0.5;
        const c = mixRGB(T0, T1, n), i = (y * w + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
    }
    if (o.base === 'mat') {                                                              // a grid printed every 10 mm, bolder every 50
      const sx = w / (2 * HW), sy = th / (2 * HD);
      for (let mm = 0; mm <= 2 * Math.max(HW, HD); mm += 10) {
        g.strokeStyle = mm % 50 ? 'rgba(190,230,205,0.35)' : 'rgba(225,245,230,0.6)'; g.lineWidth = mm % 50 ? 1 : 2;
        g.beginPath(); g.moveTo(mm * sx, 0); g.lineTo(mm * sx, th); g.moveTo(0, mm * sy); g.lineTo(w, mm * sy); g.stroke();
      }
      g.strokeStyle = 'rgba(225,245,230,0.3)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, th); g.moveTo(w, 0); g.lineTo(0, th); g.stroke();
    }
    for (let y = th; y < h; y++) {                                                       // the edge: plywood layers, or plain
      const f = (y - th) / (h - th), band = o.base === 'board' ? (Math.floor(f * 7) % 2) : (noise(0, f * 30, 0, 2) > 0.5 ? 1 : 0);
      g.fillStyle = rgbStr(mixRGB(E0, E1, band * 0.8 + noise(0, y * 0.7, 0, 1) * 0.2)); g.fillRect(0, y, w, 1);
    }
  });
  {
    const pts = [];
    if (round) for (let i = 0; i < 96; i++) { const a = i / 96 * 6.283, j = 1 + (noise(i * 0.4, 0, 0, 8) - 0.5) * 0.004; pts.push(new THREE.Vector2(Math.cos(a) * RAD * j, -Math.sin(a) * RAD * j)); }
    else {
      const lumpy = (t, s) => (noise(t * 0.08, s, 0, 11) - 0.5) * (o.base === 'board' ? 1.2 : 0.6);
      const side = (ax, az, bx, bz, s) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 15); for (let i = 0; i < n; i++) { const f = i / n, x = ax + (bx - ax) * f, z = az + (bz - az) * f; pts.push(new THREE.Vector2(x + (bz !== az ? lumpy(i, s) : 0), -(z + (bx !== ax ? lumpy(i, s) : 0)))); } };
      const cr = o.base === 'mat' ? 6 : 2.5;
      side(-HW + cr, HD, HW - cr, HD, 1); side(HW, HD - cr, HW, -HD + cr, 2); side(HW - cr, -HD, -HW + cr, -HD, 3); side(-HW, -HD + cr, -HW, HD - cr, 4);
    }
    const bevel = Math.min(0.8, baseMm * 0.2);
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: baseMm - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 4 });
    g.rotateX(-Math.PI / 2); g.translate(0, bevel, 0);
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, ex = round ? RAD : HW, ez = round ? RAD : HD;
    for (let i = 0; i < P.count; i++) {
      if (N.getY(i) > 0.7) U.setXY(i, (P.getX(i) + ex) / (2 * ex), 0.25 + 0.75 * (1 - (P.getZ(i) + ez) / (2 * ez)));
      else U.setXY(i, 0.5, Math.min(0.249, Math.max(0.001, P.getY(i) / baseMm * 0.25)));
    }
    const m = new THREE.Mesh(white(g), baseMat = new THREE.MeshStandardMaterial({ map: baseTex, roughness: baseRough, metalness: baseMetal, vertexColors: true, side: THREE.DoubleSide, fog: false }));
    m.castShadow = m.receiveShadow = true; holder.add(m);
  }

  mark('base');
  /* the room behind: a paper sweep, or a soft lived-in room. Out of focus, it reads as shapes and light. */
  const emit = [];                                 // [first vertex, count, how it shines] so the mood can recolour it
  const glow = (geo, opt, fn) => { const g = add('emit', geo, { uv: FLAT, ...opt }); emit.push({ g, fn }); return g; };
  const wallZ = deskZ0 - 30, keyX = Math.sin(((stage.M.az ?? MOODS[stage.moodName].az) + S.sun) * Math.PI / 180 - yaw) >= 0 ? 1 : -1;
  if (o.backdrop !== 'none') {
    const dMm = (HW + sideW * 0.15) / 0.42 / (Math.tan(S.lens * Math.PI / 360) * 16 / 9), Zf = Math.max(wallZ + 3000, dMm * 1.4 + 700), Yt = Math.max(2000, dMm * 1.7), Yb = -760;   // the room holds every pull-back
    const wallC = o.backdrop === 'sweep' ? '#6f655e' : '#a99b8c', W2 = Math.max(deskW * 1.6 + 2000, dMm * 2.2 + 1200), Hh = Yt - Yb, Yc = (Yt + Yb) / 2, Dz = Zf - wallZ, Zc = (Zf + wallZ) / 2;
    const wall = (w, h, opt, c0, c1) => { const g = new THREE.PlaneGeometry(w, h, 1, 6), P = g.attributes.position, A = new THREE.Color(c0), Bc = new THREE.Color(c1), C = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) A.clone().lerp(Bc, P.getY(i) / h + 0.5).toArray(C, i * 3); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); add('room', g, { uv: FLAT, vc: true, ...opt }); };
    wall(W2, Hh, { at: [deskX, Yc, wallZ] }, wallC, '#968878');
    wall(Dz, Hh, { at: [deskX - W2 / 2, Yc, Zc], rot: [0, Math.PI / 2, 0] }, '#a2968a', '#8c8075');
    wall(Dz, Hh, { at: [deskX + W2 / 2, Yc, Zc], rot: [0, -Math.PI / 2, 0] }, '#a2968a', '#8c8075');
    add('room', new THREE.PlaneGeometry(W2, Dz), { uv: FLAT, at: [deskX, Yb, Zc], rot: [-Math.PI / 2, 0, 0], color: '#6e5240' });           // the floor
    wall(W2, Hh, { at: [deskX, Yc, Zf], rot: [0, Math.PI, 0] }, '#8c8075', '#7a6f66');
    add('room', new THREE.BoxGeometry(deskW - 40, 700, 20), { uv: FLAT, at: [deskX, -390, deskZ1 - 60], color: wd });                                    // the desk's apron
    if (o.backdrop === 'sweep') {                    // a sheet of paper laid under the set and curved up behind it
      const pw = Math.max(2 * HW + 500, 2 * HW * 1.7), z0 = HD + 120, zc = -HD - Math.min(backD * 0.5, 200), rc = 320, prof = [];
      for (let i = 0; i <= 6; i++) prof.push([z0 + (zc - z0) * i / 6, 0.6]);
      for (let i = 1; i <= 10; i++) { const a = i / 10 * Math.PI / 2; prof.push([zc - Math.sin(a) * rc, 0.6 + rc - Math.cos(a) * rc]); }
      for (let i = 1; i <= 4; i++) prof.push([zc - rc, rc + i * 300]);
      const cols = 9, P = [], C = [], idx = [], A = new THREE.Color(o.paper), c = new THREE.Color();
      prof.forEach(([z, y], j) => { for (let i = 0; i <= cols; i++) { const u = i / cols - 0.5; P.push(u * pw, y, z); c.copy(A).multiplyScalar(1 - Math.min(0.45, y / 2600) - u * u * 0.5).toArray(C, C.length); if (i < cols && j < prof.length - 1) { const a = j * (cols + 1) + i; idx.push(a, a + 1, a + cols + 1, a + 1, a + cols + 2, a + cols + 1); } } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(idx); g.computeVertexNormals();
      add('room', g, { uv: FLAT, vc: true });
    } else {
      // a window on the side the key light comes from, showing the mood's own sky
      const wx = deskX + keyX * Math.max(HW * 0.9, 700), wy0 = 160, ww = 1000, wh = 1150;
      glow(new THREE.PlaneGeometry(ww, wh * 0.72, 1, 1), { at: [wx, wy0 + wh * 0.64, wallZ + 3] }, (M, f) => (f > 0.5 ? M.top : M.haze));
      glow(new THREE.PlaneGeometry(ww, wh * 0.28, 1, 1), { at: [wx, wy0 + wh * 0.14, wallZ + 3] }, (M) => M.ground);
      for (const [w, h, x, y] of [[ww + 80, 60, 0, -30], [ww + 80, 50, 0, wh + 25], [60, wh, -ww / 2 - 10, wh / 2], [60, wh, ww / 2 + 10, wh / 2], [36, wh, 0, wh / 2], [ww, 36, 0, wh * 0.55]])
        add('room', new THREE.BoxGeometry(w, h, 50), { uv: FLAT, at: [wx + x, wy0 + y, wallZ + 20], color: '#c9c2b6' });
      const sill = o.backdrop === 'sky' ? 46 : 140; add('room', new THREE.BoxGeometry(ww + 160, 30, sill), { uv: FLAT, at: [wx, wy0 - 60, wallZ + sill / 2], color: '#c4bcae' });   // a deep sill pokes through the painted sky
      add('room', new THREE.BoxGeometry(420, wh + 300, 40), { uv: FLAT, at: [wx + keyX * (ww / 2 + 260), wy0 + wh / 2 + 80, wallZ + 60], color: '#a8927a' });   // a curtain
      // shelves with books, a jar and a plant on the other side
      const sx = deskX - keyX * (o.backdrop === 'sky' ? HW * 1.3 + 700 : Math.max(HW * 0.9, 700)), books = ['#7d4f4a', '#4f6b7d', '#c9a45a', '#6f7d4f', '#a8665a', '#3f4b5f', '#d8c6a5', '#8a5f7d'];
      for (const sy of [520, 980]) {
        add('room', new THREE.BoxGeometry(900, 24, 220), { uv: WOOD, at: [sx, sy, wallZ + 110], color: '#a07850' });
        let x = sx - 420;
        while (x < sx + 300) { const bw = rr(25, 55), bh = rr(180, 280); add('room', new THREE.BoxGeometry(bw, bh, rr(150, 200)), { uv: FLAT, at: [x + bw / 2, sy + 12 + bh / 2, wallZ + 110], rot: [0, 0, r() < 0.12 ? 0.25 : 0], color: books[Math.floor(r() * books.length)] }); x += bw + 2; }
      }
      add('room', lathe([[0, 0], [70, 0], [80, 160], [70, 180], [0, 180]]), { at: [sx + 360, 532, wallZ + 110], color: '#d9e0de' });
      add('room', lathe([[0, 0], [55, 0], [70, 120], [0, 120]]), { at: [sx + 340, 992, wallZ + 110], color: '#b8643f' });
      for (let i = 0; i < 9; i++) add('room', new THREE.SphereGeometry(1, 8, 6), { uv: FLAT, at: [sx + 340 + rr(-90, 90), 1130 + rr(0, 160), wallZ + 110 + rr(-60, 60)], scale: [rr(40, 70), rr(25, 45), rr(40, 70)], color: i % 2 ? '#4f8a52' : '#5f9a5c' });
      // a string of warm lights: soft round bokeh in every shot
      for (let i = 0; i < 16; i++) { const f = i / 15, x = deskX + (f - 0.5) * W2 * 0.55; glow(new THREE.SphereGeometry(12, 8, 6), { at: [x, 1500 - Math.sin(f * Math.PI) * 180 + (i % 2) * 20, wallZ + 40] }, (M, f, X) => X.bulb); }
    }
  }

  /* the two new shots, worked out from the base's real size */
  const aspect = 16 / 9, tanV = Math.tan(S.lens * Math.PI / 360), tanH = tanV * aspect;
  const setTop = content.max.y, midY = top + (setTop - top) * 0.32, bw = round ? rad : Math.max(hx, hz);
  let skyShell = null;
  if (o.backdrop === 'sky') {                      // a painted sky shell standing on the desk behind the set: low shots look up into sky, the pull-back shows the shell in the room
    const sh = (setTop - top) / k, Rx = HW * 1.3 + 160, Rz = HD + backD - 40, Ry = Math.max(sh * 1.8 + 200, 1.5 * (HD + front), Rx), g = new THREE.SphereGeometry(1, 36, 72, -0.3, Math.PI + 0.6, 0, Math.PI / 2);
    const ny = Float32Array.from({ length: g.attributes.position.count }, (_, i) => g.attributes.position.getY(i));   // how high each point is, as seen from the middle of the set
    g.scale(Rx, Ry, -Rz); g.translate(0, 0.5, 0); { const N = g.attributes.normal; for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); } /* normals face the set, or the soft-shadow pass reads the shell as fully shaded */ g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ny.length * 3), 3));
    skyShell = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }));   // an unlit painted card
    skyShell.userData.table = true; skyShell.userData.ny = ny; skyShell.material.userData.table = true;
  }

  const W = (x, y, z) => toWorld(x, (y - desk) / k, z).toArray();                     // local mm across, world y up
  const L = (x, z) => toWorld(x, 0, z);
  const tgtL = L(0, -HD * 0.05); const tgt = [tgtL.x, midY, tgtL.z];
  const dB = (HW + sideW * 0.15) / 0.42 / tanH * k;                                       // the base about 40% of the frame wide
  const btsAt = (d, el, az) => { const p = L(Math.sin(az) * Math.cos(el) * d / k, Math.cos(az) * Math.cos(el) * d / k); return [p.x, midY + Math.sin(el) * d, p.z]; };
  stage.shot('bts', { pos: btsAt(dB, 0.5, 0.32), tgt, focus: tgt, to: { pos: btsAt(dB * 0.9, 0.48, 0.28) }, seconds: 8,
    tall: { pos: btsAt((HW + sideW * 0.1) / 0.62 / (tanV * 0.9) * k, 0.62, 0.25), tgt } });
  const eye = desk + (baseMm + 30) * k, camZ = HD + front * 0.97, camX = HW * 0.08, fwdL = L(camX, camZ);
  const aim = (z, e, ndc) => { const dist = (z - HD) * k, pitch = Math.atan2(e - top, dist) - Math.atan(ndc * tanV), D = dist + HD * k; return [tgtL.x, e - Math.tan(pitch) * D, tgtL.z]; };
  const focusL = L(0, HD * 0.3), dl = { pos: [fwdL.x, eye, fwdL.z], tgt: aim(camZ, eye, 0.45), focus: [focusL.x, top + (setTop - top) * 0.15, focusL.z] };
  const fwd2 = L(camX - HW * 0.1, camZ);
  stage.shot('desk-level', { ...dl, to: { pos: [fwd2.x, eye, fwd2.z] }, seconds: 8, tall: { pos: W(HW * 0.05, desk + (baseMm + 40) * k, camZ + front * 0.12), tgt: aim(camZ + front * 0.12, desk + (baseMm + 40) * k, 0.97) } });   // a tall frame is about 1.6x taller

  /* the maker's mess: placed from a seed, outside the base, never in front of the scene's own cameras */
  const placed = [], shotCams = Object.values(stage.shots).map((s) => { const c = new THREE.PerspectiveCamera(S.lens, 16 / 9, 0.01, 1e5); c.position.set(...s.pos); c.lookAt(...s.tgt); c.updateMatrixWorld(); return c; });
  const tgts = Object.values(stage.shots).map((s) => new THREE.Vector3(...s.tgt)), names = Object.keys(stage.shots);
  const blocks = (x, z, rad, h) => {                                                     // tall things stay out of every shot's way
    const p = toWorld(x, h, z), btsCam = shotCams[names.indexOf("bts")];
    { const q = p.clone().project(btsCam); if (q.z < 1 && Math.abs(q.x) < 1.4 && q.y > -1.6 && q.y < 1.1 && p.distanceTo(btsCam.position) < 0.75 * tgts[names.indexOf("bts")].distanceTo(btsCam.position)) return true; }   // nothing big and blurred across the bottom of the pull-back
    if (h < 22) return false;
    return shotCams.some((c, i) => { const q = p.clone().project(c); return q.z < 1 && Math.abs(q.x) < 1.15 && q.y > -0.85 && q.y < 1.1 && p.distanceTo(c.position) < tgts[i].distanceTo(c.position); });
  };
  const zone = (name) => {
    const s = r() < 0.5 ? -1 : 1;
    if (name === 'side') return [s * (HW + 40 + r() * (sideW - 90)), rr(-HD - 60, HD + 60)];
    if (name === 'back') return [rr(-HW - sideW * 0.8, HW + sideW * 0.8), -HD - 40 - r() * (backD - 90)];
    if (name === 'front') return [rr(-HW - sideW * 0.6, HW + sideW * 0.6), HD + 30 + r() * (front - 80)];
    return [s * (HW + 50 + r() * (sideW * 0.6)), HD - r() * 80];                      // 'corner'
  };
  const spot = (zones, rad, h) => {
    for (let t = 0; t < 60; t++) {
      const [x, z] = zone(zones[t % zones.length]);
      if (Math.abs(x) < HW + rad + 12 && Math.abs(z) < HD + rad + 12) continue;
      if (Math.abs(x - deskX) > deskW / 2 - rad - 20 || z > deskZ1 - rad - 15 || z < deskZ0 + rad + 15) continue;
      if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < p.rad + rad + 8)) continue;
      if (blocks(x, z, rad, h)) continue;
      placed.push({ x, z, rad }); return [x, z];
    }
    return null;
  };
  const shadowsAt = [];                                                                  // [x, z, rx, rz, yaw, strength]
  // spare clay lumps go to the world, in scene units
  const lump = (l, x, z, a) => {
    const c = Math.cos(a), s = Math.sin(a), at = l.at ?? [0, 0, 0], p = toWorld(x + at[0] * c + at[2] * s, at[1] + 0.3, z - at[0] * s + at[2] * c), K = (u) => u * k;
    const out = { ...l, at: p.toArray(), rot: [(l.rot ?? [0, 0, 0])[0], (l.rot ?? [0, 0, 0])[1] + a + yaw, (l.rot ?? [0, 0, 0])[2]] };
    if (l.box) out.box = l.box.map(K); if (l.round) out.round = K(l.round); if (l.ball) out.ball = [].concat(l.ball).map(K);
    if (l.roll) out.roll = [l.roll[0].map(([u, y, w]) => toWorld(x + u * c + w * s, y + 0.3, z - u * s + w * c).toArray()), K(l.roll[1])], out.at = undefined, out.rot = undefined;
    spare.push(out);
  };
  const colour = (i) => hexOf(pal[i % pal.length]);
  const ITEMS = [
    [0.02, 'bar', ['side', 'back'], 50, 30, (x, z, a) => { const c = colour(0); lump({ box: [62, 18, 30], color: c, round: 3 }, x, z, a); lump({ box: [20, 17, 29], at: [44, 0, 3], rot: [0, 0.3, 0], color: c, round: 3 }, x, z, a); shadowsAt.push([x, z, 55, 30, a, 0.5]); }],
    [0.12, 'tool', ['side', 'front'], 80, 10, (x, z, a) => tool(x, z, a, 'loop')],
    [0.22, 'balls', ['side', 'front'], 40, 26, (x, z, a) => { for (let i = 0; i < 4; i++) { const d = rr(9, 15), u = rr(-28, 28), w = rr(-20, 20); lump({ ball: [d, d * 0.85, d], at: [u, d * 0.8, w], color: colour(1 + i) }, x, z, a); shadowsAt.push([x + u, z + w, d * 1.4, d * 1.4, 0, 0.5]); } }],
    [0.32, 'tape', ['back', 'side'], 40, 26, (x, z, a) => { add('rough', lathe([[23, 0], [34, 0], [34, 25], [23, 25], [23, 0]], 32), { uv: PAPER, at: [x, 0, z], color: '#d2c391' }); add('rough', cyl(23, 25, 24), { uv: FLAT, at: [x, 12.5, z], color: '#a9825a', scale: [0.99, 1.01, 0.99] }); shadowsAt.push([x, z, 46, 46, 0, 0.55]); }],
    [0.4, 'mug', ['back', 'side'], 55, 100, (x, z, a) => {
      add('ceramic', lathe([[0, 6], [36, 6], [37, 92], [40, 94], [41, 92], [41, 4], [38, 0], [0, 0]], 32), { at: [x, 0, z], color: '#7f9fb4' });
      add('ceramic', new THREE.TorusGeometry(22, 5, 8, 18, Math.PI * 1.1), { at: [x + Math.cos(a) * 40, 50, z - Math.sin(a) * 40], rot: [0, a, -Math.PI * 0.55], color: '#7f9fb4' });
      for (let i = 0; i < 3; i++) add('rough', cyl(3.5, 150), { uv: WOOD, at: [x + rr(-12, 12), 72, z + rr(-12, 12)], rot: [rr(-0.25, 0.25), 0, rr(-0.25, 0.25)], color: ['#d7b88a', '#b98a5c', '#e0c49a'][i] });
      shadowsAt.push([x, z, 58, 58, 0, 0.6]);
    }],
    [0.46, 'knife', ['side', 'front'], 75, 10, (x, z, a) => {
      add('metal', cyl(4.6, 95, 12), { uv: FLAT, at: [x, 4.6, z], rot: [0, a, Math.PI / 2], color: '#b9bec4' });
      const ca = Math.cos(a), sa = Math.sin(a), along = (d) => [x + ca * d, z - sa * d];
      const [kx, kz] = along(52); add('metal', cyl(5.4, 12, 12), { uv: FLAT, at: [kx, 5, kz], rot: [0, a, Math.PI / 2], color: '#d6d2c8' });
      const blade = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(0, -3), new THREE.Vector2(22, 0.5), new THREE.Vector2(0, 3)]), { depth: 0.5, bevelEnabled: false });
      const [bx, bz] = along(58); add('metal', blade, { uv: FLAT, at: [bx, 5, bz], rot: [Math.PI / 2, a, 0], color: '#e8ecef' });
      shadowsAt.push([x + ca * 10, z - sa * 10, 70, 12, a, 0.45]);
    }],
    [0.55, 'ruler', ['front', 'side'], 150, 3, (x, z, a) => { add('metal', new THREE.BoxGeometry(300, 1.2, 28), { uv: [0, 0.6875, 1, 0.75, 1], at: [x, 0.6, z], rot: [0, a, 0], color: '#c9ccd0' }); shadowsAt.push([x, z, 160, 20, a, 0.3]); }],
    [0.6, 'paper', ['back', 'side'], 120, 2, (x, z, a) => { add('rough', new THREE.BoxGeometry(210, 0.4, 148), { uv: [0, 0, 0.5, 0.5, 1], at: [x, 0.3, z], rot: [0, a + rr(-0.3, 0.3), 0], color: '#bdb5a8' }); }],
    [0.66, 'snake', ['side', 'front'], 55, 10, (x, z, a) => { lump({ roll: [[[-40, 4, 0], [-15, 4, 10], [10, 4, -6], [38, 4, 8]], 4.5], color: colour(2) }, x, z, a); lump({ box: [40, 14, 26], at: [10, 0, -32], rot: [0, 0.5, 0], color: colour(3), round: 3 }, x, z, a); shadowsAt.push([x, z, 50, 40, a, 0.4]); }],
    [0.72, 'wire', ['back', 'side'], 40, 8, (x, z, a) => { for (let i = 0; i < 4; i++) add('metal', new THREE.TorusGeometry(27 + i * 0.6, 1.1, 6, 40), { uv: FLAT, at: [x + i * 1.5, 1.2 + i * 1.6, z + i], rot: [Math.PI / 2 + i * 0.05, 0, 0], color: '#c98a5a' }); const c = new THREE.CatmullRomCurve3([[27, 1, 0], [50, 1, 10], [70, 1, -5], [90, 1, 8]].map((p) => new THREE.Vector3(p[0] * Math.cos(a) + x, p[1], -p[0] * Math.sin(a) + z + p[2]))); add('metal', new THREE.TubeGeometry(c, 24, 1.1, 5), { uv: FLAT, color: '#c98a5a' }); shadowsAt.push([x, z, 36, 36, 0, 0.3]); }],
    [0.8, 'phone', ['corner', 'front', 'side'], 70, 190, (x, z) => {
      const a = Math.atan2(-x, -z), ca = Math.cos(a), sa = Math.sin(a);              // it films the set
      for (let i = 0; i < 3; i++) { const b = i * 2.094 + 0.5; add('metal', cyl(2.2, 135, 8), { uv: FLAT, at: [x + Math.cos(b) * 28, 62, z + Math.sin(b) * 28], rot: [Math.sin(b) * 0.42, 0, -Math.cos(b) * 0.42], color: '#3a3a40' }); }
      add('metal', new THREE.SphereGeometry(9, 12, 8), { uv: FLAT, at: [x, 128, z], color: '#2c2c31' });
      add('rough', new THREE.BoxGeometry(150, 72, 8), { uv: FLAT, at: [x, 175, z], rot: [0, a, 0], color: '#26262b' });
      glow(new THREE.PlaneGeometry(140, 64), { uv: [0.5, 0, 1, 0.5, 1], at: [x - sa * 4.2, 175, z - ca * 4.2], rot: [0, a + Math.PI, 0] }, () => null);
      shadowsAt.push([x, z, 50, 50, 0, 0.35]);
    }],
    [0.88, 'jar', ['back'], 45, 110, (x, z) => { add('glass', lathe([[0, 0], [38, 0], [40, 4], [40, 100], [36, 108], [0, 108]], 28), { at: [x, 0, z], color: '#ffffff' }); for (let i = 0; i < 3; i++) add('rough', cyl(3, 170), { uv: WOOD, at: [x + rr(-14, 14), 85, z + rr(-14, 14)], rot: [rr(-0.2, 0.2), 0, rr(-0.2, 0.2)], color: '#c8955e' }); shadowsAt.push([x, z, 52, 52, 0, 0.35]); }],
    [0.93, 'tool', ['side', 'back'], 80, 10, (x, z, a) => tool(x, z, a, 'ball')],
  ];
  function tool(x, z, a, end) {                                                          // a wooden sculpting tool with metal ends
    const ca = Math.cos(a), sa = Math.sin(a), at = (d, y) => [x + ca * d, y, z - sa * d];
    add('rough', cyl(4.2, 110, 10, 3.2), { uv: WOOD, at: at(0, 4.2), rot: [0, a, Math.PI / 2], color: '#c8955e' });
    add('metal', cyl(1.4, 26, 6), { uv: FLAT, at: at(-66, 4.2), rot: [0, a, Math.PI / 2], color: '#c8ccd2' });
    if (end === 'loop') add('metal', new THREE.TorusGeometry(6, 0.9, 6, 20), { uv: FLAT, at: at(-84, 4.6), rot: [Math.PI / 2, 0, a], color: '#c8ccd2' });
    else add('metal', new THREE.SphereGeometry(2.6, 10, 8), { uv: FLAT, at: at(-80, 4.2), color: '#c8ccd2' });
    add('metal', cyl(1.4, 18, 6), { uv: FLAT, at: at(64, 4.2), rot: [0, a, Math.PI / 2], color: '#c8ccd2' });
    shadowsAt.push([x - ca * 10, z + sa * 10, 85, 10, a, 0.45]);
  }
  // soft clay in the foreground of the low shot
  const gap = camZ - HD;
  for (const [fx, fz, c] of [[camX - 0.5 * tanH * gap * 0.3, camZ - gap * 0.3, 0], [camX + 0.55 * tanH * gap * 0.55, camZ - gap * 0.55, 2]]) {
    placed.push({ x: fx, z: fz, rad: 30 });
    for (let i = 0; i < 2; i++) { const d = rr(8, 13); lump({ ball: [d, d * 0.85, d], at: [i * 22, d * 0.8, i * 9], color: colour(c + i) }, fx, fz, 0); shadowsAt.push([fx + i * 22, fz + i * 9, d * 1.4, d * 1.4, 0, 0.5]); }
  }

  const made = [];
  for (const [need, name, zones, rad, h, make] of ITEMS) if (o.clutter >= need) { const p = spot(zones, rad, h); if (p) { make(p[0], p[1], rr(0, Math.PI * 2)); made.push(name); } }
  // crumbs of clay round the base, more where the work happens
  for (let i = 0, n = Math.round(o.clutter * 46); i < n; i++) {
    const s = r() < 0.5 ? -1 : 1, onSide = r() < 0.6, x = onSide ? s * (HW + rr(4, 120)) : rr(-HW, HW), z = onSide ? rr(-HD, HD) : (r() < 0.7 ? HD : -HD) + s * rr(4, 90) * (r() < 0.7 ? 1 : -1);
    if (Math.abs(x) < HW + 3 && Math.abs(z) < HD + 3) continue;
    const d = rr(1.2, 3.6); lump({ ball: [d, d * 0.7, d * rr(0.8, 1.3)], at: [0, d * 0.4, 0], color: colour(Math.floor(r() * 5)), detail: 0.3 }, x, z, r() * 6);
  }

  /* a desk lamp: a prop by day, the warm light on the set by night */
  if (o.lamp && o.backdrop !== 'none') {
    const lx = -keyX * (HW + 120), lz = -HD - 90, hx2 = -keyX * HW * 0.45, hy = 420 + HD * 0.25, hz2 = -HD * 0.35;
    add('metal', cyl(55, 14, 24), { uv: FLAT, at: [lx, 7, lz], color: '#3e4a52' });
    const elbow = [lx * 0.75 + hx2 * 0.25, hy + 120, lz * 0.6 + hz2 * 0.4];
    const arm = (a, b) => { const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), g = cyl(5, d.length(), 8); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); add('metal', g, { uv: FLAT, at: new THREE.Vector3(...a).add(d.multiplyScalar(0.5)).toArray(), color: '#3e4a52' }); };
    arm([lx, 10, lz], elbow); arm(elbow, [hx2, hy, hz2]);
    const shade = new THREE.Group(); shade.position.set(hx2, hy, hz2); shade.lookAt(0, 0, 0); shade.rotateX(-Math.PI / 2); shade.updateMatrix();
    const sg = lathe([[22, 30], [30, 20], [62, -45], [60, -48]], 24); sg.applyMatrix4(shade.matrix); add('metal', sg, { uv: FLAT, color: '#3e4a52' });
    const bulb = new THREE.SphereGeometry(16, 10, 8); bulb.translate(0, -18, 0); bulb.applyMatrix4(shade.matrix); glow(bulb, {}, (M, f, X) => X.lamp);
    const at = toWorld(hx2, hy - 40, hz2), D = at.distanceTo(new THREE.Vector3(cx, top, cz));
    stage.lamp({ at: at.toArray(), color: '#ffc58a', power: 2.4 * Math.pow(D, 1.6), reach: D * 1.9, by: 'night' });   // reach stops at the set, so the room stays dark
  }

  mark('clutter');
  /* soft contact shadows under everything on the table (one draw) */
  const shTex = paint(128, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y++) for (let x = 64; x < 128; x++) { const u = Math.abs(x - 95.5) / 32, v = Math.abs(y - 31.5) / 32, d = Math.pow(Math.pow(u, 6) + Math.pow(v, 6), 1 / 6); g.fillStyle = `rgba(0,0,0,${Math.max(0, Math.min(1, (1 - d) / 0.25))})`; g.fillRect(x, y, 1, 1); }
  });
  const shGeos = shadowsAt.map(([x, z, rx, rz, a, s]) => { const g = new THREE.PlaneGeometry(rx * 2.3, rz * 2.3); g.rotateX(-Math.PI / 2); g.rotateY(a); g.translate(x, 0.25, z); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array([1, 1, 1, s, 1, 1, 1, s, 1, 1, 1, s, 1, 1, 1, s]), 4)); const U = g.attributes.uv; for (let i = 0; i < 4; i++) U.setX(i, U.getX(i) * 0.5); return g; });
  { const g = round ? new THREE.PlaneGeometry(RAD * 2.25, RAD * 2.25) : new THREE.PlaneGeometry(HW * 2 + 40, HD * 2 + 40); g.rotateX(-Math.PI / 2); g.translate(0, 0.2, 0); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array([1, 1, 1, 0.8, 1, 1, 1, 0.8, 1, 1, 1, 0.8, 1, 1, 1, 0.8]), 4)); const U = g.attributes.uv; for (let i = 0; i < 4; i++) U.setX(i, round ? U.getX(i) * 0.5 : 0.5 + U.getX(i) * 0.5); shGeos.push(g); }
  const shMesh = new THREE.Mesh(mergeGeometries(shGeos), new THREE.MeshBasicMaterial({ map: shTex, color: '#2a1a10', vertexColors: true, transparent: true, depthWrite: false, fog: false, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -2 }));
  shMesh.renderOrder = 1; holder.add(shMesh);

  /* plain materials: wood, paper, metal, ceramic, glass. The atlas holds grain, paper, ruler marks, a sketch and a phone screen. */
  const atlas = paint(1024, 1024, (g) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 1024);
    wood(g, 0, 0, 512, 256, '#ffffff', '#c8b8a4', 1, 7, 1);
    for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(160,140,120,${(i % 7) * 0.012})`; g.fillRect(512 + (i * 97.31) % 512, (i * 53.7) % 256, 2, 1); }   // paper fibres
    g.fillStyle = '#222'; for (let mm = 0; mm <= 300; mm++) { const x = 4 + mm / 300 * 1012, l = mm % 10 ? (mm % 5 ? 10 : 18) : 28; g.fillRect(x, 256, mm % 10 ? 1.4 : 2, l); }
    g.font = '18px sans-serif'; for (let cm = 1; cm < 30; cm++) g.fillText(String(cm), 4 + cm * 10 / 300 * 1012 - 5, 304);
    g.fillStyle = '#f4efe4'; g.fillRect(0, 512, 512, 512); g.strokeStyle = 'rgba(70,70,80,0.3)'; g.lineWidth = 1.5;          // a pencil sketch of the set
    for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(120 + (i % 3) * 140, 640 + Math.floor(i / 3) * 120, 40 + (i * 13) % 30, 30 + (i * 7) % 25, 0, 0, 6.3); g.stroke(); }
    for (let i = 0; i < 30; i++) { g.beginPath(); g.moveTo(40 + (i * 37) % 420, 560 + (i * 71) % 420); g.lineTo(60 + (i * 53) % 420, 570 + (i * 29) % 420); g.stroke(); }
    g.fillStyle = '#1a1a22'; g.fillRect(512, 512, 512, 512);                                                              // a phone screen showing the set
    pal.forEach((c, i) => { const cc = hexRGB(hexOf(c)); blob(g, 560 + ((i * 131) % 420), 640 + ((i * 89) % 300), 90, 70, rgbStr(cc), 0.9); });
  });
  const mats = {
    rough: new THREE.MeshStandardMaterial({ vertexColors: true, map: atlas, roughness: 0.8, side: THREE.DoubleSide, fog: false }),
    room: new THREE.MeshStandardMaterial({ vertexColors: true, map: atlas, roughness: 0.9, side: THREE.DoubleSide, fog: false }),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, map: atlas, roughness: 0.3, metalness: 0.85, side: THREE.DoubleSide, fog: false }),
    ceramic: new THREE.MeshStandardMaterial({ vertexColors: true, map: atlas, roughness: 0.18, side: THREE.DoubleSide, fog: false }),
    glass: new THREE.MeshStandardMaterial({ vertexColors: true, map: atlas, color: '#e6f2f0', roughness: 0.05, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, fog: false, envMapIntensity: 2 }),
    emit: new THREE.MeshBasicMaterial({ vertexColors: true, map: atlas, fog: false }),
  };
  let emitMesh = null;
  for (const [kind, list] of Object.entries(B)) {
    const geo = mergeGeometries(list), m = new THREE.Mesh(geo, mats[kind]);
    m.castShadow = kind !== 'emit' && kind !== 'glass' && kind !== 'room'; m.receiveShadow = kind !== 'emit';
    if (kind === 'glass') m.renderOrder = 2;
    if (kind === 'emit') { emitMesh = m; let at = 0; for (const e of emit) { e.first = at; e.count = e.g.attributes.position.count; const ys = Array.from({ length: e.count }, (_, i) => e.g.attributes.position.getY(i)), lo = Math.min(...ys), hi = Math.max(...ys); e.f = ys.map((y) => (y - lo) / (hi - lo || 1)); at += e.count; } }
    holder.add(m);
  }
  Object.values(mats).forEach((m) => { m.userData.table = true; });
  if (skyShell) holder.add(skyShell);
  const envs = [[mats.rough, 0.3], [mats.room, 0.25], [mats.metal, 0.9], [mats.ceramic, 0.5], [mats.glass, 1.2], [deskMesh.material, 0.3], [baseMat, 0.35]];   // the kit's studio reflections are for clay; keep them low on plain things
  scene.add(holder);

  mark('atlas');
  // the clay rim of the set: the slab's own edge, pressed down onto the base, in the ground's colours
  {
    const P = [], C = [], idx = [], n = edge.length, NP = 8;
    edge.forEach((e, i) => {
      const h = Math.max(e.h, top + T * 0.15), rs = Math.min(T * 0.5, (h - top) * 0.45), bulge = T * (0.12 + (noise(i * 0.21, 0, 0, 5) - 0.5) * 0.3), f = T * 0.22;
      const cy = h - rs + T * 0.03, cxo = bulge - rs, c = e.c ?? [0.6, 0.5, 0.45];
      const prof = [[-T * 0.7, h + T * 0.03], ...[90, 60, 30, 0].map((d) => [cxo + rs * Math.cos(d * Math.PI / 180), cy + rs * Math.sin(d * Math.PI / 180)]), [bulge + T * 0.03, (cy + top) / 2], [bulge + f, top + T * 0.06], [bulge + f * 1.4, top]];
      prof.forEach(([u, y], j) => { const wob = (noise(i * 0.3, j, 0, 9) - 0.5) * T * 0.08; P.push(e.x + e.nx * (u + wob), y, e.z + e.nz * (u + wob)); C.push(...c.map((x) => x * (j > 0 ? 0.93 : 1))); });
      const a = i * NP, b = ((i + 1) % n) * NP;
      for (let j = 0; j < NP - 1; j++) idx.push(a + j, b + j, a + j + 1, a + j + 1, b + j, b + j + 1);
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(idx); g.computeVertexNormals();
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2));
    const rim = new THREE.Mesh(g, clay('#ffffff', { vc: true, table: 1 })); rim.castShadow = rim.receiveShadow = true; rim.userData.table = true;
    rim.material.userData.table = true; scene.add(rim);
    rim.material.clippingPlanes = never; rim.material.clipShadows = true;
  }
  if (spare.length) { const m = model(spare, { wobble: T * 0.025, grain: 1.6 / T, boil: 0, mat: { table: 2 } }); m.userData.table = true; m.traverse((c) => { if (c.material) Object.assign(c.material, { clippingPlanes: never, clipShadows: true }).userData.table = true; }); scene.add(m); }
  if (o.backdrop !== 'none') scene.traverse((m) => { if (m.userData.backdrop) m.visible = false; });   // the painted sky gives way to the room

  mark('rim');
  /* each frame, after the mood is set: window sky, bulbs, and haze measured from the set, not the lens */
  const fog0 = scene.fog ? [scene.fog.near, scene.fog.far] : null, ref = new THREE.Vector3(cx, top, cz), cw = new THREE.Color();
  let last = '';
  const prev = scene.onBeforeRender, look = new THREE.Vector3();
  scene.onBeforeRender = function (...a) {
    prev.apply(this, a);
    const cam = a[2], M = stage.M.night === undefined ? MOODS[stage.moodName] : stage.M;
    if (skyShell) skyShell.visible = !(cam.position.distanceTo(ref) > R * 2.5 && cam.getWorldDirection(look).y < -0.3);   // the painted sky is for cameras on the set: far off and looking down (bts, the whole desk) it would read as a dome
    if (fog0) { const extra = Math.max(0, cam.position.distanceTo(ref) - R * 1.6); scene.fog.near = fog0[0] + extra; scene.fog.far = fog0[1] + extra; }
    mats.room.color.setScalar(1 - 0.62 * M.night); deskMesh.material.color.setScalar(1 - 0.4 * M.night);
    for (const [m, e] of envs) m.envMapIntensity = e * (M.amb ?? 1);
    const tag = M.night + M.top.getHexString() + M.haze.getHexString();
    if (skyShell && tag !== last) { const Cs = skyShell.geometry.attributes.color, ny = skyShell.userData.ny, sm = (x) => { x = Math.min(1, Math.max(0, (x + 0.02) / 0.34)); return x * x * (3 - 2 * x); }; for (let i = 0; i < ny.length; i++) cw.copy(M.bot).lerp(M.top, sm(ny[i])).lerp(M.haze, Math.exp(-Math.abs(ny[i] - 0.02) * 9) * 0.5).multiplyScalar(1.55).toArray(Cs.array, i * 3); Cs.needsUpdate = true; if (!emitMesh) last = tag; }
    if (!emitMesh || tag === last) return;
    last = tag;
    const X = { bulb: new THREE.Color('#ffcf8a').multiplyScalar(1.6 + 3 * M.night), lamp: new THREE.Color('#ffe2b0').multiplyScalar(0.25 + 5 * M.night) };
    const Cl = emitMesh.geometry.attributes.color;
    for (const e of emit) for (let i = 0; i < e.count; i++) { const c = e.fn(M, e.f[i], X); if (!c) continue; cw.copy(c); if (c === M.top || c === M.haze || c === M.ground) cw.multiplyScalar(1.1); cw.toArray(Cl.array, (e.first + i) * 3); }
    Cl.needsUpdate = true;
  };

  let tris = 0; for (const ob of [holder, ...scene.children.filter((c) => c.userData.table && c !== holder)]) ob.traverse((m) => { if (m.geometry) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; });
  return stage.table = { holder, top, desk, made, ms, tris, mm: (x) => x * k, footprint: round ? { cx, cz, r: rad } : { cx, cz, hx, hz } };
}
