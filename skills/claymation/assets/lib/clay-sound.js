// clay-sound.js: sound for clay scenes, made only from oscillators, noise and filters (no samples, no packages).
// Every sound is laid out on film time and rendered by an OfflineAudioContext into ONE buffer as long as the film. The live
// page loops that buffer in step with the stage and record() muxes the same samples, so both hear exactly the same thing.
// Everything inside the film repeats with the film's length, so the loop has no seam: noise loops on itself, wobbles and
// events are laid out around a circle, and the render starts PRE seconds early so filters, echoes and notes are ringing.
import { speak } from './clay-voice.js';
const SR = 48000, PRE = 6, CEIL = 0.84;                                  // CEIL: peaks stay under -1.5 dBFS, so AAC cannot push them past -1

function rng(seed) {
  let h = 1779033703;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 3432918353), h = (h << 13) | (h >>> 19);
  return () => { h = (h + 0x6d2b79f5) | 0; let x = Math.imul(h ^ (h >>> 15), 1 | h); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

/* ---------- the toolbox one render builds with ---------- */
function kit(c, L, seed) {
  const N = Math.round(L * SR), r = rng(seed), A = { c, L, N, r };
  const white = c.createBuffer(1, N, SR), w = white.getChannelData(0);
  for (let i = 0; i < N; i++) w[i] = r() * 2 - 1;
  const loop = (buf, gain = 1) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, (A.r() * L) % L); return gain === 1 ? s : s.connect(A.g(gain)); };
  // a control signal as long as the film, from f(i) for i in [0, N): it loops, so whatever it drives loops too
  A.ctl = (fill) => { const b = c.createBuffer(1, N, SR); fill(b.getChannelData(0)); const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.start(0); return s; };
  A.noise = (gain = 1) => loop(white, gain);
  A.g = (v = 1) => { const n = c.createGain(); n.gain.value = v; return n; };
  A.f = (type, freq, Q = 0.7) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = freq; n.Q.value = Q; return n; };
  A.pan = (x) => { const n = c.createStereoPanner(); n.pan.value = Math.max(-1, Math.min(1, x)); return n; };
  A.hz = (f) => Math.max(1, Math.round(f * L)) / L;                              // a whole number of cycles per loop: steady tones meet themselves at the seam
  A.osc = (type, freq) => { const o = c.createOscillator(); o.type = type; o.frequency.value = freq; return o; };
  A.chain = (...ns) => { for (let i = 1; i < ns.length; i++) ns[i - 1].connect(ns[i]); return ns[ns.length - 1]; };
  // a smooth random wander between -1 and 1, changing `rate` times a second, shaped by `shape`
  A.wob = (rate, shape = (x) => x) => {
    const k = Math.max(2, Math.round(rate * L)), p = Array.from({ length: k }, () => A.r() * 2 - 1), mean = p.reduce((a, b) => a + b) / k;
    p.forEach((v, i) => { p[i] = v - mean; });                                       // zero mean, so a wobbled pitch still turns whole cycles per loop
    return A.ctl((d) => { for (let i = 0; i < N; i++) { const u = i / N * k, j = Math.floor(u), x = u - j, f = x * x * (3 - 2 * x); d[i] = shape(p[j] * (1 - f) + p[(j + 1) % k] * f); } });
  };
  // sparse clicks: drops, crackles. A click into a ringing filter is a drop of water or a spark
  A.sparse = (rate, loud = 0.6) => A.ctl((d) => { const n = Math.round(rate * L); for (let i = 0; i < n; i++) d[Math.floor(A.r() * N)] += (A.r() < 0.5 ? -1 : 1) * (1 - loud + loud * A.r() ** 2); });
  // drive a param from a control signal: param = base + depth * signal
  A.mod = (src, param, base, depth) => { param.value = base; src.connect(A.g(depth)).connect(param); };
  // a stereo bed: two decorrelated noises through the same recipe, spread left and right
  A.bed = (recipe, level, out, wobble = 0) => [-0.6, 0.6].forEach((x) => {
    const g = A.g(level); A.chain(A.noise(), ...recipe(), g, A.pan(x), out);
    if (wobble) A.mod(A.wob(0.25), g.gain, level, level * wobble);
  });
  // `count` event times around the film, evenly spread and jittered, so they loop
  A.times = (count, jit = 0.8) => { const n = Math.max(1, Math.round(count)); return Array.from({ length: n }, (_, i) => ((i + 0.5 + (A.r() - 0.5) * jit) * L / n + L) % L); };
  // run fn(t) for each copy of film time e that lands in the render, including copies in the pre-roll. Every copy draws the
  // same random numbers, so the copy ringing into the start of the loop is the same sound that is cut off at its end
  A.at = (e, fn) => { e = ((e % L) + L) % L; const seed = A.r(), keep = A.r; for (let k = -Math.ceil(PRE / L); k <= 0; k++) { const t = e + k * L + PRE; if (t >= 0.001) { A.r = rng(seed); fn(t); } } A.r = keep; };
  // envelope on a gain: fast rise, hold, exponential fall, then exactly zero (no click when the source stops)
  A.env = (p, t, a, hold, dec, peak = 1) => { p.setValueAtTime(0, t); p.linearRampToValueAtTime(peak, t + a); p.setValueAtTime(peak, t + a + hold); p.exponentialRampToValueAtTime(peak * 0.001, t + a + hold + dec); p.linearRampToValueAtTime(0, t + a + hold + dec + 0.01); return t + a + hold + dec + 0.02; };
  // glide a param through [[dt, value], ...] exponentially
  A.glide = (p, t, pts) => { p.setValueAtTime(pts[0][1], t + pts[0][0]); for (const [dt, v] of pts.slice(1)) p.exponentialRampToValueAtTime(v, t + dt); };
  // one voice: an oscillator with a glide and an envelope
  A.tone = (type, t, pts, [a, hold, dec], peak, out) => {
    const o = A.osc(type, pts[0][1]), g = A.g(0);
    A.glide(o.frequency, t, pts); o.connect(g).connect(out); o.start(t); o.stop(A.env(g.gain, t, a, hold, dec, peak)); return o;
  };
  // a burst of noise through filters, with an envelope
  A.burst = (t, [a, hold, dec], peak, out, ...filters) => {
    const s = c.createBufferSource(), g = A.g(0); s.buffer = white; s.loop = true;
    A.chain(s, ...filters, g, out); s.start(t, A.r() * L); s.stop(A.env(g.gain, t, a, hold, dec, peak)); return filters;
  };
  return A;
}

/* ---------- ambiences: they loop with the film ---------- */
// amount: 0 light to 1 heavy (rain, wind, sea, fire); most also take density (birds, gulls, crickets, city).
export const AMBIENCES = {
  rain(A, o, out) {
    const a = o.amount ?? 0.5;
    A.bed(() => [A.f('highpass', 700), A.f('lowpass', 3000 + 7000 * a)], 0.1 + 0.25 * a, out, 0.25);          // the hiss of a thousand drops
    A.bed(() => [A.f('lowpass', 420)], 0.35 * a * a, out);                                                     // heavy rain has a body
    for (const [f, q, k, x] of [[2600, 7, 1, -0.4], [1400, 9, 0.5, 0.3], [4300, 5, 1.3, 0.1], [900, 10, 0.25, -0.1]])   // drops on stone, awnings, puddles
      A.chain(A.sparse(k * (15 + 260 * a)), A.f('bandpass', f, q), A.g(0.9 * (0.4 + a)), A.pan(x), out);
  },
  wind(A, o, out) {
    const a = o.amount ?? 0.5;
    [-0.5, 0.5].forEach((x) => {
      const bp = A.f('bandpass', 500, 1.1), g = A.g(0);
      A.chain(A.noise(), bp, g, A.pan(x), out);
      A.mod(A.wob(0.2), bp.frequency, 380 + 300 * a, 220 + 200 * a);                                           // the pitch of a gust
      A.mod(A.wob(0.15, (v) => Math.max(0, v * 0.5 + 0.55) ** 2), g.gain, 0, 0.5 + 0.7 * a);
    });
    const wh = A.f('bandpass', 900, 14), wg = A.g(0);
    A.chain(A.noise(), wh, wg, out); A.mod(A.wob(0.12), wh.frequency, 820, 260); A.mod(A.wob(0.1, (v) => Math.max(0, v) ** 2), wg.gain, 0, 0.9 * a);  // whistling round a corner
    A.bed(() => [A.f('lowpass', 160)], 0.25 + 0.3 * a, out);
  },
  sea(A, o, out) {
    const a = o.amount ?? 0.5, n = Math.max(1, Math.round(A.L / 6.5));
    [-0.5, 0.5].forEach((x) => {
      const ts = A.times(n, 0.5).map((t) => t + (x > 0 ? 0.35 : 0)), env = A.ctl((d) => {         // each wave: a quick swell and a long hiss back
        for (const t0 of ts) for (let i = 0; i < 7 * SR; i++) { const s = i / SR, v = s < 0.9 ? (s / 0.9) ** 2 : Math.exp(-(s - 0.9) / 1.7); d[(Math.round(t0 * SR) + i) % A.N] += v; }
      });
      const lp = A.f('lowpass', 400, 0.5), g = A.g(0);
      A.chain(A.noise(), lp, g, A.pan(x), out);
      A.mod(env, lp.frequency, 350, 1800 + 1800 * a); A.mod(env, g.gain, 0.12, 0.5 + 0.4 * a);
    });
    A.bed(() => [A.f('lowpass', 120)], 0.4, out);
  },
  birds(A, o, out) {
    for (const t0 of A.times((o.density ?? 1) * 0.4 * A.L)) A.at(t0, (t) => {
      const k = A.r(), x = A.r() * 1.4 - 0.7, p = A.pan(x), g = A.g(0.12 + 0.2 * A.r()); g.connect(p).connect(out);
      if (k < 0.45) {                                                                        // a whistled phrase
        let s = t; const base = 2200 + A.r() * 1800;
        for (let i = 0, n = 2 + Math.floor(A.r() * 3); i < n; i++) { const f = base * (0.8 + A.r() * 0.5), d = 0.07 + A.r() * 0.1; A.tone('sine', s, [[0, f], [d, f * (A.r() < 0.5 ? 1.3 : 0.75)]], [0.01, d * 0.5, d * 0.5], 1, g); s += d + 0.05 + A.r() * 0.05; }
      } else if (k < 0.8) {                                                                  // a trill
        const f = 3800 + A.r() * 1500;
        for (let i = 0, n = 6 + Math.floor(A.r() * 8); i < n; i++) A.tone('sine', t + i * 0.045, [[0, f * 1.1], [0.03, f * 0.9]], [0.004, 0.01, 0.02], 0.8, g);
      } else {                                                                               // a warble
        const o2 = A.tone('sine', t, [[0, 2600], [0.4, 3000 + A.r() * 800]], [0.03, 0.25, 0.15], 0.9, g), v = A.osc('sine', 22 + A.r() * 10);
        v.connect(A.g(260)).connect(o2.frequency); v.start(t); v.stop(t + 0.5);
      }
    });
  },
  gulls(A, o, out) {
    for (const t0 of A.times((o.density ?? 1) * 0.22 * A.L)) A.at(t0, (t) => {
      const far = A.r(), g = A.g(0.3 + 0.4 * (1 - far)), base = 1000 + A.r() * 300;
      A.chain(g, A.f('bandpass', 1700, 1.4), A.f('lowpass', 3600 - far * 1600), A.pan(A.r() * 1.6 - 0.8), out);
      for (let i = 0, n = 2 + Math.floor(A.r() * 3); i < n; i++) {                            // kee-ow, kee-ow
        const s = t + i * (0.33 + A.r() * 0.08), d = 0.24 + A.r() * 0.1;
        A.tone('sawtooth', s, [[0, base], [0.05, base * 1.35], [d, base * 0.72]], [0.02, d * 0.3, d * 0.65], 0.7, g);
      }
    });
  },
  city(A, o, out) {
    A.bed(() => [A.f('lowpass', 200)], 0.6, out, 0.2);                                              // far traffic
    const hum = A.g(0.025); hum.connect(A.f('lowpass', 300)).connect(out);
    for (const f of [55, 110, 165]) { const s = A.osc('sine', A.hz(f)); s.connect(hum); s.start(0); }        // the grid
    for (const t0 of A.times((o.density ?? 1) * 0.3 * A.L)) A.at(t0, (t) => {                       // a car going by
      const p = A.pan(0), dir = A.r() < 0.5 ? 1 : -1;
      A.burst(t, [1.4, 0.2, 1.6], 0.25 + A.r() * 0.2, p, A.f('bandpass', 500 + A.r() * 400, 0.8), A.f('lowpass', 1800));
      p.connect(out); p.pan.setValueAtTime(-0.8 * dir, t); p.pan.linearRampToValueAtTime(0.8 * dir, t + 3.2);
    });
  },
  market(A, o, out) {
    const bus = A.g(1); A.chain(bus, A.f('lowpass', 2600), out);
    A.bed(() => [A.f('bandpass', 700, 0.5)], 0.18, bus, 0.3);
    for (let i = 0, n = Math.round(5 * (o.density ?? 1)); i < n; i++) {                      // voices: a buzz through two moving formants, in syllables
      const v = A.osc('sawtooth', A.hz(100 + A.r() * 130)), f1 = A.f('bandpass', 600, 4), f2 = A.f('bandpass', 1400 + A.r() * 700, 6), g = A.g(0), p = A.pan(A.r() * 1.6 - 0.8);
      v.connect(f1); v.connect(f2); f1.connect(g); f2.connect(A.g(0.6)).connect(g); g.connect(p).connect(bus);
      A.mod(A.wob(1.5), v.frequency, v.frequency.value, v.frequency.value * 0.12);
      A.mod(A.wob(5), f1.frequency, 650, 220);                 // one moving formant: a moving filter costs a lot to render
      A.mod(A.wob(4.5 + A.r() * 2, (x) => Math.max(0, x) ** 1.5), g.gain, 0, 0.35 * (0.4 + A.r() * 0.6));
      v.start(0);
    }
  },
  crickets(A, o, out) {
    for (let i = 0, n = Math.round(3 * (o.density ?? 1)); i < n; i++) {
      const s = A.osc('sine', A.hz(4200 + A.r() * 900)), g = A.g(0), lv = 0.08 + A.r() * 0.12, every = 0.7 + A.r() * 0.4, off = A.r();
      s.connect(g).connect(A.pan(A.r() * 1.6 - 0.8)).connect(out); s.start(0);
      for (const t0 of A.times(A.L / every, 0.15).map((t) => t + off)) A.at(t0, (t) => {
        for (let k = 0; k < 3; k++) { const u = t + k * 0.04; g.gain.setValueAtTime(0, u); g.gain.linearRampToValueAtTime(lv, u + 0.004); g.gain.setValueAtTime(lv, u + 0.014); g.gain.linearRampToValueAtTime(0, u + 0.02); }
      });
    }
    A.bed(() => [A.f('bandpass', 4800, 6)], 0.04, out, 0.4);                                        // the far-off chorus
  },
  fire(A, o, out) {
    const a = o.amount ?? 0.5;
    A.bed(() => [A.f('lowpass', 260)], 0.5 + 0.4 * a, out, 0.45);                                    // the roar
    A.bed(() => [A.f('highpass', 4500)], 0.012, out, 0.6);
    A.chain(A.sparse(6 + 14 * a, 0.9), A.f('highpass', 1500), A.f('bandpass', 3200, 1.2), A.g(1.2), A.pan(-0.2), out);   // crackle
    A.chain(A.sparse(0.8 + 1.5 * a, 0.5), A.f('bandpass', 650, 6), A.g(2.5), A.pan(0.2), out);                         // pops of sap
  },
  room(A, o, out) {
    A.bed(() => [A.f('lowpass', 320)], 0.12, out, 0.1);
    A.bed(() => [A.f('bandpass', 1400, 0.6)], 0.01, out);
  },
};

/* ---------- struck metal ---------- */
// What makes a bell sound real and not like a synthesiser: its overtones are out of tune with each other, each one is really two
// a hair apart (no casting is perfectly round) so it shimmers, the high ones die first, and the clapper itself is heard.
// [times the pitch, loudness, how long it rings against the lowest]
const CHURCH = [[0.5, 0.5, 1.6], [1, 0.8, 1], [1.19, 0.65, 0.8], [1.51, 0.3, 0.6], [2.01, 0.9, 0.55], [2.53, 0.3, 0.35], [3.02, 0.35, 0.28], [4.1, 0.25, 0.18], [5.35, 0.16, 0.12]];
const HANDBELL = [[1, 1, 1], [2.41, 0.28, 0.5], [3.02, 0.5, 0.45], [4.47, 0.22, 0.26], [5.93, 0.2, 0.18], [7.6, 0.12, 0.11], [9.8, 0.08, 0.07]];
const GONG = [[0.56, 0.35, 0.8], [1, 1, 1], [1.48, 0.45, 0.7], [2.09, 0.6, 0.6], [2.74, 0.5, 0.45], [3.39, 0.4, 0.35], [4.23, 0.35, 0.25], [5.4, 0.3, 0.17], [6.8, 0.22, 0.12], [8.7, 0.14, 0.08]];
// f: the note. ring: seconds. hard: the clapper, 0 felt to 1 steel. clank: extra rattle. v: how hard it is hit
function ring(A, t, f, { ring: len = 1.2, hard = 0.7, clank = 0, modes = HANDBELL, v = 1 }, out) {
  const bus = A.g(0.34 * v); bus.connect(out);
  for (const [k, a, d] of modes) {
    const fk = f * k * (1 + (A.r() - 0.5) * 0.004), T60 = Math.max(0.05, len * d * 2.2) * (0.9 + A.r() * 0.2); if (fk > 15000) continue;
    const lv = a * (k > 2 ? 0.35 + 0.65 * hard * v : 1) * (0.75 + A.r() * 0.5), split = (0.5 + A.r() * 1.6) / fk, soft = 0.0006 + (1 - hard) * 0.003;   // never struck in quite the same place twice
    A.tone('sine', t, [[0, fk * (1 - split)], [T60, fk * (1 - split)]], [soft, 0, T60], lv * 0.6, bus); A.tone('sine', t, [[0, fk * (1 + split)], [T60, fk * (1 + split)]], [soft, 0, T60 * 0.85], lv * 0.42, bus);
  }
  A.burst(t, [0.0005, 0.001, 0.018 + 0.02 * (1 - hard)], 1.5 * (0.3 + hard), bus, A.f('bandpass', Math.min(9000, f * 5.2), 0.9));   // the clapper
  A.burst(t, [0.001, 0.002, 0.05], 0.9, bus, A.f('bandpass', Math.max(160, f * 0.42), 2.5));                                        // the body it hangs on
  if (clank) A.burst(t + 0.012 + A.r() * 0.01, [0.0005, 0.001, 0.03], 0.7 * clank, bus, A.f('bandpass', f * 8.5, 3));                // it bounces once
}

/* ---------- clay foley: one-shots ---------- */
// cue options: level, pitch (1 = normal), pan (-1 to 1)
export const CUES = {
  pop: (A, t, p, out) => { A.tone('sine', t, [[0, 700 * p], [0.06, 160 * p]], [0.002, 0.01, 0.09], 1, out); A.burst(t, [0.001, 0.003, 0.01], 0.25, out, A.f('highpass', 3000)); },
  squish: (A, t, p, out) => { const [bp] = A.burst(t, [0.03, 0.06, 0.2], 1.4, out, A.f('bandpass', 400, 5)); A.glide(bp.frequency, t, [[0, 400 * p], [0.08, 1400 * p], [0.24, 500 * p]]); A.tone('sine', t, [[0, 180 * p], [0.2, 110 * p]], [0.02, 0.05, 0.15], 0.35, out); },
  plop: (A, t, p, out) => { A.tone('sine', t, [[0, 250 * p], [0.05, 720 * p]], [0.002, 0.02, 0.1], 0.9, out); A.tone('sine', t, [[0, 95 * p], [0.08, 70 * p]], [0.002, 0.01, 0.08], 0.6, out); },
  boing: (A, t, p, out) => {
    const o = A.tone('triangle', t, [[0, 220 * p], [0.7, 150 * p]], [0.003, 0.05, 0.65], 0.8, out), v = A.osc('sine', 16), d = A.g(0);
    v.connect(d).connect(o.frequency); d.gain.setValueAtTime(70 * p, t); d.gain.linearRampToValueAtTime(0, t + 0.7); v.start(t); v.stop(t + 0.75);
  },
  tap: (A, t, p, out) => { A.burst(t, [0.001, 0.005, 0.04], 1.4, out, A.f('bandpass', 2200 * p, 4)); A.tone('sine', t, [[0, 1100 * p], [0.05, 1000 * p]], [0.001, 0.005, 0.05], 0.3, out); },
  footstep: (A, t, p, out) => { A.tone('sine', t, [[0, 110 * p], [0.09, 55 * p]], [0.004, 0.01, 0.12], 0.9, out); A.burst(t, [0.004, 0.01, 0.07], 0.6, out, A.f('lowpass', 700 * p)); },
  whoosh: (A, t, p, out) => { const [bp] = A.burst(t, [0.22, 0.05, 0.35], 1.2, out, A.f('bandpass', 300, 1.2)); A.glide(bp.frequency, t, [[0, 300 * p], [0.26, 2200 * p], [0.6, 500 * p]]); },
  drip: (A, t, p, out) => { A.tone('sine', t, [[0, 800 * p], [0.025, 2000 * p], [0.15, 1600 * p]], [0.001, 0.01, 0.15], 1, out); A.tone('sine', t, [[0, 400 * p], [0.04, 300 * p]], [0.001, 0.005, 0.04], 0.25, out); },
  // bells, see ring(): a small brass hand bell, a tram's foot gong, a buoy far out
  bell: (A, t, p, out) => ring(A, t, 1180 * p, { ring: 1.6, hard: 0.8, modes: HANDBELL }, out),
  tram: (A, t, p, out) => ring(A, t, 640 * p, { ring: 1.5, hard: 1, clank: 1, modes: GONG }, out),
  buoy: (A, t, p, out) => {                                                              // the swell throws the clappers about: two or three uneven knocks, heard over water
    const lp = A.f('lowpass', 1500), g = A.g(0.9); A.chain(lp, g, out);
    let s = t; for (let i = 0, n = 2 + Math.floor(A.r() * 2); i < n; i++) { ring(A, s, 392 * p, { ring: 1.5, hard: 0.35, modes: CHURCH, v: i ? 0.45 + A.r() * 0.3 : 1 }, lp); s += 0.42 + A.r() * 0.5; }
  },
  purr: (A, t, p, out) => {
    const g = A.g(0), am = A.g(0.5), lfo = A.osc('sine', 24 * p);
    A.burst(t, [0.3, 0.9, 0.5], 1.6, am, A.f('lowpass', 240 * p)); am.connect(g).connect(out);
    lfo.connect(A.g(0.5)).connect(am.gain); lfo.start(t); lfo.stop(t + 1.8); A.env(g.gain, t, 0.01, 1.6, 0.1, 1);
  },
  mew: (A, t, p, out) => { const g = A.g(1); A.chain(g, A.f('bandpass', 1400 * p, 2), out); A.tone('sawtooth', t, [[0, 700 * p], [0.12, 1000 * p], [0.38, 600 * p]], [0.04, 0.15, 0.2], 0.9, g); },
  chirp: (A, t, p, out) => [0, 0.12].forEach((d) => A.tone('sine', t + d, [[0, 2200 * p], [0.05, 3200 * p], [0.09, 2600 * p]], [0.005, 0.03, 0.07], 0.6, out)),
};

/* ---------- music: a small handmade band that writes its own tunes ---------- */
const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10] };
// prog: chord roots as scale degrees, one per bar. dens: how busy the tune is. arp: broken chords. pad, bass: their levels.
export const MUSIC = {
  cosy: { bpm: 84, key: 'F', scale: 'major', prog: [0, 5, 3, 4], lead: 'marimba', dens: 0.5, arp: 'pluck', pad: 0.7, bass: 1 },
  sleepy: { bpm: 66, key: 'D', scale: 'lydian', prog: [0, 1, 0, 4], lead: 'musicbox', dens: 0.32, arp: null, pad: 1, bass: 0.6 },
  bright: { bpm: 112, key: 'G', scale: 'major', prog: [0, 4, 5, 3], lead: 'pluck', dens: 0.62, arp: 'marimba', pad: 0.4, bass: 1.2 },
  curious: { bpm: 96, key: 'A', scale: 'dorian', prog: [0, 3, 0, 6], lead: 'pluck', dens: 0.45, arp: 'marimba', pad: 0.3, bass: 0.9, stacc: true },
  night: { bpm: 70, key: 'E', scale: 'minor', prog: [0, 5, 2, 6], lead: 'musicbox', dens: 0.36, arp: null, pad: 0.9, bass: 0.8 },
};
const INSTR = {
  // a steel tooth plucked by a pin, on a small wooden box: a soft body, a glassy edge that is gone at once, the pin, and the box
  musicbox(A, t, f, d, v, out) {
    const w = (A.r() - 0.5) * 0.003, lp = A.f('lowpass', Math.min(9000, f * 7)); lp.connect(out);
    [[1 + w, 0.62, 1.15], [1 + w + 0.9 / f, 0.34, 0.9], [2.003, 0.1, 0.4], [3.01, 0.05, 0.22], [6.27, 0.09 + 0.06 * A.r(), 0.07]].forEach(([k, a, dec]) => A.tone('sine', t, [[0, f * k], [dec, f * k]], [0.0012, 0, dec * (0.85 + A.r() * 0.3)], a * v, lp));
    A.burst(Math.max(0, t - 0.004), [0.001, 0.001, 0.012], 0.16 * v, out, A.f('bandpass', 3400, 1.2)); A.burst(t, [0.001, 0.002, 0.05], 0.5 * v, out, A.f('bandpass', 310, 3));
  },
  marimba(A, t, f, d, v, out) { A.tone('sine', t, [[0, f], [0.5, f]], [0.003, 0, 0.45], v, out); A.tone('sine', t, [[0, f * 3.93], [0.1, f * 3.93]], [0.002, 0, 0.08], 0.15 * v, out); },
  pluck(A, t, f, d, v, out) {
    const lp = A.f('lowpass', 4000, 2), g = A.g(1); lp.connect(g).connect(out); A.glide(lp.frequency, t, [[0, Math.min(9000, f * 8)], [0.25, f * 1.2]]);
    A.tone('sawtooth', t, [[0, f], [d, f]], [0.003, 0, Math.min(0.7, d + 0.2)], 0.5 * v, lp); A.tone('triangle', t, [[0, f], [d, f]], [0.003, 0, Math.min(0.7, d + 0.2)], 0.5 * v, out);
  },
  pad(A, t, f, d, v, out) {
    const lp = A.f('lowpass', 1100), g = A.g(0), a = Math.min(1.2, d * 0.4);
    lp.connect(g).connect(out);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, t + d); g.gain.linearRampToValueAtTime(0, t + d + 1.2);
    for (const [type, k] of [['sawtooth', 2 ** (6 / 1200)], ['sawtooth', 2 ** (-6 / 1200)], ['triangle', 0.5]]) { const o = A.osc(type, f * k); o.connect(lp); o.start(t); o.stop(t + d + 1.25); }
  },
  bass(A, t, f, d, v, out) { const g = A.g(1); A.chain(g, A.f('lowpass', 500), out); A.tone('triangle', t, [[0, f], [d, f]], [0.01, d * 0.5, d * 0.5], v, g); },
};
function compose(A, mood, o, out) {
  const M = { ...MUSIC[mood], ...o }, sc = SCALES[M.scale] ?? SCALES.major, r = rng('music ' + mood + (o.seed ?? ''));
  const tonic = NOTE[M.key[0].toUpperCase()] + (M.key[1] === '#' ? 1 : M.key[1] === 'b' ? -1 : 0);
  const deg = (d, oct) => 12 * (oct + 1) + tonic + sc[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
  // nudge the tempo so a whole number of bars (or at least beats) fills the film: that is what makes it loop
  let bars = Math.max(1, Math.round(A.L * M.bpm / 240)), beats = bars * 4;
  if (Math.abs(bars * 240 / A.L / M.bpm - 1) > 0.1) beats = Math.max(2, Math.round(A.L * M.bpm / 60));
  const beat = A.L / beats, oct = M.lead === 'musicbox' ? 5 : 4;
  const play = (inst, t, m, d, v) => { const j = (r() - 0.5) * 0.016, vv = v * (0.85 + r() * 0.3); A.at(t + j, (u) => INSTR[inst](A, u, hz(m), d, vv, out)); };   // a little early or late, a little soft or hard: hands, not a sequencer
  // the tune: a two-bar idea on an eighth-note grid, chord tones on the beat and steps between, answered every other time
  const idea = [];
  let step = 4 + Math.floor(r() * 3);
  for (let i = 0; i < 16; i++) if (i === 0 || r() < M.dens * (i % 4 === 0 ? 1.5 : i % 2 ? 0.7 : 1)) { step += i % 4 === 0 ? Math.round((r() - 0.5) * 4) : r() < 0.5 ? -1 : 1; step = Math.max(2, Math.min(10, step)); idea.push([i, step]); }
  for (let b = 0; b * 4 < beats; b++) {
    const root = M.prog[b % M.prog.length], t0 = b * 4 * beat, len = Math.min(4, beats - b * 4) * beat;
    if (M.pad) for (const i of [0, 2, 4]) play('pad', t0, deg(root + i, 3), len, M.pad * 0.07);
    if (M.bass) { play('bass', t0, deg(root, 2), Math.min(len, beat * 2) * 0.9, M.bass * 0.5); if (len > beat * 2) play('bass', t0 + beat * 2, deg(root + (M.arp ? 4 : 0), 2), beat * 1.8, M.bass * 0.4); }
    if (M.arp) for (let i = 0; i < len / beat * 2; i++) if (i % 2 || M.stacc) play(M.arp, t0 + i * beat / 2, deg(root + [0, 2, 4, 2][i % 4], 4), beat * 0.4, 0.12);
    const half = idea.filter(([i]) => (i >= 8) === (b % 2 === 1)), answer = b % 4 === 3;
    half.forEach(([i, s], j) => {
      const at = t0 + (i % 8) * beat / 2; if (at >= t0 + len) return;
      const nx = half[j + 1] ? half[j + 1][0] % 8 : 8, last = answer && j === half.length - 1;
      const d = M.stacc ? beat * 0.3 : Math.min(beat * 1.5, (nx - (i % 8)) * beat / 2);
      // on a strong beat, snap the tune to the nearest chord tone so it agrees with the harmony
      let k = last ? 7 : s; if (i % 4 === 0 && !last) { const rel = ((k - root) % 7 + 7) % 7; k += rel === 1 ? -1 : rel === 3 ? 1 : rel === 5 ? -1 : rel === 6 ? 1 : 0; }
      play(M.lead, at, deg(k, oct), d, 0.32);
    });
  }
}

/* ---------- the sound of one stage ---------- */
// soundFor(stage, reel, cam) is made on first use of stage.sound. reel() and cam() read the stage's film and camera.
export function soundFor(stage, reel = () => [], cam = () => ({})) {
  const amb = [], cues = [], voices = [], shots = {}, listen = [];
  const mix = { music: 1, ambience: 1, cues: 1, voices: 1 };                                        // Edit mode's levels, over the scene's own
  let music = null, version = 0, cache = null, live = null, muted = false;
  const hold = typeof location !== 'undefined' && new URLSearchParams(location.search).has('hold');
  const touch = () => { version++; if (!hold && typeof addEventListener !== 'undefined' && !api.armed) { api.armed = true; addEventListener('click', start); addEventListener('keydown', start); } return api; };
  const need = (o, name, kind) => { if (!o[name]) throw new Error(`clay-sound: no ${kind} '${name}'. Try: ${Object.keys(o).join(', ')}`); };

  // which shot is on screen at film time t, for per-shot levels
  function levels() {
    if (!Object.keys(shots).length) return [[0, 1]];
    const c = cam(), R = reel();
    if (c.mode === 'film' && R.length) { let at = 0; return R.map((s) => { const p = [at, shots[s.shot ?? s.name] ?? 1]; at += s.seconds; return p; }); }
    return [[0, c.mode === 'shot' ? shots[c.name ?? Object.keys(stage.shots)[0]] ?? 1 : 1]];
  }
  const key = () => version + '|' + stage.duration + '|' + JSON.stringify(levels());

  async function render() {
    if (cache?.key === key()) return cache.buf;
    const L = stage.duration, k = key(), c = new OfflineAudioContext(2, Math.round((L + PRE) * SR), SR), A = kit(c, L, 'clay');
    const lim = c.createDynamicsCompressor(), master = A.g(1), scene = A.g(1), verb = c.createConvolver();
    lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.2;
    master.connect(lim).connect(c.destination); scene.connect(master);
    // a small warm room: decaying noise, so cues and notes sit in the same space
    const ir = c.createBuffer(2, Math.round(SR * 1.8), SR), ri = rng('room');
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < d.length; i++) { lp += ((ri() * 2 - 1) - lp) * 0.35; d[i] = lp * Math.exp(-i / SR / 0.42) * 0.5; } }
    verb.buffer = ir; verb.connect(A.g(0.3)).connect(master);
    // per-shot level on ambience and cues (music is not in the room, so it stays put); a 40 ms ramp at each cut
    const lv = levels(); scene.gain.value = lv[0][1];
    if (lv.length > 1) { const pts = []; for (const [t0, v] of lv) A.at(t0, (t) => pts.push([t, v])); pts.sort((a, b) => a[0] - b[0]); let prev = lv[lv.length - 1][1]; scene.gain.setValueAtTime(prev, 0); for (const [t, v] of pts) { scene.gain.setValueAtTime(prev, Math.max(0, t - 0.02)); scene.gain.linearRampToValueAtTime(v, t + 0.02); prev = v; } }
    for (const b of amb) {
      const a = { ...b, level: b.level * mix.ambience };
      const g = A.g(a.level * 0.5); g.connect(scene);
      if (a.from > 0 || a.to < L) { g.gain.value = 0; A.at(a.from, (t) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a.level * 0.5, t + a.fade); }); A.at(a.to - a.fade, (t) => { g.gain.setValueAtTime(a.level * 0.5, t); g.gain.linearRampToValueAtTime(0, t + a.fade); }); }
      AMBIENCES[a.name](A, a, g);
    }
    // while somebody speaks, the band steps back
    const under = A.g(1), said = voices.map((q) => [q.at, q.at + q.seconds]).sort((a, b) => a[0] - b[0]).reduce((l, s) => { const p = l[l.length - 1]; if (p && s[0] < p[1] + 0.5) p[1] = Math.max(p[1], s[1]); else l.push(s); return l; }, []);
    under.connect(master); if (mix.voices > 0) for (const [a, b] of said) { A.at(a - 0.15, (t) => { under.gain.setValueAtTime(1, t); under.gain.linearRampToValueAtTime(0.5, t + 0.15); }); A.at(b, (t) => { under.gain.setValueAtTime(0.5, t); under.gain.linearRampToValueAtTime(1, t + 0.35); }); }
    if (music) { const g = A.g(music.level * mix.music * 0.45); g.connect(under); g.connect(A.g(0.5)).connect(verb); compose(A, music.mood, music, g); }
    for (const q of cues) for (let at = q.at; at < (q.every ? L : q.at + 1e-9); at += q.every || 1) A.at(at, (t) => {
      const g = A.g(q.level * mix.cues * 0.7); A.chain(g, A.pan(q.pan), scene); g.connect(A.g(0.25)).connect(verb); CUES[q.name](A, t, q.pitch, g);
    });
    for (const q of voices) {
      const d = q.samples ??= speak(q.sound, q.v, SR), b = c.createBuffer(1, d.length, SR); b.copyToChannel(d, 0);
      A.at(q.at, (t) => { const s = c.createBufferSource(), g = A.g(q.level * mix.voices * 1.15); s.buffer = b; A.chain(s, g, A.pan(q.pan), master); g.connect(A.g(0.16)).connect(verb); s.start(t); });
    }
    const out = await c.startRendering(), N = Math.round(L * SR), buf = new AudioBuffer({ numberOfChannels: 2, length: N, sampleRate: SR }), s0 = Math.round(PRE * SR);
    let peak = 0; for (let ch = 0; ch < 2; ch++) { const d = out.getChannelData(ch).subarray(s0, s0 + N); for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(d[i])); }
    const gain = peak > CEIL ? CEIL / peak : 1;                                              // never louder, only safer
    for (let ch = 0; ch < 2; ch++) { const d = out.getChannelData(ch).subarray(s0, s0 + N), o = buf.getChannelData(ch); for (let i = 0; i < N; i++) o[i] = d[i] * gain; }
    cache = { key: k, buf };
    return buf;
  }

  /* live: loop the buffer in step with stage.t; follow pause, seek, loop and camera changes */
  function start() {
    if (live || !api.active) return;
    removeEventListener('click', start); removeEventListener('keydown', start);
    const ac = new AudioContext({ latencyHint: 'playback' }), out = ac.createGain(); out.connect(ac.destination);
    live = { ac, out, src: null, busy: false };
    const fade = (g, to, at) => { g.gain.setValueAtTime(g.gain.value, at); g.gain.linearRampToValueAtTime(to, at + 0.04); };
    const stop = () => { if (!live.src) return; const { s, g } = live.src, now = ac.currentTime; fade(g, 0, now); s.stop(now + 0.05); live.src = null; };
    const tick = async () => {
      if (!live) return; requestAnimationFrame(tick);
      const want = stage.playing && !muted && !document.hidden, L = stage.duration;
      if (!want) { stop(); return; }
      if (ac.state === 'suspended') ac.resume();
      if (live.busy) return;
      if (cache?.key !== key()) { live.busy = true; await render().catch((e) => console.warn(e)); live.busy = false; stop(); }
      const pos = (stage.t % L + L) % L;
      if (live.src) { const at = (live.src.off + ac.currentTime - live.src.t0) % L, d = Math.abs(at - pos); if (Math.min(d, L - d) < 0.25) return; stop(); }
      if (!cache) return;
      const s = ac.createBufferSource(), g = ac.createGain(), now = ac.currentTime; s.buffer = cache.buf; s.loop = true;
      g.gain.value = 0; s.connect(g).connect(out); s.start(now, pos); fade(g, 1, now);
      live.src = { s, g, t0: now, off: pos };
    };
    tick(); listen.forEach((f) => f());
  }

  const api = {
    // ambience(name, { level 0.5, amount, density, from, to, fade 1 }): a bed that loops with the film
    ambience(name, o = {}) { need(AMBIENCES, name, 'ambience'); amb.push({ name, level: 0.5, from: 0, to: Infinity, fade: 1, ...o }); return touch(); },
    // cue(seconds, name, { level 1, pitch 1, pan 0, every }): a one-shot at film time; it comes back each time the film loops
    cue(at, name, o = {}) { need(CUES, name, 'cue'); cues.push({ at, name, level: 1, pitch: 1, pan: 0, every: 0, ...o }); return touch(); },
    // music(mood, { level 0.5, bpm, key, scale, lead, seed }): a looping tune; false switches it off
    music(mood, o = {}) { if (mood) need(MUSIC, mood, 'music mood'); music = mood ? { mood, level: 0.5, ...o } : null; return touch(); },
    // voice(line): one line of stage.say(), which lays it out and calls this
    voice(q) { voices.push(q); return touch(); },
    // shot(name, level): ambience and cues play at this level while that shot is on screen
    shot(name, level) { shots[name] = level; return touch(); },
    // mix({ music, ambience, cues }): turn each up or down over the scene's own levels (1 as written, 0 off). Returns them, and what the scene has
    mix(o) { if (o) { for (const k in mix) if (Number.isFinite(o[k])) mix[k] = Math.max(0, o[k]); version++; } return { ...mix, has: { music: !!music, ambience: amb.length > 0, cues: cues.length > 0, voices: voices.length > 0 } }; },
    get active() { return amb.length > 0 || cues.length > 0 || voices.length > 0 || !!music; },
    get playing() { return !!live && !muted; },
    get muted() { return muted; },
    // where the live sound is in the film, in seconds (null when nothing is playing): it should follow stage.t
    get position() { return live?.src ? (live.src.off + live.ac.currentTime - live.src.t0) % stage.duration : null; },
    set muted(m) { muted = !!m; if (!m) start(); listen.forEach((f) => f()); },
    toggle() { if (!live) { muted = false; start(); } else api.muted = !muted; return !muted; },
    onChange(f) { listen.push(f); },
    render,
    // for record(): the muxer's audio settings and an encode(mux) that adds `seconds` of sound from film time `from`
    async track(seconds, from = 0) {
      if (!api.active || typeof AudioEncoder === 'undefined') return null;
      let codec = 'aac', conf = { codec: 'mp4a.40.2', sampleRate: SR, numberOfChannels: 2, bitrate: 160000 };
      const ok = async (cf) => (await AudioEncoder.isConfigSupported(cf).catch(() => ({}))).supported;
      if (!(await ok(conf))) { codec = 'opus'; conf = { ...conf, codec: 'opus' }; if (!(await ok(conf))) { console.warn('clay-sound: this browser cannot encode audio; the video is silent.'); return null; } }
      const buf = await render(), N = buf.length, L0 = buf.getChannelData(0), R0 = buf.getChannelData(1);
      return {
        mux: { codec, numberOfChannels: 2, sampleRate: SR },
        async encode(mux) {
          let failed = null;
          const enc = new AudioEncoder({ output: (ch, m) => mux.addAudioChunk(ch, m), error: (e) => { failed = e; } });
          enc.configure(conf);
          const total = Math.round(seconds * SR), s0 = Math.round(((from % stage.duration) + stage.duration) % stage.duration * SR), edge = SR * 0.008;
          for (let i = 0; i < total; i += 4800) {
            const n = Math.min(4800, total - i), d = new Float32Array(n * 2);
            for (let j = 0; j < n; j++) { const x = (s0 + i + j) % N, e = Math.min(1, (i + j) / edge, (total - i - j) / edge); d[j] = L0[x] * e; d[n + j] = R0[x] * e; }   // 8 ms fades at the file's two ends only
            enc.encode(new AudioData({ format: 'f32-planar', sampleRate: SR, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(i / SR * 1e6), data: d }));
            if (failed) throw failed;
          }
          await enc.flush(); enc.close();
        },
      };
    },
  };
  return api;
}
