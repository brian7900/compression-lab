// The compression rules. No page code here, so it can be tested on its own.
//
// How the lab counts bytes (the same model as Code.org's Text Compression widget):
//   - every character in the text (letter, space, punctuation, line break) = 1 byte
//   - every symbol in the compressed text = 1 byte
//   - every dictionary entry = its length + 1 byte (the break between entries)
//   - total = compressed text + dictionary
//   - compression = (original - total) / original
// Entries are applied from top to bottom. Each one replaces every match in the
// text as it stands at that moment, so an entry can contain earlier symbols.
// Matching is case-sensitive, so the original can always be rebuilt exactly.

export const SYMBOLS = [...'★♥☀♠▲☂♣■☃♦✿●✈☁♞✂❄✉⌘✚◆☘✎♛▼☄♜❖◐✪♝✦☼⬢♚✱◈⬟✶☉'];
export const LINE_BREAK = '↵';
const RESERVED = new Set([...SYMBOLS, LINE_BREAK]);
export const isSymbol = ch => SYMBOLS.includes(ch);

const chars = s => [...s];
export const byteLength = s => chars(s).length;

// Tidy a text before compressing: Windows line endings become plain line breaks,
// the lab's own symbols are swapped out (so a symbol always means a dictionary entry),
// and blank lines at the start and end are dropped.
export function cleanText(s) {
  return chars(String(s ?? '').replace(/\r\n?/g, '\n'))
    .map(ch => (RESERVED.has(ch) ? '?' : ch))
    .join('')
    .replace(/^\n+/, '')
    .replace(/\s+$/, '');
}

// What an entry actually matches: the ↵ mark stands for a line break.
export const patternOf = entryText => String(entryText).split(LINE_BREAK).join('\n');

const countOf = (text, pattern) => text.split(pattern).length - 1;

/**
 * @param {string} original  the cleaned text
 * @param {{sym: string, text: string}[]} entries  dictionary, top to bottom
 */
export function compress(original, entries) {
  let text = original;
  const rowOf = new Map(entries.map((e, i) => [e.sym, i]));

  const results = entries.map((e, i) => {
    const pattern = patternOf(e.text);
    const len = byteLength(pattern);
    if (!len) return { sym: e.sym, empty: true, len: 0, count: 0, cost: 0, net: 0, hint: '' };

    const count = countOf(text, pattern);
    let hint = '';
    if (!count) hint = whyNotFound(pattern, i, text, original, rowOf);
    if (count) text = text.split(pattern).join(e.sym);

    const cost = len + 1;
    const net = count * (len - 1) - cost;
    return { sym: e.sym, empty: false, len, count, cost, net, hint };
  });

  const originalBytes = byteLength(original);
  const textBytes = byteLength(text);
  const dictBytes = results.reduce((sum, r) => sum + r.cost, 0);
  const totalBytes = textBytes + dictBytes;
  const pct = originalBytes ? ((originalBytes - totalBytes) / originalBytes) * 100 : 0;

  return { compressed: text, results, originalBytes, textBytes, dictBytes, totalBytes, pct };
}

function whyNotFound(pattern, row, textNow, original, rowOf) {
  for (const ch of chars(pattern)) {
    if (!isSymbol(ch)) continue;
    if (!rowOf.has(ch)) return `${ch} isn't in the dictionary anymore.`;
    const r = rowOf.get(ch);
    if (r === row) return `An entry can't use its own symbol.`;
    if (r > row) return `${ch} comes later in the dictionary, so it can't be found yet. Entries work from top to bottom.`;
  }
  if (textNow.toLowerCase().includes(pattern.toLowerCase())) {
    return `Check the capital letters: "A" and "a" are different characters.`;
  }
  if (original.includes(pattern)) {
    return `An entry above already replaced part of this. Entries work from top to bottom.`;
  }
  if (original.toLowerCase().includes(pattern.toLowerCase())) {
    return `Check the capital letters: "A" and "a" are different characters.`;
  }
  return '';
}

// Rebuild the original text from the compressed text and the dictionary.
// Used by the tests to prove the compression is lossless.
export function decompress(compressed, entries) {
  let text = compressed;
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i];
    const pattern = patternOf(e.text);
    if (pattern) text = text.split(e.sym).join(pattern);
  }
  return text;
}

export function formatPct(pct) {
  const r = Math.round(pct * 10) / 10;
  return `${Object.is(r, -0) ? 0 : r}%`;
}
