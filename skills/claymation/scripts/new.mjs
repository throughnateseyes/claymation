// Start a clay project.  node new.mjs <folder> [--from city-block | room | market-street | landscape] [--story birthday | new-pet | cheer-up]
//   --from: a set to build on.  --story: a whole planned film, 17 to 18 s, with the people, the lines and the colours at the top to change
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dest = process.argv[2], opt = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] ?? '' : null; }, story = opt('--story'), from = story ?? opt('--from');
if (!dest) { console.error('usage: node new.mjs <folder>'); process.exit(2); }
if (fs.existsSync(path.join(dest, 'scene.js'))) { console.error('There is already a scene.js in ' + dest); process.exit(1); }
const assets = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets'), shelf = path.join(assets, story != null ? 'stories' : 'starters');
if (from != null && !fs.existsSync(path.join(shelf, from + '.js'))) { console.error(`No ${story != null ? 'story' : 'starter'} called "${from}". There are: ${fs.readdirSync(shelf).map((n) => n.replace('.js', '')).join(', ')}`); process.exit(1); }
fs.cpSync(path.join(assets, 'template'), dest, { recursive: true });
fs.cpSync(path.join(assets, 'lib'), path.join(dest, 'lib'), { recursive: true });
if (from != null) {
  const f = path.join(shelf, from + '.js');
  fs.copyFileSync(f, path.join(dest, 'scene.js'));
}
console.log('Clay project ready in ' + dest + (story != null ? '. It is a finished film already: change the block at the top of scene.js, then make it your own.' : '. Write scene.js; leave lib/ and index.html alone.'));
