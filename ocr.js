// Turns a picture of a Thai page into text on this device, with Tesseract. The picture is cleaned first: shadows out, tilt straightened.
const Ocr = (() => {
  let w, stopIt, tell = () => { };
  const lib = () => self.Tesseract ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'tesseract.min.js'; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('missing')) }; document.head.append(s) });
  const here = f => new URL(f, location.href).href;
  const start = () => w ||= (async () => { await lib(); tell({ load: .05 }); const k = await Tesseract.createWorker('tha', 1, { workerPath: here('worker.min.js'), corePath: here('tesseract-core-simd-lstm.wasm.js'), langPath: here('.').replace(/\/$/, ''), gzip: true, workerBlobURL: false, logger: m => { if (m.status === 'recognizing text') tell({ read: .1 + .8 * m.progress }); else tell({ load: { 'loading tesseract core': .1, 'initializing tesseract': .5, 'loading language traineddata': .5 + .4 * m.progress, 'initializing api': .95 }[m.status] || .1 }) } }); await k.setParameters({ preserve_interword_spaces: '1' }); return k })().catch(e => { w = null; throw e });

  const canvas = (a, b) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(a)); c.height = Math.max(1, Math.round(b)); return [c, c.getContext('2d', { willReadFrequently: true })] };
  function grey(src, W, H) { const [, g] = canvas(W, H); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data, o = new Float32Array(W * H); for (let i = 0; i < o.length; i++) o[i] = d[i * 4] * .299 + d[i * 4 + 1] * .587 + d[i * 4 + 2] * .114; return o }
  // slide a window along rows, then columns
  function pass(a, W, H, r, max) { for (const [n, m, s, t] of [[H, W, 1, W], [W, H, W, 1]]) { const line = new Float32Array(m); for (let i = 0; i < n; i++) { for (let j = 0; j < m; j++) line[j] = a[i * t + j * s]; if (max) for (let j = 0; j < m; j++) { let v = 0; for (let k = Math.max(0, j - r), e = Math.min(m - 1, j + r); k <= e; k++) if (line[k] > v) v = line[k]; a[i * t + j * s] = v } else { let sum = 0, c = 0; for (let k = 0; k <= Math.min(r, m - 1); k++) { sum += line[k]; c++ } for (let j = 0; j < m; j++) { a[i * t + j * s] = sum / c; if (j + r + 1 < m) { sum += line[j + r + 1]; c++ } if (j - r >= 0) { sum -= line[j - r]; c-- } } } } } }
  async function prepare(blob) {
    const bmp = await createImageBitmap(blob), k = 2200 / Math.max(bmp.width, bmp.height), W = Math.round(bmp.width * k), H = Math.round(bmp.height * k), w4 = W >> 2, h4 = H >> 2;
    const px = grey(bmp, W, H), bg = grey(bmp, w4, h4); pass(bg, w4, h4, 6, true); for (let i = 0; i < 3; i++) pass(bg, w4, h4, 9);
    const hist = new Uint32Array(256);
    for (let y = 0; y < H; y++) { const fy = Math.min(h4 - 1.001, Math.max(0, (y + .5) / 4 - .5)), y0 = fy | 0, b = fy - y0; for (let x = 0; x < W; x++) { const fx = Math.min(w4 - 1.001, Math.max(0, (x + .5) / 4 - .5)), x0 = fx | 0, a = fx - x0, q = y0 * w4 + x0, p = (bg[q] * (1 - a) + bg[q + 1] * a) * (1 - b) + (bg[q + w4] * (1 - a) + bg[q + w4 + 1] * a) * b, v = Math.min(255, px[y * W + x] / Math.max(p, 1) * 255); px[y * W + x] = v; hist[v | 0]++ } }
    let lo = 0, n = 0; while (lo < 200 && (n += hist[lo]) < W * H * .015) lo++;
    const [c, g] = canvas(W, H), im = g.createImageData(W, H); for (let i = 0; i < px.length; i++) { const v = Math.max(0, Math.min(255, (px[i] - lo) / (235 - lo) * 255)); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255 } g.putImageData(im, 0, 0);
    // the tilt at which the lines of print stand out most sharply
    const sw = Math.round(W * .33), sh = Math.round(H * .33), sm = grey(c, sw, sh); let best = -1, ang = 0; const dots = []; for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) if (sm[y * sw + x] < 140) dots.push(x, y);
    for (let a = -6; a <= 6.01; a += .25) { const t = Math.tan(a * Math.PI / 180), rows = new Float32Array(sh * 2); for (let i = 0; i < dots.length; i += 2) { const y = Math.round(dots[i + 1] + (dots[i] - sw / 2) * t) + (sh >> 1); if (y >= 0 && y < rows.length) rows[y]++ } let s = 0; for (let i = 1; i < rows.length; i++) s += (rows[i] - rows[i - 1]) ** 2; if (s > best * 1.001) { best = s; ang = a } }
    if (Math.abs(ang) < .2) return c; const [r, q] = canvas(W, H); q.fillStyle = '#fff'; q.fillRect(0, 0, W, H); q.translate(W / 2, H / 2); q.rotate(ang * Math.PI / 180); q.drawImage(c, -W / 2, -H / 2); return r;
  }
  // น้ำ is the word it most often misreads
  const clean = s => Dict.norm(s.replace(/\s+/g, ' ')).replace(/้้า/g, '้ำ').replace(/แม่(น้า|นำ|นํ้า)/g, 'แม่น้ำ').trim(), dens = l => l.t.replace(/\s/g, '').length / Math.max(1, l.x1 - l.x0), mid = a => [...a].sort((x, y) => x - y)[a.length >> 1] || 0;
  // marks read as if they were letters: loose signs with few real words among them
  const junk = l => { const w = l.t.split(' '), real = w.filter(x => /[ก-ฮA-Za-z][ก-๎A-Za-z]/.test(x) || /^\d{2,}$/.test(x)).join('').length, n = l.t.replace(/\s/g, '').length; return n > 3 && w.length > 2 && real < n * .5 };
  async function read(blob, prog) {
    tell = prog; let no; const halted = new Promise((_, f) => no = f); stopIt = () => no({ code: 'cancelled' });
    return Promise.race([halted, (async () => {
      const k = await start().catch(() => { throw new Error('The page reader could not be downloaded. Check your connection and try again.') }); prog({ read: .03 }); const c = await prepare(blob); prog({ read: .1 });
      const { data } = await k.recognize(c, {}, { blocks: true, text: false }), groups = [];
      for (const b of data.blocks || []) { const L = b.paragraphs.flatMap(p => p.lines).map(l => ({ t: clean(l.text), x0: l.bbox.x0, y0: l.bbox.y0, x1: l.bbox.x1, y1: l.bbox.y1, conf: l.confidence })).filter(l => l.t); if (L.length) groups.push(L) }
      const long = groups.flat().filter(l => l.t.length > 8), md = mid(long.map(dens)), mh = mid(long.map(l => l.y1 - l.y0));
      // On a tilted page the marks above the letters can be taken for a line of their own. Read those two lines again as one.
      const all = groups.flatMap((L, g) => L.map(l => Object.assign(l, { g })));
      for (let i = 0; i + 1 < all.length; i++) {
        const a = all[i], b = all[i + 1]; if (!(dens(a) < md * .6 && dens(b) > md * .6 && Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > .5 * Math.min(a.x1 - a.x0, b.x1 - b.x0) && b.y0 - a.y1 < mh * .5 && b.y0 > a.y0)) continue;
        const x0 = Math.max(0, Math.min(a.x0, b.x0) - 12), y0 = Math.max(0, a.y0 - 8), x1 = Math.min(c.width, Math.max(a.x1, b.x1) + 12), y1 = Math.min(c.height, b.y1 + 8), [q, g] = canvas(x1 - x0 + 40, y1 - y0 + 40); g.fillStyle = '#fff'; g.fillRect(0, 0, q.width, q.height); g.drawImage(c, x0, y0, x1 - x0, y1 - y0, 20, 20, x1 - x0, y1 - y0);
        await k.setParameters({ tessedit_pageseg_mode: '7' }); const r = await k.recognize(q); await k.setParameters({ tessedit_pageseg_mode: '3' }); all.splice(i, 2, { ...b, x0: x0 + 12, y0: a.y0, x1: x1 - 12, t: clean(r.data.text) || b.t, conf: r.data.confidence }); prog({ read: .92 });
      }
      const out = [];
      for (let g = 0; g < groups.length; g++) {
        const L = all.filter(l => l.g === g && l.conf > 25 && /[ก-ฮA-Za-z0-9๐-๙]/.test(l.t) && !junk(l)); if (!L.length) continue;
        const size = l => (l.x1 - l.x0) / Math.max(1, l.t.replace(/[ัิ-ฺ็-๎]/g, '').length), ms = mid(long.map(size)) || size(L[0]);
        out.push({ L: L.map(l => ({ t: l.t, s: l.x0, e: l.x1, c: l.y0, f: ms * 1.9, big: l.t.length > 3 && size(l) > ms * 1.22 && l.y1 - l.y0 > mh * 1.12 })), med: ms * 1.9 });
      }
      const flat = out.flatMap(g => g.L); for (const l of [flat[0], flat.at(-1)]) if (l && /^[\-–—\s\d๐-๙]{1,8}$/.test(l.t)) for (const g of out) g.L = g.L.filter(x => x !== l);
      const P = []; for (const g of out) if (g.L.length) P.push(...Importer.paras(g).P);
      return P.filter(Boolean);
    })()]);
  }
  const stop = () => { stopIt?.(); const k = w; w = null; k?.then(x => x.terminate()).catch(() => { }) };
  return { read, stop, prepare };
})();
