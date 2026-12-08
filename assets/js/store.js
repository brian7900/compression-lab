// Work saved only in this browser (localStorage, one key). No accounts, no network.
const KEY = 'compression-lab-v1';
const blank = () => ({ theme: 'auto', current: null, custom: '', work: {} });
let state = blank();
let saveOK = true;

try {
  const raw = localStorage.getItem(KEY);
  if (raw) state = { ...blank(), ...JSON.parse(raw) };
} catch { saveOK = false; }

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); saveOK = true; } catch { saveOK = false; }
}

export const canSave = () => saveOK;

export const getTheme = () => state.theme || 'auto';
export function setTheme(t) { state.theme = t; save(); }

export const getCurrent = () => state.current;
export function setCurrent(id) { state.current = id; save(); }

export const getCustom = () => state.custom || '';
export function setCustom(text) { state.custom = text; save(); }

// One text's work: its dictionary entries and the student's best compression.
export function getWork(id) {
  const w = state.work[id] || {};
  return {
    entries: Array.isArray(w.entries) ? w.entries.filter(e => e && typeof e.sym === 'string' && typeof e.text === 'string') : [],
    best: typeof w.best === 'number' ? w.best : null,
  };
}
export function saveEntries(id, entries) {
  state.work[id] = { ...getWork(id), entries: entries.map(e => ({ sym: e.sym, text: e.text })) };
  save();
}
export function saveBest(id, best) {
  state.work[id] = { ...getWork(id), best };
  save();
}

export function resetAll() { const theme = state.theme; state = blank(); state.theme = theme; save(); }
