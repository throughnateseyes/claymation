// Photograph or film a clay scene in headless Chrome. Needs only Node 22+ and Chrome, Edge or Chromium: no packages, no ffmpeg.
//
//   node capture.mjs <project folder> [shots ...] [--size 1080p] [--out <folder or file.mp4/.jpg>] [--mood golden] [--shot name] [--silent] [--set twos=0] [--name prefix]
//
// Shots:  still[=SEC[,SEC...]]   JPEG stills at these seconds (default 0)
//         clip[=SEC[,FROM]]      an MP4 (default: the whole film)
//         cuts                   one MP4 per cut of the film: cut-1-<shot>-<size>.mp4, cut-2-...
//         gif[=SEC[,FROM]]       a looping GIF, --width pixels wide (480), for a README or a message
//         motion[=SEC[,FROM]]    ONE labelled JPEG of every clay frame in SEC seconds (default 1, up to 3) from FROM, and one line per
//                                moving thing: which frames it held and how far it moved. How to judge movement without video.
//                                Give the things you want to follow a name first: kid.name = 'kid A'.
//         shots                  one still of every camera the scene names
//         moods                  one still in every mood
//         apart                  the same frame with each ingredient of the look switched off in turn
//         sheet[=N]              ONE labelled JPEG: every shot plus N moments of the film (default 4), ~1600 px, cheap to look at
//         storyboard[=N]         ONE labelled JPEG: the film cut by cut, in order, and the cut list as text. N frames per cut (default 1, the middle;
//                                3 shows the start, middle and end, so the action reads)
//         check[=N]              the same frames, numbers and page errors only, no pictures
//                                sheet, check and storyboard also print the cast (everyone with a face, by kind) and notes: heads cut
//                                by the frame edge, frames washed out or mostly near-white, a big face turned away from the lens, and
//                                over the WHOLE film: a cut's subject hidden behind something nearer the lens (and by what, and when).
//                                On the set: things floating or sunk, characters inside each other, parts too thin for clay,
//                                black, pure white or grey clay, and (when the spec has a PALETTE line) clay far from that palette
//         turnaround[=NAME,...]  ONE JPEG: each hand-made piece alone from the front, side, back and other side, then standing beside
//                                the kit's own person and dog, with their heights. Default: everything named or with a face of your own
//         hands                  ONE JPEG: a close-up of every hold in the film (who has what in their hands), from the camera's side and from above,
//                                and how far each palm is from the clay. check, sheet and direct measure it too
//         direct                 each cut of the film against stage.plan([...]): ONE JPEG of every action (before, on it, after), a verdict for each
//                                cut and a better camera where one is needed, plus director.md for a second director. See references/directing.md
//         review                 a second opinion: the opening frame and a sheet with no labels about the brief, plus review.md,
//                                a prompt for a fresh agent that has not seen the scene. See references/look.md
//         compare=PHOTO@SHOT,... ONE JPEG: each reference photo beside the shot that should match it, plus both tones
//         glb[=SEC]              the set as a 3D model (.glb) at that second; --glb '{"instances":"expand"}' passes options
// --json prints the numbers, saved files and errors as one line of JSON instead.
// --final [samples] is the slow, photographic quality (real lens blur, soft lamp shadows, traced bounce light) for still,
// shots and clip. --bounce 0 leaves the bounce light out; 1.5 makes it stronger.
// Sizes:  1080p 720p 4k reel feed square scope, or WxH
// Exits 1 on a page error, and prints brightness, saturation, piece count and triangles for the opening frame.
import fs from 'node:fs';
import path from 'node:path';
import { serve } from './serve.mjs';
import { launch, ready, size, project } from './chrome.mjs';

const JOBS = ['still', 'clip', 'cuts', 'gif', 'motion', 'shots', 'moods', 'apart', 'sheet', 'storyboard', 'check', 'compare', 'glb', 'turnaround', 'review', 'direct', 'hands'];
const FLAGS = new Set(['json', 'silent']);                                                                    // flags that take no value
const args = process.argv.slice(2), opt = { size: '1080p' }, jobs = [];
{ const k = args.indexOf('--bounce'); if (k >= 0) opt.bounce = args.splice(k, 2)[1]; }
{ const k = args.indexOf('--final'); if (k >= 0) opt.final = args.splice(k, /^\d+$/.test(args[k + 1] ?? '') ? 2 : 1)[1] ?? '32'; }
for (let i = 0; i < args.length; i++) args[i].startsWith('--') ? (opt[args[i].slice(2)] = FLAGS.has(args[i].slice(2)) || args[++i]) : jobs.push(args[i]);
const dir = jobs.shift();
const fail = (msg) => { if (opt.json) console.log(JSON.stringify({ ok: false, files: [], errors: [msg] })); else console.error(msg); process.exit(2); };
if (!dir) fail('usage: node capture.mjs <project folder> [still=0,3] [clip=8] [sheet] [storyboard] [check] ... [--size reel]');
if (!jobs.length) jobs.push('still');
for (const j of jobs) if (!JOBS.includes(j.split('=')[0])) fail(`Unknown job "${j}". Jobs: ${JOBS.join(', ')}.`);
let W, H;
try { [W, H] = size(opt.size); project(dir, opt.page || 'index.html'); } catch (e) { fail(e.message); }
const outFile = /\.(mp4|gif|jpe?g)$/i.test(opt.out ?? '') ? path.resolve(opt.out) : null;                        // --out film.mp4 names the file; anything else is a folder
const out = outFile ? path.dirname(outFile) : path.resolve(opt.out ?? path.join(dir, 'frames'));
if (!jobs.every((j) => j.startsWith('check'))) fs.mkdirSync(out, { recursive: true });                      // check writes nothing

/* Notes: what a stranger would notice that the numbers miss. Set up once in the page; sheet, check and storyboard ask after every frame.
   cast: everyone with a face, by kind, so a brief's "people and their dogs" can be counted. frame(): heads cut by the frame edge, washed-out frames. */
const NOTES = `(() => {
  const T = __clay.THREE, chars = [], b = new T.Box3(), v = new T.Vector3(), cast = {}, cv = document.createElement('canvas');
  cv.width = 160; cv.height = 90; const g = cv.getContext('2d', { willReadFrequently: true });
  const find = (o) => { if (o.userData.table) return; if (o.face && o.head) chars.push(o); o.children.forEach(find); };
  __clay.scene.children.forEach(find);
  const shown = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
  const kind = (o) => o.userData.kind || (o.arms ? 'person' : 'animal');
  chars.forEach((o) => { cast[kind(o)] = (cast[kind(o)] || 0) + 1; });
  window.__notes = { frame(shot, m) {
    const out = [], cam = __clay.camera; __clay.scene.updateMatrixWorld(true); cam.updateMatrixWorld();
    for (const o of chars) {
      if (!shown(o) || o.pose === 'walk') continue;                                          // walkers enter and leave frames: that is fine
      b.setFromObject(o.head); if (b.isEmpty()) continue;
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9, behind = false;
      for (let i = 0; i < 8; i++) {
        v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(cam);
        if (v.z > 1 || v.z < -1) behind = true;
        x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
      }
      const c = b.getCenter(new T.Vector3()), hy = (b.max.y - b.min.y) / 2, ta = c.clone().setY(c.y + hy).project(cam), tb = c.clone().setY(c.y - hy).project(cam);
      const tall = Math.abs(ta.y - tb.y) / 2;                                                // the head's height on screen, as a share of the frame's (the box's corners overstate it)
      if (behind || tall < 0.06) continue;                                                   // behind the lens, or too small to matter
      if (__clay.focusAt && cam.position.distanceTo(c) < 0.7 * cam.position.distanceTo(__clay.focusAt)) continue;   // a soft shoulder well in front of the focus: an over-the-shoulder, cut on purpose
      const ix = Math.max(0, Math.min(1, x1) - Math.max(-1, x0)), iy = Math.max(0, Math.min(1, y1) - Math.max(-1, y0)), seen = ix * iy / ((x1 - x0) * (y1 - y0));
      // heads running off the bottom or the sides of a crowd are fine; a head sliced by the top, or a big face sliced at the side, is not
      if (seen > 0.04 && seen < 0.85 && (y1 > 1 || (tall > 0.2 && (x0 < -1 || x1 > 1)))) {
        const e = [y1 > 1 && 'top', y0 < -1 && 'bottom', x0 < -1 && 'left', x1 > 1 && 'right'].filter(Boolean).join(' and ');
        b.getCenter(v);
        out.push((o.name || kind(o)) + ' at ' + v.x.toFixed(1) + ', ' + v.z.toFixed(1) + ': head cut by the ' + e + ' edge, ' + Math.round(seen * 100) + '% in frame');
      }
    }
    if (!/^(bts|desk)/.test(shot)) {                                                        // the desk shots are greyer on purpose
      // how much of the SET (not the sky or the room) is near-white: render once with the backdrop hidden and a magenta clear
      const R = __clay.renderer, S = __clay.scene, hid = [], bg = S.background, cc = R.getClearColor(new T.Color()), ca = R.getClearAlpha();
      S.traverse((o) => { if ((o.userData.backdrop || o.userData.table) && o.visible) { o.visible = false; hid.push(o); } });
      S.background = null; R.setClearColor(0xff00ff, 1); R.render(S, cam);
      g.drawImage(R.domElement, 0, 0, 160, 90);
      hid.forEach((o) => { o.visible = true; }); S.background = bg; R.setClearColor(cc, ca);
      const d = g.getImageData(0, 0, 160, 90).data; let pale = 0, set = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i] > 235 && d[i + 1] < 20 && d[i + 2] > 235) continue;                        // the clear colour: sky or room
        set++; const mx = Math.max(d[i], d[i + 1], d[i + 2]) / 255, mn = Math.min(d[i], d[i + 1], d[i + 2]) / 255; if (mx > 0.72 && mx - mn < 0.2 * mx) pale++;
      }
      if (set > 2000 && pale / set > 0.4) out.push('near-white is ' + Math.round(pale / set * 100) + '% of the set in frame: fine for snow, otherwise pale walls are reading as white. Give repeated buildings real colour (law 5)');
      if (m.saturation < 0.22) out.push('washed out: saturation ' + m.saturation + ' (day scenes sit 0.25 to 0.45)');
      if (m.hueFamilies < 3) out.push('only ' + m.hueFamilies + ' hue families: the frame is nearly one colour');
      if (m.blownPct > 2) out.push(m.blownPct + '% blown to white');
    }
    return out;
  } };
  return cast;
})()`;

/* The deeper checks (audit-page.js): blocked subjects over the film, the set's build, turned-away faces, turnarounds */
const AUDIT = fs.readFileSync(new URL('./audit-page.js', import.meta.url), 'utf8');
const PALETTE = (() => { try { const m = fs.readFileSync(path.join(dir, 'scene.js'), 'utf8').match(/PALETTE[^\n]*/); return m ? [...m[0].matchAll(/#[0-9a-f]{6}\b/gi)].map((x) => x[0]) : []; } catch { return []; } })();

let bad = 0, chrome = null;
const { server, port } = await serve(dir);
const report = { files: [], errors: [] }, log = console.log;                                                 // --json: collect instead of print
if (opt.json) console.log = (...a) => { if (a[0] === 'saved') report.files.push(a[1]); };
try {
  chrome = await launch({ width: W, height: H });
  const { run, pull, errors } = chrome;
  const q = new URLSearchParams({ hold: 1, size: `${W}x${H}` });
  if (opt.mood) q.set('mood', opt.mood);
  if (opt.shot) q.set('shot', opt.shot);
  await chrome.go(`http://127.0.0.1:${port}/${opt.page ?? ''}?${q}`);
  await ready(chrome);
  for (const kv of (opt.set ?? '').split(',').filter(Boolean)) { const [k, v] = kv.split('='); await run(`__clay.set('${k}', ${v !== '0'})`); }
  if (opt.run) await run(opt.run);
  if (opt.final) await run(`import(new URL('lib/clay-final.js', location.href).href).then((m) => { return m.useFinal(__clay, { samples: ${+opt.final}${opt.bounce != null ? ', bounce: ' + (+opt.bounce) : ''} }).then(() => 1); })`);
  await run(AUDIT);
  const nums = await run('__clay.measure()'); Object.assign(report, { buildMs: await run('__clay.buildMs') }, nums);   // kept for --json
  console.log('built in', report.buildMs, 'ms', JSON.stringify(nums));
  report.edits = await run('__clay.editNotes ?? []'); for (const n of report.edits) console.log('note', 'saved edits ·', n);   // an edit (Edit mode) whose thing scene.js no longer has
  const tag = opt.name ? opt.name + '-' : opt.shot ? opt.shot + '-' : '';   // --shot hero writes hero-still-0.jpg, so stills of different shots do not overwrite each other
  let stills = 0;
  const still = async (name, t) => {
    const b = await run(`(__clay.seek(${t}), __clay.renderer.domElement.toDataURL('image/jpeg', 0.92))`), f = outFile && /\.jpe?g$/i.test(outFile) && !stills++ ? outFile : path.join(out, tag + name + '.jpg');
    fs.writeFileSync(f, Buffer.from(b.split(',')[1], 'base64')); console.log('saved', f);
  };
  const home = `__clay.use(${opt.shot ? `'${opt.shot}'` : "__clay.hasFilm ? 'film' : Object.keys(__clay.shots)[0]"})`, startMood = await run('__clay.moodName');   // each job starts from the opening camera and mood
  /* sheet and check: every named shot at 2 s, then N moments of the film, in one grid about 1600 px on the long side */
  const sheet = async (draw, moments, board, per = 1, file, plain) => {      // plain: frames labelled 1, 2, 3, so shot names do not give the subject away
    const names = await run('Object.keys(__clay.shots)'), film = await run('__clay.hasFilm'), dur = await run('__clay.duration');
    const cam = film ? 'film' : opt.shot ?? names[0], F = names.map((n) => ({ label: n, cam: n, t: 2, shot: n }));
    const cuts = board && film ? await run('__clay.cuts') : null, sec = (x) => Math.round(x * 10) / 10;
    if (cuts) {
      F.length = 0;
      cuts.forEach((c, i) => {
        const span = `${sec(c.from)}-${sec(c.from + c.seconds)}s`;
        for (let k = 0; k < per; k++) {
          const t = sec(c.from + c.seconds * (per === 1 ? 0.5 : 0.12 + 0.76 * k / (per - 1)));
          F.push({ label: k ? `${t}s` : `${i + 1}  ${c.shot}  ${span}`, cam: 'film', t, shot: c.shot });
        }
        console.log('cut', i + 1, c.shot, span);
      });
    }
    else for (let k = 0; k < moments; k++) { const t = Math.round(dur * (k + 0.5) / moments * 10) / 10; F.push({ label: `${film ? 'film' : cam} ${t}s`, cam, t }); }
    if (plain) F.forEach((f, i) => { f.label = String(i + 1); });
    let L = { cw: 0 };
    for (let cols = 1, gap = 6; cols <= F.length; cols++) {
      // the column count that gives the biggest cells, within 1600 px and 1.15 MP (what an image reader keeps anyway)
      if (cuts && per > 1 && cols % per) continue;                              // each cut keeps its frames side by side
      const rows = Math.ceil(F.length / cols), c0 = Math.min((1600 - (cols + 1) * gap) / cols, (1600 - (rows + 1) * gap) / rows * W / H);
      const cw = Math.floor(c0 * Math.min(1, Math.sqrt(1.15e6 / (cols * rows * c0 * c0 * H / W))));
      if (cw > L.cw) L = { cols, rows, gap, cw, ch: Math.round(cw * H / W) };
    }
    Object.assign(L, { w: L.cols * (L.cw + L.gap) + L.gap, h: L.rows * (L.ch + L.gap) + L.gap, draw });
    const cast = await run(NOTES);
    const plural = (k, n) => n === 1 ? k : k === 'person' ? 'people' : k + 's';
    console.log('cast', Object.entries(cast).map(([k, n]) => `${n} ${plural(k, n)}`).join(', ') || 'nobody with a face', '  (everyone with a face. Stand-in figures and your own crowds are not counted: check every noun in the brief is here, more than once)');
    report.cast = cast;
    const r = await run(`(() => {
      const F = ${JSON.stringify(F)}, L = ${JSON.stringify(L)}, cv = document.createElement('canvas'), g = cv.getContext('2d'), nums = [], notes = [];
      cv.width = L.w; cv.height = L.h; g.fillStyle = '#2a2230'; g.fillRect(0, 0, L.w, L.h); g.imageSmoothingQuality = 'high';
      const fs = Math.max(16, Math.round(L.cw / 24)); g.font = 'bold ' + fs + 'px system-ui, sans-serif'; g.textBaseline = 'middle';
      F.forEach((f, i) => {
        __clay.seek(f.t); __clay.use(f.cam); __clay.seek(f.t);
        const m = __clay.measure(), shot = f.shot || (__clay.hasFilm && __clay.cuts.find((c) => f.t >= c.from && f.t < c.from + c.seconds)?.shot) || '';
        const note = () => { const n = __notes.frame(shot, m).concat(__audit.away()); if (n.length) notes.push({ frame: f.label, notes: n }); };
        if (!L.draw) { note(); nums.push({ frame: f.label, brightness: m.brightness, saturation: m.saturation, blownPct: m.blownPct, hueFamilies: m.hueFamilies }); return; }
        const x = L.gap + (i % L.cols) * (L.cw + L.gap), y = L.gap + Math.floor(i / L.cols) * (L.ch + L.gap), tw = g.measureText(f.label).width;
        g.drawImage(__clay.renderer.domElement, x, y, L.cw, L.ch);
        g.fillStyle = 'rgba(30,20,40,.78)'; g.fillRect(x + 6, y + 6, tw + fs, fs * 1.6); g.fillStyle = '#fff0dc'; g.fillText(f.label, x + 6 + fs / 2, y + 6 + fs * 0.8);
        note();
      });
      if (!L.draw) return { nums, notes };
      let q = 0.82, d = cv.toDataURL('image/jpeg', q);
      while (d.length * 0.75 > 340000 && q > 0.45) d = cv.toDataURL('image/jpeg', q -= 0.08);   // stay under about 350 KB
      return { d, q, notes };
    })()`);
    const dur2 = await run('__clay.duration'), t0 = Date.now();
    const deep = await run(`(() => ({ blocked: __audit.blocked(${W}, ${H}), build: __audit.build(${JSON.stringify(PALETTE)}, [${[0.1, 0.5, 0.85].map((k) => Math.round(dur2 * k * 100) / 100)}]) }))()`);
    await run(home);
    if (deep.blocked.length) r.notes.push({ frame: film ? 'the film' : 'the shots', notes: deep.blocked });
    if (deep.build.length) r.notes.push({ frame: 'the set', notes: deep.build });
    const said = await run(`(() => { const L = [...__clay.lines].sort((a, b) => a.at - b.at), D = __clay.duration, who = (q) => q.who?.name || 'somebody', s = (x) => x.toFixed(1) + ' s', out = [];
      L.forEach((q, i) => { const end = q.at + q.seconds; if (end > D + 0.01) out.push(who(q) + ' is still talking when the film ends: "' + q.line + '" runs to ' + s(end) + ' of ' + s(D)); for (const p of L.slice(i + 1)) if (p.at < end - 0.15) out.push(who(q) + ' and ' + who(p) + ' talk at once from ' + s(p.at) + ' to ' + s(Math.min(end, p.at + p.seconds)) + ': fine for a joke, a muddle otherwise'); });
      return out; })()`);
    if (said.length) r.notes.push({ frame: 'the talking', notes: said });
    const held = await run('__audit.hands()'); await run(home); if (held.notes.length) r.notes.push({ frame: 'the hands', notes: held.notes });
    report.deepMs = Date.now() - t0;
    report.notes = r.notes;
    const same = new Map();                                                                  // the same note on several frames prints once, with every frame it is on
    for (const x of r.notes) for (const n of x.notes) { const k = n.replace(/\d+%/g, '').replace(/saturation [\d.]+/, 'saturation'); if (!same.has(k)) same.set(k, { n, frames: [] }); same.get(k).frames.push(x.frame.replace(/\s+/g, ' ')); }
    for (const { n, frames } of same.values()) console.log('note', frames.length > 3 ? frames.slice(0, 3).join(', ') + ` and ${frames.length - 3} more` : frames.join(', '), '·', n);
    if (!r.notes.length) console.log('note', 'nothing to flag: no heads cut or faces turned away, no washed-out frames, no subject hidden in any cut, every hand on what it holds, nothing floating, sunk, too thin or off-colour');
    if (!draw) { report.check = r.nums; r.nums.forEach((m) => console.log('check', JSON.stringify(m))); return; }
    const f = file ?? (outFile && /\.jpe?g$/i.test(outFile) ? outFile : path.join(out, `${tag}${cuts ? 'storyboard' : 'sheet'}-${opt.size}.jpg`)), b = Buffer.from(r.d.split(',')[1], 'base64');
    fs.writeFileSync(f, b); console.log('saved', f, `${L.w}x${L.h}`, Math.round(b.length / 1024) + ' KB', F.length + ' frames, quality ' + r.q.toFixed(2));
  };
  /* motion: every clay frame of a short stretch side by side, and what each moving thing did frame by frame.
     Movement is measured on the models, not the pixels, so a moving camera does not hide it. Scattered crowds (falling snow, crumbs) are left out. */
  const motion = async (sec, from) => {
    const fps = await run('__clay.options.fps'), n = Math.max(2, Math.min(36, Math.round(sec * fps))), n0 = Math.round(from * fps);
    const F = Array.from({ length: n }, (_, i) => ({ t: (n0 + i + 0.01) / fps }));   // exact clay frames, never the same one twice
    let L = { cw: 0 };
    for (let cols = 1, gap = 6; cols <= n; cols++) {
      const rows = Math.ceil(n / cols), c0 = Math.min((1600 - (cols + 1) * gap) / cols, (1600 - (rows + 1) * gap) / rows * W / H);
      const cw = Math.floor(c0 * Math.min(1, Math.sqrt(1.15e6 / (cols * rows * c0 * c0 * H / W))));
      if (cw > L.cw) L = { cols, rows, gap, cw, ch: Math.round(cw * H / W) };
    }
    Object.assign(L, { w: L.cols * (L.cw + L.gap) + L.gap, h: L.rows * (L.ch + L.gap) + L.gap });
    const r = await run(`(() => {
      const F = ${JSON.stringify(F)}, L = ${JSON.stringify(L)}, T = __clay.THREE, cv = document.createElement('canvas'), g = cv.getContext('2d');
      cv.width = L.w; cv.height = L.h; g.fillStyle = '#2a2230'; g.fillRect(0, 0, L.w, L.h); g.imageSmoothingQuality = 'high';
      const fs = Math.max(15, Math.round(L.cw / 22)); g.font = 'bold ' + fs + 'px system-ui, sans-serif'; g.textBaseline = 'middle';
      // the things that can move: the outermost object with its own tick (a person, not the face on it), else whatever was added to the set directly
      const nodes = [], actors = new Map();
      const walk = (o, actor, ticking) => {
        if (o.userData.table || o.userData.backdrop || o.isInstancedMesh || o.isLight || o.isCamera) return;
        if (!ticking && typeof o.tick === 'function') { actor = o; ticking = true; } else if (!actor) actor = o;
        if (actor) { if (!actors.has(actor)) actors.set(actor, { steps: [], seen: false, at: null }); nodes.push({ o, actor, last: null }); }
        o.children.forEach((c) => walk(c, actor, ticking));
      };
      __clay.scene.children.forEach((c) => walk(c, null, false));
      const shown = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; }, v = new T.Vector3(), cam = { last: null, steps: [] };
      F.forEach((f, i) => {
        __clay.seek(f.t); __clay.scene.updateMatrixWorld(true);
        const x = L.gap + (i % L.cols) * (L.cw + L.gap), y = L.gap + Math.floor(i / L.cols) * (L.ch + L.gap);
        g.drawImage(__clay.renderer.domElement, x, y, L.cw, L.ch);
        const label = (i + 1) + '   ' + f.t.toFixed(2) + 's', tw = g.measureText(label).width;
        g.fillStyle = 'rgba(30,20,40,.78)'; g.fillRect(x + 6, y + 6, tw + fs, fs * 1.6); g.fillStyle = '#fff0dc'; g.fillText(label, x + 6 + fs / 2, y + 6 + fs * 0.8);
        for (const a of actors.values()) a.steps.push(0);
        for (const nd of nodes) {
          const e = nd.o.matrixWorld.elements, now = shown(nd.o) ? [e[12], e[13], e[14], e[0], e[1], e[2], e[4], e[5], e[6]] : null, a = nd.actor ? actors.get(nd.actor) : null;
          if (now && nd.last) {                                     // how far it went, plus a quarter of how much it turned
            const p = nd.last, d = Math.hypot(now[0] - p[0], now[1] - p[1], now[2] - p[2])
              + 0.25 * Math.hypot(now[3] - p[3], now[4] - p[4], now[5] - p[5], now[6] - p[6], now[7] - p[7], now[8] - p[8]);
            if (d > a.steps[i]) a.steps[i] = d;
          }
          nd.last = now;
        }
        for (const [o, a] of actors) { v.setFromMatrixPosition(o.matrixWorld); if (!a.at) a.at = [v.x, v.z]; v.project(__clay.camera); if (shown(o) && Math.abs(v.x) < 1 && Math.abs(v.y) < 1.1 && v.z < 1) a.seen = true; }
        const c = __clay.camera.matrixWorld.elements, cn = [c[12], c[13], c[14], c[8], c[9], c[10]];
        cam.steps.push(cam.last ? Math.hypot(cn[0] - cam.last[0], cn[1] - cam.last[1], cn[2] - cam.last[2]) + Math.hypot(cn[3] - cam.last[3], cn[4] - cam.last[4], cn[5] - cam.last[5]) : 0); cam.last = cn;
      });
      const R = __clay.options.radius, box = new T.Box3(), size = new T.Vector3(), out = [], count = {};
      for (const [o, a] of actors) {
        box.setFromObject(o).getSize(size);
        const tall = Math.max(size.x, size.y, size.z) || 1, eps = Math.max(R * 2e-4, tall * 0.006);   // breathing and a slow look around count as a hold
        const st = a.steps.slice(1).map((d) => (d > eps ? d : 0)), moved = st.filter((d) => d > 0).length;
        if (!moved) continue;
        const what = o.name || (o.arms && o.face ? 'person' : o.face ? 'creature' : 'thing'); count[what] = (count[what] ?? 0) + 1;
        const where = a.at.map((q) => Math.round(q * 10) / 10);
        out.push({ name: o.name ? o.name + (count[what] > 1 ? ' ' + count[what] : '') : what + ' at ' + where.join(', '), at: where, seen: a.seen, steps: st, moved, tall });
      }
      let q = 0.82, d = cv.toDataURL('image/jpeg', q);
      while (d.length * 0.75 > 340000 && q > 0.45) d = cv.toDataURL('image/jpeg', q -= 0.08);
      return { d, q, out, cam: cam.steps.slice(1), eps: R * 2e-4 };
    })()`);
    await run(home);
    const f = outFile && /\.jpe?g$/i.test(outFile) ? outFile : path.join(out, `${tag}motion-${from}-${opt.size}.jpg`), b = Buffer.from(r.d.split(',')[1], 'base64');
    fs.writeFileSync(f, b); console.log('saved', f, `${L.w}x${L.h}`, Math.round(b.length / 1024) + ' KB', n + ' frames from ' + from + ' s, quality ' + r.q.toFixed(2));
    // one line each. Steps are measured against the thing's own size, so a cat and a bus read the same way.
    const mark = (d, tall) => { const k = d / tall; return k <= 0 ? '.' : k < 0.02 ? '-' : String(Math.min(9, Math.max(1, Math.round(k / 0.25 * 9)))); };
    const lines = r.out.map((a) => {
      const frames = a.steps.map((d) => mark(d, a.tall)).join(''), loud = [...frames].map((c) => c >= '1' && c <= '9'), quiet = loud.filter((x) => !x).length;
      let longest = 0, cur = 0; for (const x of loud) { cur = x ? cur + 1 : 0; if (cur > longest) longest = cur; }
      const top = Math.max(...a.steps), big = top > a.tall * 0.45 ? `, one big step at frame ${a.steps.indexOf(top) + 2}` : '';
      const reads = !loud.includes(true) ? 'only settles' : quiet === 0 ? 'never still' : longest >= 8 ? 'long glide' : 'holds and moves';
      return { name: a.name, at: a.at, inFrame: a.seen, frames, quiet, of: a.steps.length, longestMove: longest, reads: reads + big, most: top / a.tall };
    }).sort((a, b2) => b2.inFrame - a.inFrame || b2.most - a.most);
    const camMoves = r.cam.filter((d) => d > r.eps).length;
    report.motion = { from, frames: n, camera: camMoves ? 'moving' : 'still', things: lines.map(({ most, ...l }) => l) };
    console.log('motion', `frames 2 to ${n}, one mark each:  . still   - settling   1-9 how far it moved (9 = a quarter of its own size, or more). Camera ${camMoves ? 'moves' : 'is still'}.`);
    const shownLines = lines.filter((l) => l.inFrame && l.reads !== 'only settles').slice(0, 14), w = Math.max(8, ...shownLines.map((l) => l.name.length));
    for (const l of shownLines) console.log('motion', l.name.padEnd(w), l.frames, ` ${l.reads}: still or settling ${l.quiet} of ${l.of}, longest move ${l.longestMove} frames`);
    if (lines.length > shownLines.length) console.log('motion', `${lines.length - shownLines.length} more not listed: off screen, only settling, or past the first 14`);
    if (!lines.length) console.log('motion', 'nothing on the set moved in these frames');
  };
  /* compare: each reference photo beside the shot that should match it, one row each, in one JPEG. The photo is shown whole (letterboxed). */
  const compare = async (spec) => {
    if (!spec) throw new Error('compare=photo.jpg@shot[,photo2.jpg@shot2]: each reference photo, and the shot that should match it');
    const names = await run('Object.keys(__clay.shots)'), mime = { jpg: 'jpeg', jpeg: 'jpeg', png: 'png', webp: 'webp' };
    const pairs = spec.split(',').map((p) => {
      const k = p.lastIndexOf('@'), file = path.resolve(k > 0 ? p.slice(0, k) : p), shot = k > 0 ? p.slice(k + 1) : names[0], ext = path.extname(file).slice(1).toLowerCase();
      if (!fs.existsSync(file)) throw new Error(`compare: no file ${file}`);
      if (!mime[ext]) throw new Error(`compare: ${path.basename(file)} is not a JPEG, PNG or WebP`);
      if (!names.includes(shot)) throw new Error(`compare: no shot "${shot}". Shots: ${names.join(', ')}`);
      return { name: path.basename(file), shot, src: `data:image/${mime[ext]};base64,` + fs.readFileSync(file).toString('base64') };
    });
    const cw = 790, ch = Math.round(cw * H / W), gap = 6, L = { w: cw * 2 + gap * 3, h: pairs.length * (ch + gap) + gap, cw, ch, gap };
    const r = await run(`(async () => {
      const P = ${JSON.stringify(pairs)}, L = ${JSON.stringify(L)}, cv = document.createElement('canvas'), g = cv.getContext('2d'), nums = [];
      cv.width = L.w; cv.height = L.h; g.fillStyle = '#2a2230'; g.fillRect(0, 0, L.w, L.h); g.imageSmoothingQuality = 'high';
      const fs = 18; g.font = 'bold ' + fs + 'px system-ui, sans-serif'; g.textBaseline = 'middle';
      const label = (s, x, y) => { const tw = g.measureText(s).width; g.fillStyle = 'rgba(30,20,40,.78)'; g.fillRect(x + 6, y + 6, tw + fs, fs * 1.6); g.fillStyle = '#fff0dc'; g.fillText(s, x + 6 + fs / 2, y + 6 + fs * 0.8); };
      const tone = (img, w, h) => {                                          // brightness and saturation, the same way measure() counts them
        const c = document.createElement('canvas'); c.width = 160; c.height = 90; const q = c.getContext('2d'); q.drawImage(img, 0, 0, 160, 90);
        const d = q.getImageData(0, 0, 160, 90).data; let L = 0, s = 0;
        for (let i = 0; i < d.length; i += 4) { const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b); L += r * 0.299 + gg * 0.587 + b * 0.114; s += mx ? (mx - mn) / mx : 0; }
        return { brightness: Math.round(L / 144) / 100, saturation: Math.round(s / 144) / 100 };
      };
      for (let i = 0; i < P.length; i++) {
        const p = P[i], y = L.gap + i * (L.ch + L.gap), img = new Image(); img.src = p.src; await img.decode();
        const k = Math.min(L.cw / img.width, L.ch / img.height), w = img.width * k, h = img.height * k;
        g.fillStyle = '#15111a'; g.fillRect(L.gap, y, L.cw, L.ch); g.drawImage(img, L.gap + (L.cw - w) / 2, y + (L.ch - h) / 2, w, h); label('photo  ' + p.name, L.gap, y);
        __clay.seek(2); __clay.use(p.shot); __clay.seek(2);
        g.drawImage(__clay.renderer.domElement, L.gap * 2 + L.cw, y, L.cw, L.ch); label('shot  ' + p.shot, L.gap * 2 + L.cw, y);
        nums.push({ photo: p.name, shot: p.shot, photoTone: tone(img), shotTone: tone(__clay.renderer.domElement) });
      }
      let q = 0.82, d = cv.toDataURL('image/jpeg', q);
      while (d.length * 0.75 > 340000 && q > 0.45) d = cv.toDataURL('image/jpeg', q -= 0.08);
      return { d, nums };
    })()`);
    await run(home);
    const f = outFile && /\.jpe?g$/i.test(outFile) ? outFile : path.join(out, `${tag}compare-${opt.size}.jpg`);
    fs.writeFileSync(f, Buffer.from(r.d.split(',')[1], 'base64')); console.log('saved', f);
    report.compare = r.nums;
    for (const n of r.nums) console.log('compare', `${n.photo} vs ${n.shot}: brightness ${n.photoTone.brightness} vs ${n.shotTone.brightness}, saturation ${n.photoTone.saturation} vs ${n.shotTone.saturation}`);
    console.log('compare', 'now name the three biggest differences in each row (camera height and angle, what fills the frame, the colours) and fix the worst');
  };
  const glb = async (t) => {
    const n = await run(`(async () => { const { exportGLB } = await import(new URL('lib/clay-export.js', location.href).href);
      const b = await exportGLB(__clay, { t: ${t}, ...${opt.glb ?? '{}'} }); window.__glb = new Uint8Array(await b.arrayBuffer()); window.__glbStats = b.stats; return __glb.length; })()`);
    const f = path.join(out, `${tag}scene-${t}.glb`);
    fs.writeFileSync(f, await pull('__glb')); report.glb = await run('__glbStats');
    console.log('saved', f, (n / 1e6).toFixed(2) + ' MB', JSON.stringify(report.glb));
  };
  /* hands: a close-up of everything anyone holds */
  const hands = async () => {
    const r = await run('__audit.hands({ draw: true })'); await run(home); report.hands = { holds: r.rows, notes: r.notes };
    if (!r.rows.length) { console.log('hands', 'nobody holds or touches anything (person.reach on a thing, take, pass, carry, hug)'); return; }
    for (const x of r.rows) console.log('hands', x.ok ? 'on  ' : 'FIX ', `${x.who}: ${x.thing}, ${x.from} to ${x.to} s`); for (const n of r.notes) console.log('note', n);
    const f = outFile && /\.jpe?g$/i.test(outFile) ? outFile : path.join(out, `${tag}hands.jpg`); fs.writeFileSync(f, Buffer.from(r.d.split(',')[1], 'base64')); console.log('saved', f, r.more ? `(${r.more} more holds not drawn)` : '');
  };

  /* turnaround: each hand-made piece from four sides, then beside the kit's person and dog */
  const turnaround = async (names) => {
    const r = await run(`__audit.turn(${JSON.stringify(names)}, ${W}, ${H}, ${Number(opt.t ?? 2)})`);
    await run(home);
    const f = outFile && /\.jpe?g$/i.test(outFile) ? outFile : path.join(out, `${tag}turnaround-${opt.size}.jpg`);
    fs.writeFileSync(f, Buffer.from(r.d.split(',')[1], 'base64')); console.log('saved', f, `${r.w}x${r.h}`);
    report.turnaround = r.report;
    for (const x of r.report) console.log('turnaround', `${x.name} at ${x.at.join(', ')}: ${x.tall} tall, ${x.wide} wide. The kit's person is ${x.person} tall and its dog ${x.dog}`);
    console.log('turnaround', 'look for: a hollow or flat back, a face or arm on the wrong side, parts floating free of the body, and a size, eye or thumbprint style that does not match the kit beside it');
  };
  /* review: what a fresh agent needs for a second opinion, and nothing about the brief */
  const review = async () => {
    const dirR = path.join(out, 'review'); fs.mkdirSync(dirR, { recursive: true });
    const first = path.join(dirR, 'first-frame.jpg'), sh = path.join(dirR, 'sheet.jpg');
    const b = await run(`(${home}, __clay.seek(0.05), __clay.renderer.domElement.toDataURL('image/jpeg', 0.9))`);
    fs.writeFileSync(first, Buffer.from(b.split(',')[1], 'base64')); console.log('saved', first);
    await sheet(true, 4, false, 1, sh, true);
    const prompt = fs.readFileSync(new URL('../references/review-prompt.md', import.meta.url), 'utf8').replaceAll('{FIRST}', first).replaceAll('{SHEET}', sh);
    const md = path.join(dirR, 'review.md'); fs.writeFileSync(md, prompt); console.log('saved', md);
    console.log('review', 'give a fresh agent ONLY review.md (it names the two pictures). Do not tell it the subject or show it scene.js. Then compare its answer with SUBJECT, ICONS and HERO in the spec');
  };
  /* direct: hold the film to its plan */
  const direct = async () => {
    const r = await run(`__audit.direct(${W}, ${H})`); r.general.push(...(await run('__audit.hands()')).notes); await run(home);
    const f = outFile && /\.jpe?g$/i.test(outFile) ? outFile : path.join(out, `${tag}director-${opt.size}.jpg`), sec = (x) => Math.round(x * 10) / 10;
    fs.writeFileSync(f, Buffer.from(r.d.split(',')[1], 'base64')); console.log('saved', f, `${r.w}x${r.h}`);
    const wide = Math.max(...r.rows.map((x) => `cut ${x.cut} ${x.shot}`.length), 8); let left = 0;
    for (const x of r.rows) {
      const id = `cut ${x.cut} ${x.shot}`.padEnd(wide); left += x.fix.length;
      if (!x.fix.length) console.log(id, ' OK  ', `${x.does} at ${sec(x.at)} s`);
      for (const n of x.fix) console.log(id, ' FIX ', n); for (const n of x.tries) console.log(id, ' TRY ', n);
    }
    for (const n of r.general) { left++; console.log('the film'.padEnd(wide), ' FIX ', n); }
    report.direct = { cuts: r.rows, film: r.general, left };
    const md = path.join(out, 'director.md'), lines = r.rows.map((x) => `- Cut ${x.cut}, ${sec(x.from)} to ${sec(x.to)} s: ${x.does} at ${sec(x.at)} s.${x.react ? ` ${x.react} reacts.` : ''}${x.eye ? ` The eye goes to ${x.eye}.` : ''}${x.why ? ` Its job: ${x.why}.` : ''}`).join('\n');
    fs.writeFileSync(md, fs.readFileSync(new URL('../references/director-prompt.md', import.meta.url), 'utf8').replaceAll('{SHEET}', () => f).replaceAll('{PLAN}', () => lines)); console.log('saved', md);
    console.log('direct', left ? `${left} to fix. Fix them all, then run direct again: three rounds at most` : 'every cut does what the plan says. Now look at the picture: would each middle frame read with its label covered?');
  };
  for (const job of jobs) {
    const [kind, v] = job.split('=');
    if (kind === 'still') for (const t of (v ?? '0').split(',')) await still(`still-${t}`, Number(t));
    else if (kind === 'shots') for (const n of await run('Object.keys(__clay.shots)')) { await run(`(__clay.seek(2), __clay.use('${n}'))`); await still(`shot-${n}`, 2); await run(home); }
    else if (kind === 'moods') {
      for (const n of ['dawn', 'morning', 'noon', 'golden', 'dusk', 'night', 'fog']) {
        await run(`__clay.mood('${n}', true)`); await still(`mood-${n}`, 2); await run(`__clay.mood('${startMood}', true)`);
      }
    }
    else if (kind === 'apart') for (const n of await run('Object.keys(__clay.look)')) { await run(`__clay.set('${n}', false)`); await still(`without-${n}`, 2); await run(`__clay.set('${n}', true)`); }
    else if (kind === 'clip' || kind === 'cuts') for (const cut of kind === 'cuts' ? (await run('__clay.cuts')).map((c, i) => ({ ...c, file: `cut-${i + 1}-${c.shot}` })) : [null]) {
      const [sec, from = 0] = cut ? [cut.seconds, cut.from] : (v ?? '').split(',').filter(Boolean).map(Number), t0 = Date.now();
      const ask = `{ ${sec ? `seconds: ${sec}, ` : ''}from: ${from}, width: ${W}, height: ${H}${opt.silent ? ', sound: false' : ''} }`;
      const n = await run(`(async () => { const b = await __clay.record(${ask}); window.__mp4 = new Uint8Array(await b.arrayBuffer()); return __mp4.length; })()`);
      const f = cut ? path.join(out, `${tag}${cut.file}-${opt.size}.mp4`) : outFile && /\.mp4$/i.test(outFile) ? outFile : path.join(out, `${tag}clip-${opt.size}.mp4`);
      fs.writeFileSync(f, await pull('__mp4'));
      console.log('saved', f, (n / 1e6).toFixed(1) + ' MB in', Math.round((Date.now() - t0) / 1000) + ' s');
      // what they are saying, for whoever wants subtitles: *noises* in brackets
      const lines = await run(`__clay.lines.map((q) => ({ at: q.at - ${from}, to: q.at + q.seconds - ${from}, line: q.line })).filter((q) => q.to > 0 && q.at < ${sec ?? 'Math.min(1e9, __clay.duration)'})`);
      if (lines.length) {
        const c = (x) => { const m = Math.round(Math.max(0, x) * 1000), d = (v, k = 2) => String(v).padStart(k, '0'); return `${d(Math.floor(m / 3600000))}:${d(Math.floor(m / 60000) % 60)}:${d(Math.floor(m / 1000) % 60)},${d(m % 1000, 3)}`; }, g = f.replace(/\.mp4$/i, '') + '.srt';
        fs.writeFileSync(g, lines.sort((a, b) => a.at - b.at).map((q, i) => `${i + 1}\n${c(q.at)} --> ${c(q.to + 0.2)}\n${q.line.replace(/\*(\w+)\*/g, '($1)').trim()}\n`).join('\n')); console.log('saved', g);
      }
    } else if (kind === 'gif') {                                                                           // a looping GIF, for a README or a message
      const [sec, from = 0] = (v ?? '').split(',').filter(Boolean).map(Number), t0 = Date.now();
      const ask = `{ ${sec ? `seconds: ${sec}, ` : ''}from: ${from}, width: ${+(opt.width ?? 480)}, dither: ${+(opt.dither ?? 1)} }`;
      const n = await run(`(async () => { const m = await import(new URL('lib/clay-gif.js', location.href).href), b = await m.gif(__clay, ${ask});
        window.__gif = new Uint8Array(await b.arrayBuffer()); return __gif.length; })()`);
      const f = outFile && /\.gif$/i.test(outFile) ? outFile : path.join(out, `${tag}loop-${opt.size}.gif`);
      fs.writeFileSync(f, await pull('__gif'));
      console.log('saved', f, (n / 1e6).toFixed(1) + ' MB in', Math.round((Date.now() - t0) / 1000) + ' s');
    } else if (kind === 'sheet' || kind === 'check') await sheet(kind === 'sheet', Number(v ?? 4));
    else if (kind === 'storyboard') await sheet(true, 4, true, Math.max(1, Math.min(5, Number(v ?? 1) | 0)));
    else if (kind === 'motion') { const [sec = 1, from = 0] = (v ?? '').split(',').filter(Boolean).map(Number); await motion(sec, from); }
    else if (kind === 'compare') await compare(v);
    else if (kind === 'glb') await glb(Number(v ?? 0));
    else if (kind === 'hands') await hands();
    else if (kind === 'turnaround') await turnaround((v ?? '').split(',').filter(Boolean));
    else if (kind === 'review') await review();
    else if (kind === 'direct') await direct();
  }
  report.errors = [...new Set(errors)].map((e) => String(e).slice(0, 900));
  if (errors.length) { bad = 1; console.error('page errors:\n' + report.errors.slice(0, 3).join('\n')); }
} catch (e) { bad = 1; console.error(e.message); report.errors.push(e.message); }
if (opt.json) log(JSON.stringify({ ok: !bad, ...report }));
await chrome?.close(); server.close();
process.exit(bad);
