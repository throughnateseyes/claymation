// A shelf of characters that outlives any one project. Each is one file, cast/<name>.js (see lib/clay-cast.js).
//   node cast.mjs new  <project> <name>              a file to fill in, in the project's cast/
//   node cast.mjs save <project> <name> [--replace]  put it on the shelf, with a picture of it (front, side, back, walking)
//   node cast.mjs list                               who is on the shelf
//   node cast.mjs add  <project> <name>              bring someone into a project
//   node cast.mjs show <project> <name>              only the picture, to look at while building
//   node cast.mjs make [port]                        the character maker: a page to dress someone, hear them and put them on the shelf
//   node cast.mjs make --out maker.html              the same page as one file, to send to somebody
// The shelf is ~/.claymation/cast, or the folder in CLAYMATION_CAST. It is outside the skill, so updating the skill never loses anybody.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, execFile } from 'node:child_process';
import { serve } from './serve.mjs';
import { file, named, slug as slugOf, tidy, MARK } from '../assets/maker/look.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), assets = path.join(here, '../assets'), shelf = process.env.CLAYMATION_CAST || path.join(os.homedir(), '.claymation', 'cast');
const stop = (m, code = 2) => { console.error(m); process.exit(code); };
const args = process.argv.slice(2), replace = args.includes('--replace'), [verb, ...rest] = args.filter((a) => a !== '--replace');
const slug = (s) => { const n = String(s ?? '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); if (!n) stop('Which character? node cast.mjs ' + (verb ?? 'save') + ' <project> <name>'); return n; };
const project = (d) => { if (!d || !fs.existsSync(path.join(d, 'lib', 'claykit.js'))) stop(`${d ?? 'That'} is not a clay project (no lib/). Start one with: node new.mjs <folder>`); return path.resolve(d); };
const said = (src) => ({ name: src.match(/character\(\s*(['"`])(.*?)\1/)?.[2], about: src.match(/^\/\/\s*(.+)$/m)?.[1] ?? '' });
// A shelved character must stand on its own: it may only lean on the kit.
const check = (file) => {
  const src = fs.readFileSync(file, 'utf8'); if (!/export\s+default/.test(src)) stop(`${file} has no "export default character(...)"`);
  const odd = [...src.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1]).filter((s) => !s.startsWith('../lib/')); if (odd.length) stop(`${path.basename(file)} imports ${odd.join(', ')}. A character may only import from ../lib/, or it will not work in another project`);
  return src;
};
function picture(proj, id, out) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'clay-cast-'));
  try {
    fs.cpSync(path.join(assets, 'template'), tmp, { recursive: true }); fs.cpSync(path.join(proj, 'lib'), path.join(tmp, 'lib'), { recursive: true }); fs.mkdirSync(path.join(tmp, 'cast')); fs.copyFileSync(path.join(proj, 'cast', id + '.js'), path.join(tmp, 'cast', id + '.js'));
    fs.writeFileSync(path.join(tmp, 'scene.js'), `import { THREE, model } from './lib/claykit.js';
import { frame } from './lib/clay-cameras.js';
import who from './cast/${id}.js';
export const settings = { radius: 4, thumb: 0.42, lens: 24, mood: 'morning', duration: 4 };
export default function scene(stage) {
  stage.add(model([{ box: [14, 0.3, 8], at: [0, -0.3, 0], color: '#d9c7a6' }], { boil: 0, wobble: 0.02 }));
  const all = [0, 1, 2, 3].map(() => who()), box = new THREE.Box3().setFromObject(all[0]), s = box.getSize(new THREE.Vector3()), gap = Math.max(s.x, s.z) * 1.35;
  all.forEach((p, i) => { p.position.set((i - 1.5) * gap, 0, 0); p.rotation.y = [0, Math.PI / 2, Math.PI, 0.6][i]; if (i === 3 && p.pose === 'stand') p.pose = 'walk'; stage.add(p); });
  stage.shot('sheet', frame(stage, all, { fill: 0.94, from: 'front', height: 6, clear: false }));
}
`);
    execFileSync(process.execPath, [path.join(here, 'capture.mjs'), tmp, 'still=0.8', '--size', '1200x520', '--out', out], { stdio: ['ignore', 'ignore', 'pipe'] });
  } catch (e) { stop(`${id} would not build:\n${String(e.stderr ?? e.message).trim()}`, 1); } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

if (verb === 'list') {
  const all = fs.existsSync(shelf) ? fs.readdirSync(shelf).filter((f) => f.endsWith('.js')).sort() : [];
  if (!all.length) console.log(`Nobody on the shelf yet (${shelf}). Save someone with: node cast.mjs save <project> <name>`);
  for (const f of all) { const s = said(fs.readFileSync(path.join(shelf, f), 'utf8')), pic = path.join(shelf, f.replace(/\.js$/, '.jpg')); console.log(`${f.replace(/\.js$/, '').padEnd(14)} ${s.name ?? ''}${s.about ? ': ' + s.about : ''}${fs.existsSync(pic) ? '  ' + pic : ''}`); }
} else if (verb === 'new') {
  const dir = project(rest[0]), id = slug(rest[1]), f = path.join(dir, 'cast', id + '.js'); if (fs.existsSync(f)) stop(`There is already a ${f}`, 1);
  const Name = String(rest[1]).replace(/[^\p{L}\p{N} '-]/gu, '').replace(/'/g, "\\'"); fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, `// who they are, in one line: age, manner, what they always carry
import { model } from '../lib/claykit.js';
import { character } from '../lib/clay-cast.js';

// Everything that makes them them goes here. Every colour is pinned, so no scene can change it. person() lists the options.
export default character('${Name}', {
  size: 0.9, skin: '#f2c7a5', hair: '#5a3a2c', style: 'bob', top: '#e0522b', bottom: '#3a4a78',
  gait: 'stroll',                          // stroll | bouncy | shuffle | march | tiptoe | waddle | strut, or { stride, swing, bounce, sway, lean }
  voice: 'kid',                            // tiny | kid | grown | deep | old | giant, or { like: 'kid', pitch: 360, lilt, pace, breath, tremor, rasp, style }
  habits: ['tilt', 'chin'],                // glasses | scratch | hips | rub | yawn | bounce | tilt | chin | chest
}, (p) => {
  // Sculpt what no option covers, and hang it on p.head, p.body or p.hands[0 | 1].
  // p.head.add(model([{ ball: 0.05, at: [0.2, 0.12, 0.1], color: '#f2c94c' }], { wobble: 0.004 }));
});
`); console.log(`${f}\nFill it in, then look at it: node cast.mjs show ${rest[0]} ${id}`);
} else if (verb === 'show' || verb === 'save') {
  const dir = project(rest[0]), id = slug(rest[1]), f = path.join(dir, 'cast', id + '.js'); if (!fs.existsSync(f)) stop(`No ${f}. Start one with: node cast.mjs new ${rest[0]} ${id}`, 1);
  const src = check(f);
  if (verb === 'show') { const out = path.join(dir, 'frames', `cast-${id}.jpg`); fs.mkdirSync(path.dirname(out), { recursive: true }); picture(dir, id, out); console.log('saved', out); }
  else {
    const to = path.join(shelf, id + '.js'); if (fs.existsSync(to) && fs.readFileSync(to, 'utf8') !== src && !replace) stop(`Another ${id} is on the shelf already, and it is different. Compare the two, then use another name or --replace`, 1);
    fs.mkdirSync(shelf, { recursive: true }); const pic = path.join(shelf, `.${id}-new.jpg`); picture(dir, id, pic); fs.copyFileSync(f, to); fs.renameSync(pic, path.join(shelf, id + '.jpg')); console.log(`${said(src).name ?? id} is on the shelf: ${to}\nsaved ${path.join(shelf, id + '.jpg')}`);
  }
} else if (verb === 'add') {
  const dir = project(rest[0]), id = slug(rest[1]), from = path.join(shelf, id + '.js'), f = path.join(dir, 'cast', id + '.js');
  if (!fs.existsSync(from)) stop(`Nobody called ${id} on the shelf. See: node cast.mjs list`, 1);
  if (fs.existsSync(f) && fs.readFileSync(f, 'utf8') !== fs.readFileSync(from, 'utf8') && !replace) stop(`${f} is there already and is different. --replace takes the one from the shelf`, 1);
  if (!fs.existsSync(path.join(dir, 'lib', 'clay-cast.js'))) stop(`${rest[0]} was made with an older kit, without clay-cast.js. Start a new project, or copy assets/lib over its lib/`, 1);
  check(from); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.copyFileSync(from, f); const v = id.replace(/-(\w)/g, (_, c) => c.toUpperCase()).replace(/^(\d)/, '_$1');
  console.log(`${f}\nIn scene.js:  import ${v} from './cast/${id}.js';   const ${v}1 = stage.add(${v}());`);
} else if (verb === 'make') {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'clay-maker-')), out = rest.indexOf('--out'); fs.cpSync(path.join(assets, 'maker'), tmp, { recursive: true }); fs.cpSync(path.join(assets, 'lib'), path.join(tmp, 'lib'), { recursive: true });
  const clear = () => fs.rmSync(tmp, { recursive: true, force: true });
  if (out >= 0) { try { console.log(execFileSync(process.execPath, [path.join(here, 'bundle.mjs'), tmp, path.resolve(rest[out + 1] ?? 'character-maker.html')], { encoding: 'utf8' }).trim()); } finally { clear(); } process.exit(0); }
  const say = (res, code, body = '') => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(body && JSON.stringify(body)); }, lookOf = (id) => path.join(shelf, id + '.look.json');
  const also = (req, res) => {                                                              // the shelf, for this page only: PUT needs our own origin, and what comes in is a look, never code
    const u = new URL(req.url, 'http://x'), id = u.pathname.match(/^\/cast\/([a-z0-9-]{1,60})$/)?.[1];
    if (req.method === 'GET' && u.pathname === '/cast.json') { say(res, 200, fs.existsSync(shelf) ? fs.readdirSync(shelf).filter((f) => f.endsWith('.look.json')).map((f) => { try { return { id: f.slice(0, -10), name: JSON.parse(fs.readFileSync(path.join(shelf, f), 'utf8')).name }; } catch { return null; } }).filter((c) => c && fs.existsSync(path.join(shelf, c.id + '.js'))) : []); return true; }
    if (!id) return false;
    if (req.method === 'GET') { if (fs.existsSync(lookOf(id))) say(res, 200, JSON.parse(fs.readFileSync(lookOf(id), 'utf8'))); else say(res, 404); return true; }
    if (req.method !== 'PUT') { say(res, 405); return true; }
    if (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`) { say(res, 403); return true; }
    let body = ''; req.on('data', (c) => { body += c; if (body.length > 2e4) req.destroy(); });
    req.on('end', () => {
      let d; try { d = JSON.parse(body); } catch { say(res, 400); return; } const name = named(d?.name), to = path.join(shelf, id + '.js'); if (!name || slugOf(name) !== id || typeof d.look !== 'object') { say(res, 400); return; }
      const src = file(name, d.look), was = fs.existsSync(to) ? fs.readFileSync(to, 'utf8') : null; if (was != null && was !== src && !u.searchParams.has('replace')) { say(res, 409); return; }
      if (was != null && was !== src && !was.includes(MARK)) fs.copyFileSync(to, path.join(shelf, `${id}.before-maker.bak`));                       // sculpted by hand: kept beside the new one
      fs.mkdirSync(shelf, { recursive: true }); fs.writeFileSync(to, src); fs.writeFileSync(lookOf(id), JSON.stringify({ name, look: tidy(d.look) })); say(res, 200, { id }); console.log(`${name} is on the shelf: ${to}`);
      fs.mkdirSync(path.join(tmp, 'cast'), { recursive: true }); fs.copyFileSync(to, path.join(tmp, 'cast', id + '.js'));                             // and their picture, while the page plays on
      execFile(process.execPath, [fileURLToPath(import.meta.url), 'show', tmp, id], (e) => { const pic = path.join(tmp, 'frames', `cast-${id}.jpg`); if (!e && fs.existsSync(pic)) { fs.copyFileSync(pic, path.join(shelf, id + '.jpg')); console.log('saved ' + path.join(shelf, id + '.jpg')); } });
    });
    return true;
  };
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { clear(); process.exit(0); });
  const want = Number(rest[0] || process.env.PORT || 5190); let done = null; for (let p = want; !done; p++) try { done = await serve(tmp, p, { also }); } catch (e) { if (e.code !== 'EADDRINUSE' || p > want + 20) { clear(); stop(e.message, 1); } }
  console.log(`character maker on http://localhost:${done.port}   (Ctrl+C to stop)`);
} else stop('usage: node cast.mjs new | save | show | add <project> <name>, list, or make');
