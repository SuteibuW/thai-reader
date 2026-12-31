{
const $ = id => document.getElementById(id);
const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k.filter(x => x != null)); return e };
const ls = { get(k, d) { try { return JSON.parse(localStorage.getItem('tr-' + k)) ?? d } catch { return d } }, set(k, v) { try { localStorage.setItem('tr-' + k, JSON.stringify(v)) } catch { } } };
const opt = { size: 20, zoom: 1, font: 'loop', voice: '', speed: 'slow', lead: '2.1', tap: true, furi: true, auto: true, ...ls.get('opt', {}) };
const saveOpt = () => ls.set('opt', opt);
if (!opt.clear) { opt.voice = ''; opt.clear = 1; saveOpt() }   // the built-in voice replaces whichever one was chosen before it existed
let books = [], words = new Map(), ready = false;

// ---------- shelf
const COL = ['#0f5c5a', '#8f2541', '#b5791a', '#3b3f8c', '#33363d', '#a8472a', '#5b3a6e', '#2f6b3a'];
const cover = (title, c) => {
  const b = el('button', { className: 'cov', title }); b.style.setProperty('--c', c);
  // a cloth spine woven with the four-petalled ประจำยาม pattern
  b.innerHTML = '<svg viewBox="0 0 15 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M0 0H15V100H0z" fill="#000" fill-opacity=".22"/><g fill="#fff" fill-opacity=".8">' + [5, 20, 35, 50, 65, 80, 95].map(y => `<path d="M7.5 ${y - 5.5}L9 ${y - 1.5}L13 ${y}L9 ${y + 1.5}L7.5 ${y + 5.5}L6 ${y + 1.5}L2 ${y}L6 ${y - 1.5}z"/><circle cx="7.5" cy="${y + 7.5}" r=".8"/>`).join('') + '</g></svg>';
  b.append(el('span', { className: 'slip', lang: 'th', textContent: title })); return b;
};
function drawBooks() {
  const box = $('books'); box.replaceChildren(); $('loading').hidden = ready; if (!ready) return;
  if (!books.length) {
    const t = el('div', {}, el('h2', { textContent: 'Put something on the shelf' }), el('p', { textContent: 'Add a PDF, a photo of a page, a Word file, or text you copied. Several PDFs can become one book. Then tap or highlight anything you do not know to see its Paiboon reading and its meaning in Thai and English, and press Listen to hear it.' }), el('button', { className: 'go', textContent: 'Add reading', onclick: () => openAdd() }));
    const c = cover('หนังสืออ่านไทย', COL[0]); c.tabIndex = -1; box.append(el('div', { className: 'empty' }, c, t)); return;
  }
  const g = el('div', { className: 'shelf' });
  for (const b of [...books].sort((x, y) => (y.opened || 0) - (x.opened || 0))) {
    const c = cover(b.title, COL[b.col % COL.length] || COL[0]); c.onclick = () => openBook(b.id); c.setAttribute('aria-label', 'Read ' + b.title);
    const i = el('i'); i.style.width = (b.n > 1 ? b.pos / (b.n - 1) * 100 : 100) + '%';
    g.append(el('div', { className: 'bk' }, c, el('div', { className: 'bar' }, i), el('div', { className: 'meta' }, el('span', { textContent: b.n > 1 ? `Page ${b.pos + 1} of ${b.n}` : '1 page' }), el('button', { className: 'bare', textContent: '⋯', ariaLabel: 'Details for ' + b.title, onclick: () => bookMenu(b.id) })), studyBtn(b)));
  }
  box.append(g);
}
// "Study in 3 minutes" keeps counting while the shelf is open
setInterval(() => { if (!$('home').hidden) document.querySelectorAll('.st').forEach(s => { const b = books.find(x => x.id === s.dataset.b); if (b) studyLabel(s, b) }) }, 15000);
function studyLabel(s, b) { s.textContent = Cards.label(b); s.classList.toggle('due', !!b.fc?.n && b.fc.nx <= Date.now()); return s }
const studyBtn = b => { const s = el('button', { className: 'st', ariaDescription: b.title, onclick: () => Cards.study(b) }); s.dataset.b = b.id; return studyLabel(s, b) };
function rubyNodes(pairs) { return pairs.map(([a, r]) => r && r !== a ? el('ruby', {}, el('span', { textContent: a }), el('rt', { lang: 'th-Latn', textContent: r })) : document.createTextNode(a)) }
function drawWords() {
  const q = $('wordFind').value.trim().toLowerCase(), L = $('wordList'); L.replaceChildren();
  const list = [...words.values()].filter(w => !q || [w.t, w.read, w.base, w.th, w.en].join(' ').toLowerCase().includes(q)).sort((a, b) => b.at - a.at);
  if (!list.length) L.append(el('p', { className: 'soft', style: 'padding:24px 0', textContent: q ? 'No saved word matches that.' : 'Everything you look up while reading is kept here.' }));
  for (const w of list.slice(0, 300)) L.append(el('div', { className: 'wd' }, el('b', { lang: 'th' }, ...rubyNodes(w.t.length < 40 ? w.ruby || [[w.t, '']] : [[w.t.slice(0, 40) + '…', '']])), el('div', {}, el('p', { lang: 'th', textContent: w.th || '' }), el('p', { textContent: w.en || '' }), el('p', { className: 'soft', textContent: w.from || '' })), sayBtn(w.t), el('button', { className: 'bare', textContent: '×', ariaLabel: 'Remove ' + w.t.slice(0, 20), onclick: () => Store.delWord(w.id) })));
}
const tab = w => { $('books').hidden = w; $('words').hidden = !w; $('tBooks').ariaPressed = !w; $('tWords').ariaPressed = w; if (w) drawWords() };
$('tBooks').onclick = () => tab(false); $('tWords').onclick = () => tab(true); $('wordFind').oninput = drawWords;
document.querySelectorAll('[data-x]').forEach(b => b.onclick = () => b.closest('dialog').close());

let menuId;
function bookMenu(id) { const b = books.find(x => x.id === id); menuId = id; $('bT').value = b.title; $('bErr').hidden = true; $('bDel').textContent = 'Delete book'; $('bInfo').textContent = `${b.n} page${b.n > 1 ? 's' : ''}. Added ${new Date(b.at).toLocaleDateString()}.${b.fc?.n ? ` Its flash cards for ${b.fc.n} item${b.fc.n > 1 ? 's' : ''} will be deleted with it.` : ''}`; $('dBook').showModal() }
const bAct = async f => { try { $('bErr').hidden = true; await f(); $('dBook').close() } catch (e) { $('bErr').textContent = e.message; $('bErr').hidden = false } };
$('bSave').onclick = () => bAct(() => Store.patch(menuId, { title: $('bT').value.trim() || 'Untitled' }));
$('bMore').onclick = () => { $('dBook').close(); openAdd(menuId) };
$('bDel').onclick = () => { if ($('bDel').textContent === 'Delete book') { $('bDel').textContent = 'Delete for good?'; return } bAct(() => Store.delBook(books.find(x => x.id === menuId))) };

// ---------- adding
let files = [], pasteTab = false, stop = null, titled = false;
function openAdd(into) {
  if (!stop) { files = []; titled = false; $('title').value = ''; $('aErr').hidden = true; pasteTab = false }
  $('into').replaceChildren(el('option', { value: '', textContent: 'A new book' }), ...books.map(b => el('option', { value: b.id, textContent: 'The end of ' + b.title }))); $('into').value = into || '';
  drawAdd(); if (!$('dAdd').open) $('dAdd').showModal();
}
function drawAdd() {
  const busy = !!stop, multi = files.length > 1, many = multi && $('many').checked && !$('into').value, has = pasteTab ? !!$('pt').value.trim() : files.length > 0;
  $('aFiles').ariaPressed = !pasteTab; $('aPaste').ariaPressed = pasteTab; $('aFiles').disabled = $('aPaste').disabled = busy;
  $('pFiles').hidden = pasteTab || files.length > 0; $('pList').hidden = pasteTab || !files.length || busy; $('pPaste').hidden = !pasteTab || busy;
  $('how').hidden = !multi || !!$('into').value; $('pInto').hidden = busy || !has || !books.length || many; $('pTitle').hidden = busy || !has || many || !!$('into').value;
  $('aGo').hidden = busy || !has; $('aStop').hidden = $('prog').hidden = !busy;
  $('flHead').textContent = files.length === 1 ? '1 file' : `${files.length} files`; $('flSort').hidden = !multi;
  $('fl').replaceChildren(...files.map((f, i) => { const mv = d => () => { files.splice(i + d, 0, files.splice(i, 1)[0]); drawAdd() }; return el('li', {}, el('em', { textContent: i + 1 }), el('span', { textContent: f.name }), multi ? el('button', { className: 'bare', textContent: '↑', ariaLabel: 'Move up', disabled: !i, onclick: mv(-1) }) : null, multi ? el('button', { className: 'bare', textContent: '↓', ariaLabel: 'Move down', disabled: i === files.length - 1, onclick: mv(1) }) : null, el('button', { className: 'bare', textContent: '×', ariaLabel: 'Remove', onclick: () => { files.splice(i, 1); drawAdd() } })) }));
}
function take(list) {
  const all = [...list], ok = all.filter(Importer.kind), no = all.filter(f => !Importer.kind(f));
  files = files.length ? [...files, ...Importer.sort(ok)] : Importer.sort(ok); pasteTab = false;
  if (!titled && files.length) $('title').value = Importer.guessTitle(files);
  $('aErr').hidden = !no.length; $('aErr').textContent = no.length ? `Left out ${no.map(f => f.name).join(', ')}. Only PDF, picture, .docx and text files can be added.` : ''; drawAdd();
}
$('addBtn').onclick = () => openAdd(); $('file').onchange = e => { take(e.target.files); e.target.value = '' }; $('flMore').onclick = () => $('file').click();
$('flSort').onclick = () => { files = Importer.sort(files); drawAdd() }; $('aFiles').onclick = () => { pasteTab = false; drawAdd() }; $('aPaste').onclick = () => { pasteTab = true; drawAdd(); $('pt').focus() };
$('pt').oninput = () => { ls.set('draft', $('pt').value.slice(0, 200000)); if (!titled) $('title').value = $('pt').value.trim().split('\n')[0].replace(/^# /, '').slice(0, 40); drawAdd() }; $('title').oninput = () => titled = true;
$('into').onchange = $('one').onchange = $('many').onchange = drawAdd;
addEventListener('dragover', e => { e.preventDefault(); $('drop').classList.add('on') }); addEventListener('dragleave', () => $('drop').classList.remove('on'));
addEventListener('drop', e => { e.preventDefault(); $('drop').classList.remove('on'); if (e.dataTransfer.files.length && !stop) { if (!$('dAdd').open) openAdd(); take(e.dataTransfer.files) } });
$('aStop').onclick = () => stop?.abort(new Error('Stopped. Nothing was added.'));
$('aGo').onclick = async () => {
  stop = new AbortController(); $('aErr').hidden = true; const sig = stop.signal, warn = [];
  const prog = (t, x) => { $('progT').textContent = t; $('prog').querySelector('i').style.width = x * 100 + '%' }; prog('Starting', 0);
  const many = files.length > 1 && $('many').checked && !$('into').value && !pasteTab, into = books.find(b => b.id === $('into').value), title = $('title').value.trim() || 'Untitled'; drawAdd();
  let id, done = 0;
  try {
    for (const set of pasteTab ? [null] : many ? files.map(f => [f]) : [files]) {
      const B = set ? await Importer.read(set, prog, sig) : Importer.fromText($('pt').value); warn.push(...B.warn);
      if (into) { await Store.extend(into, B, x => prog('Saving', x)); id = into.id }
      else id = await Store.addBook({ title: many ? Importer.guessTitle(set) : title, col: Math.floor(Math.random() * COL.length), parts: B.parts, toc: B.toc.slice(0, 600) }, B.units, x => prog('Saving', x));
      done++;
    }
    if (pasteTab) { $('pt').value = ''; ls.set('draft', '') }
    stop = null; $('dAdd').close(); files = []; if (warn.length) note(warn[0]); if (!many) { if (into) { delete cache[id]; } await waitBook(id); openBook(id, into ? into.n : 0) }
  } catch (e) { stop = null; if (done) files = files.slice(done); $('aErr').textContent = e?.message || 'That file could not be added.'; $('aErr').hidden = false; drawAdd() }
};
const waitBook = async id => { for (let i = 0; i < 50 && !books.find(b => b.id === id); i++) await new Promise(r => setTimeout(r, 100)) };
let noteT; const note = (t, keep) => { $('note').textContent = t; $('note').hidden = false; clearTimeout(noteT); if (!keep) noteT = setTimeout(() => $('note').hidden = true, 8000) };

// ---------- reading
let bk = null, cur = 0, mode = 'text', unit = null, cache = {}, draw = 0;
const locate = (b, i) => { let k = 0; while (k < b.blocks.length - 1 && i >= b.blocks[k]) i -= b.blocks[k++]; return [k, i] };
async function block(b, k) { const c = cache[b.id] ||= {}; if (!c[k]) c[k] = Store.getBlock(b.id, k).catch(e => { delete c[k]; throw e }); return c[k] }
async function getUnit(b, i) { const [k, j] = locate(b, i); return (await block(b, k))[j] }
async function setUnit(b, i, v) { const [k, j] = locate(b, i), bl = await block(b, k); Object.assign(bl[j], v); await Store.setBlock(b.id, k, bl) }
const wantOCR = u => u.s === 'scan';
async function openBook(id, at) {
  const b = books.find(x => x.id === id); if (!b) return;
  bk = b; mode = 'text'; $('home').hidden = true; $('read').hidden = false; $('bkTitle').textContent = b.title; closeLook(); applyOpt(); Cards.open(id).catch(() => { });
  await show(Math.min(at ?? b.pos ?? 0, b.n - 1)); Store.patch(id, { opened: Date.now() }).catch(() => { });
}
$('back').onclick = () => { flush(); if (ocr) ocr.ctl.abort(); bk = null; pdfOpen?.then(p => p.pdf.destroy()).catch(() => { }); pdfOpen = null; $('read').hidden = true; $('home').hidden = false; closeLook(); drawBooks() };
let posT; const flush = () => { if (posT) { clearTimeout(posT); posT = null; Store.patch(bk.id, { pos: cur }).catch(() => { }) } };
async function show(i, keep) {
  const id = ++draw, b = bk; if (cur !== i) { clearTimeout(posT); posT = setTimeout(() => { posT = null; Store.patch(b.id, { pos: i }).catch(() => { }) }, 1500) }
  cur = i; $('slide').max = b.n; $('slide').value = i + 1; $('where').textContent = `${i + 1} / ${b.n}`; $('prev').disabled = !i; $('next').disabled = i >= b.n - 1;
  $('foot').hidden = b.n < 2;
  try { const u = await getUnit(b, i); if (id !== draw) return; unit = u } catch (e) { if (id === draw) { unit = null; $('stage').replaceChildren(ask(e.message, 'Try again', () => show(i))) } return }
  const hasPage = unit.a >= 0; $('modes').hidden = !hasPage; const m = hasPage ? mode : 'text'; $('mText').ariaPressed = m === 'text'; $('mPage').ariaPressed = m === 'page'; $('pbBtn').hidden = m === 'page';
  $('pick').hidden = true; const y = $('stage').scrollTop;
  if (m === 'page') await drawPage(id); else drawText();
  if (id === draw) { $('stage').scrollTop = keep ? y : 0; if (i + 1 < b.n) getUnit(b, i + 1).catch(() => { }) }
}
const ask = (t, btn, fn, wait) => el('div', { className: 'ask' }, el('p', { textContent: t, className: wait ? 'wait' : '' }), btn ? el('button', { className: 'go', textContent: btn, onclick: fn }) : null);
function drawText() {
  const st = $('stage'); st.replaceChildren();
  if (wantOCR(unit)) {
    const busy = ocr?.i === cur && ocr.b === bk.id;
    if (busy) st.append(ask('Reading the words on this page', 'Stop', () => ocr.ctl.abort(), true));
    else if (unit.err || !opt.auto) st.append(ask(unit.err || 'This page is a picture. Turn it into text to change its size and look words up.', 'Turn into text', () => { delete unit.err; readPage(cur) }));
    else { readPage(cur); return }
    return;
  }
  const box = el('div', { id: 'text', lang: 'th' }); if (!unit.p.length) { box.append(el('p', { className: 'soft', lang: 'en', textContent: unit.ocr ? 'No words were found on this page. If it does have words, see that the photo is upright and in focus.' : 'This page has no words on it.' })); if (unit.ocr) box.append(el('button', { textContent: 'Read this page again', onclick: () => $('oRedo').click() })) }
  const marks = opt.furi ? [...words.values()].filter(w => w.t.length <= 24 && w.ruby) : [];
  for (const p of unit.p) { const h = p.startsWith('# '), t = h ? p.slice(2) : p; box.append(el(h ? 'h3' : 'p', {}, ...marked(t, marks))) }
  st.append(box);
}
// Words already looked up get their furigana, only where they stand as whole words
function marked(t, marks) {
  const hit = marks.filter(w => t.includes(w.t)); if (!hit.length) return [t];
  const cut = Dict.segments(t), S = cut && new Set(cut), used = [];
  hit.sort((a, b) => b.t.length - a.t.length);
  for (const w of hit) for (let i = t.indexOf(w.t); i >= 0; i = t.indexOf(w.t, i + w.t.length)) { const e = i + w.t.length; if (S && !(S.has(i) && (S.has(e) || w.t.length > 2))) continue; if (used.every(u => e <= u[0] || i >= u[1])) used.push([i, e, w]) }
  used.sort((a, b) => a[0] - b[0]); const out = []; let at = 0;
  for (const [i, e, w] of used) { if (i > at) out.push(t.slice(at, i)); out.push(el('span', { className: 'k' + (look?.t === w.t ? ' now' : '') }, ...rubyNodes(w.ruby))); at = e }
  if (at < t.length) out.push(t.slice(at)); return out;
}

// original page
let pdfOpen = null;
async function partPdf(a) { if (pdfOpen?.key !== a) { pdfOpen?.then(p => p.pdf.destroy()).catch(() => { }); const p = Store.getFile(a).then(async f => ({ pdf: await Importer.openPdf(new Uint8Array(await f.arrayBuffer())) })); p.key = a; pdfOpen = p; p.catch(() => { if (pdfOpen === p) pdfOpen = null }) } return (await pdfOpen).pdf }
async function drawPage(id) {
  const st = $('stage'), part = bk.parts[unit.a], u = unit; if (!st.querySelector('#pg')) st.replaceChildren(ask('Opening the page', null, null, true));
  try {
    const W = Math.max(280, st.clientWidth - 32), pg = el('div', { id: 'pg' });
    if (part.k === 'img') { const url = URL.createObjectURL(await Store.getFile(part.a)), im = el('img', { src: url, alt: 'Original page' }); await im.decode(); URL.revokeObjectURL(url); const w = Math.min(W, 900) * opt.zoom; im.style.width = w + 'px'; pg.append(im) }
    else {
      const p = await (await partPdf(part.a)).getPage(u.n + 1), v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: Math.min(W, 900) / v0.width * opt.zoom }), dpr = Math.min(2, devicePixelRatio || 1), c = el('canvas', { width: v.width * dpr, height: v.height * dpr });
      c.style.width = v.width + 'px'; c.style.height = v.height + 'px'; pg.append(c); await p.render({ canvasContext: c.getContext('2d'), viewport: v, transform: [dpr, 0, 0, dpr, 0, 0] }).promise;
      if (id !== draw) return;
      if (u.s === 'ok' && !u.ocr) { const l = el('div', { className: 'textLayer', lang: 'th' }); l.style.setProperty('--scale-factor', v.scale); pg.append(l); st.replaceChildren(pg); await pdfjsLib.renderTextLayer({ textContentSource: await p.getTextContent(), container: l, viewport: v, textDivs: [] }).promise }
    }
    if (id !== draw) return; st.replaceChildren(pg);
    if (wantOCR(u) || u.ocr) pg.after(el('p', { className: 'soft', style: 'text-align:center;margin:-60px 16px 80px', textContent: 'This page is a picture. Switch to Text to look words up.' }));
  } catch (e) { if (id === draw) st.replaceChildren(ask(e instanceof Error ? e.message : 'The original page could not be opened.', 'Try again', () => show(cur))) }
}

// scanned page -> text
let ocr = null;
async function pageImage(b, u) {
  const part = b.parts[u.a]; if (part.k === 'img') return Store.getFile(part.a);
  const p = await (await partPdf(part.a)).getPage(u.n + 1), v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: 2200 / Math.max(v0.width, v0.height) }), c = el('canvas', { width: v.width, height: v.height });
  await p.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; return new Promise(r => c.toBlob(r, 'image/jpeg', .9));
}

async function readPage(i, quiet) {
  if (ocr) return; const b = bk, u = await getUnit(b, i); if (!wantOCR(u) || ocr || bk?.id !== b.id) return;
  const me = ocr = { b: b.id, i, ctl: new AbortController() }, here = () => bk?.id === b.id && cur === i; if (here() && mode === 'text') drawText();
  try {
    me.ctl.signal.addEventListener('abort', () => Ocr.stop());
    const stopped = new Promise((_, no) => me.ctl.signal.addEventListener('abort', () => no({ code: 'cancelled' })));
    const show1 = x => { const w = $('stage').querySelector('.wait'); if (w && here()) w.textContent = x.read ? `Reading the words on this page, ${Math.round(x.read * 100)}%` : `Getting the page reader ready. This download happens only once. ${Math.round(x.load * 100)}%` };
    const p = await Promise.race([pageImage(b, u).then(img => Ocr.read(img, show1)), stopped]);
    ocr = null; await setUnit(b, i, { p, s: 'ok', ocr: 2 });
  } catch (e) {
    ocr = null; const c = e?.code;
    u.err = c === 'cancelled' ? 'Stopped. This page is still a picture.' : e instanceof Error ? e.message : 'This page could not be read. You can still see the original page.';
    if (quiet && !here()) delete u.err; if (here() && mode === 'text') drawText(); return;
  }
  if (here()) { if (mode === 'text') drawText() } 
  if (bk?.id !== b.id || !opt.auto) return;
  // get one page ahead of the reader, starting with the page in view
  for (const j of [cur, cur + 1]) if (j < b.n) { const n = await getUnit(b, j).catch(() => null); if (n && wantOCR(n) && !n.err) { if (mode === 'text') readPage(j, j !== cur); return } }
}

// controls
const turn = d => { if (bk && cur + d >= 0 && cur + d < bk.n) { closeLook(); goTo(cur + d) } };
async function goTo(i) { await show(i); if (opt.auto && mode === 'text' && !ocr && bk && i + 1 < bk.n && unit && !wantOCR(unit)) readPage(i + 1, true) }
$('prev').onclick = () => turn(-1); $('next').onclick = () => turn(1); $('slide').oninput = e => $('where').textContent = `${e.target.value} / ${bk.n}`; $('slide').onchange = e => { closeLook(); goTo(e.target.value - 1) };
addEventListener('keydown', e => { if (!bk || Cards.busy || document.querySelector('dialog[open]') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return; if (e.key === 'ArrowRight' || e.key === 'PageDown') turn(1); else if (e.key === 'ArrowLeft' || e.key === 'PageUp') turn(-1); else if (e.key === 'Escape') closeLook(); else return; e.preventDefault() });
$('studyBtn').onclick = () => Cards.study(bk);
$('mText').onclick = () => { mode = 'text'; closeLook(); show(cur) }; $('mPage').onclick = () => { mode = 'page'; closeLook(); show(cur) };
const inPage = () => mode === 'page' && unit?.a >= 0;
const size = d => { if (inPage()) { opt.zoom = Math.min(4, Math.max(.5, +(opt.zoom + d * .25).toFixed(2))); show(cur, true) } else { opt.size = Math.min(56, Math.max(14, opt.size + d * (opt.size >= 28 ? 4 : 2))); applyOpt() } saveOpt() };
$('less').onclick = () => size(-1); $('more').onclick = () => size(1);
function applyOpt() { const s = $('read').style; s.setProperty('--fs', opt.size + 'px'); s.setProperty('--lh', opt.lead); s.setProperty('--rf', `var(--${opt.font})`); $('oFont').value = opt.font; $('oSpeed').value = opt.speed; $('oLead').value = opt.lead; $('oTap').checked = opt.tap; $('oFuri').checked = $('pbBtn').ariaPressed = opt.furi; $('oAuto').checked = opt.auto }
for (const [i, k, p] of [['oFont', 'font', 'value'], ['oVoice', 'voice', 'value'], ['oSpeed', 'speed', 'value'], ['oLead', 'lead', 'value'], ['oTap', 'tap', 'checked'], ['oFuri', 'furi', 'checked'], ['oAuto', 'auto', 'checked']]) $(i).onchange = e => { opt[k] = e.target[p]; saveOpt(); applyOpt(); if (k === 'voice' || k === 'speed') return hearIt(); if (k === 'furi') return redraw(); if (k !== 'tap' && !inPage() && !ocr) show(cur, true) };
// Paiboon over the text, on or off. The definition box and the flash cards always show it.
const redraw = () => { if (!bk || !unit || inPage() || wantOCR(unit)) return; const y = $('stage').scrollTop; drawText(); $('stage').scrollTop = y };
$('pbBtn').onclick = () => { opt.furi = !opt.furi; saveOpt(); applyOpt(); redraw() };
$('optBtn').onclick = () => { voiceList(); $('oEdit').hidden = !unit || wantOCR(unit); $('oRedo').hidden = !unit || unit.a < 0 || wantOCR(unit); $('dOpt').showModal() };
$('oEdit').onclick = () => { $('dOpt').close(); $('et').value = unit.p.join('\n'); $('dEdit').showModal() };
$('eSave').onclick = async () => { try { await setUnit(bk, cur, { ...(unit.ocr ? { ocr: 2 } : {}), p: $('et').value.split('\n').map(l => l.trimEnd()).filter(l => l.trim()) }); $('dEdit').close(); show(cur, true) } catch (e) { note(e.message) } };
$('oRedo').onclick = () => { $('dOpt').close(); if (ocr) return note('Another page is being read. Try again when it is done.'); mode = 'text'; Object.assign(unit, { s: 'scan' }); delete unit.err; readPage(cur) };
new ResizeObserver(() => { if (bk && $('stage').clientWidth && inPage() && $('stage').querySelector('#pg') && Math.abs($('stage').clientWidth - (+$('stage').dataset.w || 0)) > 40) { $('stage').dataset.w = $('stage').clientWidth; show(cur, true) } }).observe($('stage'));

// contents and search
$('tocBtn').onclick = $('where').onclick = () => { $('goN').max = bk.n; $('goN').value = cur + 1; $('find').value = ''; toc(); $('dToc').showModal() };
const jump = (u, ...k) => el('button', { onclick: () => { $('dToc').close(); closeLook(); goTo(u) } }, el('small', { textContent: u + 1 }), ...k);
function toc() { const t = bk.toc || []; $('tocMsg').textContent = t.length ? '' : 'This book has no chapter list.'; $('tocList').replaceChildren(...t.map(x => { const b = jump(x.u, x.t); b.style.paddingLeft = 4 + (x.d || 0) * 20 + 'px'; return b })) }
$('goForm').onsubmit = e => { e.preventDefault(); const n = Math.min(bk.n, Math.max(1, +$('goN').value || 1)); $('dToc').close(); closeLook(); goTo(n - 1) };
$('findForm').onsubmit = async e => {
  e.preventDefault(); const q = Dict.norm($('find').value).trim().toLowerCase(), b = bk; if (!q) return toc(); $('tocList').replaceChildren(); $('tocMsg').textContent = 'Searching…'; let n = 0, i = 0, scans = 0;
  try { for (let k = 0; k < b.blocks.length && n < 200; k++) for (const u of await block(b, k)) { const at = i++; if (wantOCR(u)) scans++; for (const p of u.p) { const j = p.toLowerCase().indexOf(q); if (j >= 0 && n < 200) { n++; const s = p; $('tocList').append(jump(at, (j > 14 ? '…' : '') + s.slice(Math.max(0, j - 14), j), el('mark', { textContent: s.slice(j, j + q.length) }), s.slice(j + q.length, j + q.length + 34))) } } } $('tocMsg').textContent = (n ? `${n}${n >= 200 ? ' or more' : ''} found.` : 'Not found.') + (scans ? ` ${scans} scanned pages have not been turned into text yet, so they were not searched.` : '') } catch (x) { $('tocMsg').textContent = x.message }
};

// ---------- listening
const noVoice = /Windows/.test(navigator.userAgent) ? 'This browser has no Thai voice. Open this page in Microsoft Edge, which comes with Thai voices, or add Thai under Windows Settings, Time & language, Speech.' : 'This browser has no Thai voice. Add a Thai voice in your device’s speech settings, then open the app again.';
async function speak(t, slow, btn, ruby) {
  const m = $('sayMsg'); m.hidden = true; if (btn?.classList.contains('on')) return Speak.stop();
  Speak.onchange = on => { document.querySelectorAll('button.on').forEach(b => b.classList.remove('on')); if (on) btn?.classList.add('on') };
  try { await Speak.say(t, { step: slow, pick: opt.voice, speed: opt.speed, ruby }); hint() } catch (e) { const s = e?.code === 'not_granted' ? 'Reading aloud is turned off for this app. Turn it on in its Permissions menu.' : e?.code === 'novoice' ? noVoice : e?.code === 'rate_limited' ? 'Too much listening at once. Wait a moment, then try again.' : e?.code === 'network' || e?.code === 'silent' ? 'The voice did not answer. Check your connection, or choose another voice in Options.' : 'This could not be read aloud. Try another voice in Options.'; if ($('read').hidden) note(s); else { m.textContent = s; m.hidden = false } }
}
const sayBtn = (t, inPanel) => { const b = el('button', { className: 'bare sp', ariaLabel: 'Listen to ' + t.slice(0, 20) }); b.innerHTML = $('lSay').querySelector('svg').outerHTML; b.onclick = () => speak(t, false, b); return b };
$('lSay').onclick = e => look && speak(look.t, false, e.currentTarget, look.ruby); $('lSlow').onclick = e => look && speak(look.t, true, e.currentTarget, look.ruby);
// The second button takes a phrase one word at a time, and says a single word extra slowly
const slowLabel = (b, t) => { const s = b.querySelector('span'); s.textContent = 'Slowly'; Speak.words(t).then(w => { if (w.length > 1) s.textContent = 'Word by word' }) };
const sayRow = (t, ruby) => { const r = el('div', { className: 'say' }), a = $('lSay').cloneNode(true), b = $('lSlow').cloneNode(true); for (const [x, slow] of [[a, false], [b, true]]) { x.removeAttribute('id'); x.classList.remove('on'); x.onclick = e => { e.stopPropagation(); speak(t, slow, x, ruby) } } slowLabel(b, t); r.append(a, b); return r };
// The voice is fetched once, then kept by the browser
Speak.onload = p => { const t = p == null ? '' : `Getting the Thai voice ready, ${Math.round(p * 100)}%. This happens once.`; if (!$('study').hidden) { if (t) note(t, true); else if (/^Getting the Thai voice/.test($('note').textContent)) $('note').hidden = true } else if (t || /^Getting the Thai voice/.test($('sayMsg').textContent)) { $('sayMsg').textContent = t; $('sayMsg').hidden = !t } };
const warmVoice = () => { if (!opt.voice || opt.voice === 'clear') if (!Speak.voices().some(v => Speak.kind(v) === 'natural') || opt.voice === 'clear') Voice.warm().catch(() => { }) };
// The voice that comes with Windows is hard to follow, so say once where a better one is
let hinted = false; const BASIC = 'This is the basic voice that comes with Windows. For a clearer one, choose “Clear Thai voice” in Options.';
function hint() { if (hinted || Speak.used !== 'basic') return; hinted = true; if ($('read').hidden) note(BASIC); else { $('sayMsg').textContent = BASIC; $('sayMsg').hidden = false } }
const hearIt = () => { const m = $('oVoiceMsg'); m.hidden = true; return Speak.say('สวัสดี วันนี้อากาศดีมาก', { pick: opt.voice, speed: opt.speed }).then(() => { if (Speak.used === 'basic') { m.textContent = BASIC; m.hidden = false } }, () => { m.textContent = 'This voice could not be played. Try another one.'; m.hidden = false }) };
$('oHear').onclick = hearIt;
function voiceList() { const v = Speak.voices(), o = [['', 'Automatic'], ['clear', 'Clear Thai voice'], ...v.map(x => [x.name, x.name.replace(/^Microsoft |\(Natural\)| - Thai.*$/g, '').replace(/ +/g, ' ').trim() + (/online/i.test(x.name) && !/Online/.test(x.name) ? ' Online' : '') + (Speak.kind(x) === 'basic' ? ' (basic)' : '')]), ...(Speak.claude ? [['claude', 'Claude']] : [])]; $('oVoice').replaceChildren(...o.map(([value, textContent]) => el('option', { value, textContent }))); $('oVoice').value = o.some(x => x[0] === opt.voice) ? opt.voice : '' }

// ---------- looking up
let look = null, own = false, touchSel = null, handled = '';
const root = n => (n?.nodeType === 1 ? n : n?.parentElement)?.closest('#text p,#text h3,.textLayer');
const nodesOf = r => { const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT, n => n.parentElement.closest('rt') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT), a = []; while (w.nextNode()) a.push(w.currentNode); return a };
const textOf = r => Dict.tidy(nodesOf(r).map(n => n.data).join(''));
const offset = (r, node, off) => { let n = 0; const rg = document.createRange(); rg.selectNodeContents(r); try { rg.setEnd(node, off) } catch { return 0 } const f = rg.cloneContents(); f.querySelectorAll?.('rt').forEach(x => x.remove()); n = f.textContent.length; return n };
const clean = s => Dict.norm(s).replace(/[\r\n]+/g, '').replace(/\s+/g, ' ').trim();
function selected() {
  const s = getSelection(); if (!s.rangeCount || s.isCollapsed) return null; const r = s.getRangeAt(0); if (!$('stage').contains(r.commonAncestorContainer)) return null;
  const f = r.cloneContents(); f.querySelectorAll('rt').forEach(x => x.remove()); const t = clean(f.textContent).replace(/^[ะ-ฺๅ็-๎ ]+/, '').replace(/[เ-ไ ]+$/, ''); if (!t) return null;
  const p = root(r.startContainer), all = p ? textOf(p) : t, at = p ? offset(p, r.startContainer, r.startOffset) : 0;
  return { t, all, at, rect: r.getBoundingClientRect() };
}
function charAt(x, y) {
  let n, o; if (document.caretPositionFromPoint) { const c = document.caretPositionFromPoint(x, y); n = c?.offsetNode; o = c?.offset } else { const c = document.caretRangeFromPoint?.(x, y); n = c?.startContainer; o = c?.startOffset }
  if (n?.nodeType !== 3 || n.parentElement.closest('rt')) { const rb = document.elementFromPoint(x, y)?.closest?.('ruby'); if (!rb) return null; n = rb.firstChild.firstChild; o = 0; return { n, o } }
  const g = document.createRange();
  for (const k of [o, o - 1]) if (k >= 0 && k < n.length) { g.setStart(n, k); g.setEnd(n, k + 1); for (const r of g.getClientRects()) if (x >= r.left - 1 && x <= r.right + 1 && y >= r.top - 4 && y <= r.bottom + 4) return { n, o: k } }
  return null;
}
function paint(r, s, e) {
  const g = document.createRange(); let at = 0, st = false; for (const n of nodesOf(r)) { if (!st && s < at + n.length) { g.setStart(n, s - at); st = true } if (st && e <= at + n.length) { g.setEnd(n, e - at); break } at += n.length }
  own = true; handled = clean(textOf(r).slice(s, e)); const q = getSelection(); q.removeAllRanges(); q.addRange(g); setTimeout(() => own = false, 80); return g.getBoundingClientRect();
}
async function tap(x, y) {
  const c = charAt(x, y); if (!c) return closeLook(); if (!opt.tap) return; const r = root(c.n); if (!r) return;
  const all = textOf(r), at = offset(r, c.n, c.o), w = await Dict.wordAt(all, at); if (!w || !r.isConnected) return;
  start({ t: clean(all.slice(w.s, w.e)), all, at: w.s, rect: paint(r, w.s, w.e), hits: w.hits });
}
let down = null;
$('stage').addEventListener('pointerdown', e => { const s = getSelection(); down = e.button || e.target.closest('button') ? null : { x: e.clientX, y: e.clientY, t: Date.now(), touch: e.pointerType !== 'mouse', sel: !s.isCollapsed && !own && touchSel } });
$('stage').addEventListener('scroll', () => { if (down?.touch) down = null });
addEventListener('pointercancel', () => down = null);
addEventListener('pointerup', e => {
  const d = down; down = null; if (!d) return; const still = Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7;
  setTimeout(() => { if (still && Date.now() - d.t < 500) { const s = getSelection(); if (d.touch && d.sel) return; if (s.isCollapsed || e.pointerType !== 'mouse') tap(e.clientX, e.clientY); else { const q = selected(); if (q && q.t !== look?.t) { handled = q.t; start(q) } } } else if (!d.touch) { const q = selected(); if (q) { handled = q.t; start(q) } } }, 20);
});
document.addEventListener('selectionchange', () => { if (own || !bk) return; clearTimeout(touchSel?.timer); const timer = setTimeout(() => { if (own || down && !down.touch) return; const q = selected(); touchSel = q && q.t !== handled ? q : null; $('pick').hidden = !touchSel }, 250); touchSel = touchSel ? Object.assign(touchSel, { timer }) : null });
$('pick').onpointerdown = e => e.preventDefault(); $('pick').onclick = () => { const q = touchSel; touchSel = null; $('pick').hidden = true; if (q) { handled = q.t; start(q) } };
function closeLook() { Speak.stop(); if (!look?.card) look?.ctl?.abort(); look = null; $('side').hidden = true; $('pick').hidden = true; $('stage').style.paddingBottom = ''; document.querySelectorAll('.now').forEach(x => x.classList.remove('now')) }
$('lClose').onclick = closeLook;
$('lCopy').onclick = async () => { const l = look; try { await navigator.clipboard.writeText([l.t, l.read, l.th, l.en].filter(Boolean).join('\n')); $('lCopy').textContent = 'Copied' } catch { $('lCopy').textContent = 'Copy blocked' } setTimeout(() => $('lCopy').textContent = 'Copy', 1500) };
$('lSent').onclick = () => { const { all, at } = look, n = look.span || look.t.length, r = Dict.around(all, at, at + n), t = clean(all.slice(r.s, r.e)); if (t && t !== look.t) start({ t, all, at: r.s, span: r.e - r.s, rect: look.rect }) };

const kana = ruby => ruby.map(([a, r]) => r || a).join(' ').replace(/\s+/g, ' ').trim();
function drawLook() {
  const l = look; if (!l) return; const long = l.t.length > 24; $('side').hidden = false;
  $('hw').className = long ? 'long' : ''; $('hw').replaceChildren(...rubyNodes(l.ruby || [[l.t, '']])); $('rd').textContent = l.also || ''; $('rd').hidden = !l.also;
  $('lInfo').textContent = l.info || ''; $('lInfo').hidden = !l.info;
  const f = (id, v) => { $(id).textContent = v || (l.busy ? id === 'dEn' && l.long ? 'Translating' : 'Looking' : '—'); $(id).classList.toggle('wait', !v && !!l.busy) }; f('dTh', l.th); $('thBox').hidden = !l.th && !l.senses?.length && !!l.parts?.length; if (!l.th && !l.busy) $('dTh').textContent = 'The free dictionary has no Thai definition for this. Try Longdo below.'; f('dEn', l.en || (l.senses?.length ? ' ' : '')); $('enBox').hidden = !l.en && !l.busy && !l.senses?.length; $('dEn').hidden = !l.en && !!l.senses?.length; $('lWeb').hidden = l.t.length > 30; $('lWeb').href = 'https://dict.longdo.com/search/' + encodeURIComponent(l.look || l.t);
  $('dSense').replaceChildren(...(l.senses || []).map(s => el('li', { textContent: s }))); $('dSense').hidden = !l.senses?.length;
  $('dNoteBox').hidden = !l.note; $('dNote').textContent = l.note || ''; $('partBox').hidden = !l.parts?.length; $('partH').textContent = l.senses?.length ? 'Parts of this word' : 'Word by word';
  $('parts').replaceChildren(...(l.parts || []).map(p => el('div', {}, sayBtn(p[0], true), el('b', { lang: 'th', textContent: p[0] }), el('i', { lang: 'th-Latn', textContent: p[1] !== p[0] ? p[1] : '' }), p[2] ? el('p', { lang: 'th', textContent: p[2] }) : null, p[3] ? el('p', { textContent: p[3] }) : null)));
  $('lErr').hidden = !l.err; $('lErr').textContent = l.err || ''; { const r = Dict.around(l.all, l.at, l.at + (l.span || l.t.length)), w = clean(l.all.slice(r.s, r.e)); $('lSent').hidden = w === l.t || w.length > 600; $('lSent').textContent = !r.s && r.e === l.all.length ? 'Whole paragraph' : 'Whole phrase' }
  if (l.saying !== l.t) { l.saying = l.t; slowLabel($('lSlow'), l.t) }
  Cards.look(l); warmVoice();
}
async function start(q, fresh) {
  if (!q.t || q.t === look?.t && !fresh && !look.err) return; if (!look?.card || fresh) look?.ctl?.abort(); document.querySelectorAll('.now').forEach(x => x.classList.remove('now')); $('pick').hidden = true;
  Speak.stop(); $('sayMsg').hidden = true; const l = look = { book: bk.id, t: q.t, all: q.all, at: q.at, span: q.span, rect: q.rect, ctl: new AbortController() }, live = () => look === l; $('side').scrollTop = 0;
  if (l.t.length > 600) { l.err = 'That is a long passage. Highlight up to about 600 characters at a time.'; drawLook(); reveal(l); return }
  const old = words.get(l.t);
  if (old && !fresh) { Object.assign(l, { ruby: old.ruby, read: old.read, also: old.also, info: old.info, th: old.th, en: old.senses?.length && old.en === old.senses[0] ? '' : old.en, senses: old.senses, note: old.note, parts: old.parts, look: old.look }); drawLook(); reveal(l); return }
  l.busy = true; drawLook(); reveal(l);
  const tr = (l.long = (await Dict.start().catch(() => { }), !Dict.isWord(l.t))) ? Promise.race([translate(l.t), new Promise(r => setTimeout(r, 90000, ''))]) : null, hits = q.hits?.length ? q.hits : await Dict.lookup(l.t).catch(() => []);
  if (hits.length) {
    const top = hits[0], syn = top.th.length ? '' : top.syn.length ? 'คำใกล้เคียง: ' + top.syn.join(', ') : ''; l.look = top.head; l.senses = top.en; if (!l.th) l.th = top.th.map((x, i, a) => a.length > 1 ? `${i + 1}. ${x}` : x).join('\n') || syn;
    l.info = [top.pos, top.cl.length ? 'classifier ' + top.cl.join(', ') : ''].filter(Boolean).join('. '); l.also = [top.alts.length ? 'Also said ' + top.alts.join(', ') : '', top.est && top.read ? 'Reading worked out from the spelling' : ''].filter(Boolean).join('. ');
    if (!l.ruby) { l.ruby = [[l.t, top.read]]; l.read = top.read }
    l.parts = []; for (const p of Dict.pieces(top.head)) { const h = (await Dict.lookup(p))[0]; if (h) l.parts.push([h.head, h.read, h.th[0] || '', h.en[0] || '']) }
  } else {
    const bits = await Dict.split(l.t).catch(() => []); if (!live()) return; l.ruby = bits.map(b => [b.t, b.r || '']); const seen = new Set(); l.parts = []; l.read = kana(l.ruby);
    for (const b of bits) if (b.th && !seen.has(b.t) && l.parts.length < 30) { seen.add(b.t); const h = (await Dict.lookup(b.t))[0]; if (h || b.r) l.parts.push([b.t, b.r, h?.th[0] || '', h?.en[0] || (b.t === 'ๆ' ? 'repeats the word before it' : 'not in the dictionary, perhaps a name')]) }
    if (!live()) return; if (bits.filter(b => b.th).length > 1) l.note = 'Readings and meanings come word by word from the dictionary, so check them against the sentence.';
  }
  if (tr) { if (live()) drawLook(); l.en = await tr || '' }
  l.busy = false; if (!live()) { if (l.card) Cards.update(l); return } if (!hits.length && !l.en && l.parts.length < 2 && !l.parts[0]?.[2] && l.parts[0]?.[3]?.startsWith('not in')) l.err = 'This is not in the free dictionary. It may be a name or a new word.'; drawLook(); reveal(l); if (!l.err) keep(l);
}
// Some browsers can translate on the device for free. Elsewhere there is only the word list.
let trans;
async function translate(t) {
  if (!('Translator' in self)) return ''; const lang = { sourceLanguage: 'th', targetLanguage: 'en' };
  try { if (!trans) { if (await Translator.availability(lang) === 'unavailable') return ''; trans = Translator.create(lang) } return await (await trans).translate(t) } catch { trans = null; return '' }
}
const keep = l => Cards.update(l) || Store.setWord({ t: l.t, ruby: l.ruby ? l.ruby : null, read: l.read || '', also: l.also || '', info: l.info || '', th: l.th || '', en: l.en || l.senses?.[0] || '', senses: l.senses || [], note: l.note || '', look: l.look || '', parts: l.parts || [], from: bk?.title || '', at: Date.now() }).catch(e => note(e.message));
// ---------- flash cards
Cards.init({ el, note: t => note(t), ruby: rubyNodes, say: (t, r) => sayRow(t, r), hush: () => Speak.stop(), side: id => books.find(b => b.id === id)?.ff === 'en' ? 'en' : 'th', current: () => look, leave: closeLook, back: w => { if (w === 'home') drawBooks() }, read: id => openBook(id) });
// On a phone the panel covers the lower half, so lift the line being read above it
function reveal(l) { if (innerWidth >= 900 || !l.rect) return; const st = $('stage'); st.style.paddingBottom = '50vh'; requestAnimationFrame(() => { if (look !== l) return; const sel = getSelection(); if (sel.rangeCount && !sel.isCollapsed) l.rect = sel.getRangeAt(0).getBoundingClientRect(); else { const m = document.querySelector('.now'); if (!m) return; l.rect = m.getBoundingClientRect() } const top = $('side').getBoundingClientRect().top; if (l.rect.bottom > top - 16) st.scrollBy({ top: l.rect.bottom - top + 40 }) }) }

// ---------- backup and offline
$('backBtn').onclick = () => { $('kMsg').textContent = ''; $('dKeep').showModal() };
const script = src => new Promise((ok, no) => { const e = el('script', { src, onload: ok, onerror: no }); document.head.append(e) }), zip = async () => { if (!self.JSZip) await script('jszip.min.js') };
const kAct = async f => { for (const b of ['kSave', 'kLoad', 'kOff']) $(b).disabled = true; try { await f() } catch (e) { $('kMsg').textContent = e?.message || 'That did not work. Try again.' } for (const b of ['kSave', 'kLoad', 'kOff']) $(b).disabled = false };
$('kSave').onclick = () => kAct(async () => { await zip(); const b = await Store.backup(p => $('kMsg').textContent = `Preparing, ${Math.round(p)}%`), d = new Date(), u = URL.createObjectURL(b); el('a', { href: u, download: `thai-reader-backup-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.zip` }).click(); setTimeout(() => URL.revokeObjectURL(u), 60000); $('kMsg').textContent = 'Backup saved to your downloads.' });
$('kLoad').onclick = () => $('kFile').click();
$('kFile').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) kAct(async () => { await zip(); const n = await Store.restore(f, p => $('kMsg').textContent = `Restoring, ${Math.round(p)}%`); cache = {}; Cards.forget(); $('kMsg').textContent = `Restored ${n} book${n === 1 ? '' : 's'}.` }) };
$('kOff').onclick = () => kAct(async () => { if (!('serviceWorker' in navigator)) throw new Error('This browser cannot keep the app for offline use.'); await navigator.serviceWorker.ready; const L = [...Array(32)].map((_, i) => `d${i}.json.gz`).concat(['pdf.min.js', 'pdf.worker.min.js', 'cmaps.json', 'jszip.min.js', 'pdf-lib.min.js', 'words.json.gz', 'syllables.json.gz', 'ort.wasm.min.js', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm', 'thai-voice.onnx', 'tesseract.min.js', 'worker.min.js', 'tesseract-core-simd-lstm.wasm.js', 'tha.traineddata.gz', 'sarabun-400.woff2', 'sarabun-700.woff2', 'trirong-400.woff2', 'trirong-700.woff2', 'noto-sans-thai.woff2']), c = await caches.open('tr-data-1'); let i = 0; for (const f of L) { $('kMsg').textContent = `Downloading, ${Math.round(i++ / L.length * 100)}%`; if (!await c.match(f)) await c.add(f) } $('kMsg').textContent = 'Ready. The app now works without a connection.' });
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });

// ---------- start
Dict.start().then(() => { if (bk && unit && !inPage() && !ocr && words.size) show(cur, true) }).catch(() => note('The dictionary did not load. Check your connection and reload the page.', true));
$('pt').value = ls.get('draft', '');
(async () => {
  try {
    await Store.init();
    await Store.watch(list => { books = list; ready = true; if (bk) bk = list.find(b => b.id === bk.id) || bk; else drawBooks() }, list => {
      const before = words; words = new Map(list.map(w => [w.t, w])); if (!$('words').hidden) drawWords();
      if (bk && !inPage() && !ocr && unit && opt.furi && list.some(w => w.t.length <= 24 && w.ruby && !before.get(w.t)?.ruby && unit.p.some(p => p.includes(w.t)))) { const y = $('stage').scrollTop; drawText(); $('stage').scrollTop = y }
    });
  } catch (e) { $('loading').textContent = e.message }
})();
}
