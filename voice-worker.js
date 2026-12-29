// Turns phonetic Thai into sound with the MakHamTTS Paradee voice (Apache 2.0). Runs in a worker, or in the page if workers are blocked.
const VoiceCore = (() => {
  let ses, V, F;
  async function get(url, part) { const r = await fetch(url); if (!r.ok) throw new Error('missing ' + url); if (!r.body) return r.arrayBuffer(); const rd = r.body.getReader(), out = []; let n = 0; for (; ;) { const { done, value } = await rd.read(); if (done) break; out.push(value); n += value.length; part(n) } const b = new Uint8Array(n); let at = 0; for (const c of out) { b.set(c, at); at += c.length } return b.buffer }
  async function init(files, vocab, prog) {
    F = files; V = vocab; const got = [0, 0], up = i => n => { got[i] = n; prog(Math.min(1, (got[0] + got[1]) / 19.7e6)) };
    let [wasm, model] = await Promise.all([get(F.wasm, up(0)), get(F.model, up(1))]);
    if (/\.json$/.test(F.model)) { const L = JSON.parse(new TextDecoder().decode(model)).map(atob), b = new Uint8Array(L.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of L) { for (let i = 0; i < x.length; i++) b[at + i] = x.charCodeAt(i); at += x.length } model = b.buffer }   // text form, for hosts that refuse model files
    ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = wasm; ort.env.wasm.wasmPaths = { mjs: F.mjs };
    ses = await ort.InferenceSession.create(model, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  }
  // The voice breathes a little noise around very short words. Keep the speech, with a soft edge on each side.
  function trim(a) {
    const H = 240, n = Math.floor(a.length / H), e = new Float32Array(n); let top = 0; for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < H; j++) s += a[i * H + j] ** 2; e[i] = Math.sqrt(s / H); if (e[i] > top) top = e[i] } if (!top) return a;
    const R = []; for (let i = 0; i < n; i++) if (e[i] > top * .16) { const l = R.at(-1); if (l && i - l[1] <= 3) l[1] = i + 1; else R.push([i, i + 1]) }
    const peak = r => Math.max(...e.subarray(r[0], r[1]));
    while (R.length > 1 && R.at(-1)[1] - R.at(-1)[0] < 28 && peak(R.at(-1)) < top * .62 && R.at(-1)[0] - R.at(-2)[1] >= 3) R.pop();
    while (R.length > 1 && R[0][1] - R[0][0] < 12 && peak(R[0]) < top * .4 && R[1][0] - R[0][1] >= 3) R.shift();
    const b = a.slice(Math.max(0, R[0][0] - 10) * H, Math.min(a.length, (R.at(-1)[1] + 8) * H)), f = Math.min(H * 7, b.length >> 2); for (let i = 0; i < f; i++) { b[i] *= i / f; b[b.length - 1 - i] *= i / f } return b;
  }
  // Draws speech out without changing its pitch, so tones stay true: overlapping slices, each placed where it fits the last one best
  function stretch(a, k) {
    const N = 960, H = N / 2, R = 220, len = Math.floor(a.length * k), o = new Float32Array(len + N), w = Float32Array.from({ length: N }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / N)); let prev = 0;
    for (let out = 0; out < len; out += H) {
      let pos = Math.min(Math.round(out / k), a.length - N - 1); if (pos < 0) break;
      if (out) { const want = prev + H; let best = -Infinity, at = pos; for (let d = -R; d <= R; d += 2) { const p = pos + d; if (p < 0 || p + N >= a.length || want + H >= a.length) continue; let c = 0, e = 1e-9; for (let i = 0; i < H; i += 3) { c += a[p + i] * a[want + i]; e += a[p + i] ** 2 } c /= Math.sqrt(e); if (c > best) { best = c; at = p } } pos = at }
      for (let i = 0; i < N; i++) o[out + i] += a[pos + i] * (out || i >= H ? w[i] : 1); prev = pos;
    }
    return o.subarray(0, len).slice();
  }
  async function run(ph, speed, longer) {
    const ids = [0]; for (const c of ph) if (V[c] !== undefined && ids.length < 509) ids.push(V[c]); ids.push(0);
    const r = await ses.run({ input_ids: new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]), speed: new ort.Tensor('float32', new Float32Array([speed]), [1]) }); const a = trim(Float32Array.from(r[ses.outputNames[0]].data)); return longer > 1 && a.length > 3000 ? stretch(a, longer) : a;
  }
  return { init, run };
})();
if (typeof importScripts === 'function') onmessage = async ({ data: m }) => {
  try {
    if (m.files) { importScripts(m.files.ort); await VoiceCore.init(m.files, m.vocab, p => postMessage({ p })); postMessage({ ready: 1 }) }
    else { const a = await VoiceCore.run(m.ph, m.speed, m.longer); postMessage({ id: m.id, a }, [a.buffer]) }
  } catch (e) { postMessage({ id: m.id, err: String(e?.message || e) }) }
};
