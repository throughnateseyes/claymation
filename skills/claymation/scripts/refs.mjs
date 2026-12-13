// Find reference photos when the user gave none. Needs Node 22+, Chrome, Edge or Chromium, and the internet. No key.
//
//   node refs.mjs <folder> "dolores park san francisco" "dolores park palm trees"   search: one numbered contact sheet
//   node refs.mjs <folder> --keep 3,7,12                                             keep those: saved to refs/, with credits
//
// Searches Wikimedia Commons (landmarks, places, buildings, vehicles, animals) and Openverse (millions of Creative
// Commons photos, mostly Flickr: everyday things, food, people outdoors). Each quoted phrase is one search.
//   --per N        results per search from each source (default 6, at most 20)
//   --from commons | openverse     one source only
// Writes <folder>/refs/found/sheet.jpg (look at it), sheet.html and found.json. The folder is created if needed:
// new.mjs works in it afterwards. Kept photos are for looking at, palette.mjs and compare. They never go in the scene.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch } from './chrome.mjs';

const UA = 'claymation-skill (+https://github.com/throughnateseyes/claymation)';
const argv = process.argv.slice(2), flag = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv.splice(i, 2)[1] : null; };
const per = Math.min(20, Math.max(1, Number(flag('--per') ?? 6))), only = flag('--from'), keep = flag('--keep');
const [dir, ...queries] = argv;
if (!dir || (!queries.length && !keep)) {
  console.error('usage: node refs.mjs <folder> "search" ["search" ...] [--per 6] [--from commons|openverse]\n       node refs.mjs <folder> --keep 3,7,12');
  process.exit(2);
}
if (only && !['commons', 'openverse'].includes(only)) { console.error('--from is commons or openverse'); process.exit(2); }
const found = path.join(dir, 'refs', 'found'), list = path.join(found, 'found.json');
const get = (url, type = 'json') => fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) })
  .then((r) => { if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`); return type === 'json' ? r.json() : r; });
const plain = (html = '') => html.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim();
const noTrack = (u) => u && u.replace(/\?utm_[^#]*$/, '');

/* ---------- keep ---------- */
if (keep) {
  if (!fs.existsSync(list)) { console.error(`No search in ${dir} yet. Search first: node refs.mjs ${dir} "what to find"`); process.exit(1); }
  const all = JSON.parse(fs.readFileSync(list, 'utf8')), want = keep.split(/[,\s]+/).filter(Boolean).map(Number);
  const bad = want.filter((n) => !all.some((r) => r.n === n));
  if (bad.length) { console.error(`No number ${bad.join(', ')} on the sheet (1 to ${all.length}).`); process.exit(1); }
  const refs = path.join(dir, 'refs'), credits = path.join(refs, 'CREDITS.md'), saved = [];
  if (!fs.existsSync(credits)) fs.writeFileSync(credits, '# Reference photos\n\nFound by refs.mjs, kept for looking at only. They are not part of the scene.\n\n');
  for (const n of want) {
    const r = all.find((x) => x.n === n);
    try {
      const res = await get(r.big, 'raw'), type = res.headers.get('content-type') ?? '';
      const ext = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' }[type.split(';')[0]];
      if (!ext) throw new Error(`it is ${type || 'not an image'}`);
      const slug = r.title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'found';
      let name = slug + ext;
      for (let k = 2; fs.existsSync(path.join(refs, name)); k++) name = `${slug}-${k}${ext}`;   // a later search numbers from 1 again
      fs.writeFileSync(path.join(refs, name), Buffer.from(await res.arrayBuffer()));
      fs.appendFileSync(credits, `- ${name}: "${r.title}" by ${r.author || 'unknown'}, ${r.license}, ${r.source}. ${r.page}\n`);
      saved.push(path.join(refs, name));
      console.log(`kept ${n} as ${path.join(refs, name)}`);
    } catch (e) { console.error(`could not keep ${n}: ${e.message}`); }
  }
  if (saved.length) console.log(`\nCredits are in ${credits}. Next: node palette.mjs ${saved.join(' ')}`);
  process.exit(saved.length ? 0 : 1);
}

/* ---------- search ---------- */
async function commons(q) {
  const u = new URL('https://commons.wikimedia.org/w/api.php');
  Object.entries({ action: 'query', format: 'json', formatversion: 2, generator: 'search', gsrnamespace: 6, gsrsearch: `${q} filetype:bitmap`,
    gsrlimit: per * 3, prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: 1280, iiextmetadatafilter: 'LicenseShortName|Artist|ObjectName' })
    .forEach(([k, v]) => u.searchParams.set(k, v));
  const pages = (await get(u)).query?.pages ?? [];
  return pages.sort((a, b) => a.index - b.index).map((p) => ({ p, i: p.imageinfo?.[0] })).filter(({ i }) => i && /jpeg|png|webp/.test(i.mime)
    && Math.min(i.width, i.height) >= 480 && Math.max(i.width, i.height) / Math.min(i.width, i.height) < 3.2)
    .slice(0, per).map(({ p, i }) => {
      const big = noTrack(i.thumburl ?? i.url);
      return { source: 'Wikimedia Commons', title: plain(i.extmetadata?.ObjectName?.value) || p.title.replace(/^File:|\.\w+$/g, ''),
        author: plain(i.extmetadata?.Artist?.value), license: plain(i.extmetadata?.LicenseShortName?.value) || 'see page',
        page: i.descriptionurl, thumb: big.replace(/\/1280px-/, '/330px-'), big, w: i.width, h: i.height };
    });
}
async function openverse(q) {
  const u = new URL('https://api.openverse.org/v1/images/');
  u.searchParams.set('q', q); u.searchParams.set('page_size', String(per * 2)); u.searchParams.set('mature', 'false');
  const res = (await get(u)).results ?? [];
  const lic = (r) => (['cc0', 'pdm'].includes(r.license) ? r.license.toUpperCase() : `CC ${r.license.toUpperCase()} ${r.license_version ?? ''}`.trim());
  return res.filter((r) => (only === 'openverse' || r.source !== 'wikimedia')   // Commons is searched directly; Openverse's copies often fail to load
    && (!r.width || Math.max(r.width, r.height) / Math.min(r.width, r.height) < 3.2)).slice(0, per).map((r) => ({
    source: `Openverse (${r.source})`, title: plain(r.title) || 'untitled', author: plain(r.creator), license: lic(r),
    page: r.foreign_landing_url, thumb: r.thumbnail, big: r.url, w: r.width, h: r.height }));
}

const groups = [], failed = new Set();
let n = 0;
for (const q of queries) {
  const got = await Promise.all([only === 'openverse' ? [] : commons(q).catch((e) => { failed.add(`Commons: ${e.message}`); return []; }),
    only === 'commons' ? [] : openverse(q).catch((e) => { failed.add(`Openverse: ${e.message}`); return []; })]);
  const seen = new Set(groups.flatMap((g) => g.items.map((r) => r.big))), items = [];
  for (let i = 0; i < per; i++) for (const src of got) { const r = src[i]; if (r && !seen.has(r.big)) { seen.add(r.big); items.push({ n: ++n, query: q, ...r }); } }
  groups.push({ q, items });
}
for (const f of failed) console.error('could not search ' + f);
if (!n) {
  console.error(failed.size ? 'No search worked. Offline? Ask the user for photos, or build it from what you know and say so.'
    : 'Nothing found. Try fewer, plainer words: the place or thing\'s common name, then one word for the view ("aerial", "street", "interior").');
  process.exit(1);
}

/* ---------- the contact sheet ---------- */
fs.mkdirSync(found, { recursive: true });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const html = `<!doctype html><meta charset="utf-8"><style>
body{margin:0;padding:18px 22px;background:#efe6d6;font:13px/1.25 system-ui,sans-serif;color:#2b2233;width:1556px}
h2{font-size:19px;margin:14px 0 8px}.g{display:grid;grid-template-columns:repeat(5,300px);gap:12px}
.c{background:#fff8ec;border-radius:8px;padding:6px;position:relative}.c img{width:300px;height:220px;object-fit:contain;background:#d9cdb8;display:block;border-radius:4px}
.n{position:absolute;left:10px;top:10px;background:#2b2233;color:#fff8ec;font-weight:700;font-size:22px;padding:2px 10px;border-radius:6px}
.t{margin-top:5px;height:32px;overflow:hidden}.m{color:#7a6a5e;font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.x img{opacity:.15}.x .t::before{content:"did not load · ";color:#b3412f;font-weight:700}</style>
${groups.map((g) => `<h2>“${esc(g.q)}”: ${g.items.length} found</h2><div class="g">${g.items.map((r) => `<div class="c" id="c${r.n}"><img src="${esc(r.thumb)}" referrerpolicy="no-referrer"><span class="n">${r.n}</span>
<div class="t">${esc(r.title)}</div><div class="m">${esc(r.source)} · ${esc(r.license)}${r.w ? ` · ${r.w}×${r.h}` : ''}</div></div>`).join('')}</div>`).join('')}`;
const sheetHtml = path.join(found, 'sheet.html'), sheet = path.join(found, 'sheet.jpg');
fs.writeFileSync(sheetHtml, html);
const chrome = await launch({ gpu: false, width: 1600, height: 900 });
let missing = [];
try {
  await chrome.go(pathToFileURL(path.resolve(sheetHtml)).href);
  missing = await chrome.run(`(async () => {
    const t0 = Date.now(); while (document.readyState !== 'complete' && Date.now() - t0 < 30000) await new Promise((r) => setTimeout(r, 200));
    const imgs = [...document.images]; await Promise.race([Promise.all(imgs.map((i) => i.decode().catch(() => 0))), new Promise((r) => setTimeout(r, 25000))]);
    const bad = imgs.filter((i) => !i.complete || !i.naturalWidth).map((i) => { const c = i.closest('.c'); c.classList.add('x'); return +c.id.slice(1); });
    return bad; })()`);
  const h = await chrome.run('document.documentElement.scrollHeight');
  await chrome.cdp('Emulation.setDeviceMetricsOverride', { width: 1600, height: Math.min(h, 16000), deviceScaleFactor: 1, mobile: false });
  const shot = await chrome.cdp('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
  fs.writeFileSync(sheet, Buffer.from(shot.data, 'base64'));
} finally { await chrome.close(); }

const all = groups.flatMap((g) => g.items).map((r) => ({ ...r, loaded: !missing.includes(r.n) }));
fs.writeFileSync(list, JSON.stringify(all, null, 1));
for (const g of groups) {
  console.log(`\n"${g.q}"` + (g.items.length ? '' : ': nothing. Try fewer, plainer words.'));
  for (const r of g.items) console.log(`${String(r.n).padStart(3)}  ${missing.includes(r.n) ? '(did not load) ' : ''}${r.title.slice(0, 70)}  [${r.source}, ${r.license}${r.w ? `, ${r.w}x${r.h}` : ''}]`);
}
console.log(`\nLook at ${sheet}, then keep the 2 to 4 that best show the shape and colours:\n  node refs.mjs ${dir} --keep 3,7`);
