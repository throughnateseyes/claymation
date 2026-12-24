// clay-swing.js: loose things that come along a moment late. A braid, a scarf end, a dog's ear or the bobble on a hat hangs from the body on a soft
// spring: it lags when the body sets off, swings past when it stops, and settles. The people and dogs in clay-props.js have theirs already.
//
//   const tag = loose([0.2, 0.7, 0.2], model([...]), { in: [0, 0, -1] });   kid.body.add(tag);     // hangs from that point. The model is built where it belongs, not at the origin
//
// Nothing to call each frame: the stage does it, once everybody is posed. What a part does now follows from the last second of the film alone, so any
// frame can be asked for in any order and comes out the same. settings.swing: false holds everything still.
import * as THREE from 'three';                                                         // not from claykit.js, which uses this file: the one-file bundle needs an order

const V = () => new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0), BACK = 14, SUB = 4;   // clay frames looked back: by then a swing has died away
// loose(at, object, options): the object in a pivot at `at`. Options:
//   dir    which way it hangs from there ([0, -1, 0]).   len   how long it is (0.3): short things swing wider.   beat  swings a second (2.1)
//   damp   how soon it settles, 0.1 long to 0.6 soon (0.24).   hang  how much it stays plumb when the head tips, 0 to 1 (0.5)
//   give   how much bigger than real life (1.8): clay overacts.   max    the widest swing, radians (0.65).   in    the way to the body it lies against: it stops there instead of going through
export function loose(at, object, { dir = [0, -1, 0], len = 0.3, beat = 2.1, damp = 0.24, hang = 0.5, give = 1.8, max = 0.65, in: wall = null } = {}) {
  const g = new THREE.Group(), o = object?.isObject3D ? object : object[0]; g.position.set(...at); o.position.sub(g.position); g.add(o);
  g.userData.swing = { dir: V().set(...dir).normalize(), len, w: beat * Math.PI * 2, damp, hang, give, max, wall: wall && V().set(...wall).normalize() }; return g;
}

// swing(stage, run): run(t) poses everybody without drawing. Returns after(t), to call when a frame has been posed.
export function swing(stage, run) {
  const parts = [], known = new Set(); let past = [];
  const P = V(), S = V(), Q = new THREE.Quaternion(), R0 = V(), T = V(), D = V(), A = V(), L = V(), Y = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ');
  const find = (ob) => { for (let i = parts.length; i--;) { let o = parts[i]; while (o.parent) o = o.parent; if (o !== stage.scene) { known.delete(parts[i]); parts.splice(i, 1); past = []; } } look(ob); };   // whoever has left the set is let go
  const look = (ob) => ob.traverse((o) => { if (o.userData.swing && !known.has(o)) { known.add(o); parts.push(o); past = []; } });
  const stand = (n) => ({ n, at: parts.map((g) => { g.parent.updateWorldMatrix(true, false); g.parent.matrixWorld.decompose(P, Q, S); return { p: g.position.clone().applyMatrix4(g.parent.matrixWorld), q: Q.clone(), k: Math.abs(S.x) }; }) });
  // where the end of it wants to be: hanging as it was sculpted, a little straighter down when its owner leans
  const rest = (o, p, q, k, out) => { R0.copy(o.dir).applyQuaternion(q); if (o.hang) { E.setFromQuaternion(q); E.x = E.z = 0; T.copy(o.dir).applyQuaternion(Y.setFromEuler(E)); R0.lerp(T, o.hang).normalize(); } return out.copy(R0).multiplyScalar(o.len * k).add(p); };
  const settle = (g, i, fps) => {
    const o = g.userData.swing, x = V(), v = V(), to = V(), was = V(), vt = V(), p = V(), q = new THREE.Quaternion(); let a = past[0].at[i]; rest(o, a.p, a.q, a.k, x); was.copy(x);
    for (let j = 1; j < past.length; j++) {
      const b = past[j].at[i], gap = Math.min(3, past[j].n - past[j - 1].n), dt = gap / fps / SUB;
      if (a.p.distanceTo(b.p) > 0.5 * b.k * gap) { rest(o, b.p, b.q, b.k, x); v.set(0, 0, 0); was.copy(x); a = b; continue; }     // a jump, not a move: it was put somewhere else between two takes
      for (let s = 1; s <= SUB; s++) {
        const u = s / SUB; p.lerpVectors(a.p, b.p, u); q.slerpQuaternions(a.q, b.q, u); rest(o, p, q, b.k, to); vt.subVectors(to, was).divideScalar(dt); was.copy(to);
        A.subVectors(to, x).multiplyScalar(o.w * o.w).addScaledVector(D.subVectors(vt, v), 2 * o.damp * o.w).addScaledVector(v, -0.35 * o.w * 0.2); v.addScaledVector(A, dt); x.addScaledVector(v, dt);
        L.subVectors(x, p); const far = o.len * b.k; if (L.lengthSq() > 1e-9) { L.normalize(); x.copy(p).addScaledVector(L, far); v.addScaledVector(L, -v.dot(L)).addScaledVector(L, vt.dot(L)); }   // it does not stretch
      }
      a = b;
    }
    D.subVectors(x, a.p).normalize().applyQuaternion(Q.copy(a.q).invert());                                                             // as its owner sees it
    if (o.give !== 1) { const w = o.dir.angleTo(D); if (w > 1e-4) D.applyAxisAngle(A.crossVectors(o.dir, D).normalize(), w * (o.give - 1)); }
    if (o.wall) { const into = D.dot(o.wall) - o.dir.dot(o.wall); if (into > 0.02) D.addScaledVector(o.wall, 0.02 - into).normalize(); }
    const wide = o.dir.angleTo(D); if (wide > o.max) D.lerp(o.dir, 1 - o.max / wide).normalize();
    g.quaternion.setFromUnitVectors(o.dir, D);
  };
  const after = (t) => {
    if (!parts.length || stage.options.swing === false || stage.building) return;
    const fps = stage.options.fps, n = Math.floor(t * fps + 1e-6), last = past[past.length - 1]?.n;
    if (n === last && past.length > 1) { past.pop(); past.push(stand(n)); }                                                          // the same clay frame again
    else if (n === last + 1 || (stage.playing && n > last && n - last < 5)) past.push(stand(n));
    else if (stage.playing) past = [stand(n)];                                                                                       // live: never run a game's rules twice
    else { past = []; for (let m = Math.max(0, n - BACK); m < n; m++) { run(m / fps); past.push(stand(m)); } if (past.length) run(t); past.push(stand(n)); }
    while (past.length > BACK + 1) past.shift();
    parts.forEach((g, i) => settle(g, i, fps));
  };
  return { find, after, parts };
}
