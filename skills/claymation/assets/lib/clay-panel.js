// clay-panel.js: an optional control strip. Cameras (with Walk and Drag to look), frame shape, time of day, "take it apart" switches, Save video.
import { MOODS, FORMATS, SHAPES } from './claykit.js';

export const PARTS = [
  ['twos', '12 frames a second', 'Off: 60, smooth like a video game'],
  ['boil', 'Boil', 'Off: nothing looks touched between frames'],
  ['lumps', 'Lumpy shapes', 'Off: machine-perfect shapes'],
  ['prints', 'Fingerprints', 'Off: smooth plastic'],
  ['fuzz', 'Fuzz and wax', 'Off: hard edges, greyer shadows'],
  ['colour', 'Bright colour', 'Off: bare grey clay'],
  ['lens', 'Macro lens', 'Off: everything sharp, so it stops looking small'],
  ['soft', 'Shadows', 'Off: pieces float'],
  ['flicker', 'Light flicker', 'Off: perfectly steady lamps and tripod'],
  ['grain', 'Film grain', 'Off: clean and digital'],
];
// The Director (clay-director.js) opens from here: a timeline to retime, reorder and reframe the film's cuts. So does Edit
// (clay-edit.js): click a thing in the set to move, recolour, duplicate or delete it.
// One row: what you are looking at on the left (camera, frame, time of day), what you can do on the right.
// On a narrow screen the right side folds into a More button, so it never wraps to a second row.
const CSS = `.cp{position:fixed;left:16px;right:16px;bottom:16px;z-index:5;font:500 14px/1.35 system-ui,sans-serif;color:#352a40}
.cp *{box-sizing:border-box}.cp,.cp-bar{pointer-events:none}.cp-bar>*,.cp-box,.cp-hint{pointer-events:auto}
.cp-bar{display:flex;gap:8px;align-items:center;justify-content:space-between}
.cp-view,.cp-do{display:flex;gap:8px;align-items:center;min-width:0}.cp button,.cp select{white-space:nowrap}
.cp-view select{min-width:0;text-overflow:ellipsis}.cp .cp-more{display:none}
@media (max-width:940px){.cp-view{flex:1}.cp-view select{flex:1 1 0}.cp .cp-more{display:block;flex:none}
.cp-do{position:absolute;right:0;bottom:48px;flex-direction:column;align-items:stretch;gap:4px;padding:8px;background:#fffaf3;border-radius:18px;box-shadow:0 8px 30px #35204a33}
.cp-do:not(.open){display:none}.cp-do button,.cp-do select{box-shadow:none;text-align:left}.cp-do select{background-color:#35204a0d}}
@media (max-width:520px){.cp-hint{max-width:calc(100% - 136px)}}
.cp button,.cp select{font:inherit;color:inherit;min-height:40px;border:0;border-radius:12px;padding:8px 14px;background:#fffaf3;box-shadow:0 2px 0 #35204a26,0 4px 14px #35204a1f;cursor:pointer}
.cp select{appearance:none;-webkit-appearance:none;padding-right:38px;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1.5 1.5l4.5 4.5 4.5-4.5' fill='none' stroke='%23352a40' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 14px center}
.cp button[aria-pressed=true],.cp button[aria-expanded=true]{background:#352a40;color:#fffaf3}
.cp button:focus-visible,.cp select:focus-visible,.cp input:focus-visible{outline:3px solid #7a5cff;outline-offset:2px}
.cp-box{width:min(340px,100%);background:#fffaf3;border-radius:18px;padding:10px;margin-bottom:8px;box-shadow:0 8px 30px #35204a33;max-height:min(62vh,560px);overflow:auto}
.cp-box label{display:flex;gap:10px;align-items:center;padding:6px 8px;border-radius:10px;cursor:pointer}.cp-box label:hover{background:#35204a0d}
.cp-box small{display:block;color:#6d6078;font-weight:400}.cp-box input{width:20px;height:20px;accent-color:#7a5cff;flex:none}
.cp-hint{display:inline-block;margin-bottom:8px;padding:8px 12px;border-radius:12px;background:#352a40e6;color:#fffaf3;font-weight:400}
.cp-pad{position:fixed;right:20px;bottom:76px;z-index:5;width:112px;height:112px;border-radius:50%;background:#fffaf3aa;box-shadow:0 4px 14px #35204a33;touch-action:none;cursor:grab}
.cp-pad i{position:absolute;left:50%;top:50%;width:48px;height:48px;margin:-24px;border-radius:50%;background:#352a40;pointer-events:none}
.cp-slide{display:grid;grid-template-columns:1fr auto;align-items:center;gap:2px 10px;padding:6px 8px 10px;margin-bottom:6px;border-bottom:1px solid #35204a14}
.cp-slide small{grid-column:1/-1}.cp-box .cp-slide input{grid-column:1/-1;width:100%;height:24px;accent-color:#7a5cff;margin:2px 0}.cp-slide output{font-variant-numeric:tabular-nums;color:#6d6078}
.cp[hidden],.cp [hidden],.cp-pad[hidden]{display:none!important}
@media (max-width:940px){.cp-pad.cp-under{visibility:hidden}}`;

// options: save(blob, filename) replaces the browser download (false hides the button); extra(el) returns more buttons for the bar.
export function panel(stage, { save, extra } = {}) {
  if (new URLSearchParams(location.search).has('hold')) return null;
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  document.head.append(el('style', { textContent: CSS }));
  const root = el('div', { className: 'cp' }), box = el('div', { className: 'cp-box', hidden: true }), bar = el('div', { className: 'cp-bar' });
  const cap = (s) => s[0].toUpperCase() + s.slice(1).replace(/-/g, ' ');

  const boxes = PARTS.map(([k, name, off]) => {
    const c = el('input', { type: 'checkbox', checked: stage.look[k] });
    c.onchange = () => stage.set(k, c.checked);
    box.append(el('label', {}, c, el('span', {}, name, el('small', { textContent: off }))));
    return [k, c];
  });
  // Bounce light: how much light the clay throws back onto its neighbours. Saved with the Director's edits.
  const bIn = el('input', { type: 'range', min: 0, max: 3, step: 0.1, value: stage.bounce }), bOut = el('output');
  bIn.setAttribute('aria-label', 'Bounce light');
  const bShow = () => { const v = +bIn.value; bOut.textContent = v === 0 ? 'Off' : v === 1 ? '1× natural' : v.toFixed(1).replace(/\.0$/, '') + '×'; };
  bIn.oninput = () => { bShow(); stage.setBounce(+bIn.value); stage.direction = { ...stage.direction, bounce: +bIn.value }; import('./clay-director.js').then((m) => m.remember(stage)); };
  bShow();
  box.prepend(el('div', { className: 'cp-slide' }, el('span', {}, 'Bounce light'), bOut, bIn,
    el('small', { textContent: stage.bounceLive ? 'Light thrown back off the clay onto its neighbours. Saved with the scene, so final videos match.' : 'Light thrown back off the clay onto its neighbours. This device skips it in the live view; final videos show it.' })));
  // Flying rigs: not part of "everything off", because they are something added, not a piece of the look
  const rIn = el('input', { type: 'checkbox', checked: stage.look.rigs });
  rIn.onchange = () => { stage.set('rigs', rIn.checked); stage.direction = { ...stage.direction, rigs: rIn.checked }; import('./clay-director.js').then((m) => m.remember(stage)); };
  box.querySelector('.cp-slide').after(el('label', {}, rIn, el('span', {}, 'Flying rigs', el('small', { textContent: 'On: the sticks holding up whatever flies stay in the shot. Saved with the scene.' }))));
  const all = el('button', { type: 'button', textContent: 'Switch everything off' });
  all.onclick = () => { const on = boxes.some(([, c]) => !c.checked); boxes.forEach(([k, c]) => { c.checked = on; stage.set(k, on); }); all.textContent = on ? 'Switch everything off' : 'Put it all back'; };
  box.append(all);
  const apart = el('button', { type: 'button', textContent: 'Take it apart' });
  apart.setAttribute('aria-expanded', 'false');
  apart.onclick = () => { box.hidden = !box.hidden; apart.setAttribute('aria-expanded', String(!box.hidden)); };

  const pick = (label, list, value, on) => {
    const s = el('select'); s.setAttribute('aria-label', label);
    list.forEach(([v, t]) => s.append(el('option', { value: v, textContent: t })));
    s.value = value; s.onchange = () => on(s.value); return s;
  };
  // Walk: a stick for thumbs (and mice), and a line that says how
  const hint = el('div', { className: 'cp-hint', hidden: true, textContent: 'Walk with W A S D, the arrow keys or the round pad. Drag to look. Shift runs.' });
  const knob = el('i'), padEl = el('div', { className: 'cp-pad', hidden: true }, knob); padEl.setAttribute('aria-label', 'Walk');
  const stick = (e) => { const r = padEl.getBoundingClientRect(), x = (e.clientX - r.left - r.width / 2) / 40, y = (e.clientY - r.top - r.height / 2) / 40, n = Math.max(1, Math.hypot(x, y)); knob.style.transform = `translate(${x / n * 32}px,${y / n * 32}px)`; stage.pad(x / n, y / n); };
  const rest = () => { knob.style.transform = ''; stage.pad(0, 0); };
  padEl.onpointerdown = (e) => { padEl.setPointerCapture(e.pointerId); stick(e); }; padEl.onpointermove = (e) => { if (padEl.hasPointerCapture(e.pointerId)) stick(e); }; padEl.onpointerup = padEl.onpointercancel = rest;
  const cams = pick('Camera', [...(stage.hasFilm ? [['film', 'Play the film']] : []), ...Object.keys(stage.shots).map((n) => [n, cap(n)]), ['free', 'Drag to look'], ['walk', 'Walk inside']],
    stage.hasFilm ? 'film' : Object.keys(stage.shots)[0], (v) => { cams.blur(); if (v === 'walk') stage.walk(); else if (v === 'free') stage.free(); else stage.use(v); });
  stage.onCamera = (n) => { cams.value = n; hint.hidden = padEl.hidden = n !== 'walk'; if (n !== 'walk') rest(); };
  const NAMES = { window: 'Fit the window', wide: 'Wide 16:9', phone: 'Phone 9:16', square: 'Square 1:1', feed: 'Portrait 4:5' };
  const frameAs = pick('Frame shape', Object.keys(SHAPES).map((n) => [n, NAMES[n] ?? cap(n)]), stage.shapeName, (v) => { frameAs.blur(); stage.shape(v); });
  const mood = pick('Time of day', Object.keys(MOODS).map((m) => [m, cap(m)]), stage.moodName, (v) => stage.mood(v));

  const rec = el('button', { type: 'button', textContent: 'Save video' });
  rec.onclick = async () => {
    rec.disabled = true;
    const [width, height] = FORMATS[{ wide: '1080p', phone: 'reel', square: 'square', feed: 'feed' }[stage.shapeName] ?? (innerHeight > innerWidth ? 'reel' : '1080p')];   // the video is the shape on screen
    try {
      const blob = await stage.record({ width, height, onProgress: (p) => { rec.textContent = `Filming ${Math.round(p * 100)}%`; } });
      if (save) await save(blob, 'clay-scene.mp4');
      else { const a = el('a', { href: URL.createObjectURL(blob), download: 'clay-scene.mp4' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
      rec.textContent = 'Save video';
    } catch (e) { console.warn(e); rec.textContent = 'Could not save video'; setTimeout(() => { rec.textContent = 'Save video'; }, 3000); }
    rec.disabled = false;
  };
  // sound on/off: browsers keep a page quiet until it is clicked, so the first click anywhere starts it
  const snd = stage.sound?.active ? el('button', { type: 'button' }) : null;
  if (snd) { const show = () => { snd.textContent = stage.sound.playing ? 'Sound on' : 'Sound off'; snd.setAttribute('aria-pressed', String(stage.sound.playing)); }; snd.onclick = () => { stage.sound.toggle(); show(); }; stage.sound.onChange(show); show(); }
  const glb = el('button', { type: 'button', textContent: 'Save 3D model' });
  glb.onclick = async () => {
    glb.disabled = true; glb.textContent = 'Packing the model';
    try {
      const blob = await (await import('./clay-export.js')).exportGLB(stage);
      if (save) await save(blob, 'clay-scene.glb');
      else { const a = el('a', { href: URL.createObjectURL(blob), download: 'clay-scene.glb' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
      glb.textContent = 'Save 3D model';
    } catch (e) { console.warn(e); glb.textContent = 'Could not save the model'; setTimeout(() => { glb.textContent = 'Save 3D model'; }, 3000); }
    glb.disabled = false;
  };
  // Director (the film's cuts) and Edit (the things in the set): the panel steps aside while one is open
  const drawer = (name, load) => {
    const b = el('button', { type: 'button', textContent: name });
    b.onclick = async () => {
      box.hidden = true; apart.setAttribute('aria-expanded', 'false'); root.hidden = true; padEl.hidden = true; directing = true;
      const onClose = () => { directing = false; root.hidden = false; padEl.hidden = !stage.walking; mood.value = stage.moodName; b.focus(); };
      try { (await load())(stage, { onClose }); } catch (e) { console.error(e); onClose(); }
    };
    return b;
  };
  const dir = Object.keys(stage.shots).length ? drawer('Director', () => import('./clay-director.js').then((m) => m.director)) : null;
  const ed = drawer('Edit', () => import('./clay-edit.js').then((m) => m.editor));
  let directing = false;
  const view = el('div', { className: 'cp-view' }, cams, frameAs, mood);
  const act = el('div', { className: 'cp-do' }, ...(dir ? [dir] : []), ed, apart, ...(snd ? [snd] : []), ...(save === false ? [] : [rec, glb]), ...(extra ? [].concat(extra(el)) : []));
  const more = el('button', { type: 'button', className: 'cp-more', textContent: 'More' }), openMore = (on) => { act.classList.toggle('open', on); more.setAttribute('aria-expanded', String(on)); padEl.classList.toggle('cp-under', on); };
  openMore(false); more.onclick = () => openMore(!act.classList.contains('open'));
  act.addEventListener('click', (e) => { if (e.target.closest('button')) openMore(false); }); act.addEventListener('change', () => openMore(false));
  const phone = matchMedia('(max-width:520px)'), seat = () => (phone.matches ? act.prepend(mood) : view.append(mood));   // on a phone, time of day moves into More
  seat(); phone.addEventListener('change', seat);
  bar.append(view, act, more);
  root.append(box, hint, bar); document.body.append(root, padEl);
  addEventListener('keydown', (e) => { if (e.key === 'h' && !e.ctrlKey && !e.metaKey && e.target === document.body && !directing) { root.hidden = !root.hidden; padEl.hidden = root.hidden || !stage.walking; } });
  return root;
}
