// Start a clay project.  node new.mjs <folder> [--from city-block | room | market-street | landscape]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dest = process.argv[2], fromAt = process.argv.indexOf('--from'), from = fromAt > 0 ? process.argv[fromAt + 1] : null;
if (!dest) { console.error('usage: node new.mjs <folder>'); process.exit(2); }
if (fs.existsSync(path.join(dest, 'scene.js'))) { console.error('There is already a scene.js in ' + dest); process.exit(1); }
const assets = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets');
fs.cpSync(path.join(assets, 'template'), dest, { recursive: true });
fs.cpSync(path.join(assets, 'lib'), path.join(dest, 'lib'), { recursive: true });
if (from) {
  const f = path.join(assets, 'starters', from + '.js');
  if (!fs.existsSync(f)) { console.error('No starter called ' + from + '. Starters: ' + fs.readdirSync(path.join(assets, 'starters')).map((n) => n.replace('.js', '')).join(', ')); process.exit(1); }
  fs.copyFileSync(f, path.join(dest, 'scene.js'));
}
console.log('Clay project ready in ' + dest + '. Write scene.js; leave lib/ and index.html alone.');
