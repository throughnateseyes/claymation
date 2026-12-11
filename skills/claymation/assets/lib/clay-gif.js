// clay-gif.js: a looping GIF of the scene, for a README or a message, where video does not play by itself.
// Runs in the page with nothing to install: one palette of 256 colours for the whole loop, a light dither, LZW.
//   const blob = await gif(stage, { seconds: 5, from: 10, width: 480 });
// 12 frames a second is the clay's own rate, so a GIF loses no motion. Keep it short and small: 5 s at 480 wide is about 3 MB.

export async function gif(stage, { seconds = Math.min(6, stage.duration), from = 0, fps = 12, width = 480, dither = 1, onProgress } = {}) {
  const src = stage.renderer.domElement, w = Math.round(width), h = Math.round(width * src.height / src.width), n = Math.max(1, Math.round(seconds * fps));
  const cv = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = cv.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  const was = stage.playing, frames = []; stage.playing = false;
  for (let i = 0; i < n; i++) {                                                          // photograph every frame, scaled down
    stage.seek(from + i / fps); g.drawImage(src, 0, 0, w, h); frames.push(g.getImageData(0, 0, w, h).data);
    onProgress?.(i / n * 0.7); if (i % 6 === 5) await new Promise((r) => setTimeout(r));
  }
  stage.playing = was;

  // one palette for the loop: median cut over a 15-bit histogram of every frame
  const hist = new Uint32Array(32768);
  for (const d of frames) for (let p = 0; p < d.length; p += 8) hist[(d[p] >> 3) << 10 | (d[p + 1] >> 3) << 5 | d[p + 2] >> 3]++;
  const all = []; for (let c = 0; c < 32768; c++) if (hist[c]) all.push(c);
  const ch = (c, k) => (c >> (10 - 5 * k)) & 31;
  const measure = (list) => { let wt = 0, k = 0, range = -1; for (let j = 0; j < 3; j++) { let lo = 31, hi = 0; for (const c of list) { const v = ch(c, j); if (v < lo) lo = v; if (v > hi) hi = v; } if (hi - lo > range) { range = hi - lo; k = j; } } for (const c of list) wt += hist[c]; return { list, wt, k, range }; };
  const boxes = [measure(all)];
  while (boxes.length < 256) {
    let b = null; for (const x of boxes) if (x.range > 0 && (!b || x.wt * x.range > b.wt * b.range)) b = x;   // split the box that holds the most picture
    if (!b) break;
    b.list.sort((p, q) => ch(p, b.k) - ch(q, b.k));
    let acc = 0, cut = 1; for (let i = 0; i < b.list.length - 1; i++) { acc += hist[b.list[i]]; cut = i + 1; if (acc >= b.wt / 2) break; }
    boxes.splice(boxes.indexOf(b), 1, measure(b.list.slice(0, cut)), measure(b.list.slice(cut)));
  }
  const pal = new Uint8Array(768);
  boxes.forEach((b, i) => { let r = 0, gg = 0, bl = 0; for (const c of b.list) { const wt = hist[c]; r += ch(c, 0) * wt; gg += ch(c, 1) * wt; bl += ch(c, 2) * wt; } const to8 = (v) => Math.round(v / b.wt * 255 / 31); pal.set([to8(r), to8(gg), to8(bl)], i * 3); });
  const near = new Uint8Array(32768);                                                    // every 15-bit colour to its nearest palette entry
  for (let c = 0; c < 32768; c++) { const r = ch(c, 0) * 8.226, gg = ch(c, 1) * 8.226, bl = ch(c, 2) * 8.226; let best = 0, bd = 1e9; for (let i = 0; i < boxes.length; i++) { const dr = r - pal[i * 3], dg = gg - pal[i * 3 + 1], db = bl - pal[i * 3 + 2], d = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11; if (d < bd) { bd = d; best = i; } } near[c] = best; }

  // write the file
  let buf = new Uint8Array(1 << 20), at = 0;
  const need = (k) => { if (at + k > buf.length) { const b2 = new Uint8Array(Math.max(buf.length * 2, at + k)); b2.set(buf); buf = b2; } };
  const put = (...b) => { need(b.length); for (const x of b) buf[at++] = x; }, put16 = (v) => put(v & 255, v >> 8);
  put(71, 73, 70, 56, 57, 97); put16(w); put16(h); put(0xf7, 0, 0); need(768); buf.set(pal, at); at += 768;
  put(0x21, 0xff, 11, 78, 69, 84, 83, 67, 65, 80, 69, 50, 46, 48, 3, 1, 0, 0, 0);       // loop forever
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], amp = 9 * dither, delay = Math.max(2, Math.round(100 / fps)), idx = new Uint8Array(w * h);
  frames.forEach((d, fi) => {
    for (let y = 0, p = 0, q = 0; y < h; y++) for (let x = 0; x < w; x++, p += 4, q++) {  // a fixed dither pattern breaks up banding in skies and stays still between frames
      const o = (BAYER[(y & 3) << 2 | (x & 3)] / 15 - 0.5) * amp, cl = (v) => (v < 0 ? 0 : v > 255 ? 255 : v) >> 3;
      idx[q] = near[cl(d[p] + o) << 10 | cl(d[p + 1] + o) << 5 | cl(d[p + 2] + o)];
    }
    put(0x21, 0xf9, 4, 4); put16(delay); put(0, 0, 0x2c); put16(0); put16(0); put16(w); put16(h); put(0, 8);
    // LZW, codes packed low bit first into blocks of up to 255 bytes
    const block = new Uint8Array(255); let bn = 0, cur = 0, bits = 0, size = 9, next = 258, table = new Map(), prefix = idx[0];
    const flush = () => { if (!bn) return; need(bn + 1); buf[at++] = bn; buf.set(block.subarray(0, bn), at); at += bn; bn = 0; };
    const emit = (code) => { cur |= code << bits; bits += size; while (bits >= 8) { block[bn++] = cur & 255; cur >>>= 8; bits -= 8; if (bn === 255) flush(); } };
    emit(256);
    for (let i = 1; i < idx.length; i++) {
      const c = idx[i], key = prefix << 8 | c, code = table.get(key);
      if (code !== undefined) { prefix = code; continue; }
      emit(prefix);
      if (next === 4096) { emit(256); next = 258; size = 9; table = new Map(); }
      else { if (next >= 1 << size) size++; table.set(key, next++); }
      prefix = c;
    }
    emit(prefix); emit(257); if (bits > 0) { block[bn++] = cur & 255; } flush(); put(0);
    onProgress?.(0.7 + (fi + 1) / frames.length * 0.3);
  });
  put(0x3b);
  return new Blob([buf.subarray(0, at)], { type: 'image/gif' });
}
