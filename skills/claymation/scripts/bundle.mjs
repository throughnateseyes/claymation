// Pack a clay project into one HTML file that opens anywhere (three.js still loads from its CDN).
//   node bundle.mjs <project folder> [out.html] [--page index.html]
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2), pages = args.indexOf('--page'), page = pages >= 0 ? args.splice(pages, 2)[1] : 'index.html';
const [dir, out = 'scene.html'] = args;
if (!dir) { console.error('usage: node bundle.mjs <project folder> [out.html]'); process.exit(2); }

// Each local module becomes a function that returns its exports; imports from packages are lifted to the top once.
const modules = [], seen = new Map(), outside = new Map(), deep = [], wanted = new Map();
function load(file) {
  if (seen.has(file)) return seen.get(file);
  const id = 'm' + seen.size; seen.set(file, id);
  modules.push({ id, code: convert(fs.readFileSync(file, 'utf8'), path.dirname(file)) });
  return id;
}
function convert(src, from) {
  const names = [];
  let code = src.replace(/^import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"];?/gm, (_, what, spec) => {
    if (!spec.startsWith('.')) { const k = 'x' + (outside.get(spec) ?? (outside.set(spec, outside.size), outside.get(spec))); return bind(what, k); }
    return bind(what, load(path.resolve(from, spec)));
  });
  code = code.replace(/import\(\s*['"](\.[^'"]+)['"]\s*\)/g, (_, spec) => `Promise.resolve(${load(path.resolve(from, spec))})`);   // modules loaded on demand
  code = code.replace(/^export\s+default\s+(async\s+)?function\s*(\w*)/gm, (_, a = '', n) => { const id = n || '_default'; names.push(`default: ${id}`); return `${a}function ${id}`; });
  code = code.replace(/^export\s+((?:async\s+)?function\*?|const|let|class)\s+(\w+)/gm, (_, k, n) => { names.push(n); return `${k} ${n}`; });
  code = code.replace(/^export\s*\{([^}]*)\};?/gm, (_, list) => { list.split(',').map((s) => s.trim()).filter(Boolean).forEach((s) => { const [a, b] = s.split(/\s+as\s+/); names.push(b ? `${b}: ${a}` : a); }); return ''; });
  return { code, names };
}
function bind(what, id) {
  const ns = what.match(/^\*\s+as\s+(\w+)$/);
  if (ns) return `const ${ns[1]} = ${id};`;
  const [, def, named] = what.match(/^(?:(\w+)\s*,?\s*)?(?:(\{[\s\S]*\}))?$/) ?? [];
  if (named) for (const n of named.slice(1, -1).split(',').map((s) => s.trim().split(/\s+as\s+/)[0]).filter(Boolean)) wanted.set(`${id} ${n}`, [id, n]);
  return `${def ? `const ${def} = ${id}.default;` : ''}${named ? `const ${named.replace(/\s+as\s+/g, ': ')} = ${id};` : ''}`;
}
let html = fs.readFileSync(path.join(dir, page), 'utf8');
html = html.replace(/<script type="module">([\s\S]*?)<\/script>/, (_, src) => {
  const main = convert(src, dir);
  for (const [id, n] of wanted.values()) {                                             // the second name of `export const A = 1, B = 2`: found by who asks for it
    const m = modules.find((q) => q.id === id); if (!m || m.code.names.some((x) => x.split(':')[0] === n)) continue;
    if (new RegExp(`(?:^|[\\s,])${n}\\s*=[^=>]`, 'm').test(m.code.code)) m.code.names.push(n);
    else { console.error(`${[...seen].find(([, i]) => i === id)[0]} has no export called ${n}`); process.exit(1); }
  }
  const head = [...outside].map(([spec, i]) => `import * as x${i} from '${spec}';`).join('\n');
  const body = modules.slice().reverse().sort((a, b) => depth(b.id) - depth(a.id)).map((m) => `const ${m.id} = (() => {\n${m.code.code}\nreturn { ${m.code.names.join(', ')} };\n})();`).join('\n');
  return `<script type="module">\n${head}\n${body}\n${main.code}\n</script>`;
});
// A module that others use must come first: order by how deep its users are.
function depth(id) { if (deep.includes(id)) { console.error('These modules import each other in a circle, so they cannot be packed into one file: ' + [...seen].filter(([, m]) => deep.slice(deep.indexOf(id)).includes(m)).map(([f]) => path.basename(f)).join(', ')); process.exit(1); } deep.push(id); try { const users = modules.filter((m) => m.id !== id && new RegExp(`= ${id}[.;]`).test(m.code.code)); return users.length ? 1 + Math.max(...users.map((u) => depth(u.id))) : 0; } finally { deep.pop(); } }
const edits = path.join(dir, 'director.json');                                        // the Director's and Edit mode's changes travel inside the file
if (fs.existsSync(edits)) {
  let saved = null; try { saved = JSON.stringify(JSON.parse(fs.readFileSync(edits, 'utf8'))).replace(/</g, '\\u003c'); } catch (e) { console.warn('director.json is not valid JSON, so it was left out: ' + e.message); }
  if (saved) html = html.replace('</body>', () => `<script type="application/json" id="clay-direction">${saved}</script>\n</body>`);   // a function, so a $ in a name stays a $
}
fs.writeFileSync(out, html);
console.log(`saved ${out} (${Math.round(html.length / 1024)} KB)`);
