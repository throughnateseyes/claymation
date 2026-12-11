// Photograph or film a clay scene in headless Chrome. Needs only Node 22+ and Chrome or Edge: no packages, no ffmpeg.
//
//   node capture.mjs <project folder> [shots ...] [--size 1080p] [--out <folder or file.mp4/.jpg>] [--mood golden] [--shot name] [--silent] [--set twos=0] [--name prefix]
//
// Shots:  still[=SEC[,SEC...]]   JPEG stills at these seconds (default 0)
//         clip[=SEC[,FROM]]      an MP4 (default: the whole film)
//         cuts                   one MP4 per cut of the film: cut-1-<shot>-<size>.mp4, cut-2-...
//         gif[=SEC[,FROM]]       a looping GIF, --width pixels wide (480), for a README or a message
//         shots                  one still of every camera the scene names
//         moods                  one still in every mood
//         apart                  the same frame with each ingredient of the look switched off in turn
//         sheet[=N]              ONE labelled JPEG: every shot plus N moments of the film (default 4), ~1600 px, cheap to look at   // [tools]
//         storyboard[=N]         ONE labelled JPEG: the film cut by cut, in order, and the cut list as text. N frames per cut (default 1, the middle;
//                                3 shows the start, middle and end, so the action reads)
//         check[=N]              the same frames, numbers and page errors only, no pictures                                         // [tools]
//         glb[=SEC]              the set as a 3D model (.glb) at that second; --glb '{"instances":"expand"}' passes options       // [tools]
// --json prints the numbers, saved files and errors as one line of JSON instead.                                                // [tools]
// Sizes:  1080p 720p 4k reel feed square scope, or WxH
// Exits 1 on a page error, and prints brightness, saturation, piece count and triangles for the opening frame.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { serve } from './serve.mjs';

const FORMATS = { '1080p': [1920, 1080], '720p': [1280, 720], '4k': [3840, 2160], reel: [1080, 1920], feed: [1080, 1350], square: [1080, 1080], scope: [2048, 858] };
const args = process.argv.slice(2), opt = { size: '1080p' }, jobs = [];
{ const k = args.indexOf('--final'); if (k >= 0) opt.final = args.splice(k, /^\d+$/.test(args[k + 1] ?? '') ? 2 : 1)[1] ?? '32'; }   // [final] --final [samples]: slow optical quality for still, shots and clip
const FLAGS = new Set(['json', 'silent']);                                                                    // [tools] flags that take no value
for (let i = 0; i < args.length; i++) args[i].startsWith('--') ? (opt[args[i].slice(2)] = FLAGS.has(args[i].slice(2)) || args[++i]) : jobs.push(args[i]);   // [tools]
const dir = jobs.shift();
if (!dir) { console.error('usage: node capture.mjs <project folder> [still=0,3] [clip=8] [shots] [moods] [apart] [--size reel]'); process.exit(2); }
if (!jobs.length) jobs.push('still');
const [W, H] = FORMATS[opt.size] ?? opt.size.split('x').map(Number);
const outFile = /\.(mp4|gif|jpe?g)$/i.test(opt.out ?? '') ? path.resolve(opt.out) : null;                        // --out film.mp4 names the file; anything else is a folder
const out = outFile ? path.dirname(outFile) : path.resolve(opt.out ?? path.join(dir, 'frames'));
if (!jobs.every((j) => j.startsWith('check'))) fs.mkdirSync(out, { recursive: true });                      // [tools] check writes nothing
const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => p && fs.existsSync(p));
if (!chrome) { console.error('Chrome or Edge not found. Set the CHROME environment variable to its path.'); process.exit(2); }

const { server, port } = await serve(dir), prof = fs.mkdtempSync(path.join(os.tmpdir(), 'clay-'));
const proc = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--hide-scrollbars', '--mute-audio',
  '--ignore-gpu-blocklist', '--enable-gpu', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
let bad = 0;
const report = { files: [], errors: [] }, log = console.log;                                                 // [tools] --json: collect instead of print
if (opt.json) console.log = (...a) => { if (a[0] === 'saved') report.files.push(a[1]); };
try {
  const ws = await new Promise((ok, no) => {
    let b = '';
    proc.stderr.on('data', (d) => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) ok(m[0]); });
    setTimeout(() => no(new Error('Chrome did not start')), 20000).unref();
  });
  let page;
  for (let i = 0; i < 40 && !page; i++) {
    page = (await (await fetch(`http://127.0.0.1:${new URL(ws).port}/json`)).json()).find((t) => t.type === 'page');
    if (!page) await new Promise((r) => setTimeout(r, 100));
  }
  const sock = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok) => { sock.onopen = ok; });
  let id = 0;
  const waiting = new Map(), errors = [];
  sock.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); }
    else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
  };
  const cdp = (method, params = {}) => new Promise((ok, no) => { waiting.set(++id, { ok, no }); sock.send(JSON.stringify({ id, method, params })); });
  const run = async (expression) => {
    const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  await cdp('Page.enable'); await cdp('Runtime.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  const q = new URLSearchParams({ hold: 1, size: `${W}x${H}` });
  if (opt.mood) q.set('mood', opt.mood);
  if (opt.shot) q.set('shot', opt.shot);
  await cdp('Page.navigate', { url: `http://127.0.0.1:${port}/${opt.page ?? ''}?${q}` });
  for (let i = 0; ; i++) {
    const s = await run('window.__clay ? (__clay.error || (__clay.ready ? "ok" : "")) : ""').catch(() => '');
    if (s === 'ok') break;
    if (s) throw new Error('The scene failed to build:\n' + s);
    if (i > 360) throw new Error('The scene was not ready after 90 s.\n' + errors.join('\n'));
    await new Promise((r) => setTimeout(r, 250));
  }
  for (const kv of (opt.set ?? '').split(',').filter(Boolean)) { const [k, v] = kv.split('='); await run(`__clay.set('${k}', ${v !== '0'})`); }
  if (opt.run) await run(opt.run);
  if (opt.final) await run(`import(new URL('lib/clay-final.js', location.href).href).then((m) => { m.useFinal(__clay, { samples: ${+opt.final} }); })`);   // [final]
  const nums = await run('__clay.measure()'); Object.assign(report, { buildMs: await run('__clay.buildMs') }, nums);   // [tools] kept for --json
  console.log('built in', report.buildMs, 'ms', JSON.stringify(nums));
  const tag = opt.name ? opt.name + '-' : opt.shot ? opt.shot + '-' : '';   // --shot hero writes hero-still-0.jpg, so stills of different shots do not overwrite each other
  let stills = 0;
  const still = async (name, t) => {
    const b = await run(`(__clay.seek(${t}), __clay.renderer.domElement.toDataURL('image/jpeg', 0.92))`), f = outFile && /\.jpe?g$/i.test(outFile) && !stills++ ? outFile : path.join(out, tag + name + '.jpg');
    fs.writeFileSync(f, Buffer.from(b.split(',')[1], 'base64')); console.log('saved', f);
  };
  const home = `__clay.use(${opt.shot ? `'${opt.shot}'` : "__clay.hasFilm ? 'film' : Object.keys(__clay.shots)[0]"})`, startMood = await run('__clay.moodName');   // each job starts from the opening camera and mood
  /* [tools] sheet and check: every named shot at 2 s, then N moments of the film, in one grid about 1600 px on the long side */
  const sheet = async (draw, moments, board, per = 1) => {
    const names = await run('Object.keys(__clay.shots)'), film = await run('__clay.hasFilm'), dur = await run('__clay.duration');
    const cam = film ? 'film' : opt.shot ?? names[0], F = names.map((n) => ({ label: n, cam: n, t: 2 }));
    const cuts = board && film ? await run('__clay.cuts') : null, sec = (x) => Math.round(x * 10) / 10;
    if (cuts) { F.length = 0; cuts.forEach((c, i) => { for (let k = 0; k < per; k++) { const t = sec(c.from + c.seconds * (per === 1 ? 0.5 : 0.12 + 0.76 * k / (per - 1))); F.push({ label: k ? `${t}s` : `${i + 1}  ${c.shot}  ${sec(c.from)}-${sec(c.from + c.seconds)}s`, cam: 'film', t }); } console.log('cut', i + 1, c.shot, `${sec(c.from)}-${sec(c.from + c.seconds)}s`); }); }
    else for (let k = 0; k < moments; k++) { const t = Math.round(dur * (k + 0.5) / moments * 10) / 10; F.push({ label: `${film ? 'film' : cam} ${t}s`, cam, t }); }
    let L = { cw: 0 };
    for (let cols = 1, gap = 6; cols <= F.length; cols++) {
      if (cuts && per > 1 && cols % per) continue;                              // each cut keeps its frames side by side                       // the column count that gives the biggest cells, within 1600 px and 1.15 MP (what an image reader keeps anyway)
      const rows = Math.ceil(F.length / cols), c0 = Math.min((1600 - (cols + 1) * gap) / cols, (1600 - (rows + 1) * gap) / rows * W / H);
      const cw = Math.floor(c0 * Math.min(1, Math.sqrt(1.15e6 / (cols * rows * c0 * c0 * H / W))));
      if (cw > L.cw) L = { cols, rows, gap, cw, ch: Math.round(cw * H / W) };
    }
    Object.assign(L, { w: L.cols * (L.cw + L.gap) + L.gap, h: L.rows * (L.ch + L.gap) + L.gap, draw });
    const r = await run(`(() => {
      const F = ${JSON.stringify(F)}, L = ${JSON.stringify(L)}, cv = document.createElement('canvas'), g = cv.getContext('2d'), nums = [];
      cv.width = L.w; cv.height = L.h; g.fillStyle = '#2a2230'; g.fillRect(0, 0, L.w, L.h); g.imageSmoothingQuality = 'high';
      const fs = Math.max(16, Math.round(L.cw / 24)); g.font = 'bold ' + fs + 'px system-ui, sans-serif'; g.textBaseline = 'middle';
      F.forEach((f, i) => {
        __clay.seek(f.t); __clay.use(f.cam); __clay.seek(f.t);
        if (!L.draw) { const m = __clay.measure(); nums.push({ frame: f.label, brightness: m.brightness, saturation: m.saturation, blownPct: m.blownPct, hueFamilies: m.hueFamilies }); return; }
        const x = L.gap + (i % L.cols) * (L.cw + L.gap), y = L.gap + Math.floor(i / L.cols) * (L.ch + L.gap), tw = g.measureText(f.label).width;
        g.drawImage(__clay.renderer.domElement, x, y, L.cw, L.ch);
        g.fillStyle = 'rgba(30,20,40,.78)'; g.fillRect(x + 6, y + 6, tw + fs, fs * 1.6); g.fillStyle = '#fff0dc'; g.fillText(f.label, x + 6 + fs / 2, y + 6 + fs * 0.8);
      });
      if (!L.draw) return { nums };
      let q = 0.82, d = cv.toDataURL('image/jpeg', q);
      while (d.length * 0.75 > 340000 && q > 0.45) d = cv.toDataURL('image/jpeg', q -= 0.08);   // stay under about 350 KB
      return { d, q };
    })()`);
    await run(home);
    if (!draw) { report.check = r.nums; r.nums.forEach((m) => console.log('check', JSON.stringify(m))); return; }
    const f = outFile && /\.jpe?g$/i.test(outFile) ? outFile : path.join(out, `${tag}${cuts ? 'storyboard' : 'sheet'}-${opt.size}.jpg`), b = Buffer.from(r.d.split(',')[1], 'base64');
    fs.writeFileSync(f, b); console.log('saved', f, `${L.w}x${L.h}`, Math.round(b.length / 1024) + ' KB', F.length + ' frames, quality ' + r.q.toFixed(2));
  };
  const glb = async (t) => {                                                     // [tools] the set as a 3D model, through lib/clay-export.js
    const n = await run(`(async () => { const { exportGLB } = await import(new URL('lib/clay-export.js', location.href).href);
      const b = await exportGLB(__clay, { t: ${t}, ...${opt.glb ?? '{}'} }); window.__glb = new Uint8Array(await b.arrayBuffer()); window.__glbStats = b.stats; return __glb.length; })()`);
    const f = path.join(out, `${tag}scene-${t}.glb`), fd = fs.openSync(f, 'w');
    for (let i = 0; i < n; i += 3e6) fs.writeSync(fd, Buffer.from(await run(`(() => { const a = __glb.subarray(${i}, ${i + 3e6}); let s = ''; for (let j = 0; j < a.length; j += 8192) s += String.fromCharCode(...a.subarray(j, j + 8192)); return btoa(s); })()`), 'base64'));
    fs.closeSync(fd); report.glb = await run('__glbStats');
    console.log('saved', f, (n / 1e6).toFixed(2) + ' MB', JSON.stringify(report.glb));
  };
  for (const job of jobs) {
    const [kind, v] = job.split('=');
    if (kind === 'still') for (const t of (v ?? '0').split(',')) await still(`still-${t}`, Number(t));
    else if (kind === 'shots') for (const n of await run('Object.keys(__clay.shots)')) { await run(`(__clay.seek(2), __clay.use('${n}'))`); await still(`shot-${n}`, 2); await run(home); }
    else if (kind === 'moods') for (const n of ['dawn', 'morning', 'noon', 'golden', 'dusk', 'night', 'fog']) { await run(`__clay.mood('${n}', true)`); await still(`mood-${n}`, 2); await run(`__clay.mood('${startMood}', true)`); }
    else if (kind === 'apart') for (const n of await run('Object.keys(__clay.look)')) { await run(`__clay.set('${n}', false)`); await still(`without-${n}`, 2); await run(`__clay.set('${n}', true)`); }
    else if (kind === 'clip' || kind === 'cuts') for (const cut of kind === 'cuts' ? (await run('__clay.cuts')).map((c, i) => ({ ...c, file: `cut-${i + 1}-${c.shot}` })) : [null]) {
      const [sec, from = 0] = cut ? [cut.seconds, cut.from] : (v ?? '').split(',').filter(Boolean).map(Number), t0 = Date.now();
      const n = await run(`(async () => { const b = await __clay.record({ ${sec ? `seconds: ${sec},` : ''} from: ${from}, width: ${W}, height: ${H}${opt.silent ? ', sound: false' : ''} }); window.__mp4 = new Uint8Array(await b.arrayBuffer()); return __mp4.length; })()`);
      const f = cut ? path.join(out, `${tag}${cut.file}-${opt.size}.mp4`) : outFile && /\.mp4$/i.test(outFile) ? outFile : path.join(out, `${tag}clip-${opt.size}.mp4`), fd = fs.openSync(f, 'w');
      for (let i = 0; i < n; i += 3e6) fs.writeSync(fd, Buffer.from(await run(`(() => { const a = __mp4.subarray(${i}, ${i + 3e6}); let s = ''; for (let j = 0; j < a.length; j += 8192) s += String.fromCharCode(...a.subarray(j, j + 8192)); return btoa(s); })()`), 'base64'));
      fs.closeSync(fd);
      console.log('saved', f, (n / 1e6).toFixed(1) + ' MB in', Math.round((Date.now() - t0) / 1000) + ' s');
    } else if (kind === 'gif') {                                                                           // a looping GIF, for a README or a message
      const [sec, from = 0] = (v ?? '').split(',').filter(Boolean).map(Number), t0 = Date.now();
      const n = await run(`(async () => { const m = await import(new URL('lib/clay-gif.js', location.href).href), b = await m.gif(__clay, { ${sec ? `seconds: ${sec},` : ''} from: ${from}, width: ${+(opt.width ?? 480)}, dither: ${+(opt.dither ?? 1)} }); window.__mp4 = new Uint8Array(await b.arrayBuffer()); return __mp4.length; })()`);
      const f = outFile && /\.gif$/i.test(outFile) ? outFile : path.join(out, `${tag}loop-${opt.size}.gif`), fd = fs.openSync(f, 'w');
      for (let i = 0; i < n; i += 3e6) fs.writeSync(fd, Buffer.from(await run(`(() => { const a = __mp4.subarray(${i}, ${i + 3e6}); let s = ''; for (let j = 0; j < a.length; j += 8192) s += String.fromCharCode(...a.subarray(j, j + 8192)); return btoa(s); })()`), 'base64'));
      fs.closeSync(fd);
      console.log('saved', f, (n / 1e6).toFixed(1) + ' MB in', Math.round((Date.now() - t0) / 1000) + ' s');
    } else if (kind === 'sheet' || kind === 'check') await sheet(kind === 'sheet', Number(v ?? 4));
    else if (kind === 'storyboard') await sheet(true, 4, true, Math.max(1, Math.min(5, Number(v ?? 1) | 0)));   // [tools]
    else if (kind === 'glb') await glb(Number(v ?? 0));                                                    // [tools]
    else throw new Error('unknown shot ' + job);
  }
  report.errors = [...new Set(errors)].map((e) => String(e).slice(0, 900));                                // [tools]
  if (errors.length) { bad = 1; console.error('page errors:\n' + [...new Set(errors)].slice(0, 3).map((e) => String(e).slice(0, 900)).join('\n')); }
} catch (e) { bad = 1; console.error(e.message); report.errors.push(e.message); }                          // [tools] report
if (opt.json) log(JSON.stringify({ ok: !bad, ...report }));                                                  // [tools]
proc.kill(); server.close();
await new Promise((r) => setTimeout(r, 500));
try { fs.rmSync(prof, { recursive: true, force: true }); } catch { /* Chrome may still hold a file */ }
process.exit(bad);
