// look.mjs: what a character made in the character maker is allowed to be, and the cast file it turns into. Shared by the page and scripts/cast.mjs, so it imports nothing.
export const STYLES = ['bob', 'bun', 'curly', 'crop', 'afro', 'coils', 'locs', 'braids', 'ponytail', 'long', 'cap', 'none'], HATS = ['bobble', 'beanie', 'felt', 'top'], GAITS = ['stroll', 'bouncy', 'shuffle', 'march', 'tiptoe', 'waddle', 'strut'];
export const HABITS = ['glasses', 'scratch', 'hips', 'rub', 'yawn', 'bounce', 'tilt', 'chin', 'chest'], VOICES = ['tiny', 'kid', 'grown', 'deep', 'old', 'giant'], TALK = ['babble', 'blips', 'mumble'];
export const MARK = 'Made in the character maker';
const hex = (v) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null), num = (v, a, b) => (Number.isFinite(v) ? Math.round(Math.min(b, Math.max(a, v)) * 100) / 100 : null), one = (v, list) => (list.includes(v) ? v : null);
// tidy(look): only known options, right types, sane ranges. A page's word is never taken for it.
export function tidy(l = {}) {
  const v = l.voice && typeof l.voice === 'object' ? l.voice : { like: l.voice }, o = {
    size: num(l.size, 0.55, 1.25) ?? 0.9, skin: hex(l.skin) ?? '#f2c7a5', hair: hex(l.hair) ?? '#5a3a2c', style: one(l.style, STYLES) ?? 'bob', top: hex(l.top) ?? '#e0522b', bottom: hex(l.bottom) ?? '#3a4a78',
    hat: one(l.hat, HATS), hatColor: hex(l.hatColor) ?? '#f2b632', scarf: hex(l.scarf), coat: hex(l.coat), glasses: hex(l.glasses) ?? (l.glasses === true ? '#b9803f' : null), brows: l.brows === true,
    gait: one(l.gait, GAITS) ?? 'stroll', habits: (Array.isArray(l.habits) ? l.habits : []).filter((h, i, a) => HABITS.includes(h) && a.indexOf(h) === i).slice(0, 4), seed: Number.isInteger(l.seed) ? Math.min(97, Math.max(1, l.seed)) : 1,
    voice: { like: one(v.like, VOICES) ?? 'kid', higher: num(v.higher, 0.7, 1.4) ?? 1, pace: num(v.pace, 0.7, 1.4) ?? 1, lilt: num(v.lilt, 0.3, 2) ?? 1, style: one(v.style, TALK) ?? 'babble' },
  };
  return o;
}
export const PITCH = { tiny: 440, kid: 325, grown: 205, deep: 118, old: 178, giant: 76 }, PACE = { tiny: 1.12, kid: 1.05, grown: 1, deep: 0.95, old: 0.9, giant: 0.8 }, LILT = { tiny: 1.25, kid: 1.2, grown: 1, deep: 0.85, old: 1.05, giant: 0.7 };
// options(look): the same, as person() and character() want it
export function options(l) {
  const { voice: v, ...o } = tidy(l), plain = v.higher === 1 && v.pace === 1 && v.lilt === 1 && v.style === 'babble', r = (x) => Math.round(x * 100) / 100;
  for (const k of ['hat', 'scarf', 'coat', 'glasses']) if (!o[k]) delete o[k]; if (!o.brows) delete o.brows; if (!o.habits.length) delete o.habits;
  return { ...o, voice: plain ? v.like : { like: v.like, pitch: Math.round(PITCH[v.like] * v.higher), pace: r(PACE[v.like] * v.pace), lilt: r(LILT[v.like] * v.lilt), ...(v.style === 'babble' ? {} : { style: v.style }) } };
}
export const named = (s) => String(s ?? '').replace(/[^\p{L}\p{N} '.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 40);
export const slug = (s) => named(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const js = (v) => (Array.isArray(v) ? `[${v.map(js).join(', ')}]` : v && typeof v === 'object' ? `{ ${Object.entries(v).map(([k, x]) => `${k}: ${js(x)}`).join(', ')} }` : typeof v === 'string' ? `'${v}'` : String(v));
// file(name, look): cast/<name>.js
export function file(name, look) {
  const o = options(look), row = (...k) => k.filter((q) => q in o).map((q) => `${q}: ${js(o[q])}`).join(', '), rows = [row('size', 'seed', 'skin', 'hair', 'style'), row('top', 'bottom', 'hat', 'hatColor', 'scarf', 'coat'), row('glasses', 'brows'), row('gait', 'habits'), row('voice')].filter(Boolean);
  return `// ${MARK}\nimport { character } from '../lib/clay-cast.js';\n\nexport default character(${JSON.stringify(named(name))}, {\n${rows.map((r) => `  ${r},\n`).join('')}});\n`;
}
