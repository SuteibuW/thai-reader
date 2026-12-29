// Paiboon -> the voice's phonetic letters. "dtà-làat" -> "ta↓.laːt↓"
const Phon = (() => {
  const TONE = { '\u0300': '↓', '\u0302': '↘', '\u0301': '↑', '\u030c': '↗' };
  const INI = [['ng', 'ŋ'], ['ch', 'ʨʰ'], ['dt', 't'], ['bp', 'p'], ['j', 'ʨ'], ['g', 'k'], ['k', 'kʰ'], ['t', 'tʰ'], ['p', 'pʰ'], ['y', 'j'], ...'dbmnrlsfhw'.split('').map(c => [c, c])];
  const V = { a: 'a', i: 'i', 'ʉ': 'ɯ', u: 'u', e: 'e', 'ɛ': 'ɛ', o: 'o', 'ɔ': 'ɔ', 'ə': 'ɤ' }, FIN = [['ng', 'ŋ'], ['k', 'k'], ['t', 't'], ['p', 'p'], ['m', 'm'], ['n', 'n'], ['s', 't'], ['f', 'p'], ['l', 'n'], ['i', 'j'], ['o', 'w'], ['u', 'w']];
  function syl(s, last) {
    const d = s.normalize('NFD'), t = TONE[d.match(/[\u0300-\u0302\u030c]/)?.[0]] || '→', m = d.replace(/[\u0300-\u036f]/g, '').match(/^([^aiʉueɛoɔə]*)(ia|ʉa|ua|aa|ii|ʉʉ|uu|ee|ɛɛ|oo|ɔɔ|əə|[aiʉueɛoɔə])(.*)$/); if (!m) return '';
    let c = m[1], out = ''; while (c) { const h = INI.find(x => c.startsWith(x[0])); if (!h) { c = c.slice(1); continue } out += h[1]; c = c.slice(h[0].length) }
    const v = m[2], w = /^(ia|ʉa|ua)$/.test(v) ? V[v[0]] + 'a' : V[v[0]] + (v.length > 1 ? 'ː' : ''), f = m[3] ? FIN.find(x => m[3].startsWith(x[0]))?.[1] || '' : v.length === 1 && last ? 'ʔ' : '';
    return (out || 'ʔ') + w + f + t;
  }
  const word = p => { const S = p.split('-').filter(Boolean); return S.map((s, i) => syl(s, i === S.length - 1)).filter(Boolean).join('.') };
  return { word };
})();

// The built-in Thai voice. It reads the same Paiboon the page shows, tones included, and slows down properly.
const Voice = (() => {
  const VOCAB = {",":3,".":4," ":16,"ʨ":21,"a":43,"b":44,"d":46,"e":47,"f":48,"h":50,"i":51,"j":52,"k":53,"l":54,"m":55,"n":56,"o":57,"p":58,"r":60,"s":61,"t":62,"u":63,"w":65,"ɔ":76,"ə":83,"ɛ":86,"ɯ":110,"ŋ":112,"ɤ":140,"ʔ":148,"ː":158,"ʰ":162,"↓":169,"→":171,"↗":172,"↘":173,"↑":170}, abs = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, new URL(v, document.baseURI).href]));
  let going, W, n = 0, onP = () => { }, ctx, playing = []; const wait = new Map(), cache = new Map();
  const viaWorker = F => new Promise((ok, no) => {
    const w = new Worker(F.worker); w.onerror = e => { e.preventDefault?.(); no(new Error('worker')) };
    w.onmessage = ({ data: m }) => { if (m.p != null) return onP(m.p); if (m.ready) { W = w; return ok((ph, speed, longer) => new Promise((y, x) => { const id = ++n; wait.set(id, [y, x]); w.postMessage({ id, ph, speed, longer }) })) } if (m.id) { const [y, x] = wait.get(m.id); wait.delete(m.id); m.err ? x(new Error(m.err)) : y(m.a) } else no(new Error(m.err)) };
    w.postMessage({ files: F, vocab: VOCAB });
  });
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s) });
  const viaPage = async F => { await script(F.ort); await script(F.worker); await VoiceCore.init(F, VOCAB, p => onP(p)); return VoiceCore.run };
  let up = false;
  const warm = () => going ||= (async () => { const F = abs(window.VOICE_FILES); let run; try { run = await viaWorker(F) } catch { run = await viaPage(F) } up = true; return run })().catch(e => { going = null; throw e });
  async function make(ph, speed, longer = 1) { const k = speed.toFixed(2) + '/' + longer + ph; if (!cache.has(k)) { const a = await (await warm())(ph, speed, longer); if (cache.size > 60) cache.delete(cache.keys().next().value); cache.set(k, a) } return cache.get(k) }
  // Must be called straight from the click, so the browser lets sound through later
  const unlock = () => { try { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state !== 'running') ctx.resume() } catch { } };
  function stop() { for (const s of playing) try { s.stop() } catch { } playing = [] }
  // jobs: [{ph, speed, gap}] played one after another, each made while the one before is heard
  async function play(jobs, live, prog) {
    onP = p => live() && !up && prog(p); if (!up) prog(0); let at = 0, last = Promise.resolve();
    for (const j of jobs) { const a = await make(j.ph, j.speed, j.longer); if (!live()) return; prog(null); unlock(); const b = ctx.createBuffer(1, a.length, 24000); b.copyToChannel(a, 0); const s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); at = Math.max(ctx.currentTime + .05, at); s.start(at); at += b.duration + (j.gap || 0); playing.push(s); last = new Promise(r => { s.onended = r; setTimeout(r, (at - ctx.currentTime) * 1000 + 1500) }) }
    await last;
  }
  return { warm, play, stop, unlock, get ready() { return up } };
})();

// Numbers in words, since the voice only knows sounds
const thaiNumber = s => {
  s = Dict.digits(s).replace(/,/g, ''); const D = 'ศูนย์ หนึ่ง สอง สาม สี่ ห้า หก เจ็ด แปด เก้า'.split(' '), P = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน']; const [w, f] = s.split('.');
  const upTo = (t, tail) => { let o = ''; [...t].forEach((c, i) => { const p = t.length - 1 - i; if (c === '0') return; o += p === 1 && c === '1' ? 'สิบ' : p === 1 && c === '2' ? 'ยี่สิบ' : p === 0 && c === '1' && (tail || /[1-9]/.test(t.slice(0, -1))) ? 'เอ็ด' : D[c] + P[p] }); return o };
  if (w.length > 12 || /^0\d/.test(w)) return [...s.replace('.', '')].map(c => D[c]).join(' '); const hi = w.length > 6 ? upTo(w.slice(0, -6)) + 'ล้าน' : ''; return (hi + upTo(w.slice(-6), !!hi) || D[0]) + (f ? 'จุด' + [...f].map(c => D[c]).join('') : '');
};
