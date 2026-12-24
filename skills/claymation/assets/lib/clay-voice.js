// clay-voice.js: clay people talk in babble. A made-up language with real feelings in it, worked out sample by sample from the line's own mouths, so
// voice and lips always agree. No recordings, no services, no packages; the same line always sounds the same.
//
//   stage.say(kid, 2.5, 'Is that for me?', { feel: 'delighted' });       // moves the mouth, the head and the sound: see say() in clay-acting.js
//   stage.say(nana, 4.2, '*giggle* Of course it is.');                   // *names* in a line are noises: NOISES
//
// A voice is a name in VOICES or its numbers, { like: 'kid', pitch: 360 }:
//   pitch   hertz: 75 a giant, 200 a grown-up, 330 a kid, 450 a mouse.     size    the mouth it comes out of: 0.8 huge, 1.1 grown, 1.3 kid, 1.5 tiny
//   lilt    how far it sings up and down (1).     pace    how fast (1).     breath  air in it, 0 to 1.     tremor  an old, wavering voice: 0.03
//   rasp    gravel, 0 to 1.     style   babble (syllables), blips (one short note a syllable), mumble (through a scarf).     level   loudness (1)
export const VOICES = {
  tiny: { pitch: 440, size: 1.48, lilt: 1.25, pace: 1.12, breath: 0.1 }, kid: { pitch: 325, size: 1.28, lilt: 1.2, pace: 1.05, breath: 0.12 }, grown: { pitch: 205, size: 1.1 },
  deep: { pitch: 118, size: 0.96, lilt: 0.85, pace: 0.95 }, old: { pitch: 178, size: 1.06, lilt: 1.05, pace: 0.9, breath: 0.2, tremor: 0.028 }, giant: { pitch: 76, size: 0.8, lilt: 0.7, pace: 0.8, rasp: 0.35 },
  dog: { kind: 'dog', pitch: 300, size: 1.05, rasp: 0.45, breath: 0.2 }, cat: { kind: 'cat', pitch: 560, size: 1.4, breath: 0.08 }, bird: { kind: 'bird', pitch: 2400, size: 1.5 },
};
const PLAIN = { kind: 'person', pitch: 205, size: 1.1, lilt: 1, pace: 1, breath: 0.08, tremor: 0, rasp: 0, style: 'babble', level: 1 };
// What a feeling does to a voice: multiplies, except breath, tremor and rasp, which add. All but whisper show on the face too.
export const TONES = {
  surprised: { pitch: 1.22, lilt: 1.5, pace: 1.05, breath: 0.06 }, worried: { pitch: 1.1, lilt: 0.8, pace: 1.06, breath: 0.08, tremor: 0.022 }, cross: { pitch: 0.92, lilt: 0.7, pace: 1.1, rasp: 0.4, level: 1.15 },
  sleepy: { pitch: 0.86, lilt: 0.55, pace: 0.7, breath: 0.24, level: 0.75 }, delighted: { pitch: 1.18, lilt: 1.65, pace: 1.12, level: 1.08 }, sly: { pitch: 0.9, lilt: 1.25, pace: 0.84, breath: 0.12, level: 0.85 },
  hopeful: { pitch: 1.12, lilt: 1.3, pace: 0.96, breath: 0.1 }, awe: { pitch: 1.05, lilt: 1.2, pace: 0.78, breath: 0.24, level: 0.85 }, proud: { pitch: 1.02, lilt: 1.25, pace: 0.94, level: 1.12 }, shy: { pitch: 1.1, lilt: 0.6, pace: 0.9, breath: 0.22, level: 0.65 },
  love: { pitch: 1.06, lilt: 1.35, pace: 0.86, breath: 0.16, level: 0.9 }, content: { pitch: 0.98, lilt: 0.95, pace: 0.88, breath: 0.1 }, determined: { pitch: 0.95, lilt: 0.75, pace: 1.02, rasp: 0.12, level: 1.12 }, yuck: { pitch: 0.96, lilt: 1.5, pace: 0.9, rasp: 0.25 },
  sad: { pitch: 0.92, lilt: 0.6, pace: 0.8, breath: 0.16, tremor: 0.012, level: 0.85 }, whisper: { pace: 0.95, breath: 9, level: 0.5 },
};
export const STYLES = ['babble', 'blips', 'mumble'];
// voiceOf(voice, feel): the numbers to speak with. Unknown names say what there is.
export function voiceOf(voice, feel) {
  const get = (set, name, what) => { if (!set[name]) throw new Error(`clay-voice: no ${what} "${name}". There are: ${Object.keys(set).join(', ')}`); return set[name]; };
  const v = { ...PLAIN, ...(typeof voice === 'string' ? get(VOICES, voice, 'voice') : { ...(voice?.like ? get(VOICES, voice.like, 'voice') : null), ...voice }) };
  if (!STYLES.includes(v.style)) throw new Error(`clay-voice: no style "${v.style}". There are: ${STYLES.join(', ')}`);
  if (feel) for (const [k, x] of Object.entries(get(TONES, feel, 'feeling for a voice'))) v[k] = k === 'breath' || k === 'tremor' || k === 'rasp' ? v[k] + x : v[k] * x;
  return v;
}

/* ---------- noises: [mouth, clay frames, phone, loudness, pitch at its start, at its end] ---------- */
const again = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat();
export const NOISES = {
  giggle: again(5, (i) => [['laugh', 1, 'heh', 1 - i * 0.12, 1.42 - i * 0.07, 1.3 - i * 0.07], ['grin', 1, 'h', 0.35]]), chuckle: again(3, (i) => [['laugh', 1, 'hoh', 0.9 - i * 0.15, 1 - i * 0.06, 0.9 - i * 0.06], ['grin', 2, 'h', 0.25]]),
  gasp: [['round', 1, 'in', 0.6], ['round', 3, 'in', 1], ['round', 2, 'rest']], sigh: [['small', 2, 'h', 0.5], ['small', 5, 'sigh', 0.7, 1.12, 0.72], ['closed', 2, 'rest']], yawn: [['small', 2, 'in', 0.5], ['round', 4, 'yawn', 0.7, 1.05, 1.4], ['round', 6, 'yawn', 0.8, 1.4, 0.7], ['closed', 2, 'm', 0.4, 0.75, 0.7]],
  hmm: [['closed', 3, 'm', 0.8, 0.95, 0.9], ['closed', 4, 'm', 0.9, 0.95, 1.25]], mmm: [['closed', 3, 'm', 0.9, 1.1, 1.3], ['closed', 6, 'm', 1, 1.3, 0.92]], ooh: [['round', 3, 'u', 0.9, 1.05, 1.5], ['round', 5, 'u', 1, 1.5, 1.05]], aww: [['wide', 3, 'o', 0.9, 1.25, 1.35], ['round', 6, 'o', 0.9, 1.35, 0.88]],
  oops: [['round', 2, 'u', 1, 1.35, 1.3], ['closed', 1, 'p', 1], ['teeth', 2, 's', 0.6]], ow: [['wide', 3, 'a', 1.1, 1.5, 1.35], ['round', 2, 'u', 0.8, 1.35, 1.0]], yay: [['teeth', 1, 'y', 0.9, 1.2, 1.3], ['wide', 4, 'e', 1.1, 1.35, 1.75], ['grin', 4, 'i', 1, 1.75, 1.35]],
  sniff: [['closed', 2, 'sniff', 0.8], ['closed', 2, 'rest'], ['closed', 1, 'sniff', 0.6]], shiver: again(7, (i) => [['gritted', 1, i % 2 ? 'd' : 'z', 1.5, 1.1, 1.05]]), yum: [['closed', 3, 'm', 1, 1.1, 1.35], ['wide', 2, 'uh', 1, 1.35, 1.1], ['closed', 4, 'm', 0.9, 1.1, 0.9]], snore: [['small', 7, 'snore', 0.8, 0.36, 0.42], ['small', 7, 'h', 0.35]],
  woof: [['wide', 2, 'bark', 1, 1, 1], ['closed', 2, 'rest']], whine: [['closed', 3, 'whine', 0.6, 2.3, 2.9], ['closed', 5, 'whine', 0.7, 2.9, 2.0]], growl: [['gritted', 9, 'growl', 0.8, 0.3, 0.27]], pant: again(4, () => [['tongue', 1, 'h', 0.9], ['tongue', 1, 'in', 0.5]]),
  meow: [['small', 1, 'i', 0.7, 0.9, 1.1], ['wide', 3, 'a', 1, 1.2, 1.25], ['round', 3, 'u', 0.8, 1.2, 0.8]], trill: [['closed', 5, 'trill', 0.8, 0.85, 1.3]], tweet: [['closed', 1, 'chirp', 1, 1, 1.45], ['closed', 1, 'rest'], ['closed', 2, 'chirp', 0.8, 1.35, 1]],
};
// An animal does not spell: every word is one of its own calls, and a long word is a longer one.
export const CALLS = {
  dog: (w, i) => (w.length > 5 ? [['wide', 2, 'bark', 0.9, 1.05, 1], ['small', 1, 'rest'], ['wide', 2, 'bark', 1, 0.95, 0.9], ['closed', 2, 'rest']] : [['wide', 2, 'bark', 1, 1 + (i % 3) * 0.07, 1], ['closed', 2, 'rest']]),
  cat: (w) => [['small', 1, 'i', 0.7, 0.95, 1.1], ['wide', 1 + Math.min(4, w.length >> 1), 'a', 1, 1.15, 1.2], ['round', 2, 'u', 0.8, 1.15, 0.85], ['closed', 1, 'rest']],
  bird: (w) => [...again(Math.min(4, 1 + (w.length >> 1)), (i) => [['closed', 1, 'chirp', 1, 1 + (i % 2) * 0.25, 1.4 - (i % 2) * 0.3]]), ['closed', 1, 'rest']],
};

/* ---------- the mouth's shapes as sounds ---------- */
// F: where the throat rings (hertz, a grown-up's). v: voice. n: hiss, and nb its pitch. air: breath through the throat. stop: shut for this share, then a puff
const PH = {
  a: { F: [790, 1240, 2600], v: 1 }, ae: { F: [690, 1650, 2500], v: 1 }, e: { F: [510, 1900, 2600], v: 0.95 }, i: { F: [310, 2300, 3000], v: 0.85 }, o: { F: [500, 880, 2500], v: 1 }, u: { F: [340, 860, 2300], v: 0.9 }, uh: { F: [580, 1320, 2500], v: 0.95 },
  m: { F: [270, 1000, 2200], v: 1.1, nose: 1 }, n: { F: [280, 1500, 2500], v: 1.1, nose: 1 }, l: { F: [360, 1150, 2700], v: 0.62 }, w: { F: [310, 700, 2300], v: 0.6 }, r: { F: [400, 1250, 1700], v: 0.62 }, y: { F: [290, 2250, 3000], v: 0.6 },
  b: { F: [280, 900, 2300], v: 0.9, stop: 0.55, n: 0.12, nb: 900 }, d: { F: [330, 1700, 2600], v: 0.9, stop: 0.5, n: 0.16, nb: 3400 }, g: { F: [320, 1900, 2400], v: 0.9, stop: 0.5, n: 0.16, nb: 1900 }, p: { F: [400, 900, 2300], v: 0.3, stop: 0.6, n: 0.22, nb: 1100 }, t: { F: [400, 1700, 2600], v: 0.3, stop: 0.55, n: 0.26, nb: 4200 }, k: { F: [400, 1800, 2400], v: 0.3, stop: 0.55, n: 0.24, nb: 2100 },
  s: { F: [330, 1700, 2600], v: 0, n: 0.2, nb: 5600 }, z: { F: [300, 1700, 2600], v: 0.4, n: 0.1, nb: 5200 }, f: { F: [340, 1200, 2500], v: 0, n: 0.13, nb: 3600 }, sh: { F: [320, 1900, 2500], v: 0, n: 0.22, nb: 2900 },
  h: { F: [560, 1400, 2500], v: 0, air: 0.8 }, heh: { F: [620, 1650, 2600], v: 1, air: 0.5 }, hoh: { F: [560, 1000, 2500], v: 1, air: 0.4 }, in: { F: [620, 1700, 2900], v: 0, air: 1, rise: 1 }, sigh: { F: [600, 1250, 2500], v: 0.45, air: 0.8 }, yawn: { F: [640, 1050, 2500], v: 0.6, air: 0.5 }, sniff: { F: [380, 2100, 3100], v: 0, air: 2, rise: 1 },
  snore: { F: [420, 1100, 2300], v: 1.6, air: 0.7, flap: 24 }, growl: { F: [420, 1000, 2300], v: 3, air: 0.35, flap: 27 }, bark: { F: [760, 1350, 2500], v: 1, air: 0.45, bark: 1 }, whine: { F: [340, 1500, 2700], v: 4.5, nose: 1, pure: 0.6 }, trill: { F: [360, 1700, 2700], v: 1.7, nose: 1, flap: 25 }, chirp: { pure: 1, v: 1, F: [2500, 3500, 4500], chirp: 1 }, rest: { F: null, v: 0 },
};
const LONG = { wide: ['a', 'a', 'ae'], laugh: ['a', 'ae'], round: ['o', 'u', 'o'], o: ['o', 'u'], teeth: ['i', 'e'], gritted: ['i'], grin: ['i', 'e'], small: ['uh', 'e', 'uh'], tongue: ['l'], closed: ['m'] };
const QUICK = { closed: ['m', 'b', 'm', 'p', 'b'], teeth: ['y', 's', 'z', 'y', 'f'], small: ['d', 'n', 'g', 't', 'n', 'k'], tongue: ['l'], round: ['w', 'r', 'w', 'sh'], wide: ['a'] };
const VOWEL = new Set(['a', 'ae', 'e', 'i', 'o', 'u', 'uh']);
const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };
const dice = (seed) => { let h = seed >>> 0; return () => { h = (h + 0x6d2b79f5) | 0; let x = Math.imul(h ^ (h >>> 15), 1 | h); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; };

// syllables(keys): which moments of a line carry weight, for the voice's tune and the head's nods: [{ at, strong, last }], in clay frames.
export function syllables(keys) {
  const out = []; let first = true;
  for (const k of keys) { if (k.word) first = true; if (k.phone || k.mark || k.n < 2) continue; out.push({ at: k.at, strong: first }); first = false; }
  if (out.length) out[out.length - 1].last = true; return out;
}
// tune(keys, v, end, r): every key as a phone with its loudness and its pitch at both ends
function tune(keys, v, end, r) {
  const ev = []; let from = 0;
  const say = (part, how) => {                                                        // one breath: from one stop or comma to the next
    const beats = part.filter((k) => !k.phone && k.n > 1), N = beats.length || 1; let i = -1, fresh = true, was = null;
    const wide = how === '!' ? 1.5 : how === '…' ? 0.6 : 1;
    for (const k of part) {
      if (k.word) fresh = true;
      if (k.phone) { ev.push({ k, ph: k.phone, amp: k.amp ?? 1, p0: k.p0 ?? 1, p1: k.p1 ?? k.p0 ?? 1, own: true }); continue; }
      const long = k.n > 1, set = (long ? LONG : QUICK)[k.mouth] ?? LONG.small; let ph = set[Math.floor(r() * set.length)]; if (long && ph === was && set.length > 1) ph = set[(set.indexOf(ph) + 1) % set.length]; if (long) { i++; was = ph; }
      const u = Math.max(0, i) / N, drift = 1.1 - 0.2 * u, up = long && fresh ? 0.13 + r() * 0.12 : (r() - 0.6) * 0.1; if (long) fresh = false;
      let p0 = drift * (1 + up * v.lilt * wide), p1 = drift * (1 + (up * 0.35 - 0.03) * v.lilt * wide);
      if (long && i === N - 1) { if (how === '?') { p0 = 1 + 0.05 * v.lilt; p1 = 1.12 + 0.38 * v.lilt; } else if (how === '!') p1 = p0 * 0.86; else if (how === ',') p1 = p0 * 1.06; else p1 = p0 * 0.76; }
      else if (long && how === '?' && i === N - 2) p1 = p0 * 0.95;
      ev.push({ k, ph, amp: long ? (up > 0.1 ? 1.1 : 0.92) : 0.85, p0, p1 });
    }
  };
  keys.forEach((k, i) => { if (!k.mark) return; say(keys.slice(from, i), k.mark); ev.push({ k, ph: 'rest', amp: 0, p0: 1, p1: 1 }); from = i + 1; });
  say(keys.slice(from), end); return ev;
}

// speak({ keys, frames, seconds, end, line }, voice, sampleRate): the line as samples, -1 to 1. keys: [{ mouth, at, n, word, mark, phone, amp, p0, p1 }]. Pure.
export function speak({ keys, frames, seconds, end = '.', line = '' }, voice, sr = 48000) {
  const v = voice, r = dice(hash(line) ^ 0x51ed), ev = tune(keys, v, end, r), k = seconds / Math.max(1, frames), tail = 0.09, out = new Float32Array(Math.ceil((seconds + tail) * sr)), kid = v.size;
  const blips = v.style === 'blips', mumble = v.style === 'mumble', whisper = v.breath > 2, breath = Math.min(1, v.breath), BLOCK = 24, S = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], co = new Float64Array(15);
  const NOTES = [0, 2, 4, 7, 9]; let e = 0, phase = 0, odd = 0, amp = 0, air = 0, hiss = 0, tilt = 0, soft = 0, F = [500, 1400, 2500], pitch = v.pitch, nose = 0, nb = 3000, pure = 0, jit = 0, wob = 0, lastN = 0, was4 = 0;
  const set = (i, f, bw) => { const c = -Math.exp(-2 * Math.PI * bw / sr), b = 2 * Math.exp(-Math.PI * bw / sr) * Math.cos(2 * Math.PI * Math.min(f, sr * 0.45) / sr); co[i * 3] = 1 - b - c; co[i * 3 + 1] = b; co[i * 3 + 2] = c; };
  const run = (i, x) => { const y = co[i * 3] * x + co[i * 3 + 1] * S[i * 2] + co[i * 3 + 2] * S[i * 2 + 1]; S[i * 2 + 1] = S[i * 2]; S[i * 2] = y; return y; };
  const near = (sec) => 1 - Math.exp(-BLOCK / sr / sec), KA = near(0.007), KF = near(0.016), KP = near(0.022), TILT = 1 - Math.exp(-2 * Math.PI * (blips ? 2600 : 3400) / sr), SOFT = 1 - Math.exp(-2 * Math.PI * (mumble ? 850 : 7200) / sr);
  const HIGH = 1 - Math.exp(-2 * Math.PI * 1100 / sr); let ta = 0, tair = 0, th = 0;
  for (let i = 0; i < out.length; i++) {
    if (i % BLOCK === 0) {
      const t = i / sr; while (e < ev.length - 1 && t >= ev[e + 1].k.at * k) e++;
      const q = ev[e], over = !q || t >= seconds, len = q ? q.k.n * k : 1, u = q ? Math.min(1, (t - q.k.at * k) / len) : 1, P = over ? PH.rest : PH[q.ph] ?? PH.uh, sung = q?.own;
      let g = over ? 0 : q.amp, on = P.v, puff = P.n ?? 0;
      if (VOWEL.has(q?.ph) && !sung) g *= (u < 0.12 ? 0.72 + u * 2.3 : 1) * (1 - 0.3 * Math.max(0, u - 0.55));                                          // every syllable is a fresh push of air
      if (P.stop) { const shut = u < P.stop; on = shut ? (P.v > 0.5 ? 0.1 : 0) : P.v; puff = shut ? 0 : puff * Math.exp(-(u - P.stop) * len / 0.012); }
      if (P.bark) { g *= Math.sin(Math.PI * Math.min(1, u * 1.1 + 0.04)) ** 0.6; }
      if (q?.own && (q.ph === 'heh' || q.ph === 'hoh')) g *= Math.sin(Math.PI * Math.min(1, u + 0.12));
      if (P.flap) g *= 0.35 + 0.65 * Math.abs(Math.sin(Math.PI * P.flap * t));
      if (P.rise) g *= u ** 0.7 * (u > 0.85 ? (1 - u) / 0.15 : 1);
      if (blips && !sung) { on = P.stop || !VOWEL.has(q?.ph) ? 0 : 1; puff = 0; const T = t - q.k.at * k; g = over ? 0 : Math.exp(-T / 0.05) * (T < 0.004 ? T / 0.004 : 1); }
      if (mumble && !sung) { puff = 0; if (!VOWEL.has(q?.ph)) on = Math.min(on, 0.45); }
      ta = g * on * (whisper ? 0 : 1); tair = over ? 0 : g * ((P.air ?? 0) * (P.v ? 1.6 : 9) + (Math.min(1, on) * breath) * (whisper ? 9 : 1.6)); th = over ? 0 : g * puff;
      amp += (ta - amp) * (blips ? 1 : KA); air += (tair - air) * KA; hiss += (th - hiss) * near(0.003);
      if (P.F) { const w = kid * (mumble ? 0.86 : 1); for (let j = 0; j < 3; j++) F[j] += (P.F[j] * w * (P.rise ? 0.8 + 0.5 * u : 1) - F[j]) * (blips ? 1 : KF); }
      nose += ((P.nose ?? (mumble ? 0.7 : 0)) - nose) * KF; if (P.F) pure += ((P.pure ?? 0) - pure) * (P.chirp ? 1 : KF); if (P.nb) nb = P.nb * Math.min(1.3, kid);
      let to = !q ? 1 : blips && !sung ? (q.p0 + q.p1) / 2 : q.p0 + (q.p1 - q.p0) * u; if (P.bark) to *= 0.75 + 0.75 * Math.sin(Math.PI * Math.min(1, u * 1.15)); if (P.chirp) to *= 1 + 0.08 * Math.sin(2 * Math.PI * 30 * t);
      if (blips && !sung) { const s = Math.log2(Math.max(0.3, to)) * 12 * 1.7, o = Math.floor(s / 12), d = s - o * 12; to = 2 ** ((o * 12 + NOTES.reduce((b, n) => (Math.abs(n - d) < Math.abs(b - d) ? n : b))) / 12); }
      if (i % (BLOCK * 40) === 0) jit = (r() - 0.5) * (0.012 + v.rasp * 0.05); wob = v.tremor * Math.sin(2 * Math.PI * 5.4 * t + 0.6 * Math.sin(2 * Math.PI * 0.9 * t));
      const aim = v.pitch * to * (1 + jit + wob); pitch += (aim - pitch) * (blips || P.chirp ? 1 : KP);
      const B = 1 + nose * 0.9; set(0, F[0], 85 * kid * B); set(1, F[1], 115 * kid * B * (1 + nose)); set(2, F[2], 170 * kid); set(3, 3600 * kid, 260 * kid); set(4, nb, nb * 0.28);
    }
    phase += pitch / sr; if (phase >= 1) { phase -= 1; odd ^= 1; }
    const open = 0.42, shut = 0.62; let s = phase < open ? 0.5 * Math.PI / open * Math.sin(Math.PI * phase / open) : phase < shut ? -0.5 * Math.PI / (shut - open) * Math.sin(Math.PI / 2 * (phase - open) / (shut - open)) : 0;   // the folds open slowly and shut fast
    s = s * 0.16 * (1 - v.rasp * 0.6 * odd); tilt += (s - tilt) * TILT; const sine = Math.sin(2 * Math.PI * phase) * 0.42, w = r() * 2 - 1; lastN = lastN * 0.5 + w * 0.5;
    const dry = (tilt * (1 - pure) + sine * pure * 0.6) * amp + lastN * air * 0.2 * (0.55 + 0.45 * (phase < shut ? 1 : 0));
    let y = pure > 0.9 ? sine * amp : run(3, run(2, run(1, run(0, dry)))) + dry * 0.05; y += (run(4, w * hiss) - (was4 += (S[8] - was4) * HIGH)) * 0.5;
    soft += (y - soft) * SOFT; out[i] = soft;
  }
  // even loudness: what is heard while it speaks, not the pauses. Then a soft ceiling.
  let sum = 0, n = 0, peak = 1e-6; const W = Math.round(sr * 0.02), parts = []; for (let i = 0; i + W <= out.length; i += W) { let s = 0; for (let j = i; j < i + W; j++) { s += out[j] * out[j]; peak = Math.max(peak, Math.abs(out[j])); } parts.push(s / W); }
  const loud = Math.max(...parts, 1e-9); for (const p of parts) if (p > loud * 0.05) { sum += p; n++; }
  const gain = Math.min(0.17 / Math.sqrt(sum / Math.max(1, n)), 1.5 / peak) * v.level, edge = sr * 0.004; for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * gain * 1.1) * Math.min(1, i / edge, (out.length - i) / edge);
  return out;
}
