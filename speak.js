// Reads Thai aloud for a learner: slowly, and one word at a time on request. The built-in voice is used unless the browser has a natural Thai one.
const Speak = (() => {
  const syn = window.speechSynthesis; let list = [], cl = null, clThai = false, asking = null, on = () => { }, run = 0, busyC = false, used = '', tell = () => { };
  // natural: Edge's online voices and enhanced phone voices. basic: the old voice that comes with Windows, hard to follow at speed
  const kind = v => /natural|enhanced|premium|neural|online/i.test(v.name) ? 'natural' : /pattara|espeak/i.test(v.name) ? 'basic' : 'plain';
  const RANK = { natural: 0, plain: 1, claude: 2, basic: 3 };
  const RATE = { natural: [.78, .6], plain: [.7, .55], basic: [.6, .5], claude: [.8, .7] }, SPEED = { slower: .82, slow: 1, normal: 1.28 };   // [phrase, single words]
  const scan = () => { list = (syn?.getVoices() || []).filter(v => /^th\b|^th[-_]/i.test(v.lang)).sort((a, b) => RANK[kind(a)] - RANK[kind(b)]) };
  scan(); syn?.addEventListener?.('voiceschanged', scan);
  const useClaude = () => asking ||= (async () => { try { cl = window.claude ? await window.claude.use('tts') : null; if (cl) { const L = await cl.languages?.().catch(() => null); clThai = !L || L.includes('th') } } catch { cl = null } asking = null; return !!cl })();
  const voices = () => { scan(); return list };
  const pause = ms => new Promise(r => setTimeout(r, ms));
  // Long passages are spoken a stretch at a time, because some browsers fall silent partway through
  function parts(t, max) { const out = []; let s = ''; for (const w of t.split(/(?<=\s)/)) { if (s && s.length + w.length > max) { out.push(s); s = '' } s += w } if (s.trim()) out.push(s); return out.map(x => x.trim()).filter(Boolean) }
  // The words of a phrase, with ๆ said as the word it repeats
  async function words(t) { const out = []; for (const b of await Dict.split(t).catch(() => [])) { if (b.t === 'ๆ') { if (out.length) out.push(out.at(-1)) } else if (b.th || /[0-9๐-๙A-Za-z]/.test(b.t)) out.push(b.t) } return out }
  function hush() { run++; Voice.stop(); tell(null); try { syn?.cancel() } catch { } if (busyC) { busyC = false; cl?.stop().catch(() => { }) } }
  const stop = () => { hush(); on(false) };
  function choose(pick) {
    const own = list.find(v => v.name === pick); if (own) return own; if (pick === 'claude' && cl) return 'claude';
    return pick !== 'clear' && list[0] && kind(list[0]) === 'natural' ? list[0] : 'clear';
  }
  async function say(text, { step, pick, speed, ruby } = {}) {
    Voice.unlock(); const t = Dict.norm(text).replace(/\s+/g, ' ').trim(); if (!t) return; hush(); const id = ++run, live = () => id === run; on(true); scan();
    if (pick === 'claude' && asking) await Promise.race([asking, pause(3000)]); 
    let W = step ? await words(t) : []; const single = step && W.length < 2; if (single) W = []; if (!live()) return;
    const v = choose(pick), f = SPEED[speed] || 1;
    try {
      if (v === 'clear') try { await clear(t, step, ruby, f, live) } catch (e) { if (!live()) return; tell(null); console.warn('Thai voice', e); const o = list[0] || (cl ? 'claude' : null); if (!o) throw { code: 'novoice' }; if (o === 'claude') await claude(t, W, single, f); else await local(t, W, single, f, o, live, id) }
      else if (v === 'claude') try { await claude(t, W, single, f) } catch (e) { if (!live()) return; if (!list[0] || !['unavailable', 'upstream_error', 'rate_limited'].includes(e?.code)) throw e; await local(t, W, single, f, list[0], live, id) }
      else await local(t, W, single, f, v, live, id);
    } catch (e) { if (!live()) return; on(false); if (e?.code !== 'stopped') throw e; return }
    if (live()) on(false);
  }
  // ---- the built-in voice: speech from the Paiboon on the page, or from the dictionary where there is none
  const PACE = { slower: [.52, .58], slow: [.64, .68], normal: [1, .95] };   // [phrase, one word]
  async function sounds(t, ruby) {
    const out = [], add = async s => { for (const b of await Dict.split(s)) if (b.r) out.push(Phon.word(b.r)); else if (/^[0-9๐-๙][0-9๐-๙,.]*$/.test(b.t)) await add(thaiNumber(b.t)); else if (/\s/.test(b.t)) out.push('') };
    if (ruby && ruby.map(x => x[0]).join('').replace(/\s/g, '') === t.replace(/\s/g, '')) for (const [a, r] of ruby) { if (r && r !== a) out.push(r.split(/\s+/).map(Phon.word).join(' ')); else await add(a) } else await add(t); return out;   // '' marks a pause
  }
  async function clear(t, step, ruby, f, live) {
    used = 'clear'; const S = await sounds(t, ruby), W = S.filter(Boolean); if (!W.length) throw new Error('nothing to say'); const [phrase, word] = PACE[SPEED_NAME(f)], one = W.length < 2, jobs = [];
    if (step && !one) for (const ph of W) jobs.push({ ph, speed: word, longer: 1.15, gap: .6 });
    else if (one) jobs.push({ ph: W[0], speed: word, longer: step ? 1.8 : 1 });
    else { let c = []; const end = () => { if (c.length) jobs.push({ ph: c.join(' '), speed: phrase, gap: .22 }); c = [] }; for (const x of S) { if (!x || c.length >= 14) end(); if (x) c.push(x) } end() }
    await Voice.play(jobs, live, p => live() && tell(p));
  }
  const SPEED_NAME = f => Object.keys(SPEED).find(k => SPEED[k] === f) || 'slow';
  async function claude(t, W, single, f) {
    used = 'claude'; busyC = true; const [a, b] = RATE.claude, rate = Math.max(.7, (single || W.length ? b : a) * f), o = { language: 'th', rate };
    try { if (W.length) for (let i = 0; i < W.length; i += 100) await cl.speak(W.slice(i, i + 100).map(text => ({ text, language: 'th', rate, gapBeforeMs: 450 })), o); else for (const p of parts(t, 1800)) await cl.speak(p, o) } finally { busyC = false }
  }
  async function local(t, W, single, f, v, live, id) {
    const k = used = kind(v), rate = RATE[k][single || W.length ? 1 : 0] * f;
    for (const p of W.length ? W : parts(t, 120)) { if (!live()) return; await device(p, v, rate, id); if (live()) await pause(W.length ? 380 : 120) }
  }
  const device = (t, voice, rate, id) => new Promise((ok, no) => {
    const u = new SpeechSynthesisUtterance(t); u.voice = voice; u.lang = voice.lang; u.rate = rate; let begun = false;
    const end = f => x => { clearTimeout(late); f(x) }, late = setTimeout(() => { if (!begun && id === run) { syn.cancel(); no({ code: 'silent' }) } }, 8000);
    u.onstart = () => begun = true; u.onend = end(ok); u.onerror = e => /cancel|interrupt/.test(e.error) ? end(ok)() : end(no)({ code: e.error }); window.__u = u; syn.speak(u);
  });
  return { say, stop, voices, words, kind, useClaude, get claude() { return !!cl }, get used() { return used }, set onchange(f) { on = f }, set onload(f) { tell = f } };
})();
