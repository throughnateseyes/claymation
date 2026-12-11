// A clay palette from reference photos. Needs only Node 22+ and Chrome or Edge (its canvas decodes the pictures).
//
//   node palette.mjs <image> [image ...]          JPEG, PNG, WebP or GIF
//
// Prints a small JSON: 6 to 9 clay-friendly hexes (saturation and lightness pushed into clay range; black, white and grey
// become ink, cream and stone), suggested roles (ground, lead, accent, counter, neutrals), a rough guess at the light
// (warmth, side, mood) and one line per image of what dominates it. It is a starting point: check it against the photo.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const files = process.argv.slice(2);
if (!files.length) { console.error('usage: node palette.mjs <image> [image ...]'); process.exit(2); }
const MIME = { '.jpg': 'jpeg', '.jpeg': 'jpeg', '.png': 'png', '.webp': 'webp', '.gif': 'gif' };
for (const f of files) if (!fs.existsSync(f) || !MIME[path.extname(f).toLowerCase()]) { console.error('not a JPEG, PNG, WebP or GIF file: ' + f); process.exit(2); }
const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => p && fs.existsSync(p));
if (!chrome) { console.error('Chrome or Edge not found. Set the CHROME environment variable to its path.'); process.exit(2); }

/* ---------- decode every picture to a small RGB grid in headless Chrome ---------- */
async function decode(list) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'clay-pal-'));
  const proc = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  try {
    const ws = await new Promise((ok, no) => { let b = ''; proc.stderr.on('data', (d) => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); setTimeout(() => no(new Error('Chrome did not start')), 20000).unref(); });
    let page;
    for (let i = 0; i < 40 && !page; i++) { page = (await (await fetch(`http://127.0.0.1:${new URL(ws).port}/json`)).json()).find((t) => t.type === 'page'); if (!page) await new Promise((r) => setTimeout(r, 100)); }
    const sock = new WebSocket(page.webSocketDebuggerUrl); await new Promise((ok) => { sock.onopen = ok; });
    let id = 0; const waiting = new Map();
    sock.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); } };
    const run = (expression) => new Promise((ok, no) => { waiting.set(++id, { ok, no }); sock.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })); })
      .then((r) => { if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; });
    const out = [];
    for (const f of list) {
      const url = `data:image/${MIME[path.extname(f).toLowerCase()]};base64,${fs.readFileSync(f).toString('base64')}`;
      out.push(await run(`(async () => {
        const im = new Image(); im.src = ${JSON.stringify(url)}; await im.decode();
        const k = Math.min(1, 200 / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.max(1, Math.round(im.naturalWidth * k)), h = Math.max(1, Math.round(im.naturalHeight * k));
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); g.drawImage(im, 0, 0, w, h);
        const d = g.getImageData(0, 0, w, h).data, rgb = new Uint8Array(w * h * 3);
        for (let i = 0, j = 0; i < d.length; i += 4) { rgb[j++] = d[i]; rgb[j++] = d[i + 1]; rgb[j++] = d[i + 2]; }
        let s = ''; for (let i = 0; i < rgb.length; i += 8192) s += String.fromCharCode(...rgb.subarray(i, i + 8192));
        return { w, h, rgb: btoa(s) };
      })()`).catch((e) => { throw new Error(`could not read ${f}: ${e.message.split('\n')[0]}`); }));
    }
    sock.close();
    return out.map((o) => ({ w: o.w, h: o.h, rgb: Buffer.from(o.rgb, 'base64') }));
  } finally {
    proc.kill(); await new Promise((r) => setTimeout(r, 300));
    try { fs.rmSync(prof, { recursive: true, force: true }); } catch { /* Chrome may still hold a file */ }
  }
}

/* ---------- colour maths ---------- */
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function lab(r, g, b) {                                                                // sRGB 0..255 -> CIE Lab, so distances match the eye
  const R = lin(r / 255), G = lin(g / 255), B = lin(b / 255), f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047), y = f(R * 0.2126 + G * 0.7152 + B * 0.0722), z = f((R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
function hsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1)), h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function rgbOf(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r + m, g + m, b + m].map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255));
}
const hex = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const dE = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const hueGap = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
function name([h, s, l]) {
  if (s < 0.12 || (l > 0.9 && s < 0.4)) return l < 0.25 ? 'black' : l > 0.85 ? 'white' : 'grey';
  const n = ['red', 'orange', 'amber', 'yellow', 'lime', 'green', 'green', 'teal', 'cyan', 'sky blue', 'blue', 'blue', 'indigo', 'violet', 'purple', 'magenta', 'pink', 'rose'][Math.floor(((h + 10) % 360) / 20)];
  return (l < 0.3 ? 'dark ' : l > 0.72 ? 'pale ' : s < 0.3 ? 'muted ' : '') + n;
}

// Clay comes in blocks of strong colour. Greys, black and white become tinted stone, ink and cream (laws 5 and colour rules).
function clayify([h, s, l]) {
  if (l < 0.13) return { c: rgbOf(s < 0.15 ? 275 : h, 0.2, 0.17), kind: 'ink' };
  if (l > 0.88 && s < 0.6) return { c: rgbOf(s < 0.15 ? 36 : h, 0.8, 0.9), kind: 'cream' };
  if (s < 0.13) return l < 0.32 ? { c: rgbOf(s < 0.04 ? 275 : h, 0.2, 0.18), kind: 'ink' } : { c: rgbOf(s < 0.04 ? 265 : h, 0.2, clamp(l, 0.56, 0.82)), kind: 'stone' };
  return { c: rgbOf(h, clamp(s * 1.3 + 0.05, 0.4, l < 0.4 ? 0.62 : 0.85), clamp(l - 0.04, 0.3, 0.72)), kind: 'colour' };   // a step darker and more saturated: the kit lifts and warms everything
}

// k-means in Lab with a seeded k-means++ start, so the same pictures always give the same palette
function kmeans(px, k) {
  let seed = 7; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const C = [px[Math.floor(rand() * px.length)].slice()], d2 = new Float64Array(px.length).fill(Infinity);
  while (C.length < k) {
    let sum = 0;
    for (let i = 0; i < px.length; i++) { d2[i] = Math.min(d2[i], dE(px[i], C[C.length - 1]) ** 2); sum += d2[i]; }
    let r = rand() * sum, i = 0; while (i < px.length - 1 && (r -= d2[i]) > 0) i++;
    C.push(px[i].slice());
  }
  const of = new Int32Array(px.length);
  for (let it = 0; it < 14; it++) {
    const acc = C.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < px.length; i++) {
      let best = 0, bd = Infinity;
      for (let j = 0; j < k; j++) { const d = dE(px[i], C[j]); if (d < bd) { bd = d; best = j; } }
      of[i] = best; const a = acc[best]; a[0] += px[i][0]; a[1] += px[i][1]; a[2] += px[i][2]; a[3]++;
    }
    acc.forEach((a, j) => { if (a[3]) C[j] = [a[0] / a[3], a[1] / a[3], a[2] / a[3]]; });
  }
  return { C, of };
}

/* ---------- read each picture ---------- */
const imgs = await decode(files).catch((e) => { console.error(e.message); process.exit(1); });
const all = [];                                                                        // { lab, rgb, y (0 top .. 1 bottom) }
const lines = [], lights = [];
imgs.forEach((im, n) => {
  const px = [], step = Math.max(1, Math.floor((im.w * im.h) / 24000));
  for (let i = 0; i < im.w * im.h; i += step) { const r = im.rgb[i * 3], g = im.rgb[i * 3 + 1], b = im.rgb[i * 3 + 2]; px.push({ lab: lab(r, g, b), rgb: [r, g, b], x: (i % im.w) / im.w, y: Math.floor(i / im.w) / im.h }); }
  all.push(...px);
  // the light, cheaply: tint of the brighter half, where the brightest 8% sit, and which half is brighter
  const lum = px.map((p) => p.lab[0]).sort((a, b) => a - b), cut = lum[Math.floor(lum.length * 0.92)], mid = lum[Math.floor(lum.length / 2)], mean = lum.reduce((a, b) => a + b, 0) / lum.length / 100;
  let topL = 0, nt = 0, hr = 0, hb = 0, nh = 0, hx = 0, n8 = 0, left = 0, right = 0, sat = 0;
  for (const p of px) {
    sat += hsl(...p.rgb)[1] * (p.lab[0] > 8 && p.lab[0] < 95 ? 1 : 0);
    if (p.x < 0.5) left += p.lab[0]; else right += p.lab[0];
    if (p.y < 0.2) { topL += p.lab[0] / 100; nt++; }
    if (p.lab[0] >= mid) { hr += p.rgb[0]; hb += p.rgb[2]; nh++; }
    if (p.lab[0] >= cut) { hx += p.x; n8++; }
  }
  const warm = (hr - hb) / nh / 255, side = (right - left) / (right + left), cx = hx / n8 - 0.5; sat /= px.length;
  const warmth = warm > 0.06 ? 'warm' : warm < -0.03 ? 'cool' : 'neutral';
  const from = Math.abs(side) > 0.06 || Math.abs(cx) > 0.12 ? (side + cx * 0.5 > 0 ? 'right' : 'left') : 'front or above';
  const mood = mean < 0.3 || (topL / nt < 0.3 && mid < 38) ? 'night' : sat < 0.14 && mean > 0.55 ? 'fog' : warm > 0.08 ? (mean < 0.45 ? 'dusk' : 'golden') : mean > 0.62 ? 'noon' : 'morning';
  lights.push({ warmth, from, mood, warm });
  const { C, of } = kmeans(px.map((p) => p.lab), 6), cnt = new Array(6).fill(0), sum = C.map(() => [0, 0, 0]);
  px.forEach((p, i) => { cnt[of[i]]++; sum[of[i]].forEach((_, k) => { sum[of[i]][k] += p.rgb[k]; }); });
  const top = cnt.map((c, j) => ({ c, rgb: sum[j].map((v) => Math.round(v / Math.max(1, c))) })).sort((a, b) => b.c - a.c).slice(0, 4);
  lines.push(`${path.basename(files[n])}: ` + top.map((t) => `${Math.round(t.c / px.length * 100)}% ${name(hsl(...t.rgb))} ${hex(t.rgb)}`).join(', ') + `; ${warmth} light from the ${from}; reads as ${mood}`);
});


/* ---------- one palette for the whole set ---------- */
const chroma = (l) => Math.hypot(l[1], l[2]);
const { C, of } = kmeans(all.map((p) => p.lab), 14), groups = C.map(() => ({ n: 0, w: 0, rgb: [0, 0, 0], top: 0, bottom: 0 }));
all.forEach((p, i) => {                                                                // each cluster is shown by its more vivid pixels, as clay would be
  const g = groups[of[i]], w = 1 + chroma(p.lab) ** 2 / 900;
  g.n++; g.w += w; p.rgb.forEach((v, k) => { g.rgb[k] += v * w; }); if (p.y < 0.2) g.top++; if (p.y > 0.66) g.bottom++;
});
const swatch = (rgb, share, extra = {}) => { const cl = clayify(hsl(...rgb)); return { from: rgb, hsl: hsl(...cl.c), hex: hex(cl.c), lab: lab(...cl.c), kind: cl.kind, share, chroma: chroma(lab(...rgb)), top: 0, bottom: 0, ...extra }; };
const merged = [];                                                                     // clusters that clay into nearly the same block are one colour
for (const g of groups.filter((g) => g.n).sort((a, b) => b.n - a.n)) {
  const s = swatch(g.rgb.map((v) => Math.round(v / g.w)), g.n / all.length, { top: g.top / all.length, bottom: g.bottom / all.length });
  const m = merged.find((o) => dE(o.lab, s.lab) < 11 || (o.kind !== 'colour' && o.kind === s.kind));
  if (m) { m.share += s.share; m.top += s.top; m.bottom += s.bottom; } else merged.push(s);
}
const pal = merged.filter((s) => s.share > 0.004).slice(0, 8);
// the accent comes from the vivid pixels themselves: averaging would melt a small loud thing (a red bridge) into its neighbours
const bins = Array.from({ length: 18 }, () => ({ n: 0, w: 0, rgb: [0, 0, 0], c: 0 }));
for (const p of all) {
  const c = chroma(p.lab); if (c < 45 || p.lab[0] < 25) continue;
  const b = bins[Math.floor(((Math.atan2(p.lab[2], p.lab[1]) * 180 / Math.PI + 360) % 360) / 20)];
  b.n++; b.c += c; b.w += c; p.rgb.forEach((v, k) => { b.rgb[k] += v * c; });
}
const best = bins.filter((b) => b.n / all.length > 0.002 && b.n / all.length < 0.2).sort((a, b) => score(b) - score(a))[0];
function score(b) { const share = b.n / all.length; return (b.c / b.n) ** 2 * Math.min(1, share / 0.01) * (1 - share / 0.2); }   // loud, present, but not everywhere
let accent = null;
if (best) {
  accent = swatch(best.rgb.map((v) => Math.round(v / best.w)), best.n / all.length);
  const near = pal.findIndex((s) => dE(s.lab, accent.lab) < 14);
  if (near >= 0) { accent.top = pal[near].top; accent.bottom = pal[near].bottom; pal[near] = accent; } else pal.push(accent);
}
const ground = pal.filter((s) => s !== accent).sort((a, b) => b.bottom - a.bottom)[0];
const sky = pal.filter((s) => s !== accent && s !== ground && s.top / s.share > 0.45 && (s.hsl[2] >= 0.5 || lights.some((l) => l.mood === 'night')))   // a pale band at the top, or any band at night.sort((a, b) => b.top - a.top)[0];
const lead = pal.filter((s) => s.kind === 'colour' && ![accent, ground, sky].includes(s)).slice(0, 3);
const counter = pal.find((s) => s.kind === 'colour' && ![accent, ground, sky, ...lead].includes(s) && lead[0] && hueGap(s.hsl[0], lead[0].hsl[0]) > 100);
const add = (h, kind) => { const c = rgbOf(...h); if (!pal.some((s) => dE(s.lab, lab(...c)) < 11)) pal.push({ hex: hex(c), lab: lab(...c), kind, share: 0, hsl: h, added: true }); };
if (pal.length < 6 && !pal.some((s) => s.kind === 'cream')) add([36, 0.8, 0.9], 'cream');
if (pal.length < 6 && !pal.some((s) => s.kind === 'ink')) add([275, 0.2, 0.17], 'ink');
if (pal.length < 6 && lead[0]) add([(lead[0].hsl[0] + 180) % 360, 0.5, 0.5], 'counter');
for (let k = 1; pal.length < 6 && lead[0] && k < 6; k++) add([(lead[0].hsl[0] + k * 12) % 360, 0.6, 0.28 + k * 0.08], 'lead shade');
const role = (s) => s === accent ? 'accent (hero only)' : s === ground ? 'ground' : lead.includes(s) ? 'lead' : s === counter ? 'counter' : s === sky ? 'sky / backdrop' : s.kind !== 'colour' || s.added ? s.kind : 'support';

const warm = lights.reduce((a, l) => a + l.warm, 0) / lights.length, count = (m) => lights.filter((l) => l.mood === m).length;
const out = {
  palette: pal.map((s) => ({ hex: s.hex, role: role(s), share: Math.round(s.share * 100) + '%', from: s.from ? hex(s.from) : 'added' })),
  roles: { ground: ground?.hex, lead: lead.map((s) => s.hex), accent: accent?.hex, counter: counter?.hex, sky: sky?.hex, neutrals: pal.filter((s) => s.kind !== 'colour').map((s) => s.hex) },
  light: { warmth: warm > 0.06 ? 'warm' : warm < -0.03 ? 'cool' : 'neutral', from: lights[0].from, mood: [...lights].sort((a, b) => count(b.mood) - count(a.mood))[0].mood },
  images: lines,
};
console.log(`{\n "palette": [\n${out.palette.map((e) => '  ' + JSON.stringify(e)).join(',\n')}\n ],\n "roles": ${JSON.stringify(out.roles)},\n "light": ${JSON.stringify(out.light)},\n "images": [\n${lines.map((l) => '  ' + JSON.stringify(l)).join(',\n')}\n ]\n}`);
