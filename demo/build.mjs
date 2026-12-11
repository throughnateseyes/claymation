// Rebuild the San Francisco demo page from the skill's own files:  node build.mjs
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), skill = path.join(here, '../skills/claymation');
fs.cpSync(path.join(skill, 'assets/lib'), path.join(here, 'lib'), { recursive: true });
fs.copyFileSync(path.join(skill, 'assets/examples/san-francisco.js'), path.join(here, 'scene.js'));
console.log(execFileSync(process.execPath, [path.join(skill, 'scripts/bundle.mjs'), here, path.join(here, 'san-francisco.html')], { encoding: 'utf8' }));
