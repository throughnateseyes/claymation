// How heavy is a clay scene? Opens it in headless Chrome once per quality tier and prints one small table.
//
//   node bench.mjs <project folder> [--tiers low,medium,high,ultra] [--size 1080p] [--frames 24] [--software]
//
// --software  draw on the CPU (SwiftShader): a stand-in for a machine with a very weak GPU
//
// clay ms  one new clay frame (puppets move, shadows redrawn), CPU and GPU, waited until the GPU finished
// drag ms  one frame while someone drags the camera (puppets hold still)
// calls/tris  everything drawn for one clay frame, every pass included (shadow, AO, depth, effects)
// Read the GPU line first: on software rendering (SwiftShader, llvmpipe) the numbers say nothing about real machines.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { serve } from './serve.mjs';

const FORMATS = { '1080p': [1920, 1080], '720p': [1280, 720], '4k': [3840, 2160], reel: [1080, 1920], feed: [1080, 1350], square: [1080, 1080] };
const args = process.argv.slice(2), opt = { size: '1080p', tiers: 'low,medium,high,ultra', frames: '24' }, rest = [];
for (let i = 0; i < args.length; i++) args[i] === '--software' ? (opt.software = 1) : args[i].startsWith('--') ? (opt[args[i].slice(2)] = args[++i]) : rest.push(args[i]);
const dir = rest[0];
if (!dir) { console.error('usage: node bench.mjs <project folder> [--tiers low,high] [--size 1080p] [--frames 24]'); process.exit(2); }
const [W, H] = FORMATS[opt.size] ?? opt.size.split('x').map(Number), N = Number(opt.frames);
const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => p && fs.existsSync(p));
if (!chrome) { console.error('Chrome or Edge not found. Set the CHROME environment variable to its path.'); process.exit(2); }

const { server, port } = await serve(dir), prof = fs.mkdtempSync(path.join(os.tmpdir(), 'clay-'));
const proc = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--hide-scrollbars', '--mute-audio',
  ...('software' in opt ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--ignore-gpu-blocklist', '--enable-gpu', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])]), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
let bad = 0;
// One timed frame: run it, then read one pixel back so the clock stops only when the GPU is done.
const PROBE = `(() => {
  const s = __clay, gl = s.renderer.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const ext = gl.getExtension('WEBGL_debug_renderer_info'), gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  const med = (a) => a.sort((x, y) => x - y)[a.length >> 1], fps = s.options.fps;
  for (let i = 0; i < 4; i++) { s.seek(i / fps); sync(); }                         // warm up: shaders compile on the first frames
  const clay = [], drag = [];
  for (let i = 0; i < ${N}; i++) { const t0 = performance.now(); s.seek((i + 4) / fps); sync(); clay.push(performance.now() - t0); }
  const redraw = s.redraw ?? (() => s.seek(s.t));                                   // an engine without redraw: repeat the same clay frame
  for (let i = 0; i < ${N}; i++) { s.camera.position.x += 1e-4; const t0 = performance.now(); redraw(); sync(); drag.push(performance.now() - t0); }
  const info = s.renderer.info; info.autoReset = false; info.reset(); s.seek(1); const all = { calls: info.render.calls, tris: info.render.triangles }; info.autoReset = true;
  const m = s.measure(), c = s.renderer.domElement;
  return { gpu, tier: s.quality?.name ?? (s.low ? 'low (old)' : 'high (old)'), buf: c.width + 'x' + c.height, msaa: s.quality?.msaa ?? (s.low ? 0 : 4),
    build: s.buildMs, clay: med(clay), drag: med(drag), all, scene: { calls: m.calls, tris: m.triangles } };
})()`;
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
  const rows = []; let warm = 0;
  const tiers = opt.tiers.split(',');
  for (const tier of [tiers[0], ...tiers]) {                                          // the first visit only warms the caches, so build times compare fairly
    const q = new URLSearchParams({ hold: 1, size: `${W}x${H}`, quality: tier });
    if (tier === 'low') q.set('low', 1);                                              // older engines only know ?low
    await cdp('Page.navigate', { url: `http://127.0.0.1:${port}/?${q}` });
    await new Promise((r) => setTimeout(r, 300));
    for (let i = 0; ; i++) {
      const s = await run('window.__clay ? (__clay.error || (__clay.ready ? "ok" : "")) : ""').catch(() => '');
      if (s === 'ok') break;
      if (s) throw new Error('The scene failed to build:\n' + s);
      if (i > (opt.software ? 1440 : 360)) throw new Error('The scene was not ready in time.\n' + errors.join('\n'));
      await new Promise((r) => setTimeout(r, 250));
    }
    if (warm++) rows.push({ asked: tier, ...(await run(PROBE)) });
  }
  const gpu = rows[0].gpu, soft = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu);
  console.log(`${path.basename(path.resolve(dir))} at ${W}x${H}, ${N} frames each`);
  console.log(`GPU: ${gpu}`);
  console.log(soft ? 'SOFTWARE RENDERING: Chrome had no GPU, so these times are far slower than any real device. Compare tiers with each other only.'
    : 'Real GPU: times are for this machine. A phone or a weak laptop is several times slower; compare tiers with each other.');
  const k = (x) => x >= 1e6 ? (x / 1e6).toFixed(2) + ' M' : x >= 1e3 ? Math.round(x / 1e3) + ' k' : String(x);
  const table = [['tier', 'buffer', 'msaa', 'build ms', 'clay ms', 'drag ms', 'calls', 'tris', 'scene calls', 'scene tris'],
    ...rows.map((r) => [r.tier, r.buf, r.msaa, r.build, r.clay.toFixed(1), r.drag.toFixed(1), r.all.calls, k(r.all.tris), r.scene.calls, k(r.scene.tris)])];
  const wd = table[0].map((_, i) => Math.max(...table.map((r) => String(r[i]).length)));
  for (const r of table) console.log(r.map((c, i) => String(c).padEnd(wd[i])).join('  '));
  if (errors.length) { bad = 1; console.error('page errors:\n' + [...new Set(errors)].slice(0, 3).map((e) => String(e).slice(0, 900)).join('\n')); }
} catch (e) { bad = 1; console.error(e.message); }
proc.kill(); server.close();
await new Promise((r) => setTimeout(r, 500));
try { fs.rmSync(prof, { recursive: true, force: true }); } catch { /* Chrome may still hold a file */ }
process.exit(bad);
