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
function spell(text) {                                                     // text -> [[mouth, frames], ...]
  const out = [], add = (m, n) => { const last = out[out.length - 1]; if (last && last[0] === m) last[1] = Math.max(last[1], n, Math.min(3, last[1] + n - 1)); else out.push([m, n]); };
  const parts = text.normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase().replace(/[0-9]/g, (d) => ` ${DIGITS[d]} `).match(/[\p{L}\p{M}]+|[.!?…。！？]+|[,;:–—、，]+/gu) ?? [];
  for (const w of parts) {
    if (/^[.!?…。！？]/.test(w)) { if (out.length) out.push(['closed', 5]); continue; }
    if (/^[,;:–—、，]/.test(w)) { if (out.length) out.push(['closed', 3]); continue; }
    let s = w.length > 3 && /[^aeiou]e$/.test(w) ? w.slice(0, -1) : w;                // a silent e
    const from = out.length;
    while (s) {
      const hit = SOUNDS.find(([re]) => re.test(s));
      if (hit) { add(hit[1], hit[2]); s = s.slice(s.match(hit[0])[0].length); }
      else { const c = s.codePointAt(0); add(FLAP[(c * 7 + (c >> 3)) % 5], 2); s = s.slice(String.fromCodePoint(c).length); }   // another alphabet: a steady, repeatable flap
    }
    // two quick consonants between vowels would chatter: keep the one the eye reads (lips and tongue before the rest)
    for (let i = out.length - 2; i > from; i--) if (out[i][1] === 1 && out[i + 1][1] === 1) out.splice(out[i + 1][0] === 'closed' || out[i + 1][0] === 'tongue' ? i : i + 1, 1);
  }
  while (out.length && out[out.length - 1][0] === 'closed' && /[^\p{L}]\s*$/u.test(text)) out.pop();   // the last full stop is the end of the line
  return out;
}
function timed(line) {
  const key = Array.isArray(line) ? JSON.stringify(line) : line; let l = LINES.get(key);
  if (!l) {
    let at = 0; const seq = (Array.isArray(line) ? line.map((m) => (Array.isArray(m) ? m : [m, 2])) : spell(String(line ?? '')));
    l = { keys: seq.map(([mouth, n]) => { const k = { mouth, at }; at += n; return k; }) }; l.frames = at; LINES.set(key, l);
  }
  return l;
}
export function talk(t, line, { seconds, rest, fps = 12 } = {}) {
  const { keys, frames } = timed(line), all = seconds ? Math.max(1, Math.round(seconds * fps)) : frames, f = Math.floor(t * fps + 1e-6);
  if (f < 0 || f >= all || !keys.length) return rest;
  const u = f * frames / all; let m = keys[0].mouth; for (const k of keys) { if (k.at > u) break; m = k.mouth; } return m;
}
talk.seconds = (line, { seconds, fps = 12 } = {}) => seconds ?? timed(line).frames / fps;
