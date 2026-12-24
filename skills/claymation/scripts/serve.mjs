// A tiny static server for clay projects.  node serve.mjs [folder] [port]
// If the port is taken (another clay page is open), it takes the next free one and says which.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary',
};
// The Director (lib/clay-director.js) saves its edits here: PUT /director.json, JSON only, into the project folder.
function save(root, req, res) {
  const where = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '');
  if (where !== 'director.json') { res.writeHead(405); res.end(); return; }
  let body = '', big = false;
  req.on('data', (c) => { body += c; if (body.length > 1e6) { big = true; req.destroy(); } });
  req.on('end', () => {
    if (big) return;
    try { JSON.parse(body); } catch { res.writeHead(400); res.end('not JSON'); return; }
    fs.writeFile(path.join(root, 'director.json'), body, (e) => { res.writeHead(e ? 500 : 204); res.end(); });
  });
}
// also(req, res): asked first. True when it has dealt with the request (scripts/cast.mjs saves characters this way)
export function serve(dir, port = 0, { also } = {}) {
  const root = path.resolve(dir);
  return new Promise((ok, no) => {
    const s = http.createServer((req, res) => {
      if (also?.(req, res)) return;
      if (req.method === 'PUT') { save(root, req, res); return; }
      let f;
      try { f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)); } catch { res.writeHead(400); res.end(); return; }
      if (f !== root && !f.startsWith(root.endsWith(path.sep) ? root : root + path.sep)) { res.writeHead(403); res.end(); return; }
      if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
      if (!fs.existsSync(f)) { res.writeHead(404); res.end('not found'); return; }
      const size = fs.statSync(f).size, head = { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store', 'accept-ranges': 'bytes' };
      const part = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');                    // video needs this to seek
      if (part && Number(part[1]) < size) {
        const start = Number(part[1]), end = Math.min(size - 1, part[2] ? Number(part[2]) : size - 1);
        res.writeHead(206, { ...head, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': end - start + 1 });
        fs.createReadStream(f, { start, end }).pipe(res);
      } else { res.writeHead(200, { ...head, 'content-length': size }); fs.createReadStream(f).pipe(res); }
    });
    s.on('error', no);
    s.listen(port, '127.0.0.1', () => ok({ server: s, port: s.address().port }));
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2] || '.', want = Number(process.argv[3] || process.env.PORT || 5180);
  if (!fs.existsSync(path.join(dir, 'index.html'))) { console.error(`${path.resolve(dir)} has no index.html. Is it a clay project? Start one with: node new.mjs <folder>`); process.exit(2); }
  for (let p = want; ; p++) {
    try {
      const { port } = await serve(dir, p);
      console.log(`clay scene on http://localhost:${port}` + (port !== want ? `  (${want} was taken)` : ''));
      break;
    } catch (e) {
      if (e.code !== 'EADDRINUSE' || p > want + 20) { console.error(`Could not serve on port ${p}: ${e.message}`); process.exit(1); }
    }
  }
}
