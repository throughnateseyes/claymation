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
import path from 'node:path';
import { serve } from './serve.mjs';
import { launch, ready, size, project } from './chrome.mjs';

const args = process.argv.slice(2), opt = { size: '1080p', tiers: 'low,medium,high,ultra', frames: '24' }, rest = [];
for (let i = 0; i < args.length; i++) args[i] === '--software' ? (opt.software = 1) : args[i].startsWith('--') ? (opt[args[i].slice(2)] = args[++i]) : rest.push(args[i]);
const dir = rest[0];
if (!dir) { console.error('usage: node bench.mjs <project folder> [--tiers low,high] [--size 1080p] [--frames 24]'); process.exit(2); }
let W, H;
try { [W, H] = size(opt.size); project(dir); } catch (e) { console.error(e.message); process.exit(2); }
const N = Number(opt.frames);
const { server, port } = await serve(dir);
let bad = 0, chrome = null;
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
  chrome = await launch({ software: 'software' in opt, width: W, height: H });
  const { run, errors } = chrome;
  const rows = []; let warm = 0;
  const tiers = opt.tiers.split(',');
  for (const tier of [tiers[0], ...tiers]) {                                          // the first visit only warms the caches, so build times compare fairly
    const q = new URLSearchParams({ hold: 1, size: `${W}x${H}`, quality: tier });
    if (tier === 'low') q.set('low', 1);                                              // older engines only know ?low
    await chrome.go(`http://127.0.0.1:${port}/?${q}`);
    await new Promise((r) => setTimeout(r, 300));
    await ready(chrome, { seconds: opt.software ? 360 : 90 });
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
await chrome?.close(); server.close();
process.exit(bad);
