// clay-director.js: the Director. A drawer that opens over the bottom of the page: the film as a strip of cuts on a
// timeline, a playhead to scrub, and for the chosen cut its shot, length, lens and camera move, plus Reframe (drag the
// camera where you want it). Drag a cut's right edge to retime it, drag a cut to reorder. Undo, redo, reset.
// Edits never touch scene.js: they are saved beside it as director.json (by serve.mjs), or in this browser when the
// page cannot write files, and every page load, capture and bundle applies them over the film scene.js made.
//   apply(stage, d)      put saved edits on a stage (mount() does this)
//   director(stage, o)   open the drawer; o.onClose runs when it closes
//   remember(stage)      save stage.direction now (the panel's light slider uses this)
import { pushIn, pullBack, orbit, crane, dolly } from './clay-cameras.js';

export const MOVES = {
  script: ['As written', null],
  still: ['Locked off', () => []],
  'push-in': ['Push in', () => pushIn(0.14)],
  'pull-back': ['Pull back', () => pullBack(0.3)],
  'orbit-left': ['Orbit left', () => orbit(-16)],
  'orbit-right': ['Orbit right', () => orbit(16)],
  'crane-up': ['Crane up', () => crane(0.2)],
  slide: ['Slide across', () => dolly(0.14)],
};
const FPS = 12, snap = (s) => Math.max(0.5, Math.round(Math.round(s * FPS) / FPS * 1000) / 1000), r1 = (x) => Math.round(x * 10) / 10;
const add = (a, b, c) => a.map((v, i) => v + b[i] - c[i]);

// One cut as the film wants it: the scene's own cut (with its moves) under the edits.
function entry(stage, c) {
  const base = stage.script[c.of]?.shot === c.shot ? stage.script[c.of] : { shot: c.shot };
  const e = { ...base, shot: c.shot, seconds: c.seconds };
  if (c.pos) e.pos = c.pos;
  if (c.tgt) e.tgt = c.tgt;
  if ('to' in c) e.to = c.to ?? undefined;                                            // null: the shot's own travel removed
  if (c.tall) e.tall = c.tall;
  if (c.lens) e.lens = c.lens;
  if (c.move && c.move !== 'script' && MOVES[c.move]) { e.move = MOVES[c.move][1](); e.to = undefined; }
  return e;
}
const full = (stage, c) => ({ ...stage.shots[c.shot], ...entry(stage, c) });         // the shot itself under the cut
const cutsOf = (stage) => (stage.script.length ? stage.script : Object.keys(stage.shots).map((shot) => ({ shot, seconds: 4 }))).map((r, of) => ({ shot: r.shot, seconds: r.seconds, of }));

// director.json is untrusted input: a cut gets through with a shot the scene has, a sane length, and points that are three numbers.
const point = (p) => Array.isArray(p) && p.length === 3 && p.every((x) => Number.isFinite(x) && Math.abs(x) < 1e5);
const points = (o) => (o && typeof o === 'object' ? Object.fromEntries(['pos', 'tgt', 'focus'].filter((k) => point(o[k])).map((k) => [k, o[k]]).concat(Number.isFinite(o.back) && o.back > 0 && o.back < 100 ? [['back', o.back]] : [])) : null);
export const cleanCuts = (stage, cuts) => (Array.isArray(cuts) ? cuts.slice(0, 500) : []).filter((c) => c && typeof c.shot === 'string' && Object.hasOwn(stage.shots, c.shot) && Number.isFinite(c.seconds) && c.seconds > 0).map((c) => {
  const o = { shot: c.shot, seconds: Math.min(600, c.seconds), of: Number.isInteger(c.of) ? c.of : -1 }, tall = points(c.tall);
  if (point(c.pos)) o.pos = c.pos;
  if (point(c.tgt)) o.tgt = c.tgt;
  if (c.to === null) o.to = null; else if (c.to && Object.keys(points(c.to) ?? {}).length) o.to = points(c.to);
  if (tall && Object.keys(tall).length) o.tall = tall;
  if (Number.isFinite(c.lens) && c.lens >= 5 && c.lens <= 100) o.lens = c.lens;
  if (typeof c.move === 'string' && Object.hasOwn(MOVES, c.move)) o.move = c.move;
  return o;
});

export function apply(stage, d) {
  stage.direction = { ...d };
  if (d.cuts) stage.direction.cuts = cleanCuts(stage, d.cuts);
  if (Number.isFinite(d.bounce)) stage.setBounce(Math.min(10, d.bounce));
  const cuts = stage.direction.cuts ?? [];
  if (cuts.length) stage.film(cuts.map((c) => entry(stage, c)), { edit: true });
  if (typeof d.rigs === 'boolean') return stage.set('rigs', d.rigs);
}

// Saving: director.json through serve.mjs; failing that, this browser. listeners hear where it went.
const KEY = () => 'clay-direction:' + location.pathname, heard = new Set();
let timer = 0, last = 'none';
export const onSaved = (fn) => { heard.add(fn); fn(last); return () => heard.delete(fn); };
export function remember(stage, wait = 400) {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    const body = JSON.stringify({ ...stage.direction, saved: Date.now() }, null, 1);
    let where = 'browser';
    try { const r = await fetch('director.json', { method: 'PUT', body, headers: { 'content-type': 'application/json' } }); if (r.ok) where = 'file'; } catch { /* a static host or a file */ }
    if (where === 'file') { try { localStorage.removeItem(KEY()); } catch { /* storage off */ } }
    else try { localStorage.setItem(KEY(), body); } catch { where = 'nowhere'; }
    last = where; heard.forEach((f) => f(where, body));
  }, wait);
}

export const CSS = `.cd{position:fixed;left:16px;right:16px;bottom:16px;z-index:6;color:#352a40;font:500 14px/1.35 system-ui,sans-serif;background:#fffaf3;border-radius:18px;box-shadow:0 8px 30px #35204a33;padding:10px 12px 12px;display:flex;flex-direction:column;gap:8px;transition:transform .22s ease,opacity .22s ease}
.cd *{box-sizing:border-box}.cd.cd-out{transform:translateY(24px);opacity:0}
.cd button,.cd select{font:inherit;color:inherit;min-height:36px;border:0;border-radius:10px;padding:6px 12px;background:#35204a0f;cursor:pointer;white-space:nowrap}
.cd button:hover,.cd select:hover{background:#35204a1c}.cd button:disabled{opacity:.4;cursor:default;background:#35204a0f}
.cd button.cd-main{background:#352a40;color:#fffaf3}.cd button.cd-main:hover{background:#4a3c58}
.cd button:focus-visible,.cd select:focus-visible,.cd input:focus-visible,.cd [tabindex]:focus-visible{outline:3px solid #7a5cff;outline-offset:2px}
.cd select{appearance:none;-webkit-appearance:none;padding-right:30px;background:#35204a0f url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='7' viewBox='0 0 12 8'%3E%3Cpath d='M1.5 1.5l4.5 4.5 4.5-4.5' fill='none' stroke='%23352a40' stroke-width='2' stroke-linecap='round'/%3E%3C/svg%3E") no-repeat right 11px center}
.cd svg{width:18px;height:18px;display:block;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
.cd-row{display:flex;align-items:center;gap:8px;min-width:0}.cd-grow{flex:1}
.cd-icon{width:36px;padding:0!important;display:grid;place-items:center}
.cd-time{font-variant-numeric:tabular-nums;color:#6d6078;font-weight:400;min-width:104px}
.cd-title{font-weight:650}.cd-status{color:#6d6078;font-weight:400;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cd-track{position:relative;height:82px;touch-action:none;user-select:none;-webkit-user-select:none}
.cd-ruler{position:absolute;left:0;right:0;top:0;height:18px;cursor:pointer;border-radius:6px}
.cd-ruler i{position:absolute;top:2px;font:400 11px/14px system-ui,sans-serif;color:#8a7d95;font-style:normal;transform:translateX(-50%);pointer-events:none}
.cd-ruler b{position:absolute;bottom:0;width:1px;height:4px;background:#35204a33;pointer-events:none}
.cd-cuts{position:absolute;left:0;right:0;top:20px;bottom:0}
.cd-cut{position:absolute;top:0;bottom:0;border-radius:10px;overflow:hidden;background:#ddd2e2 center/cover no-repeat;cursor:grab;padding:0;min-height:0;box-shadow:inset 0 0 0 1px #35204a1a}
.cd-cut:hover{background-color:#d2c5d9}.cd-cut.cd-drag{cursor:grabbing;z-index:3;box-shadow:0 6px 18px #35204a55;opacity:.92}
.cd-cut[aria-pressed=true]{box-shadow:inset 0 0 0 3px #7a5cff}
.cd-cut span{position:absolute;left:5px;bottom:5px;max-width:calc(100% - 10px);padding:1px 7px;border-radius:7px;background:#352a40d9;color:#fffaf3;font-size:12px;line-height:18px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none}
.cd-edge{position:absolute;top:0;bottom:0;width:14px;margin-left:-7px;cursor:ew-resize;z-index:2;display:grid;place-items:center}
.cd-edge::after{content:'';width:4px;height:26px;border-radius:2px;background:#fffaf3;box-shadow:0 0 0 1px #35204a55;opacity:0;transition:opacity .12s}
.cd-track:hover .cd-edge::after,.cd-edge.cd-on::after{opacity:1}
.cd-gap{position:absolute;top:20px;bottom:0;width:3px;margin-left:-1.5px;border-radius:2px;background:#7a5cff;pointer-events:none}
.cd-head{position:absolute;top:0;bottom:0;width:2px;margin-left:-1px;background:#e8505b;pointer-events:none;z-index:4}
.cd-head::before{content:'';position:absolute;top:0;left:-5px;width:12px;height:12px;border-radius:3px 3px 6px 6px;background:#e8505b}
.cd-tip{position:absolute;top:-6px;transform:translate(-50%,-100%);padding:3px 8px;border-radius:8px;background:#352a40;color:#fffaf3;font-size:12px;pointer-events:none;white-space:nowrap;z-index:5}
.cd-insp{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.cd-insp label{display:flex;align-items:center;gap:6px;color:#6d6078;font-weight:400}
.cd-insp input[type=range]{width:120px;accent-color:#7a5cff}
.cd-len{display:flex;align-items:center;background:#35204a0f;border-radius:10px}.cd-len button{background:none;width:34px;padding:0}
.cd-len output{min-width:46px;text-align:center;font-variant-numeric:tabular-nums}
.cd-sep{width:1px;align-self:stretch;background:#35204a1a;margin:4px 2px}
.cd-hint{color:#6d6078;font-weight:400}
@media (max-width:640px){.cd{left:8px;right:8px;bottom:8px;padding:8px}.cd-time{min-width:0}.cd-status{display:none}.cd-insp input[type=range]{width:90px}.cd-wide,.cd-sep{display:none}.cd-narrow{display:inline}}
.cd-narrow{display:none}`;

export const ICON = {
  play: '<svg viewBox="0 0 24 24"><path d="M7 5l12 7-12 7z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>',
  undo: '<svg viewBox="0 0 24 24"><path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 010 12"/></svg>',
  redo: '<svg viewBox="0 0 24 24"><path d="M15 7l5 5-5 5"/><path d="M20 12H10a6 6 0 000 12"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};
const clock = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const cap = (s) => s[0].toUpperCase() + s.slice(1).replace(/-/g, ' ');

export function director(stage, { onClose } = {}) {
  if (stage._director) return stage._director;
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const btn = (label, icon, on, cls = '') => { const b = el('button', { type: 'button', className: cls, title: label, onclick: on }); b.setAttribute('aria-label', label); if (icon) { b.innerHTML = ICON[icon]; b.classList.add('cd-icon'); } else b.textContent = label; return b; };
  if (!document.getElementById('cd-css')) document.head.append(el('style', { id: 'cd-css', textContent: CSS }));

  stage.direction ??= {};
  let cuts = stage.direction.cuts?.length ? structuredClone(stage.direction.cuts).filter((c) => stage.shots[c.shot]) : cutsOf(stage);
  if (!cuts.length) cuts = cutsOf(stage);
  let sel = 0, framing = null, pps = 1, gone = false, busy = 0, scrubbing = false;   // busy: a drag is under way, so nothing redraws the strip
  const past = [], future = [], thumbs = new Map();
  const was = { controls: stage.controls.enabled };
  stage.controls.enabled = false;                                                     // dragging the picture would leave the film
  const filmMode = () => { stage.use('film'); stage.controls.enabled = false; };      // use() hands the mouse back to the orbit camera
  if (stage.camMode !== 'film' || !stage.hasFilm) { stage.film(cuts.map((c) => entry(stage, c)), { edit: true }); filmMode(); }

  // ---- the pieces
  const root = el('div', { className: 'cd cd-out' }); root.setAttribute('role', 'region'); root.setAttribute('aria-label', 'Director');
  const playB = btn('Play', 'play', () => toggle());
  const time = el('span', { className: 'cd-time' });
  const status = el('span', { className: 'cd-status' });
  const undoB = btn('Undo', 'undo', () => undo()), redoB = btn('Redo', 'redo', () => redo());
  const resetB = btn('Back to the script', null, () => reset(), 'cd-wide');
  const closeB = btn('Close the Director', 'close', () => close());
  const head = el('div', { className: 'cd-row' }, playB, time, el('span', { className: 'cd-title cd-wide', textContent: 'Director' }), el('span', { className: 'cd-grow' }), status, undoB, redoB, resetB, closeB);
  const ruler = el('div', { className: 'cd-ruler' }), lane = el('div', { className: 'cd-cuts' }), playhead = el('div', { className: 'cd-head' });
  const track = el('div', { className: 'cd-track' }, ruler, lane, playhead);
  track.tabIndex = 0; track.setAttribute('role', 'slider'); track.setAttribute('aria-label', 'Film time');
  const insp = el('div', { className: 'cd-insp' });
  root.append(head, track, insp);
  document.body.append(root);
  requestAnimationFrame(() => root.classList.remove('cd-out'));

  // ---- the film
  const total = () => cuts.reduce((a, c) => a + c.seconds, 0);
  const starts = () => { let t = 0; return cuts.map((c) => { const s = t; t += c.seconds; return s; }); };
  const at = (t) => { const s = starts(); let i = 0; while (i < s.length - 1 && t >= s[i + 1]) i++; return i; };
  function put(keepT = stage.t) {                                                      // hand the cuts to the stage, keep the time
    stage.film(cuts.map((c) => entry(stage, c)), { edit: true });
    if (stage.camMode !== 'film') filmMode();
    stage.goto(Math.min(keepT, total() - 1 / FPS));
  }
  function edit(fn) {
    past.push(JSON.stringify(cuts)); if (past.length > 100) past.shift(); future.length = 0;
    fn();
    sel = Math.max(0, Math.min(sel, cuts.length - 1));
    put(); save(); draw(); shots();
  }
  function save() { stage.direction.cuts = cuts; remember(stage); }
  function undo() { if (!past.length) return; future.push(JSON.stringify(cuts)); cuts = JSON.parse(past.pop()); sel = Math.min(sel, cuts.length - 1); put(); save(); draw(); shots(); }
  function redo() { if (!future.length) return; past.push(JSON.stringify(cuts)); cuts = JSON.parse(future.pop()); sel = Math.min(sel, cuts.length - 1); put(); save(); draw(); shots(); }
  function reset() { edit(() => { cuts = cutsOf(stage); }); stage.direction.cuts = null; remember(stage); }
  const toggle = (on = !stage.playing) => { if (framing) return; stage.playing = on; };
  const jump = (t) => { stage.playing = false; stage.goto(Math.max(0, Math.min(total() - 1 / FPS, t))); };

  // ---- drawing the strip
  function draw() {
    const T = total(), w = track.clientWidth; pps = w / T;
    lane.replaceChildren(); ruler.replaceChildren();
    const step = [0.5, 1, 2, 5, 10, 15, 30, 60].find((s) => s * pps >= 46) ?? 60;
    for (let s = 0; s <= T + 1e-6; s += step) {
      const x = s * pps; ruler.append(el('b', { style: `left:${x}px` }));
      if (x > 12 && x < w - 12) ruler.append(el('i', { style: `left:${x}px`, textContent: `${r1(s)}s` }));
    }
    const s0 = starts();
    cuts.forEach((c, i) => {
      const b = el('button', { type: 'button', className: 'cd-cut', style: `left:${s0[i] * pps + 1.5}px;width:${Math.max(4, c.seconds * pps - 3)}px` }, el('span', { textContent: `${cap(c.shot)} · ${r1(c.seconds)}s` }));
      b.setAttribute('aria-pressed', String(i === sel)); b.setAttribute('aria-label', `Cut ${i + 1}: ${cap(c.shot)}, ${r1(c.seconds)} seconds`);
      const th = thumbs.get(i); if (th?.key === key(i)) b.style.backgroundImage = `url(${th.url})`;
      b.onpointerdown = (e) => grab(e, i, b);
      b.onkeydown = (e) => { if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(i); } };
      lane.append(b);
      const edge = el('div', { className: 'cd-edge', style: `left:${(s0[i] + c.seconds) * pps}px` }); edge.setAttribute('aria-hidden', 'true');
      edge.onpointerdown = (e) => stretch(e, i, edge);
      lane.append(edge);
    });
    undoB.disabled = !past.length; redoB.disabled = !future.length;
    track.setAttribute('aria-valuemin', '0'); track.setAttribute('aria-valuemax', String(r1(T)));
    inspector();
  }

  // ---- pointer work on the strip
  function scrub(e) {
    if (e.button > 0 || framing) return;
    const r = track.getBoundingClientRect(), go = (ev) => jump((ev.clientX - r.left) / pps);
    track.setPointerCapture(e.pointerId); scrubbing = true; go(e);
    track.onpointermove = (ev) => { if (track.hasPointerCapture(ev.pointerId)) go(ev); };
    track.onpointerup = track.onpointercancel = () => { track.onpointermove = null; scrubbing = false; };
  }
  ruler.onpointerdown = scrub;
  lane.onpointerdown = (e) => { if (e.target === lane) scrub(e); };
  function grab(e, i, b) {                                                            // click: choose the cut. drag: move it.
    if (e.button > 0 || framing) return;
    e.preventDefault(); b.setPointerCapture(e.pointerId); busy++;
    const x0 = e.clientX, s0 = starts(); let moved = false, to = i, gap = null;
    b.onpointermove = (ev) => {
      const dx = ev.clientX - x0;
      if (!moved && Math.abs(dx) < 6) return;
      moved = true; b.classList.add('cd-drag'); b.style.transform = `translateX(${dx}px)`;
      const mid = s0[i] * pps + dx + cuts[i].seconds * pps / 2;                         // where the middle of the dragged cut is now
      to = 0; s0.forEach((s, j) => { if (j !== i && mid > (s + cuts[j].seconds / 2) * pps) to++; });
      const order = cuts.map((_, j) => j).filter((j) => j !== i); order.splice(to, 0, i);
      let t = 0; for (const j of order) { if (j === i) break; t += cuts[j].seconds; }
      gap ??= lane.appendChild(el('div', { className: 'cd-gap' })); gap.style.left = `${t * pps}px`;
    };
    b.onpointerup = b.onpointercancel = () => {
      b.onpointermove = b.onpointerup = b.onpointercancel = null; gap?.remove(); busy--;
      if (!moved) { sel = i; jump(starts()[i]); draw(); return; }
      if (to === i) { draw(); return; }
      edit(() => { const [c] = cuts.splice(i, 1); cuts.splice(to, 0, c); sel = to; });
    };
  }
  function stretch(e, i, edge) {                                                      // drag a cut's right edge: its length
    if (e.button > 0 || framing) return;
    e.preventDefault(); e.stopPropagation(); edge.setPointerCapture(e.pointerId); edge.classList.add('cd-on'); busy++;
    const x0 = e.clientX, len0 = cuts[i].seconds, keepPps = pps, tip = el('div', { className: 'cd-tip' }); track.append(tip);
    let len = len0;
    const show = () => {                                                              // slide this cut and everything after it, at the old scale
      const s0 = starts(); s0[i + 1] = s0[i] + len;
      const blocks = lane.querySelectorAll('.cd-cut'), edges = lane.querySelectorAll('.cd-edge');
      let t = s0[i];
      for (let j = i; j < cuts.length; j++) { const L = j === i ? len : cuts[j].seconds; blocks[j].style.left = `${t * keepPps + 1.5}px`; blocks[j].style.width = `${Math.max(4, L * keepPps - 3)}px`; t += L; edges[j].style.left = `${t * keepPps}px`; }
      tip.style.left = `${(s0[i] + len) * keepPps}px`; tip.textContent = `${r1(len)} s`;
    };
    show();
    edge.onpointermove = (ev) => { len = snap(len0 + (ev.clientX - x0) / keepPps); show(); };
    edge.onpointerup = edge.onpointercancel = () => { edge.onpointermove = edge.onpointerup = edge.onpointercancel = null; busy--; tip.remove(); edge.classList.remove('cd-on'); if (len !== len0) edit(() => { cuts[i].seconds = len; sel = i; }); else draw(); };
  }
  track.onkeydown = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); jump(stage.t + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 1 : 1 / FPS)); }
    else if (e.key === 'Home') jump(0); else if (e.key === 'End') jump(total());
  };

  // ---- the chosen cut
  const lensNow = (c) => c.lens ?? full(stage, c).lens ?? stage.options.lens;
  function inspector() {
    const c = cuts[sel], n = cuts.length;
    if (framing) {
      const lens = el('input', { type: 'range', min: 0, max: 100, step: 1, value: toSlider(framing.lens) });
      lens.setAttribute('aria-label', 'Lens: wide to close'); lens.oninput = () => { framing.lens = fromSlider(+lens.value); stage.freeLens = framing.lens; };
      insp.replaceChildren(el('span', { className: 'cd-hint', textContent: matchMedia('(pointer:coarse)').matches ? 'Drag to turn. Two fingers to slide and zoom.' : 'Drag to turn. Right-drag to slide. Scroll to move closer.' }),
        el('label', {}, 'Wide', lens, 'Close'), el('span', { className: 'cd-grow' }),
        btn('Cancel', null, () => frameEnd(false)), btn('Use this view', null, () => frameEnd(true), 'cd-main'));
      return;
    }
    const shot = el('select'); shot.setAttribute('aria-label', 'Shot');
    Object.keys(stage.shots).forEach((s) => shot.append(el('option', { value: s, textContent: cap(s) })));
    shot.value = c.shot; shot.onchange = () => edit(() => { cuts[sel] = { shot: shot.value, seconds: c.seconds, of: c.of }; });
    const out = el('output', { textContent: `${r1(c.seconds)} s` });
    const len = el('span', { className: 'cd-len' }, btn('Shorter', null, () => edit(() => { c.seconds = snap(c.seconds - 0.5); })), out, btn('Longer', null, () => edit(() => { c.seconds = snap(c.seconds + 0.5); })));
    len.firstChild.textContent = '−'; len.lastChild.textContent = '+';
    const lens = el('input', { type: 'range', min: 0, max: 100, step: 1, value: toSlider(lensNow(c)) });
    lens.setAttribute('aria-label', 'Lens: wide to close');
    let before = null;
    lens.oninput = () => { before ??= JSON.stringify(cuts); c.lens = fromSlider(+lens.value); put(); };
    lens.onchange = () => { if (before) { past.push(before); future.length = 0; before = null; save(); draw(); shots(); } };
    const move = el('select'); move.setAttribute('aria-label', 'Camera move');
    Object.entries(MOVES).forEach(([k, [name]]) => move.append(el('option', { value: k, textContent: name })));
    move.value = c.move ?? 'script'; move.onchange = () => edit(() => { c.move = move.value === 'script' ? undefined : move.value; });
    const split = btn('Split', null, () => cut()), del = btn('Delete', null, () => remove(sel));
    const inside = stage.t - starts()[sel]; split.disabled = inside < 0.5 || c.seconds - inside < 0.5; del.disabled = n < 2;
    split.title = 'Split this cut at the playhead';
    insp.replaceChildren(el('span', { className: 'cd-title', textContent: `Cut ${sel + 1} of ${n}` }), shot, len, el('span', { className: 'cd-sep' }),
      el('label', {}, el('span', { className: 'cd-narrow', textContent: 'Lens' }), el('span', { className: 'cd-wide', textContent: 'Wide' }), lens, el('span', { className: 'cd-wide', textContent: 'Close' })), move,
      btn('Reframe', null, () => frame(), 'cd-main'), el('span', { className: 'cd-grow' }), btn('Add a cut', null, () => more()), split, del);
  }
  // lens slider: 0 is a wide 60 degrees, 100 a long 12, even steps in zoom rather than in degrees
  const toSlider = (fov) => Math.round(100 * Math.log(60 / Math.max(12, Math.min(60, fov))) / Math.log(5));
  const fromSlider = (v) => Math.round(60 / Math.pow(5, v / 100) * 10) / 10;
  function remove(i) { if (cuts.length < 2) return; edit(() => { cuts.splice(i, 1); sel = Math.min(i, cuts.length - 1); }); }
  function more() { edit(() => { const c = cuts[sel]; cuts.splice(sel + 1, 0, { shot: c.shot, seconds: 3, of: c.of }); sel++; }); jump(starts()[sel]); }
  function cut() {
    const c = cuts[sel], inside = snap(stage.t - starts()[sel]);
    if (inside < 0.5 || c.seconds - inside < 0.5) return;
    edit(() => { const b = structuredClone(c); c.seconds = inside; b.seconds = snap(b.seconds - inside); cuts.splice(sel + 1, 0, b); sel++; });
  }

  // ---- reframing: the camera goes free from the cut's own framing; the move then plays from the new one
  function frame() {
    const c = cuts[sel], e = full(stage, c), tall = stage.renderer.domElement.width < stage.renderer.domElement.height;
    const p = tall && e.tall?.pos ? e.tall : e;
    jump(starts()[sel] + 0.01);
    framing = { tall, from: { pos: e.pos, tgt: e.tgt }, lens: lensNow(c), t: stage.t };
    stage.free({ pos: p.pos, tgt: p.tgt ?? e.tgt, lens: framing.lens });
    stage.controls.enabled = true; track.style.opacity = 0.45; draw();
  }
  function frameEnd(keep) {
    const f = framing, v = stage.view; framing = null;
    stage.controls.enabled = false; track.style.opacity = '';
    if (keep) edit(() => {
      const c = cuts[sel];
      if (f.tall) c.tall = { pos: v.pos, tgt: v.tgt, back: 1 };
      else {
        const e = full(stage, c);
        if (e.to) c.to = { pos: e.to.pos && add(e.to.pos, v.pos, f.from.pos), tgt: e.to.tgt && add(e.to.tgt, v.tgt, f.from.tgt) };
        c.pos = v.pos; c.tgt = v.tgt;
      }
      if (Math.abs(f.lens - stage.options.lens) > 0.05 || c.lens) c.lens = f.lens;
    });
    else { put(f.t); draw(); }
    filmMode(); stage.goto(f.t);
  }

  // ---- little pictures of each cut, redrawn only for cuts that changed
  const key = (i) => JSON.stringify(cuts[i]) + '|' + stage.renderer.domElement.width / stage.renderer.domElement.height;
  let shooting = 0;
  function shots() {
    cancelAnimationFrame(shooting);
    shooting = requestAnimationFrame(() => {
      if (gone || framing) return;
      const t = stage.t, cv = stage.renderer.domElement, h = 112, w = Math.round(h * cv.width / cv.height), s0 = starts();
      const pad = el('canvas', { width: w, height: h }), g = pad.getContext('2d');
      let any = false;
      cuts.forEach((c, i) => {
        const k = key(i); if (thumbs.get(i)?.key === k) return;
        stage.seek(s0[i] + Math.min(c.seconds * 0.4, c.seconds - 0.05)); g.drawImage(cv, 0, 0, w, h);
        thumbs.set(i, { key: k, url: pad.toDataURL('image/jpeg', 0.7) }); any = true;
      });
      if (any) { stage.goto(t); if (!busy) draw(); else shots(); }
    });
  }

  // ---- keeping the time and the playhead current
  let raf = 0;
  const tick = () => {
    raf = requestAnimationFrame(tick);
    if (framing && stage.controls.update()) stage.redraw();                           // the film is paused, so the Director draws the drag
    const t = stage.t, T = total();
    playhead.style.left = `${Math.min(t, T) * pps}px`;
    time.textContent = `${clock(t)} / ${clock(T)}`;
    track.setAttribute('aria-valuenow', String(r1(t))); track.setAttribute('aria-valuetext', `${clock(t)}, cut ${at(t) + 1}`);
    const label = stage.playing ? 'Pause' : 'Play';
    if (playB.title !== label) { playB.title = label; playB.setAttribute('aria-label', label); playB.innerHTML = ICON[stage.playing ? 'pause' : 'play']; }
    if ((stage.playing || scrubbing) && !busy && !framing && cuts[sel] && at(t) !== sel && !insp.contains(document.activeElement)) { sel = at(t); draw(); }   // playing or scrubbing: the chosen cut is the one under the playhead
  };
  tick();
  const off = onSaved((where) => { status.textContent = { none: 'Changes save as you go', file: 'Saved to director.json', browser: 'Saved in this browser', nowhere: 'Not saved: this browser blocks storage' }[where]; });
  const keys = (e) => {
    if (gone || e.target.closest?.('input,select,textarea')) return;
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === 'Escape') { e.preventDefault(); framing ? frameEnd(false) : close(); }
    else if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
    else if (e.key === ' ' && !e.target.closest?.('button')) { e.preventDefault(); toggle(); }
  };
  addEventListener('keydown', keys);
  const ro = new ResizeObserver(() => { if (!busy) { draw(); shots(); } }); ro.observe(track);

  function close() {
    if (gone) return;
    if (framing) frameEnd(false);
    gone = true; cancelAnimationFrame(raf); cancelAnimationFrame(shooting); ro.disconnect(); off(); removeEventListener('keydown', keys);
    stage.controls.enabled = was.controls; stage._director = null;
    root.classList.add('cd-out'); setTimeout(() => root.remove(), 230);
    onClose?.();
  }
  sel = at(stage.t);                                                                  // open on the cut that is showing
  draw(); shots();
  return (stage._director = { el: root, close });
}
