// clay-acting.js: pose-to-pose acting, the way a clay animator works.
// The animator holds a pose, then gets to the next one in a few frames: a small move the wrong way first (anticipation),
// a fast move, a little too far (overshoot), and it settles. Smooth curves from one value to the next look computer-made.
//
//   const act = beats([
//     [0,   { duck: 0, lift: 0 }],                 // the opening pose
//     [1.0, { duck: 1 }],                          // down behind the wall by 1.0 s: starts 4 frames earlier, holds after
//     [1.8, { duck: 0, mouth: 'o' }, { move: 0.4 }],
//   ]);
//   kid.tick(t); kid.strike(act(t));               // a pure function of t, so the film can be seeked
//
// Each beat is [seconds, pose, options]. The pose is reached AT that second and held until the next beat starts to move.
// A pose is any set of numbers (or lists of numbers); words and true/false switch as the move begins. Channels a beat leaves out stay as they were.
// Options, per beat or as beats(list, defaults):
//   move    seconds the move takes (default 0.33, four clay frames). Short is snappy; over 0.6 reads slow and heavy.
//   back    how far it first goes the wrong way, as a share of the change (0.14). 0 for a reaction: a hit has no wind-up.
//   over    how far it goes past the pose (0.12). 0 for something heavy or tired.
//   settle  seconds to come to rest after the pose (0.25).
import { NOISES, CALLS, VOICES, TONES, voiceOf, syllables } from './clay-voice.js';
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const ease = (k) => k * k * (3 - 2 * k);
// How much of one beat's change has happened at second t: 0 before the move, about 1 after. Dips below 0 and goes past 1 on the way.
export function snap(t, at, { move = 0.33, back = 0.14, over = 0.12, settle = 0.25 } = {}) {
  const start = at - move;
  if (t <= start) return 0;
  if (t < at) {
    const u = (t - start) / move, a = back ? 0.34 : 0;
    return u < a ? -back * ease(u / a) : -back + (1 + over + back) * ease((u - a) / (1 - a));
  }
  const v = settle > 0 ? (t - at) / settle : 1;
  return v >= 1 ? 1 : 1 + over * (1 - v) * (1 - v) * Math.cos(v * Math.PI);
}

export function beats(list, defaults = {}) {
  const keys = list.map(([at, pose, o]) => ({ at, pose, o: { ...defaults, ...o } })).sort((a, b) => a.at - b.at);
  const chans = {};                                                         // per channel: the beats that change it, with what it was before
  for (const k of keys) for (const [name, to] of Object.entries(k.pose)) {
    const c = chans[name] ??= []; c.push({ at: k.at, o: k.o, to, from: c.length ? c[c.length - 1].to : to });
  }
  return (t) => {
    const out = {};
    for (const [name, c] of Object.entries(chans)) {
      if (typeof c[0].to !== 'number' && !Array.isArray(c[0].to)) { let v = c[0].to; for (const k of c) if (t >= k.at - (k.o.move ?? 0.33) * 0.66) v = k.to; out[name] = v; continue; }
      let v = Array.isArray(c[0].to) ? c[0].to.slice() : c[0].to;                // the first pose, plus each later change as far as it has got
      for (let i = 1; i < c.length; i++) {
        const w = snap(t, c[i].at, c[i].o); if (w === 0) continue;
        if (Array.isArray(v)) c[i].to.forEach((x, j) => { v[j] += (x - (c[i].from[j] ?? x)) * w; }); else v += (c[i].to - c[i].from) * w;
      }
      out[name] = v;
    }
    return out;
  };
}

// step(t, frames): the same moment held for `frames` clay frames. Background characters animated "on fours" (frames = 2 at 12 a second
// is every other frame) look hand-moved and keep the eye on the lead, who moves on every frame.
export const step = (t, frames = 2, fps = 12) => Math.floor(t * fps / frames + 1e-6) * frames / fps;

// jiggle(t, at, size, seconds, swings): what a loose part does after the body stops: a bobble on a hat, a scarf end, a branch that was hit.
// 0 before `at`, swings out to about `size`, dies away. Add it to a rotation.
export function jiggle(t, at, size = 0.3, seconds = 0.9, swings = 2.5) {
  const u = (t - at) / seconds; if (u <= 0 || u >= 1) return 0;
  return size * Math.sin(u * swings * Math.PI * 2) * (1 - u) * (1 - u);
}

// hit(t, at, seconds): 1 on the frame something lands, back to 0 over `seconds`, with no ease in: for a squash, a flinch, a camera bump.
export const hit = (t, at, seconds = 0.4) => (t < at ? 0 : (1 - clamp01((t - at) / seconds)) ** 2);

/* ---------- talking: replacement mouths from plain text ---------- */
// talk(t, line, options): the mouth to show t seconds into a spoken line, as a name for act({ mouth }) or strike({ mouth }).
//   kid.strike({ ...act(t), mouth: talk(t - 2.5, 'Hello! Is that for me?') ?? 'smile' });      // starts speaking at 2.5 s
// No sound is needed or listened to: the mouths come from the spelling. Consonants hold one clay frame and vowels two (film
// "on twos"), m b p shut the lips, commas and full stops rest. The same line always gives the same mouths, and any t can be asked for.
// line: plain text in any language (letters it cannot read flap between a few shapes), or a pattern of your own:
//   ['wide', 'closed', ['round', 4]]            mouth names, each held two clay frames or as many as you say
// options:  seconds  stretch or squeeze the line to this length (to fit a recorded voice)
//           rest     what to return before and after the line (default undefined, so `?? 'smile'` or a feeling's own mouth takes over)
//           fps      clay frames a second (12; pass the stage's if you changed it)
// talk.seconds(line, options): how long the line lasts, for timing cuts and beats.
const SOUNDS = [                                                           // first match wins. [spelling, mouth, clay frames]; a frame count of 0 is silent
  [/^(oo|ou|ow|oa|ew|ue|oi|oy|wh)/, 'round', 2], [/^(ee|ea|ie|ey|ei)/, 'teeth', 2], [/^(ai|ay|au|aw|igh)/, 'wide', 2], [/^th/, 'tongue', 1], [/^(sh|ch)/, 'round', 1],
  [/^ph/, 'teeth', 1], [/^(ck|ng|gh)/, 'small', 1], [/^qu/, 'round', 1], [/^[mbp]+/, 'closed', 1], [/^[fv]+/, 'teeth', 1], [/^l+/, 'tongue', 1], [/^[wr]+/, 'round', 1],
  [/^[szxcj]+/, 'teeth', 1], [/^[tdnkgh]+/, 'small', 1], [/^a/, 'wide', 2], [/^o/, 'round', 2], [/^u/, 'small', 2], [/^i/, 'wide', 2], [/^e/, 'small', 2], [/^y/, 'teeth', 2],
];
const DIGITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'], FLAP = ['wide', 'small', 'round', 'closed', 'teeth'], LINES = new Map();
const noise = (name) => { const n = NOISES[name]; if (!n) throw new Error(`clay-voice: no noise "*${name}*". There are: ${Object.keys(NOISES).join(', ')}`); return n; };
const STOP = (c) => (/[?？]/.test(c) ? '?' : /[!！]/.test(c) ? '!' : /…|\.\./.test(c) ? '…' : /[,;:–—、，]/.test(c) ? ',' : '.');
const WORDS = /\*[a-z]+\*|[\p{L}\p{M}]+|[.!?…。！？]+|[,;:–—、，]+/gu;
function spell(text) {                                                     // text -> [[mouth, frames], ...]
  const out = [], add = (m, n) => { const last = out[out.length - 1]; if (last && last[0] === m && !last[2]) last[1] = Math.max(last[1], n, Math.min(3, last[1] + n - 1)); else out.push([m, n]); };
  const parts = text.normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase().replace(/[0-9]/g, (d) => ` ${DIGITS[d]} `).match(WORDS) ?? [];
  for (const w of parts) {
    if (w[0] === '*') { out.push(...noise(w.slice(1, -1)).map((n) => [...n])); continue; }                 // *giggle*: a noise, with mouths of its own
    if (/^[.!?…。！？]/.test(w)) { if (out.length) out.push(Object.assign(['closed', 5], { mark: STOP(w) })); continue; }
    if (/^[,;:–—、，]/.test(w)) { if (out.length) out.push(Object.assign(['closed', 3], { mark: ',' })); continue; }
    let s = w.length > 3 && /[^aeiou]e$/.test(w) ? w.slice(0, -1) : w;                // a silent e
    const from = out.length;
    while (s) {
      const hit = SOUNDS.find(([re]) => re.test(s));
      if (hit) { add(hit[1], hit[2]); s = s.slice(s.match(hit[0])[0].length); }
      else { const c = s.codePointAt(0); add(FLAP[(c * 7 + (c >> 3)) % 5], 2); s = s.slice(String.fromCodePoint(c).length); }   // another alphabet: a steady, repeatable flap
    }
    // two quick consonants between vowels would chatter: keep the one the eye reads (lips and tongue before the rest)
    for (let i = out.length - 2; i > from; i--) if (out[i][1] === 1 && out[i + 1][1] === 1) out.splice(out[i + 1][0] === 'closed' || out[i + 1][0] === 'tongue' ? i : i + 1, 1);
    if (out[from]) out[from].word = true;
  }
  while (out.length && out[out.length - 1][0] === 'closed' && !out[out.length - 1][2] && /[^\p{L}]\s*$/u.test(text)) out.pop();   // the last full stop is the end of the line
  return out;
}
// an animal's line: a call for every word, a rest at every stop
function calls(text, kind) {
  const out = []; (text.toLowerCase().match(WORDS) ?? []).forEach((w, i) => { if (w[0] === '*') out.push(...noise(w.slice(1, -1)).map((n) => [...n])); else if (/[\p{L}]/u.test(w)) out.push(...CALLS[kind](w, i)); else out.push(['closed', 3, 'rest']); });
  return out;
}
export function timed(line, kind = 'person') {                              // { keys: [{ mouth, at, n, ... }], frames, end }: a line laid out in clay frames
  const key = kind + (Array.isArray(line) ? JSON.stringify(line) : line); let l = LINES.get(key);
  if (!l) {
    let at = 0; const text = String(line ?? ''), seq = (Array.isArray(line) ? line.map((m) => (Array.isArray(m) ? m : [m, 2])) : CALLS[kind] ? calls(text, kind) : spell(text));
    l = { keys: seq.map((q) => { const [mouth, n, phone, amp, p0, p1] = q, k = { mouth, at, n }; if (phone) Object.assign(k, { phone, amp, p0, p1 }); if (q.mark) k.mark = q.mark; if (q.word) k.word = true; at += n; return k; }) };
    l.frames = at; l.end = STOP(text.match(/[^\p{L}\s*]+\s*$/u)?.[0] ?? '.'); LINES.set(key, l);
  }
  return l;
}
export function talk(t, line, { seconds, rest, fps = 12 } = {}) {
  const { keys, frames } = timed(line), all = seconds ? Math.max(1, Math.round(seconds * fps)) : frames, f = Math.floor(t * fps + 1e-6);
  if (f < 0 || f >= all || !keys.length) return rest;
  const u = f * frames / all; let m = keys[0].mouth; for (const k of keys) { if (k.at > u) break; m = k.mouth; } return m;
}
talk.seconds = (line, { seconds, fps = 12 } = {}) => seconds ?? timed(line).frames / fps;

/* ---------- saying it aloud ---------- */
// say(stage, who, at, line, options), or stage.say(who, at, line, options): who speaks the line at that second, in babble. Call it once, while building the scene.
//   stage.say(kid, 2.5, 'Is that for me?', { feel: 'delighted' });          // the mouth, a nod on the strong syllables, and the voice
//   stage.say(nana, 4.4, '*giggle* It is!');   stage.say(pup, 6, '*whine*');  // *noises* are in NOISES (clay-voice.js). A dog barks its words, a cat mews them
// It needs no strike() and wins over the mouth that one asks for, so keep acting: the rest of the pose is yours. Returns { from, to, seconds } to time the next line by.
// options: feel (a face's feeling, sad or whisper: the voice, and the face unless you set one), voice (instead of who.voice), style, seconds (fit it), level (1), pan (-1 to 1)
//   heard: false when nobody should react to it (see listens)
export function say(stage, who, at, line, { feel, voice, style, seconds, level = 1, pan = 0, heard = true } = {}) {
  const own = voice ?? who?.voice ?? (VOICES[who?.userData?.kind] ? who.userData.kind : 'grown'), v = voiceOf(style ? { ...(typeof own === 'string' ? { like: own } : own), style } : own, feel), fps = stage.options?.fps ?? 12, l = timed(line, v.kind);
  if (!l.keys.length) throw new Error(`clay-voice: nothing to say in "${line}"`);
  const long = seconds ?? l.frames / 12 / v.pace, one = { who, at, seconds: long, line: String(line), v, feel, level, pan, heard, ...l, sound: { keys: l.keys, frames: l.frames, end: l.end, seconds: long, line: String(line) }, beats: syllables(l.keys) };
  (stage.lines ??= []).push(one); stage.sound.voice(one);
  if (who?.face?.act) {
    const mine = who.userData.says ??= [];
    mine.push(one); if (mine.length === 1) who.face.speaks = (t) => { const q = mine.find((m) => t >= m.at - 1e-6 && t < m.at + m.seconds); if (!q) return null; const f = Math.floor((t - q.at) * fps + 1e-6) / fps / q.seconds * q.frames; let m = q.keys[0].mouth; for (const k of q.keys) { if (k.at > f + 1e-6) break; m = k.mouth; } return { mouth: m, feel: q.feel && q.feel !== 'whisper' ? q.feel : null }; };
  }
  return { from: at, to: at + long, seconds: long };
}
// nods(who, t): what the head does while it talks: down on the strong syllables, up and over on a question, shaking with a giggle. After every tick (claykit calls it).
export function nods(who, t) {
  const q = who.userData.says?.find((m) => t >= m.at && t < m.at + m.seconds + 0.25), h = who.head; if (!q || !h) return;
  const u = (t - q.at) / q.seconds * q.frames, size = Math.min(1.5, 0.6 + 0.4 * q.v.lilt); let x = 0;
  for (const b of q.beats) { const d = u - b.at; if (d >= 0 && d < 3) x = Math.max(x, (b.strong ? 0.085 : 0.035) * (d < 1 ? 0.6 : d < 2 ? 1 : 0.45)); }
  const k = q.keys.find((m) => u >= m.at && u < m.at + m.n); if (k?.phone === 'heh' || k?.phone === 'hoh') x -= 0.09; else if (k?.phone === 'bark') x -= 0.2; else if (k?.phone === 'in') x -= 0.1; else if (k?.phone === 'whine') x -= 0.12; else if (k?.phone === 'sigh') x += 0.12;
  h.rotation.x += x * size; if (q.end === '?' && q.beats.length) h.rotation.z += 0.13 * smoothly((u - q.frames * 0.55) / 2) * smoothly((q.at + q.seconds + 0.25 - t) / 0.2);
}
const smoothly = (x) => ease(clamp01(x));

/* ---------- the others, while someone talks ---------- */
// What a line does to the face of whoever hears it. Smaller than what the speaker shows, and never the same thing.
const HEARD = { delighted: { mouth: 'grin' }, love: { mouth: 'smile', cheeks: 'flush' }, proud: { mouth: 'grin' }, content: { cheeks: 'up' }, hopeful: { brows: 'up', cheeks: 'up' }, surprised: { brows: 'up', eyes: 'wide', mouth: 'small' }, awe: { brows: 'up', eyes: 'wide' },
  sad: { brows: 'worried', mouth: 'closed', cheeks: 'low' }, worried: { brows: 'worried', mouth: 'closed' }, shy: { brows: 'up', cheeks: 'up' }, cross: { brows: 'worried', eyes: 'wide', mouth: 'closed' }, sly: { brows: 'sly' }, determined: { brows: 'up', mouth: 'closed' }, yuck: { brows: 'worried', mouth: 'wavy' }, whisper: { brows: 'up', mouth: 'closed' } };
const chance = (...n) => { const x = Math.sin(n.reduce((s, v, i) => s + v * [12.9898, 78.233, 37.719][i], 0)) * 43758.5453; return x - Math.floor(x); };
// listens(who, t, lines): what someone does while another talks: a blink, the eyes and then the head to the speaker, a small face of their own, a nod when it ends or a tilt of the head at a question.
// Only what the scene left alone: whoever is told where to look or what face to pull keeps it. claykit calls it after every tick, for all within `far`; who.listens = false keeps someone out of it.
export function listens(who, t, lines, seed = 0, far = 4) {
  const h = who.head, f = who.face; if (who.listens === false || !h || !f?.hint || !who.watch || who.pose === 'sleep' || lines.some((q) => q.who === who && t >= q.at - 0.1 && t < q.at + q.seconds + 0.15)) return;
  const free = !!who.userData.headAt?.every((v, i) => Math.abs(v - [h.rotation.x, h.rotation.y, h.rotation.z][i]) < 1e-6), watching = who.userData.watching > 0.2; let nod = 0, tilt = 0;
  for (const [i, q] of lines.entries()) {
    if (!q.heard || q.who === who || !q.who?.head || t < q.at || t > q.at + q.seconds + 1.7) continue;
    const d = who.position.distanceTo(q.who.position); if (d > far || d < 0.05) continue;
    const lag = 0.12 + chance(seed, i) * 0.3, on = q.at + lag, off = q.at + q.seconds + 0.75 + chance(seed + 3, i) * 0.5, k = smoothly((t - on) / 0.3) * (1 - smoothly((t - off) / 0.45)); if (k <= 0) continue;
    if (free && k > 0.02) { who.watch(q.who.head, k * 0.8); if (t < on + 1 / 12) f.hint({ open: 0.07 }); }                       // a blink hides the first frame of the turn
    if (t > on + 0.3 && t < off + 0.1) f.hint(HEARD[q.feel] ?? (q.end === '?' && t > q.at + q.seconds * 0.6 ? { brows: 'up' } : {}));
    const e = t - q.at - q.seconds - lag * 0.6, pet = who.userData.kind === 'dog' || who.userData.kind === 'cat';
    if (pet) tilt += 0.3 * (chance(seed, i + 9) < 0.5 ? -1 : 1) * smoothly((t - on - 0.25) / 0.17) * (1 - smoothly((t - off) / 0.25)) * (q.end === '?' || q.feel === 'sad' || q.feel === 'whisper' ? 1 : 0.55);
    else if (q.end === '?' || q.feel === 'sad') tilt += 0.12 * (chance(seed, i + 9) < 0.5 ? -1 : 1) * smoothly(e / 0.2 + 1) * (1 - smoothly((t - off) / 0.3));
    else if (e > 0 && e < 0.5 && chance(seed, i + 5) < 0.75) nod += 0.15 * Math.sin(e / 0.5 * Math.PI);
  }
  if (free || watching) { h.rotation.x += nod; h.rotation.z += tilt; }
}

/* ---------- a whole-body reaction ---------- */
// react(who, t, at, feel, { seconds, size, hands }): a feeling that arrives. Two frames of getting ready (eyes shut, a dip), then face and body at once, a hold, and back to what they were doing.
//   kid.tick(t); react(kid, t, 2.5, 'surprised'); react(kid, t, 4, 'shy', { seconds: 2 });      after tick and strike, before reach, take and hug
// feel: any feeling of the face. seconds: how long it lasts (1.6). size: 0.5 is a flicker, 1.4 is for the back row. hands: false leaves the arms alone, for someone who is holding something.
// True while it lasts. People use their whole body; cats and dogs their head, tail and face.
export const REACTIONS = {
  surprised: { lean: -0.16, nod: -0.1, hop: 0.07, hands: 'open', place: [[0.4, 0.78, 0.2], [0.4, 0.78, 0.2]] }, delighted: { lean: -0.05, nod: -0.12, bob: 0.07, hands: 'fist', place: [[0.17, 0.82, 0.24], [0.17, 0.82, 0.24]] }, worried: { lean: 0.05, nod: 0.05, squash: 0.03, place: ['chin', 'chest'] },
  cross: { lean: 0.12, nod: 0.1, hands: 'fist', place: ['hips', 'hips'] }, sleepy: { lean: 0.1, nod: 0.22, tilt: 0.12, squash: 0.04 }, sly: { lean: 0.06, tilt: 0.12, look: 0.3, place: ['hands', 'hands'] }, sad: { lean: 0.13, nod: 0.13, tilt: 0.08, squash: 0.05 },
  hopeful: { lean: 0.07, nod: -0.1, up: 0.02, hands: 'cup', place: ['clasp', 'clasp'] }, awe: { lean: 0.08, nod: -0.14, hands: 'open', place: [[0.27, 0.84, 0.21], [0.27, 0.84, 0.21]] }, proud: { lean: -0.14, nod: -0.12, squash: -0.04, hands: 'fist', place: ['hips', 'hips'] },
  shy: { sway: 0.05, nod: 0.18, tilt: 0.16, look: -0.42, squash: 0.03, place: ['hands', 'hands'] }, love: { tilt: 0.16, nod: 0.03, sway: 0.03, hands: 'open', place: ['chest', 'chest'] }, content: { nod: -0.05, tilt: 0.08 }, determined: { lean: 0.1, nod: 0.08, hands: 'fist', place: [[0.3, 0.52, 0.2], [0.3, 0.52, 0.2]] },
  yuck: { lean: -0.16, nod: 0.03, look: 0.5, tilt: -0.1, hands: 'open', place: [[0.22, 0.72, 0.3], [0.22, 0.72, 0.3]] },
};
export function react(who, t, at, feel, { seconds = 1.6, size = 1, hands = true } = {}) {
  const R = REACTIONS[feel]; if (!R) throw new Error(`clay-acting: no reaction "${feel}". There are: ${Object.keys(REACTIONS).join(', ')}`);
  const u = t - at, F = 1 / 12, end = at + seconds; if (u < -2 * F - 1e-6 || t > end + 0.4) return false;
  const k = snap(t, at + 0.17, { move: 0.17, back: 0, over: 0.22, settle: 0.3 }) * (1 - snap(t, end + 0.33, { move: 0.33, back: 0, over: 0 })) * size, dip = u < 0 ? 1 : 0, bob = R.bob ? Math.abs(Math.sin(Math.max(0, u - 0.17) * 8.5)) * R.bob * (k > 0.6 ? 1 : 0) : 0, hop = R.hop && u > 0 && u < 0.34 ? Math.sin(u / 0.34 * Math.PI) * R.hop : 0;
  const face = t < end + 0.12, look = u < 0 ? { eyes: 0.07 } : face ? { feel } : {};
  if (who.strike) who.strike({ ...look, squash: dip * 0.09 * size + (R.squash ?? 0) * k - (hop ? 0.06 : 0), lean: (R.lean ?? 0) * k + dip * 0.05, sway: (R.sway ?? 0) * k, up: ((R.up ?? 0) * k) + (bob + hop) * size, nod: (R.nod ?? 0) * k + dip * 0.1, tilt: (R.tilt ?? 0) * k,
    ...(R.look ? { look: who.head.rotation.y * (1 - Math.min(1, k)) + R.look * k } : {}), ...(hands && R.place ? { place: R.place, reach: clamp01(k), ...(k > 0.5 && R.hands ? { hands: R.hands } : {}) } : {}) });
  else { who.face.act(u < 0 ? { open: 0.07 } : face ? { feel } : {}); who.head.rotation.x += (R.nod ?? 0) * k * 1.3 + dip * 0.12; who.head.rotation.z += (R.tilt ?? 0) * k * 1.4; if (R.look) who.head.rotation.y += R.look * k; if (who.wag != null && 'delighted love proud hopeful'.includes(feel) && k > 0.3 && who.tail) who.tail.rotation.y += Math.sin(t * 15) * 0.5 * k; }
  return true;
}
