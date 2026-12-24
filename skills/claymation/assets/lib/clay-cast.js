// clay-cast.js: a character you can use again. Its look, clothes, walk and habits live in one small file, cast/<name>.js, with its own colours,
// so it is the same in a bakery at dusk as it was in the snow. scripts/cast.mjs keeps those files on a shelf that outlives the project.
//
//   // cast/mumu.js
//   import { character } from '../lib/clay-cast.js';
//   export default character('Mumu', { style: 'bun', hair: '#5a3a2c', top: '#e0522b', glasses: true, size: 0.9, gait: 'bouncy', habits: ['glasses', 'rub'] });
//
//   // scene.js
//   import mumu from './cast/mumu.js';
//   const m = stage.add(mumu({ pose: 'stand' }));                 // m.name is 'Mumu'. Only the scene's business goes here: pose, path, umbrella, a coat for the weather
import { person, withPalette, PALETTE } from './clay-props.js';

const LOOK = ['skin', 'hair', 'style', 'size', 'glasses', 'brows', 'gait', 'habits', 'voice', 'seed'];   // what makes them who they are: a scene that changes one gets a warning
// character(name, look, extra): look is person()'s options. extra(p, given): add what is sculpted by hand, or make the whole body yourself: character(name, (given) => group).
export function character(name, look = {}, extra) {
  const own = typeof look === 'function', colours = own ? {} : look.palette ?? {}, { palette, ...base } = own ? {} : look;
  const make = (given = {}) => withPalette({ ...PALETTE, ...colours }, () => {
    const odd = own ? [] : LOOK.filter((k) => k in given && JSON.stringify(given[k]) !== JSON.stringify(base[k])); if (odd.length) console.warn(`clay-cast: ${name} normally has another ${odd.join(' and ')}. Change cast/, or it will not look like them`);
    const p = own ? look(given) : person({ seed: hash(name) % 97 + 1, ...base, ...given }); if (!own) extra?.(p, given);
    if (!p?.isObject3D) throw new Error(`clay-cast: ${name} has to return a model`);
    p.name = name; p.userData.cast = name; p.userData.kind ??= 'person'; return p;
  });
  return Object.assign(make, { character: name, look: own ? null : base });
}
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 7);
