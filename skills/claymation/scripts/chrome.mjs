// Headless Chrome for the clay scripts: find it, start it, talk to it over the DevTools protocol, and clean up after it.
//
//   const chrome = await launch({ gpu: true, width: 1920, height: 1080 });
//   await chrome.go('http://127.0.0.1:5180/');  const value = await chrome.run('1 + 1');  await chrome.close();
//
// Set CHROME to a browser's path to choose one. Chrome, Edge and Chromium all work.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PREFIX = 'claymation-chrome-';

export function findChrome() {
  if (process.env.CHROME) {
    if (fs.existsSync(process.env.CHROME)) return process.env.CHROME;
    throw new Error(`CHROME is set to ${process.env.CHROME}, but there is no file there.`);
  }
  const home = os.homedir(), places = [];
  if (process.platform === 'win32') {
    const roots = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA, 'C:/Program Files', 'C:/Program Files (x86)'];
    for (const r of roots.filter(Boolean)) {
      places.push(path.join(r, 'Google/Chrome/Application/chrome.exe'), path.join(r, 'Microsoft/Edge/Application/msedge.exe'), path.join(r, 'Chromium/Application/chrome.exe'));
    }
  } else if (process.platform === 'darwin') {
    for (const r of ['/Applications', path.join(home, 'Applications')]) {
      places.push(`${r}/Google Chrome.app/Contents/MacOS/Google Chrome`, `${r}/Chromium.app/Contents/MacOS/Chromium`,
        `${r}/Microsoft Edge.app/Contents/MacOS/Microsoft Edge`, `${r}/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary`);
    }
  } else {
    const names = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'microsoft-edge-stable'];
    for (const dir of (process.env.PATH ?? '').split(path.delimiter).filter(Boolean)) for (const n of names) places.push(path.join(dir, n));
    places.push('/snap/bin/chromium', '/opt/google/chrome/chrome', '/opt/microsoft/msedge/msedge');
  }
  const found = places.find((p) => fs.existsSync(p));
  if (found) return found;
  throw new Error('Could not find Chrome, Edge or Chromium. Install one, or set CHROME to its path, for example:\n'
    + (process.platform === 'win32' ? '  $env:CHROME = "C:\\path\\to\\chrome.exe"' : '  export CHROME=/path/to/chrome'));
}

// Profiles left behind by a crash, or by versions before 0.6, are removed once they are a day old.
function sweep() {
  const tmp = os.tmpdir(), day = Date.now() - 864e5;
  for (const n of fs.readdirSync(tmp)) {
    if (!n.startsWith(PREFIX) && !/^clay-(pal-)?[A-Za-z0-9]{6}$/.test(n)) continue;
    const f = path.join(tmp, n);
    try {
      const st = fs.statSync(f);
      const isProfile = fs.existsSync(path.join(f, 'Local State')) || fs.existsSync(path.join(f, 'Default'));
      if (st.isDirectory() && st.mtimeMs < day && (n.startsWith(PREFIX) || isProfile)) fs.rmSync(f, { recursive: true, force: true });
    } catch { /* in use, or already gone */ }
  }
}

// launch({ gpu, software, width, height }) -> { run, cdp, go, errors, close }
export async function launch({ gpu = true, software = false, width, height } = {}) {
  const exe = findChrome();
  try { sweep(); } catch { /* the temp folder could not be read */ }
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), PREFIX));
  const flags = software ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    : gpu ? ['--ignore-gpu-blocklist', '--enable-gpu', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] : [];
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check',
    '--hide-scrollbars', '--mute-audio', ...flags, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const exited = new Promise((r) => proc.once('exit', r));
  let sock = null;

  const close = async () => {
    try { if (sock?.readyState === 1) { sock.send(JSON.stringify({ id: 1e9, method: 'Browser.close' })); } } catch { /* already closing */ }
    const timer = setTimeout(() => proc.kill(), 3000);
    if (!sock) proc.kill();
    await exited; clearTimeout(timer);
    try { sock?.close(); } catch { /* closed */ }
    try { fs.rmSync(prof, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 }); } catch { /* removed by the next run once a day old */ }
  };

  try {
    const ws = await new Promise((ok, no) => {
      let b = '';
      proc.stderr.on('data', (d) => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) ok(m[0]); });
      proc.once('error', (e) => no(new Error(`Could not start ${exe}: ${e.message}`)));
      proc.once('exit', (c) => no(new Error(`The browser closed as it started (exit ${c}). ${b.trim().split('\n').slice(-2).join(' ')}`)));
      setTimeout(() => no(new Error('The browser did not start within 20 s.')), 20000).unref();
    });
    let page;
    for (let i = 0; i < 50 && !page; i++) {
      page = await fetch(`http://127.0.0.1:${new URL(ws).port}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null);
      if (!page) await new Promise((r) => setTimeout(r, 100));
    }
    if (!page) throw new Error('The browser started but opened no page to work in.');
    sock = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((ok, no) => { sock.onopen = ok; sock.onerror = () => no(new Error('Could not connect to the browser.')); });
  } catch (e) { await close(); throw e; }

  let id = 0;
  const waiting = new Map(), errors = [];
  sock.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); if (w) m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); }
    else if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails, text = d.exception?.description ?? d.text;
      const file = d.url ? new URL(d.url).pathname.replace(/^\//, '') : '';              // a syntax error has no stack: say where it is
      errors.push(file && !text.includes(d.url) ? `${text}\n    at ${file} line ${d.lineNumber + 1}, column ${d.columnNumber + 1}` : text);
    }
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
    else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && /\.m?js(\?|$)/.test(m.params.entry.url ?? '')) {
      errors.push(`${m.params.entry.text} ${m.params.entry.url}`);   // a script that failed to load: a missing scene.js or lib file
    }
  };
  const cdp = (method, params = {}) => new Promise((ok, no) => { waiting.set(++id, { ok, no }); sock.send(JSON.stringify({ id, method, params })); });
  const run = async (expression) => {
    const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  // pull(name): a Uint8Array kept on window[name] in the page, copied out in 3 MB pieces
  const pull = async (name) => {
    const n = await run(`window.${name}.length`), parts = [];
    for (let i = 0; i < n; i += 3e6) {
      parts.push(Buffer.from(await run(`(() => { const a = window.${name}.subarray(${i}, ${i + 3e6}); let s = '';
        for (let j = 0; j < a.length; j += 8192) s += String.fromCharCode(...a.subarray(j, j + 8192)); return btoa(s); })()`), 'base64'));
    }
    await run(`delete window.${name}`);
    return Buffer.concat(parts);
  };
  await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Log.enable');
  if (width && height) await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const go = (url) => cdp('Page.navigate', { url });
  return { exe, run, cdp, go, pull, errors, close };
}

// ready(chrome, { seconds }): wait until the clay page has built its scene. Throws the page's own error as soon as there is one.
export async function ready(chrome, { seconds = 90 } = {}) {
  const t0 = Date.now();
  for (;;) {
    const s = await chrome.run('window.__clay ? (__clay.error || (__clay.ready ? "ok" : "wait")) : ""').catch(() => '');
    if (s === 'ok') return;
    if (s && s !== 'wait') throw new Error('The scene failed to build:\n' + s);
    // no stage at all and an error already: scene.js did not load (a typo, a missing export, a missing file)
    if (!s && chrome.errors.length && Date.now() - t0 > 1500) throw new Error('The page did not load:\n' + [...new Set(chrome.errors)].slice(0, 3).join('\n'));
    if (Date.now() - t0 > seconds * 1000) {
      throw new Error(`The scene was not ready after ${seconds} s.` + (chrome.errors.length ? '\n' + chrome.errors.join('\n') : ' No page errors: is the scene very heavy, or waiting on the network?'));
    }
    await new Promise((r) => setTimeout(r, 250));
  }
}

export const FORMATS = { '1080p': [1920, 1080], '720p': [1280, 720], '4k': [3840, 2160], reel: [1080, 1920], feed: [1080, 1350], square: [1080, 1080], scope: [2048, 858] };

// size('reel') -> [1080, 1920]; also '1200x800'. Throws a readable error for anything else.
export function size(s) {
  const wh = FORMATS[s] ?? (/^\d{2,5}x\d{2,5}$/.test(s ?? '') ? s.split('x').map(Number) : null);
  if (!wh || wh.some((v) => v < 16 || v > 8192)) {
    throw new Error(`Unknown size "${s}". Use ${Object.keys(FORMATS).join(', ')}, or WIDTHxHEIGHT such as 1200x800 (16 to 8192 each).`);
  }
  return wh;
}

// project(dir, page): the folder must exist and hold the page
export function project(dir, page = 'index.html') {
  if (!fs.existsSync(dir)) throw new Error(`No folder called ${dir}. Start one with: node new.mjs ${dir}`);
  if (!fs.existsSync(path.join(dir, page))) throw new Error(`${dir} has no ${page}. Is it a clay project? Start one with: node new.mjs <folder>`);
}
