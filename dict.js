// Thai dictionary: finds the words in a line of Thai, their Paiboon readings, and their Thai and English meanings.
// words = every headword as "word|reading|cost|other readings|1 if the reading was worked out by rule"; a lower cost is a commoner word.
const Dict = (() => {
  const N = 32, shards = {}, W = new Map(), SY = new Map(); let maxW = 1;
  const { words: WORDS, syl: SYL, shard: SHARD } = window.DICT_FILES;
  const load = async url => {
    const r = await fetch(url); if (!r.ok) throw new Error('missing'); const b = await r.arrayBuffer(), h = new Uint8Array(b, 0, 2);
    return h[0] === 31 && h[1] === 139 ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).json() : new Response(b).json();
  };
  let ready;
  const start = () => ready ||= (async () => {
    const [w, s] = await Promise.all([load(WORDS), load(SYL)]);
    for (const l of w) { const [t, r, c, a, e] = l.split('|'); W.set(t, { r, c: +c / 10, a: a ? a.split(',') : [], e: !!e }); if (t.length > maxW) maxW = t.length }
    for (const l of s) { const [t, r, c] = l.split('|'); SY.set(t, { r, c: +c / 10 }) }
  })().catch(e => { ready = null; throw e });
  start().catch(() => { });
  const hash = k => { let h = 0; for (const c of k) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % N };
  const entry = async w => { const i = hash(w); return ((await (shards[i] ||= load(SHARD(i)).catch(() => { delete shards[i]; return {} }))))[w] };

  // ---- text. Old Thai PDFs keep marks at private codes; ำ and แ are often stored as two characters.
  const PUA = { '\uF700': 'ฐ', '\uF701': 'ิ', '\uF702': 'ี', '\uF703': 'ึ', '\uF704': 'ื', '\uF705': '่', '\uF706': '้', '\uF707': '๊', '\uF708': '๋', '\uF709': '์', '\uF70A': '่', '\uF70B': '้', '\uF70C': '๊', '\uF70D': '๋', '\uF70E': '์', '\uF70F': 'ญ', '\uF710': 'ั', '\uF711': 'ํ', '\uF712': '็', '\uF713': '่', '\uF714': '้', '\uF715': '๊', '\uF716': '๋', '\uF717': '์', '\uF718': 'ุ', '\uF719': 'ู', '\uF71A': 'ฺ' };
  const tidy = s => s.replace(/[\uF700-\uF71A]/g, c => PUA[c]).replace(/\u00a0/g, ' ');      // one character for one
  // The same text in standard spelling, with the place each character came from
  function view(text) {
    const t = tidy(text), out = [], map = [];
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (/[\u200b-\u200d\u2060\ufeff\u00ad]/.test(c)) continue;
      if (c === 'เ' && t[i + 1] === 'เ') { out.push('แ'); map.push(i); i++; continue }
      if (c === 'า' && out.at(-1) === 'ํ') { out[out.length - 1] = 'ำ'; continue }
      if (c === 'า' && /[่-๋]/.test(out.at(-1) || '') && out.at(-2) === 'ํ') { out[out.length - 2] = out.at(-1); map[map.length - 2] = map.at(-1); out[out.length - 1] = 'ำ'; continue }
      if (/[ัิ-ฺ]/.test(c) && /[่-๋]/.test(out.at(-1) || '')) { out.splice(-1, 0, c); map.splice(-1, 0, map.at(-1)); map[map.length - 1] = i; continue }
      out.push(c); map.push(i);
    }
    map.push(t.length); return { s: out.join(''), map };
  }
  const norm = s => view(s.normalize('NFC')).s.replace(/ +(?=[ัำิ-ฺ็-๎])/g, '');
  const digits = s => s.replace(/[๐-๙]/g, c => c.charCodeAt(0) - 0xE50);

  // ---- finding words: the cheapest way to cut the run into known words
  const TH = /[\u0E01-\u0E3A\u0E40-\u0E4E]/, joins = /[ะ-ฺๅ็-๎]/, lead = /[เ-ไ]/;
  const edge = (s, i) => i <= 0 || i >= s.length || !(joins.test(s[i]) || lead.test(s[i - 1]) || s[i + 1] === '์' || /[ิุ]/.test(s[i + 1] || '') && s[i + 2] === '์');
  function cut(s, T, cap, miss, more, ban) {
    const n = s.length, best = new Float64Array(n + 1).fill(Infinity), from = new Int32Array(n + 1), kind = new Uint8Array(n + 1), ok = Array.from({ length: n + 1 }, (_, i) => edge(s, i)); best[0] = 0;
    for (let i = 0; i < n; i++) {
      if (best[i] === Infinity || !ok[i]) continue;
      for (let j = i + 1; j <= Math.min(n, i + cap); j++) { if (!ok[j]) continue; const p = s.slice(i, j), w = p === ban ? null : T.get(p); if (w && best[i] + w.c < best[j]) { best[j] = best[i] + w.c; from[j] = i; kind[j] = 1 } }
      let j = i + 1; while (j < n && !ok[j]) j++; const c = best[i] + (s[i] === '.' ? 3 : s[i] === 'ๆ' ? 1 : i && kind[i] === 2 ? more : miss); if (c < best[j]) { best[j] = c; from[j] = i; kind[j] = s[i] === '.' || s[i] === 'ๆ' ? 1 : 2 }
    }
    const out = []; for (let j = n; j > 0; j = from[j]) { if (kind[j] === 2 && out.length && !out[0].k && out[0].s === j) out[0].s = from[j]; else out.unshift({ s: from[j], e: j, k: kind[j] === 1 }) } return { out, cost: best[n] };
  }
  const memo = new Map();
  function tokens(s) {   // [{s,e,th}] over the whole string
    if (memo.has(s)) return memo.get(s); const out = [];
    for (const m of s.matchAll(/[\u0E01-\u0E3A\u0E40-\u0E4E]+(?:\.[\u0E01-\u0E3A\u0E40-\u0E4E]+)*\.?|[A-Za-zÀ-ɏ0-9๐-๙]+(?:[.,'’\-][A-Za-zÀ-ɏ0-9๐-๙]+)*/gu)) {
      if (!TH.test(m[0])) { out.push({ s: m.index, e: m.index + m[0].length, th: false }); continue }
      for (const t of cut(m[0], W, maxW, 16, 5).out) if (m[0].slice(t.s, t.e) !== '.') out.push({ s: m.index + t.s, e: m.index + t.e, th: true });
    }
    if (memo.size > 400) memo.clear(); memo.set(s, out); return out;
  }
  // A reading for a name or new word, from its syllables
  function guess(s) {
    s = s.replace(/[.\s]/g, ''); if (!s) return ''; const r = cut(s, SY, 12, 40, 40).out, t = r.map(x => SY.get(s.slice(x.s, x.e))?.r).filter(Boolean);
    return r.every(x => x.k) ? t.join('-') : '';
  }
  const reading = w => { const x = W.get(w); return x?.r ? { r: x.r, a: x.a, e: x.e } : TH.test(w) && w !== 'ๆ' ? { r: guess(w), a: [], e: true } : { r: '', a: [], e: false } };

  async function lookup(raw) {
    await start(); let w = norm(raw).trim(); if (!w || w.length > 60) return [];
    let d = await entry(w); if (!d && / /.test(w)) d = await entry(w = w.replace(/ /g, '')); if (!d && /[ๆฯ]$/.test(w)) d = await entry(w = w.replace(/\s*[ๆฯ]$/, '')); if (!d) return [];
    const r = reading(w); return [{ head: w, read: r.r, alts: r.a, est: r.e, pos: d[0] || '', en: d[1] || [], th: d[2] || [], cl: d[3] || [], syn: d[4] || [] }];
  }
  // The word around a tapped character
  async function wordAt(text, at) {
    await start(); const v = view(text); let i = v.map.findIndex((m, k) => m <= at && at < v.map[k + 1]); if (i < 0) return null;
    const t = tokens(v.s).find(t => t.s <= i && i < t.e); if (!t) return null; const w = v.s.slice(t.s, t.e);
    return { s: v.map[t.s], e: v.map[t.e], hits: t.th ? await lookup(w) : [] };
  }
  // A phrase cut into words: [{t, th, r}] covering every character
  async function split(raw) {
    await start(); const s = norm(raw), out = []; let at = 0, last = '';
    for (const t of tokens(s)) { if (t.s > at) out.push({ t: s.slice(at, t.s) }); const w = s.slice(t.s, t.e), r = t.th ? w === 'ๆ' ? last : reading(w).r : ''; out.push({ t: w, th: t.th, r }); if (t.th) last = r.replace(/^yàang-/, ''); at = t.e }
    if (at < s.length) out.push({ t: s.slice(at) }); return out;
  }
  // The pieces of a compound such as โรง + พยาบาล, only when their readings add up to the reading of the whole
  function pieces(w) {
    if (!W.get(w)?.r || w.length < 4) return []; const p = cut(w, W, maxW, 40, 40, w).out.map(x => w.slice(x.s, x.e)); if (p.length < 2 || p.some(x => !W.get(x)?.r || x.length < 2)) return [];
    const flat = s => s.replace(/nám/g, 'náam'); return flat(p.map(x => W.get(x).r).join('-')) === flat(W.get(w).r) ? p : [];
  }
  const segments = t => { if (!W.size) return null; const v = view(t), S = [0, t.length]; for (const x of tokens(v.s)) S.push(v.map[x.s], v.map[x.e]); return S };
  const isWord = s => W.has(norm(s).trim());

  // Thai marks a pause with a space, not a full stop. First the stretch between spaces, then the whole paragraph.
  function around(all, s, e) {
    const t = tidy(all), stop = i => /[.!?…\n]/.test(t[i]) && !/[ก-๛]/.test(t[i + 1] || '') || t[i] === ' ' && !/^ ?ๆ/.test(t.slice(i)) && !(/\d/.test(t[i - 1] || '') || /\d/.test(t[i + 1] || '')) && !/[(“"‘]/.test(t[i - 1] || '');
    let a = s, b = e; while (a > 0 && !stop(a - 1)) a--; while (b < t.length && !stop(b)) b++;
    return t.slice(a, b).trim() === t.slice(s, e).trim() ? { s: 0, e: t.length } : { s: a, e: b };
  }
  // "กิน[gin]ข้าว[kâao]" from Claude -> pairs that match the highlighted text. The dictionary's reading wins unless the word has several.
  const paiboon = r => r.normalize('NFC').trim().replace(/\s+/g, '-').replace(/[ɯü]/g, 'ʉ').replace(/ŋ/g, 'ng').replace(/ʔ/g, '');
  function parseRuby(raw, surface) {
    const src = norm(surface), s = norm(raw), out = []; let at = 0, last = 0;
    const take = (t, r) => {
      const chars = t.replace(/\s/g, ''); if (!chars) return true; let a = at; while (/\s/.test(src[a] || '')) a++; if (a > at) out.push([src.slice(at, a), '']); let k = a;
      for (const c of chars) { while (/\s/.test(src[k] || '')) k++; if (src[k] !== c) return false; k++ }
      const w = src.slice(a, k), d = W.get(w); if (r && d?.r && !d.e && !d.a.includes(r)) r = d.r; out.push([w, r]); at = k; return true;
    };
    for (const m of s.matchAll(/\[([^\]]*)\]/g)) { const pre = s.slice(last, m.index), w = pre.match(/[\u0E01-\u0E4E.]+\s*$/)?.[0] || ''; if (!take(pre.slice(0, pre.length - w.length), '') || !take(w, paiboon(m[1]))) return null; last = m.index + m[0].length }
    if (!take(s.slice(last), '') || /[\u0E01-\u0E4E]/.test(src.slice(at))) return null; if (at < src.length) out.push([src.slice(at), '']);
    return out.some(x => x[1]) ? out : null;
  }
  return { start, lookup, wordAt, split, pieces, segments, isWord, around, reading, parseRuby, tidy, norm, digits };
})();
