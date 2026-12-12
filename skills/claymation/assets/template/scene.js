// A small worked scene that shows every part of the kit once. Replace all of it with your own subject.
import { model, scatter, buddy, rng, wave } from './lib/claykit.js';
import { coverage } from './lib/clay-cameras.js';
import { tabletop } from './lib/clay-table.js';

export const settings = { radius: 6, thumb: 0.5, lens: 26, mood: 'morning' };   // the film below sets the length

export default function scene(stage) {
  const r = rng(7);
  // the tabletop, then the island. Sets do not boil (boil: 0); only what an animator would touch does.
  stage.add(model([{ drum: [60, 60, 0.4], at: [0, -0.4, 0], color: '#45aed2', sides: 90 }], { wobble: 0.08, grain: 0.5, boil: 0 }));
  stage.add(model([
    { drum: [3.3, 3.0, 0.5], at: [0, -0.1, 0], color: '#82c455', sides: 60 },
    { drum: [3.6, 3.4, 0.28], at: [0, -0.12, 0], color: '#f0c98a', sides: 60 },
  ], { wobble: 0.08, grain: 0.8, boil: 0 }));

  // one hand-made object
  const hut = model([
    { box: [1.4, 1.1, 1.2], color: '#ff9a7a' },
    { roof: [1.8, 0.8, 1.5], at: [0, 1.05, 0], color: '#d8483c' },
    { box: [0.4, 0.65, 0.08], at: [-0.25, 0, 0.6], color: '#8a64b8' },
    { ball: 0.035, at: [-0.13, 0.32, 0.66], color: '#ffd36b' },
    { box: [0.34, 0.34, 0.08], at: [0.35, 0.45, 0.59], color: '#ffe3a3', glow: true },
  ], { wobble: 0.03, seed: 3 });
  hut.position.set(-0.9, 0.36, -0.7); hut.rotation.y = 0.35;
  stage.add(hut);

  // many copies of one object, swaying
  const spots = Array.from({ length: 11 }, (_, i) => {
    const a = i / 11 * 6.28 + 0.4, d = 2.1 + r() * 0.6;
    return { at: [Math.cos(a) * d, 0.36, Math.sin(a) * d], rot: r() * 6, scale: 0.55 + r() * 0.4 };
  }).filter((s) => s.at[2] < 1.3);
  const trees = scatter([
    { drum: [0.13, 0.1, 0.5], color: '#b07b5f' },
    { ball: [0.5, 0.46, 0.5], at: [0, 0.85, 0], color: '#3fae7d' },
    { ball: 0.32, at: [-0.28, 0.68, 0.15], color: '#35a073' },
    { ball: 0.3, at: [0.28, 0.72, 0.1], color: '#52bd8b' },
  ], spots);
  stage.add(trees, (t) => trees.place((s, i) => ({ rot: [wave(t, 4, 0.03, i * 0.2), s.rot, 0] })));

  // someone lives here
  const b = buddy({ color: '#f7a83c' });
  b.position.set(0.7, 0.38, 1.0); b.rotation.y = 0.2;
  stage.add(b);

  // cameras: six framed shots and a film, no coordinates to guess. Then the desk it all sits on (always last).
  coverage(stage, { hero: b, seconds: 14 });
  tabletop(stage, { clutter: 0.6 });
}
