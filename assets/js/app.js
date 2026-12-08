// Lossless Compression lab: loads the texts, runs the dictionary, shows the score.
import { load as yamlLoad, CORE_SCHEMA } from '../vendor/js-yaml.mjs';
import { SYMBOLS, LINE_BREAK, isSymbol, cleanText, compress, formatPct } from './compress.js';
import * as store from './store.js';

const $ = id => document.getElementById(id);
const els = {
  select: $('text-select'), source: $('text-source'), compressed: $('compressed'),
  dict: $('dict'), dictCount: $('dict-count'), add: $('add-btn'), nl: $('nl-btn'),
  clear: $('clear-btn'), write: $('write-btn'), reset: $('reset-btn'),
  pct: $('pct'), best: $('best'), sum: $('sum'),
  barOrig: $('bar-orig'), barText: $('bar-text'), barDict: $('bar-dict'),
  numOrig: $('num-orig'), numTotal: $('num-total'),
  dialog: $('write-dialog'), writeText: $('write-text'), errors: $('content-errors'),
};

const MAX = SYMBOLS.length;
const CUSTOM = 'custom';
let texts = [];          // { id, title, source, text }
let current = null;      // the text being compressed
let entries = [];        // dictionary, top to bottom: { sym, text }
let result = null;       // latest compress() result
let best = null;         // best compression for this text, in percent
let target = { index: 0, start: null, end: null }; // where clicked symbols go
let saveTimer = 0, bestTimer = 0;

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'text';
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

// ---------- Content ----------
async function loadTexts() {
  let raw;
  try {
    const res = await fetch('content/texts.yml', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`The server answered ${res.status}.`);
    raw = await res.text();
  } catch (err) {
    showError('Couldn\'t load the texts (content/texts.yml).', err.message);
    return [];
  }
  let data;
  try {
    data = yamlLoad(raw, { schema: CORE_SCHEMA });
  } catch (err) {
    const where = err.mark ? ` near line ${err.mark.line + 1}` : '';
    showError(`There's a typo in content/texts.yml${where}. The other texts can't load until it's fixed.`, err.reason || err.message);
    return [];
  }
  const list = Array.isArray(data?.texts) ? data.texts : [];
  const out = [], problems = [], seen = new Set();
  list.forEach((t, n) => {
    if (!t || typeof t.title !== 'string' || !t.title.trim() || t.text == null) {
      problems.push(`Text #${n + 1} needs both a title and a text.`);
      return;
    }
    const text = cleanText(String(t.text));
    if (!text) { problems.push(`"${t.title}" has no text.`); return; }
    let id = slug(t.title), k = 2;
    while (seen.has(id) || id === CUSTOM) id = `${slug(t.title)}-${k++}`;
    seen.add(id);
    out.push({ id, title: t.title.trim(), source: t.source ? String(t.source) : '', text });
  });
  if (!list.length) problems.push('No texts were found. The file should start with "texts:".');
  if (problems.length) showError('Some texts in content/texts.yml were skipped:', problems.join('\n'));
  return out;
}

function showError(title, detail) {
  els.errors.hidden = false;
  els.errors.insertAdjacentHTML('beforeend', `<p><strong>${esc(title)}</strong></p>${detail ? `<pre>${esc(detail)}</pre>` : ''}`);
}

const customText = () => {
  const t = store.getCustom();
  return t ? { id: CUSTOM, title: 'Your own text', source: 'Written by you', text: cleanText(t) } : null;
};
const allTexts = () => (customText() ? [...texts, customText()] : texts);

function buildSelect() {
  const opts = texts.map(t => `<option value="${esc(t.id)}">${esc(t.title)}</option>`).join('');
  const own = customText() ? `<optgroup label="Written by you"><option value="${CUSTOM}">Your own text</option></optgroup>` : '';
  els.select.innerHTML = opts + own;
}

// ---------- Choosing a text ----------
function selectText(id) {
  const list = allTexts();
  current = list.find(t => t.id === id) || list[0];
  if (!current) return;
  els.select.value = current.id;
  els.source.textContent = current.source;
  store.setCurrent(current.id);

  const work = store.getWork(current.id);
  const used = new Set();
  entries = work.entries.filter(e => SYMBOLS.includes(e.sym) && !used.has(e.sym) && used.add(e.sym)).slice(0, MAX);
  if (!entries.length) entries = [{ sym: SYMBOLS[0], text: '' }];
  best = work.best;
  target = { index: entries.length - 1, start: null, end: null };
  renderDict();
  update({ save: false });
}

// ---------- Dictionary ----------
const nextSym = () => SYMBOLS.find(s => !entries.some(e => e.sym === s));
const inputs = () => [...els.dict.querySelectorAll('.entry-input')];

function renderDict(focusIndex = null, caret = 'end') {
  els.dict.innerHTML = entries.map((e, i) => `
    <li class="entry${i === target.index ? ' focused' : ''}" data-i="${i}">
      <button class="sym-btn" type="button" data-sym="${e.sym}" title="Click to put ${e.sym} in the entry you're typing" aria-label="Symbol ${e.sym}. Put ${e.sym} in the entry you're typing.">${e.sym}</button>
      <input class="entry-input" type="text" value="${esc(e.text)}" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off" aria-label="Pattern for ${e.sym}">
      <button class="del-btn" type="button" aria-label="Delete entry ${e.sym}" title="Delete this entry"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      <div class="meta"></div>
    </li>`).join('');
  els.dictCount.textContent = `${entries.length} of ${MAX} symbols used`;
  if (focusIndex != null) {
    const input = inputs()[focusIndex];
    if (input) {
      input.focus();
      const pos = caret === 'start' ? 0 : input.value.length;
      input.setSelectionRange(pos, pos);
    }
  }
}

function addEntry(after, text = '') {
  if (entries.length >= MAX) {
    els.dictCount.textContent = `The dictionary is full: all ${MAX} symbols are used.`;
    return false;
  }
  entries.splice(after + 1, 0, { sym: nextSym(), text });
  target = { index: after + 1, start: null, end: null };
  renderDict(after + 1);
  update();
  return true;
}

function removeEntry(i) {
  entries.splice(i, 1);
  if (!entries.length) entries.push({ sym: SYMBOLS[0], text: '' });
  const focus = Math.max(0, Math.min(i - 1, entries.length - 1));
  target = { index: focus, start: null, end: null };
  renderDict(focus);
  update();
}

// Put text (a symbol or ↵) into the entry the student was typing in.
function insertIntoTarget(str, fromRow = -1) {
  let i = target.index;
  if (i < 0 || i >= entries.length) i = entries.length - 1;
  if (i === fromRow) {
    // A symbol can't go inside its own entry, so start a new entry with it instead.
    const last = entries.length - 1;
    if (entries[last].text === '' && last !== fromRow) i = last;
    else { addEntry(last, str); return; }
  }
  const input = inputs()[i];
  const active = document.activeElement === input;
  const start = active ? input.selectionStart : (target.index === i && target.start != null ? target.start : input.value.length);
  const end = active ? input.selectionEnd : (target.index === i && target.end != null ? target.end : input.value.length);
  input.focus();
  input.setRangeText(str, start, end, 'end');
  entries[i].text = input.value;
  rememberCaret(input, i);
  update();
}

function rememberCaret(input, i) {
  target = { index: i, start: input.selectionStart, end: input.selectionEnd };
  els.dict.querySelectorAll('.entry').forEach((li, n) => li.classList.toggle('focused', n === i));
}

const rowOf = el => Number(el.closest('.entry')?.dataset.i ?? -1);

els.dict.addEventListener('input', e => {
  if (!e.target.classList.contains('entry-input')) return;
  const i = rowOf(e.target);
  entries[i].text = e.target.value;
  rememberCaret(e.target, i);
  update();
});

els.dict.addEventListener('keydown', e => {
  const input = e.target;
  if (!input.classList.contains('entry-input') || e.isComposing) return;
  const i = rowOf(input);
  if (e.key === 'Enter') {
    e.preventDefault();
    addEntry(i);
  } else if (e.key === 'Backspace' && input.value === '' && entries.length > 1) {
    e.preventDefault();
    removeEntry(i);
  } else if (e.key === 'ArrowUp' && i > 0) {
    e.preventDefault();
    renderFocus(i - 1);
  } else if (e.key === 'ArrowDown' && i < entries.length - 1) {
    e.preventDefault();
    renderFocus(i + 1);
  }
});

function renderFocus(i) {
  const input = inputs()[i];
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}

// Pasting text that spans lines keeps it as one entry, with ↵ for each line break.
els.dict.addEventListener('paste', e => {
  const input = e.target;
  if (!input.classList.contains('entry-input')) return;
  const text = (e.clipboardData || window.clipboardData)?.getData('text') ?? '';
  if (!/[\r\n]/.test(text)) return;
  e.preventDefault();
  input.setRangeText(text.replace(/\r\n?/g, '\n').split('\n').join(LINE_BREAK), input.selectionStart, input.selectionEnd, 'end');
  const i = rowOf(input);
  entries[i].text = input.value;
  rememberCaret(input, i);
  update();
});

els.dict.addEventListener('focusin', e => {
  if (e.target.classList.contains('entry-input')) {
    rememberCaret(e.target, rowOf(e.target));
    highlight();
  }
});
els.dict.addEventListener('focusout', e => {
  if (e.target.classList.contains('entry-input')) {
    target.start = e.target.selectionStart;
    target.end = e.target.selectionEnd;
    setTimeout(highlight, 0);
  }
});
['keyup', 'click', 'select'].forEach(type => els.dict.addEventListener(type, e => {
  if (e.target.classList.contains('entry-input')) rememberCaret(e.target, rowOf(e.target));
}));

// Keep the caret in the entry when a symbol or the line-break button is clicked.
const keepFocus = e => { if (e.target.closest('.sym-btn, #nl-btn')) e.preventDefault(); };
els.dict.addEventListener('mousedown', keepFocus);
els.nl.addEventListener('mousedown', keepFocus);

els.dict.addEventListener('click', e => {
  const sym = e.target.closest('.sym-btn');
  if (sym) { insertIntoTarget(sym.dataset.sym, rowOf(sym)); return; }
  const del = e.target.closest('.del-btn');
  if (del) removeEntry(rowOf(del));
});
els.nl.addEventListener('click', () => insertIntoTarget(LINE_BREAK));
els.add.addEventListener('click', () => addEntry(entries.length - 1));

// ---------- Compress and show ----------
function update({ save = true } = {}) {
  result = compress(current.text, entries);
  renderCompressed();
  renderMeta();
  renderScore();
  if (save) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => store.saveEntries(current.id, entries), 250);
    clearTimeout(bestTimer);
    bestTimer = setTimeout(checkBest, 800);
  }
}

function renderCompressed() {
  const meaning = new Map(entries.map(e => [e.sym, e.text]));
  let html = '';
  for (const ch of result.compressed) {
    if (ch === ' ') html += '<span class="sp"> </span>';
    else if (ch === '\n') html += '<span class="nl"></span>\n';
    else if (isSymbol(ch)) html += `<span class="sym" data-s="${ch}" title="${ch} = &quot;${esc(meaning.get(ch) ?? '')}&quot;">${ch}</span>`;
    else html += esc(ch);
  }
  els.compressed.innerHTML = html;
  highlight();
}

// Highlight where the entry being typed was used in the text.
function highlight() {
  const active = document.activeElement;
  const i = active?.classList?.contains('entry-input') ? rowOf(active) : -1;
  const sym = i >= 0 ? entries[i]?.sym : null;
  els.compressed.querySelectorAll('.sym').forEach(s => s.classList.toggle('hl', s.dataset.s === sym));
}

function renderMeta() {
  els.dict.querySelectorAll('.meta').forEach((meta, i) => {
    const r = result.results[i];
    if (!r || r.empty) { meta.innerHTML = ''; return; }
    let stat, cls;
    if (!r.count) { stat = `not found · costs ${r.cost}`; cls = 'bad'; }
    else if (r.net > 0) { stat = `found ${r.count}× · saves ${r.net}`; cls = 'good'; }
    else if (r.net < 0) { stat = `found ${r.count}× · costs ${-r.net}`; cls = 'bad'; }
    else { stat = `found ${r.count}× · breaks even`; cls = 'even'; }
    const title = `This entry is ${plural(r.len, 'character')} long, so it takes ${r.cost} bytes in the dictionary.`;
    meta.innerHTML = `<span class="stat ${cls}" title="${esc(title)}">${stat}</span>${r.hint ? `<span class="hint">${esc(r.hint)}</span>` : ''}`;
  });
}

function renderScore() {
  const { originalBytes: orig, textBytes, dictBytes, totalBytes: total, pct } = result;
  const max = Math.max(orig, total, 1);
  const w = n => `${(n / max) * 100}%`;
  els.barOrig.style.width = w(orig);
  els.barText.style.width = w(textBytes);
  els.barDict.style.width = w(dictBytes);
  els.numOrig.textContent = plural(orig, 'byte');
  els.numTotal.textContent = plural(total, 'byte');
  els.sum.innerHTML = `<span class="key key-text"></span>Text <strong>${textBytes}</strong> + <span class="key key-dict"></span>dictionary <strong>${dictBytes}</strong> = <strong>${total}</strong> bytes`;
  const shown = formatPct(pct);
  els.pct.textContent = shown;
  els.pct.classList.toggle('neg', shown.startsWith('-'));
  renderBest(false);
}

function renderBest(isNew) {
  els.best.innerHTML = best == null
    ? 'Your best: <span aria-hidden="true">—</span><span class="sr-only">none yet</span>'
    : `Your best: <strong>${formatPct(best)}</strong>${isNew ? '<span class="new">New best!</span>' : ''}`;
}

function checkBest() {
  const p = Math.round(result.pct * 10) / 10;
  if (p > 0 && (best == null || p > best)) {
    best = p;
    store.saveBest(current.id, p);
    renderBest(true);
  }
}

// ---------- Toolbar, dialog, footer ----------
els.select.addEventListener('change', () => selectText(els.select.value));

// Buttons that wipe work ask for a second click.
function twoStep(btn, label, armedLabel, action) {
  let timer = 0;
  btn.addEventListener('click', () => {
    if (!btn.classList.contains('armed')) {
      btn.classList.add('armed');
      btn.textContent = armedLabel;
      timer = setTimeout(() => { btn.classList.remove('armed'); btn.textContent = label; }, 3500);
      return;
    }
    clearTimeout(timer);
    btn.classList.remove('armed');
    btn.textContent = label;
    action();
  });
}

twoStep(els.clear, 'Clear dictionary', 'Click again to clear', () => {
  entries = [{ sym: SYMBOLS[0], text: '' }];
  target = { index: 0, start: null, end: null };
  renderDict(0);
  update();
});

twoStep(els.reset, 'Reset my progress', 'Click again to erase everything', () => {
  store.resetAll();
  buildSelect();
  selectText(texts[0]?.id);
  saveNote();
});

els.write.addEventListener('click', () => {
  els.writeText.value = store.getCustom();
  els.dialog.returnValue = '';
  els.dialog.showModal();
  els.writeText.focus();
});
els.dialog.addEventListener('close', () => {
  if (els.dialog.returnValue !== 'use') return;
  const text = cleanText(els.writeText.value);
  if (!text) return;
  if (text !== cleanText(store.getCustom())) {
    store.setCustom(text);
    store.saveBest(CUSTOM, null);
  }
  buildSelect();
  selectText(CUSTOM);
});

function saveNote() {
  if (!store.canSave()) $('save-note').textContent = 'This browser is blocking saved work, so your dictionary won\'t be kept after you leave.';
}

// ---------- Theme ----------
const ICONS = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  auto: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>',
};
function applyTheme() {
  const t = store.getTheme();
  if (t === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.dataset.theme = t;
  const label = { auto: 'Theme: match device', light: 'Theme: light', dark: 'Theme: dark' }[t];
  const btn = $('theme-btn');
  btn.innerHTML = `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[{ auto: 'auto', light: 'sun', dark: 'moon' }[t]]}</svg><span class="sr-only">${label}. Change theme.</span>`;
  btn.title = label;
}
$('theme-btn').addEventListener('click', () => {
  const order = ['auto', 'light', 'dark'];
  store.setTheme(order[(order.indexOf(store.getTheme()) + 1) % 3]);
  applyTheme();
});

// ---------- Start ----------
applyTheme();
saveNote();
texts = await loadTexts();
if (allTexts().length) {
  buildSelect();
  selectText(store.getCurrent());
} else {
  els.compressed.textContent = 'No texts to show yet.';
}
