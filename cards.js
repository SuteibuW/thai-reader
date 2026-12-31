// Flash cards. Every book has its own deck, and every deck has two separate sides to study: Thai on the front, or English
// on the front. For each side a word, phrase or sentence has three cards (red, yellow, green), and every card moves
// through the schedule on its own. Nothing answered on one side changes the other.
const Cards = (() => {
  const MIN = 6e4, HOUR = 36e5, DAY = 864e5;
  const AGAIN = 2 * MIN, PASSED = [3 * MIN, 5 * MIN, 10 * MIN, 30 * MIN, HOUR, DAY, 3 * DAY, 5 * DAY, 10 * DAY, 15 * DAY, 30 * DAY];
  // A card is {s: passes in a row, due: time, a: 1 while its last answer was "Again"}
  const fresh = now => [0, 1, 2].map(() => ({ s: 0, due: now, a: 0 }));
  const wait = c => PASSED[Math.min(c.s, PASSED.length - 1)];
  // Studied early, a card that is waiting a day or longer keeps its step and its date when it is passed: that is only practice.
  // Shorter waits, and the last 20% of a long one, count as normal. "Again" always starts the card over.
  const on = c => c.a || !c.s ? 0 : PASSED[c.s - 1], practice = (c, now) => on(c) >= DAY && c.due - now > on(c) * .2;
  const answer = (c, ok, now) => ok && practice(c, now) ? c : ok ? { s: Math.min(c.s + 1, PASSED.length), due: now + wait(c), a: 0 } : { s: 0, due: now + AGAIN, a: 1 };
  const NAMES = ['Red', 'Yellow', 'Green'], KEY = { th: 'c', en: 'e' }, SIDE = { th: 'Thai', en: 'English' };   // item.c: Thai-front cards, item.e: English-front cards
  const f1 = (n, u) => `${n} ${u}${n === 1 ? '' : 's'}`;
  const span = ms => ms < HOUR ? f1(Math.max(1, Math.round(ms / MIN)), 'minute') : ms < DAY ? f1(Math.round(ms / HOUR), 'hour') : f1(Math.round(ms / DAY), 'day');
  const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return s < 3600 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : span(ms) };

  // H: helpers from app.js. run: the session of each side. S: the one on screen. ahead: cards done early on each side during this visit
  let H, deck = null, load = null, run = {}, ahead = {}, S = null, side = 'th', list = false, dirty = false, tick, from, opener;
  const $ = id => document.getElementById(id);

  // ---- decks
  async function open(book) {
    if (deck?.book === book) return deck;
    if (load?.book !== book) { const p = Store.getCards(book).then(l => (deck = { book, side: H.side(book), items: new Map(l.map(i => [i.t, i])) })).finally(() => { if (load === p) load = null }); p.book = book; load = p }
    return load;
  }
  const all = (d, m) => [...d.items.values()].flatMap(i => i[KEY[m]].map((c, k) => ({ i, k, c })));
  const due = m => { const now = Date.now(); return deck ? all(deck, m).filter(x => x.c.due <= now).length : 0 };
  // The shelf shows when a book is ready to study without loading its deck. A side counts once it has been used or chosen.
  const sum = d => { const nx = {}; for (const m of ['th', 'en']) { const a = all(d, m); if (a.length && (a.some(x => x.c.s || x.c.a) || m === d.side)) nx[m] = Math.min(...a.map(x => x.c.due)) } return Store.patch(d.book, { fc: { n: d.items.size, nx: d.items.size ? Math.min(...Object.values(nx)) : 0 } }).catch(() => { }) };
  const content = l => ({ t: l.t, ruby: l.ruby || null, read: l.read || '', en: l.en || '', senses: l.senses || [], parts: l.en || l.senses?.length ? [] : l.parts || [] });

  // ---- the button in the definition panel
  function look(l) {
    const b = $('lCard'), d = deck?.book === l.book ? deck : null, has = d?.items.has(l.t); l.card = !!has;
    b.hidden = !l.book || l.t.length > 600; b.disabled = !d || !has && !(l.en || l.senses?.length || l.parts?.length);
    b.textContent = has ? 'Remove from flash cards' : 'Add to flash cards'; b.classList.toggle('in', !!has);
    if (!d && l.book && !l.asked) { l.asked = 1; open(l.book).then(() => H.current() === l && look(l), () => { if (H.current() === l) b.textContent = 'Flash cards could not be loaded' }) }
  }
  const dropped = new Map();   // taking a card out and putting it straight back keeps its progress
  async function toggle() {
    const l = H.current(), d = deck; if (!l || d?.book !== l.book) return; const k = d.book + '/' + l.t, old = d.items.get(l.t), now = Date.now();
    if (old) { d.items.delete(l.t); dropped.set(k, old) } else { const was = dropped.get(k); d.items.set(l.t, { ...content(l), ...(was?.own ? { en: was.en, senses: [], parts: [], own: 1 } : {}), at: now, c: was?.c || fresh(now), e: was?.e || fresh(now) }) }
    look(l);
    try { old ? await Store.delCard(d.book, l.t) : await Store.setCard(d.book, d.items.get(l.t)); await sum(d) }
    catch (e) { if (old) d.items.set(l.t, old); else d.items.delete(l.t); if (H.current() === l) look(l); H.note(e.message) }
  }
  // A definition that arrives, or is explained again, after the card was made is copied to the card. English the person wrote stays.
  function update(l) { const d = deck, i = d?.book === l.book && d.items.get(l.t); if (!i) return; const n = content(l); if (i.own || !n.en && i.en) { delete n.en; delete n.senses; delete n.parts } Object.assign(i, n); Store.setCard(d.book, i).catch(() => { }) }

  // ---- what a card says in English
  const english = i => i.senses.length ? [...(i.en && !i.senses.includes(i.en) ? [i.en] : []), ...i.senses] : i.en ? i.en.split('\n').filter(s => s.trim()) : [];
  const hideThai = s => s.replace(/[ก-๛]+/g, '…');   // a few definitions mention the Thai word itself
  const lines = (L, cls = '') => L.length > 1 ? H.el('ol', { className: cls }, ...L.map(s => H.el('li', { textContent: s }))) : H.el('p', { className: cls, textContent: L[0] || 'No English meaning yet. Add one under All cards.' });

  // ---- study session
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a };
  async function study(book) {
    from = $('read').hidden ? 'home' : 'read'; opener = document.activeElement; H.leave(); $(from).hidden = true; $('study').hidden = false; $('sTitle').textContent = book.title; S = null; run = {}; ahead = { th: new Set(), en: new Set() }; list = false; side = book.ff === 'en' ? 'en' : 'th'; head(); face(H.el('p', { className: 'soft', textContent: 'Opening your flash cards…' }));
    deck = deck?.book === book.id && from === 'read' ? deck : null;   // from the shelf, read again in case another device was used
    try { await open(book.id) } catch (e) { return face(H.el('h2', { textContent: 'Your flash cards could not be loaded' }), H.el('p', { textContent: e.message }), H.el('button', { className: 'go', textContent: 'Try again', onclick: () => { $('study').hidden = true; $(from).hidden = false; study(book) } })) }
    if ($('study').hidden) return; deck.side = side; begin();
  }
  function begin() {
    const now = Date.now(), L = all(deck, side).filter(x => x.c.due <= now || x.c.a);
    start(mix(L));
  }
  // red cards first, then yellow, then green, so the same word does not come up three times in a row
  const mix = L => [0, 1, 2].flatMap(k => shuffle(L.filter(x => x.k === k)));
  function start(L) { S = run[side] = { m: KEY[side], left: L, total: L.length, done: 0, cur: null, back: false, undo: null }; next() }
  // "Continue studying": the next cards before their time, soonest first. x.now marks a card that was brought forward.
  const BATCH = 30, key = x => x.k + x.i.t;
  function early() {
    const did = ahead[side]; if (due(side)) return begin();
    const L = all(deck, side).sort((a, b) => a.c.due - b.c.due); let n = L.filter(x => !did.has(key(x))); if (!n.length) { did.clear(); n = L }
    start(n.slice(0, BATCH).map(x => ({ ...x, now: true })));
  }
  // While cards answered "Again" are waiting: take the cards that are ready into this session, or else bring the waiting ones forward
  function goOn() {
    const now = Date.now(), has = new Set(S.left.map(key)), L = all(deck, side).filter(x => x.c.due <= now && !has.has(key(x)));
    if (L.length) { S.left.push(...mix(L)); S.total += L.length } else { S.left.sort((a, b) => card(a).due - card(b).due); for (const x of S.left.slice(0, BATCH)) x.now = true }
    next();
  }
  // Each side keeps its own session, so changing over and back carries on where it was
  function turn(m) {
    if (!deck || m === side) return; side = deck.side = m; dirty = true; Store.patch(deck.book, { ff: m }).catch(() => { });
    S = run[m]; if (!S || !S.left.length) return begin(); S.back = false; if (S.cur) draw(); else next();
  }
  const card = x => x.i[S.m][x.k], put = (x, c) => x.i[S.m] = x.i[S.m].map((o, k) => k === x.k ? c : o);
  function next() {
    S.back = false; const now = Date.now(), last = S.undo?.x.i, ready = S.left.filter(x => x.now || card(x).due <= now);
    // cards answered "Again" come back as soon as their two minutes are up
    S.cur = ready.find(x => card(x).a && x.i !== last) || ready.find(x => x.i !== last) || ready[0] || null; draw();
  }
  function rate(ok) {
    const x = S?.cur; if (!x || !S.back) return; const was = card(x), now = Date.now(), k = key(x), did = ahead[side], add = was.due > now && !did.has(k);
    put(x, answer(was, ok, now)); S.undo = { x, was, ok, at: S.left.indexOf(x), now: x.now, add: add && k }; x.now = false; if (add) did.add(k);
    if (ok) { S.left.splice(S.undo.at, 1); S.done++ }
    save(x.i); next();
  }
  function undo() { const u = S.undo; if (!u) return; put(u.x, u.was); if (u.ok) { S.left.splice(u.at, 0, u.x); S.done-- } u.x.now = u.now; if (u.add) ahead[side].delete(u.add); S.undo = null; S.cur = u.x; S.back = true; save(u.x.i); draw() }
  const save = i => { dirty = true; Store.setCard(deck.book, i).catch(e => H.note('Your last answer was not saved. ' + e.message)) };
  const face = (...k) => $('sMain').replaceChildren(H.el('div', { className: 'msg' }, ...k));
  function head() {
    const on = S && S.total && !list; $('sBar').hidden = !on; $('sCount').textContent = on ? `${S.done} of ${S.total} passed` : ''; if (on) $('sBar').firstChild.style.width = S.done / S.total * 100 + '%';
    $('sUndo').hidden = !S?.undo || list; $('sList').hidden = !deck?.items.size; $('sList').textContent = list ? 'Back to study' : 'All cards'; $('sSide').hidden = !S || !deck?.items.size || list; sides();
  }
  const sides = () => { for (const [id, m] of [['sTh', 'th'], ['sEn', 'en']]) { const n = due(m); $(id).ariaPressed = side === m; $(id).textContent = `${SIDE[m]} on front${n ? ` (${n})` : ''}`; $(id).ariaLabel = `${SIDE[m]} on the front, ${f1(n, 'card')} ready` } };
  function draw() {
    clearInterval(tick); H.hush(); head(); const { el } = H; if (list) return listing();
    if (S.cur) return show();
    if (dirty) { dirty = false; sum(deck) }
    if (!deck.items.size) return face(el('h2', { textContent: 'No flash cards yet' }), el('p', { textContent: 'While reading this book, look up a word, phrase or sentence, then choose “Add to flash cards” in the definition box. Each one gives you three cards to study.' }));
    // Nothing to show right now: rest, or go on. The timer stays, and the button says how many cards are ready once some are.
    const again = S.left.length, at = Math.min(...(again ? S.left.map(x => card(x).due) : all(deck, side).map(x => x.c.due))), h = el('h2'), t = el('p', { className: 'time' }), b = el('button', { className: 'go', onclick: again ? goOn : early });
    const f = () => {
      const now = Date.now(), r = due(side); sides(); if (again && at <= now) { clearInterval(tick); return next() }
      h.textContent = again ? again === 1 ? '1 card is coming back' : `${again} cards are coming back` : r ? r === 1 ? 'A card is ready' : 'More cards are ready' : 'You’re all caught up!';
      t.textContent = again ? clock(at - now) : r ? `${f1(r, 'card')} ready` : 'Next card in ' + clock(at - now); b.textContent = r ? `Study ${f1(r, 'card')} now` : again ? 'Continue now' : 'Continue studying';
    };
    const say = again ? `You chose “Again” for ${again === 1 ? 'it' : 'them'}. Would you like to rest, or continue now?` : `${S.total ? `You passed ${S.total === 1 ? 'the card' : `all ${S.total} cards`} with ${SIDE[side]} on the front.` : `These are the cards with ${SIDE[side]} on the front.`} Would you like to rest, or continue studying?`;
    face(h, el('p', { textContent: say }), t, el('div', { className: 'row', style: 'justify-content:center' }, el('button', { textContent: 'Rest', onclick: rest }), b),
      el('p', { className: 'soft', textContent: 'If you study early, “Passed” is only practice for cards waiting 1 day or longer, unless they are nearly due. “Again” always sends a card back to the beginning.' }));
    tick = setInterval(f, 500); f();
  }
  function show() {
    const { el } = H, x = S.cur, i = x.i, n = i.t.replace(/[ัิ-ฺ็-๎]/g, '').length, size = n <= 4 ? 'xl' : n <= 10 ? 'l' : n <= 24 ? 'm' : 's', c = el('div', { className: 'fc c' + x.k, tabIndex: -1 }), box = el('div', { className: 'fw' }, c);
    c.setAttribute('role', 'group'); c.ariaLabel = `${NAMES[x.k]} card, ${S.back ? 'back' : 'front'}`;
    const word = ruby => el('div', { className: 'w ' + size, lang: 'th' }, ...(ruby ? H.ruby(i.ruby || [[i.t, i.read]]) : [i.t])), en = english(i), gloss = en.length ? en : i.parts.map(p => p[3]).filter(Boolean);
    if (!S.back) { // only the Thai, or only the English
      c.classList.add('front'); c.append(side === 'th' ? word(false) : lines(gloss.map(hideThai), 'eng' + (gloss.join('').length > 90 ? ' many' : ''))); box.append(el('button', { className: 'flip', textContent: 'Show answer', onclick: flip })); c.onclick = flip;
    } else {
      const ok = el('small'); c.append(word(true), H.say(i.t, i.ruby));
      c.append(side === 'th' ? el('div', { className: 'defs' }, ...(en.length || !i.parts.length ? [lines(en)] : i.parts.map(p => el('p', {}, el('b', { lang: 'th', textContent: p[0] }), ' ', el('span', { className: 'pb', lang: 'th-Latn', textContent: p[1] || '' }), ' ' + (p[3] || ''))))) : el('div', { className: 'gap' }));
      c.append(el('div', { className: 'rate' }, el('button', { className: 'ag', onclick: () => rate(false) }, 'Again', el('small', { textContent: span(AGAIN) })), el('button', { className: 'ok', onclick: () => rate(true) }, 'Passed', ok)));
      const f = () => { const o = card(x), now = Date.now(); ok.textContent = practice(o, now) ? `practice, still due in ${span(o.due - now)}` : span(wait(o)) }; f(); clearInterval(tick); if (x.now) tick = setInterval(f, 500);
    }
    $('sMain').replaceChildren(box); $('sMain').scrollTop = 0; c.focus({ preventScroll: true });
  }
  const flip = () => { if (S?.cur && !S.back) { S.back = true; show() } };
  // ---- every card in the deck
  function listing() {
    const { el } = H, now = Date.now(), L = el('div', { className: 'deck' }, el('h2', { textContent: `${deck.items.size} in this deck` }), el('p', { className: 'soft', textContent: 'The times show when each red, yellow and green card is due next.' }));
    for (const i of [...deck.items.values()].sort((a, b) => b.at - a.at)) {
      const en = english(i), txt = (en.length ? en : i.parts.map(p => p[3]).filter(Boolean)).join('; '), p = el('p', { className: 'en', textContent: txt || 'No English meaning yet' });
      const it = el('div', { className: 'it' }, el('b', { lang: 'th' }, ...H.ruby(i.ruby || [[i.t, i.read]])), el('span', { className: 'acts' }, el('button', { className: 'bare', textContent: 'Edit English', onclick: e => edit(i, p, e.target) }), el('button', { className: 'bare', textContent: 'Remove', ariaLabel: 'Remove ' + i.t.slice(0, 20), onclick: e => drop(i, e.target) })), p);
      for (const m of ['th', 'en']) it.append(el('p', { className: 'chips' }, el('span', { textContent: SIDE[m] + ' on front' }), ...i[KEY[m]].map((c, k) => el('span', { className: 'chip c' + k, title: NAMES[k] + ' card', textContent: c.due <= now ? 'now' : span(c.due - now) }))));
      L.append(it);
    }
    $('sMain').replaceChildren(L);
  }
  function edit(i, p, b) {
    const { el } = H, en = english(i), a = el('textarea', { value: (en.length ? en : i.parts.map(x => x[3]).filter(Boolean)).join('\n'), ariaLabel: 'English for ' + i.t.slice(0, 20), rows: 3 });
    const box = el('div', { className: 'ed' }, a, el('button', { className: 'go', textContent: 'Save', onclick: async () => { const old = { en: i.en, senses: i.senses, parts: i.parts, own: i.own || 0 }, v = a.value.split('\n').map(s => s.trim()).filter(Boolean).join('\n'); if (!v) return a.focus(); Object.assign(i, { en: v, senses: [], parts: [], own: 1 }); try { await Store.setCard(deck.book, i); draw() } catch (e) { Object.assign(i, old); H.note(e.message) } } }), el('button', { textContent: 'Cancel', onclick: draw }));
    p.replaceWith(box); b.hidden = true; a.focus();
  }
  async function drop(i, b) {
    if (b.textContent === 'Remove') { b.textContent = 'Remove for good?'; return } const d = deck; b.disabled = true;
    try { await Store.delCard(d.book, i.t) } catch (e) { b.disabled = false; return H.note(e.message) }
    d.items.delete(i.t); dropped.delete(d.book + '/' + i.t); for (const s of Object.values(run)) { const n = s.left.length; s.left = s.left.filter(x => x.i !== i); s.total -= n - s.left.length; if (s.cur?.i === i) s.cur = null; if (s.undo?.x.i === i) s.undo = null }
    sum(d); if (!d.items.size) list = false; if (list) draw(); else next();
  }
  function close() { clearInterval(tick); H.hush(); if (dirty && deck) { dirty = false; sum(deck) } S = null; run = {}; $('study').hidden = true; $(from).hidden = false; H.back(from); opener?.isConnected && opener.focus?.() }

  function rest() { const id = deck.book, home = from === 'home'; close(); if (home) H.read(id) }   // back to the book, also when it was opened from the shelf

  function init(h) {
    H = h; $('lCard').onclick = toggle; $('sBack').onclick = close; $('sUndo').onclick = undo; $('sTh').onclick = () => turn('th'); $('sEn').onclick = () => turn('en');
    $('sList').onclick = () => { if (!S) return; list = !list; if (list || S.cur) draw(); else next() };
    addEventListener('keydown', e => {
      if ($('study').hidden || !S || e.metaKey || e.ctrlKey || e.altKey || e.repeat || /TEXTAREA|INPUT/.test(e.target.tagName)) return; const btn = e.target.closest?.('button');
      if (e.key === 'Escape') close(); else if (list) return; else if ((e.key === ' ' || e.key === 'Enter') && !btn && !S.back) flip(); else if (e.key === '1') rate(false); else if (e.key === '2') rate(true); else return; e.preventDefault();
    });
  }
  // Shelf button text for a book
  const label = b => !b.fc?.n ? 'Study' : b.fc.nx <= Date.now() ? 'Study now' : `Study in ${span(b.fc.nx - Date.now())}`;
  return { init, look, update, study, open, label, forget: () => { deck = null }, get busy() { return !$('study').hidden }, _: { answer, practice, fresh, PASSED, AGAIN } };
})();
