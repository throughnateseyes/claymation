// clay-final.js: a slow "final" quality for stills and video, like a photograph of a real set through a real lens.
// Each clay frame is rendered N times and averaged in a float buffer:
//   - the camera moves over a lens-sized disc while its focal plane stays put: true depth of field, blur in front of and
//     behind the subject, round bokeh (this replaces the screen-space blur pass)
//   - the picture shifts by under a pixel: clean edges
//   - the key light moves over a small area: soft shadows that widen with distance, like a real lamp
// Bloom, tone, grade, vignette and grain run once on the average, so grain stays crisp and the look matches live.
// Use: stage.record({ quality: 'final', samples: 32 }), await stage.still({ samples: 64 }), or useFinal(stage, { samples }).
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { bounce as tracer } from './clay-bounce.js';

const LAMP = 0.04;                                                                // key light radius, as a share of its distance
const halton = (i, b) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };
// Sunflower spiral: the most even N points on a disc for any N, so 16 lens samples already make a smooth, round blur.
const sunflower = (i, n) => { const r = Math.sqrt((i + 0.5) / n), a = i * 2.39996323; return [r * Math.cos(a), r * Math.sin(a)]; };
const disc = (u, v) => { const r = Math.sqrt(u), a = v * Math.PI * 2; return [r * Math.cos(a), r * Math.sin(a)]; };
const quadVS = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';

// finalPass(stage, samples): a render function to put in stage.final (draw() calls it instead of the composer).
export function finalPass(stage, samples = 32, { bounce = stage.bounce ?? 1 } = {}) {
  const N = Math.max(1, samples | 0), { renderer, camera } = stage;
  let traced = null;                                                              // the bounce tracer arrives once its library has loaded: await render.ready
  const ready = bounce > 0 ? tracer(stage, { strength: bounce }).then((t) => { traced = t; }, (e) => console.warn('clay-final: no bounce light (' + e.message + ')')) : Promise.resolve();
  const target = () => new THREE.WebGLRenderTarget(2, 2, { type: THREE.FloatType, depthBuffer: false });
  let acc = [target(), target()];
  const add = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { tA: { value: null }, tB: { value: null }, uK: { value: 0 }, uW: { value: 1 } }, vertexShader: quadVS, depthTest: false, depthWrite: false,
    // A sample that came out not-a-number or infinite (a half-float overflow on some GPUs) would blacken the whole average, and stay in
    // the buffer for the next frame: such pixels are dropped, bright ones capped, and the first sample never reads the old buffer.
    fragmentShader: 'uniform sampler2D tA, tB; uniform float uK, uW; varying vec2 u; vec4 ok(vec4 c){ return (any(isnan(c)) || any(isinf(c))) ? vec4(0.) : min(c, vec4(64.)); } void main(){ vec4 a = uK > 0. ? texture2D(tA, u) : vec4(0.); gl_FragColor = a * uK + ok(texture2D(tB, u)) * uW; }',
  }));
  const copy = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { tA: { value: null } }, vertexShader: quadVS, depthTest: false, depthWrite: false,
    fragmentShader: 'uniform sampler2D tA; varying vec2 u; void main(){ gl_FragColor = texture2D(tA, u); }',
  }));
  const pos = new THREE.Vector3(), keyPos = new THREE.Vector3(), proj = new THREE.Matrix4(), right = new THREE.Vector3(), up = new THREE.Vector3();
  const ka = new THREE.Vector3(), kb = new THREE.Vector3(), kd = new THREE.Vector3();

  function render() {
    const { composer, bokeh, key } = stage.rig, passes = composer.passes, b = passes.indexOf(bokeh);
    const pre = passes.slice(0, b + 1), post = passes.slice(b + 1), on = passes.map((p) => p.enabled);
    const W = composer.readBuffer.width, H = composer.readBuffer.height;
    for (const t of acc) if (t.width !== W || t.height !== H) t.setSize(W, H);
    // Lens: same blur as the live pass near the focal plane (its aperture is per unit depth; this one is in world units).
    const d = bokeh.uniforms.focus.value, tanx = Math.tan(camera.fov * Math.PI / 360) * camera.aspect;
    const A = bokeh.enabled ? 0.8 * bokeh.uniforms.aperture.value * d * d * tanx : 0;
    // The live blur pass stays on at a fraction of its size, just enough to fill the gaps between lens samples.
    const bu = bokeh.uniforms, ap = [bu.aperture.value, bu.maxblur.value], fillIn = 0.9 / Math.sqrt(N);
    bu.aperture.value *= fillIn; bu.maxblur.value *= fillIn;
    pos.copy(camera.position); proj.copy(camera.projectionMatrix); keyPos.copy(key.position);
    camera.updateMatrixWorld(); right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
    kd.subVectors(keyPos, key.target.position); const kr = kd.length() * LAMP; kd.normalize();
    ka.set(0, 1, 0).cross(kd).normalize(); kb.crossVectors(kd, ka);
    traced?.update();                                                                // light bounced off the clay: traced once a frame, shared by every sample
    // The live view fakes bounce with one even ground colour on everything facing down; the traced bounce replaces it.
    const { hemi } = stage.rig, ground = hemi?.groundColor.clone();
    if (traced && hemi) hemi.groundColor.multiplyScalar(0);
    passes.forEach((p, i) => { p.enabled = on[i] && pre.includes(p); });
    composer.renderToScreen = false;
    try {
      for (let i = 0; i < N; i++) {
        const [lx, ly] = sunflower(i, N), [jx, jy] = [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5], [sx, sy] = disc(halton(i + 1, 5), halton(i + 1, 7));
        camera.position.copy(pos).addScaledVector(right, lx * A).addScaledVector(up, ly * A); camera.updateMatrixWorld();
        // Shear the frustum so the focal plane stays exactly where it was, then add the sub-pixel shift.
        camera.projectionMatrix.copy(proj); const e = camera.projectionMatrix.elements;
        e[8] -= e[0] * lx * A / d - 2 * jx / W; e[9] -= e[5] * ly * A / d - 2 * jy / H;
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
        key.position.copy(keyPos).addScaledVector(ka, sx * kr).addScaledVector(kb, sy * kr);
        renderer.shadowMap.needsUpdate = true;                                       // the lamp moved, so its shadow must too (it is only redrawn on request)
        composer.render();
        const m = add.material.uniforms;
        m.tA.value = acc[0].texture; m.tB.value = composer.readBuffer.texture; m.uK.value = i ? 1 : 0; m.uW.value = 1 / N;
        renderer.setRenderTarget(acc[1]); add.render(renderer); acc = [acc[1], acc[0]];
      }
    } finally {
      camera.position.copy(pos); camera.updateMatrixWorld(); camera.projectionMatrix.copy(proj); camera.projectionMatrixInverse.copy(proj).invert();
      key.position.copy(keyPos); bu.aperture.value = ap[0]; bu.maxblur.value = ap[1];
      renderer.shadowMap.needsUpdate = true;
      traced?.off(); if (ground) hemi.groundColor.copy(ground);
    }
    // The average goes through bloom, tone and grade once, exactly as a live frame does.
    copy.material.uniforms.tA.value = acc[0].texture; renderer.setRenderTarget(composer.readBuffer); copy.render(renderer);
    passes.forEach((p, i) => { p.enabled = on[i] && post.includes(p); });
    composer.renderToScreen = true;
    composer.render();
    passes.forEach((p, i) => { p.enabled = on[i]; });
  }
  render.samples = N; render.ready = ready;
  render.dispose = () => { traced?.dispose(); acc.forEach((t) => t.dispose()); add.dispose(); copy.dispose(); add.material.dispose(); copy.material.dispose(); };
  return render;
}

// useFinal(stage, { samples }): every frame drawn from now on is final quality (samples 0 switches it off).
export async function useFinal(stage, { samples = 32, bounce } = {}) {
  stage.final?.dispose?.();
  stage.final = samples > 0 ? finalPass(stage, samples, { bounce }) : null;
  await stage.final?.ready;
  return stage;
}

// still(stage, { samples, width, height, t, type, quality }): one final-quality picture as a Blob (PNG by default).
export async function still(stage, { samples = 64, width, height, t = stage.t, type = 'image/png', quality = 0.95 } = {}) {
  const c = stage.renderer.domElement, was = [c.width, c.height], fin = finalPass(stage, samples), keep = stage.final;
  await fin.ready;
  try {
    if (width && height) stage.size(width, height);
    stage.final = fin; stage.seek(t);
    return await new Promise((ok) => c.toBlob(ok, type, quality));              // toBlob copies the picture now, before it is cleared
  } finally {
    stage.final = keep; fin.dispose();
    if (width && height) stage.size(...was);
    stage.seek(t);
  }
}
