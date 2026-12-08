// Checks the compression rules and the texts file. Run with: node tools/check.mjs
// (Needs Node.js 18 or newer. Students never see this file.)
import { readFileSync } from 'node:fs';
import { load as yamlLoad, CORE_SCHEMA } from '../assets/vendor/js-yaml.mjs';
import { SYMBOLS, LINE_BREAK, cleanText, compress, decompress, formatPct } from '../assets/js/compress.js';

let failures = 0;
const ok = (cond, msg) => { if (!cond) { failures++; console.log('FAIL', msg); } };
const eq = (got, want, msg) => ok(got === want, `${msg}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const dict = (...texts) => texts.map((text, i) => ({ sym: SYMBOLS[i], text }));
const [A, B] = SYMBOLS;

// 1. Byte counts match Code.org's Text Compression widget (checked by hand on Dec 8, 2026).
let r = compress('abc abc', dict('abc'));
eq(r.textBytes, 3, 'one entry: text'); eq(r.dictBytes, 4, 'one entry: dictionary'); eq(r.totalBytes, 7, 'one entry: total'); eq(formatPct(r.pct), '0%', 'one entry: %');
r = compress('abc abc', dict('abc', 'xyz'));
eq(r.dictBytes, 8, 'unused entry still costs'); eq(formatPct(r.pct), '-57.1%', 'negative compression');
r = compress('abc abc', dict('bc', 'abc'));
eq(r.compressed, `a${A} a${A}`, 'order: first entry wins'); eq(r.textBytes, 5, 'order: text'); eq(r.dictBytes, 7, 'order: dictionary');
ok(r.results[1].hint.includes('already replaced'), 'order: hint explains');
r = compress('abc abc', dict('abc', `${A} ${A}`));
eq(r.compressed, B, 'nesting: symbol inside entry'); eq(r.totalBytes, 9, 'nesting: total');
r = compress('abc abc', dict('c a'));
eq(r.compressed, `ab${A}bc`, 'spaces count'); eq(r.totalBytes, 9, 'spaces: total');
r = compress('abc abc', Array.from({ length: 30 }, (_, i) => ({ sym: SYMBOLS[i], text: `q${i + 1}` })));
eq(r.dictBytes, 111, '30 entries: dictionary');

// 2. Deliberate differences from Code.org: capitals matter, and ↵ matches a line break.
r = compress('The the\nend', dict('the'));
eq(r.compressed, `The ${A}\nend`, 'case-sensitive');
r = compress('The the\nend', dict('The'));
eq(r.compressed, `${A} the\nend`, 'case-sensitive 2');
r = compress('abc', dict('ABC'));
ok(r.results[0].hint.includes('capital'), 'capitals hint');
r = compress('hot,\ncold,\nhot,\ncold', dict(`,${LINE_BREAK}`));
eq(r.results[0].count, 3, 'line break entry: count'); eq(r.results[0].len, 2, 'line break entry: length');
r = compress('ab ab', dict(`${B}x`, 'ab'));
ok(r.results[0].hint.includes('comes later'), 'later-symbol hint');

// 3. Each entry's "saves" numbers add up to the bytes saved overall.
r = compress('pease porridge hot, pease porridge cold', dict('pease porridge ', 'old', 'ot', 'zzz', ''));
eq(r.results.reduce((s, x) => s + x.net, 0), r.originalBytes - r.totalBytes, 'savings add up');

// 4. The texts file loads and every text is clean.
const data = yamlLoad(readFileSync(new URL('../content/texts.yml', import.meta.url), 'utf8'), { schema: CORE_SCHEMA });
ok(Array.isArray(data.texts) && data.texts.length > 0, 'texts.yml has a list called texts');
const titles = new Set();
for (const t of data.texts) {
  ok(typeof t.title === 'string' && t.title.trim(), `a text is missing its title`);
  ok(!titles.has(t.title), `duplicate title "${t.title}"`); titles.add(t.title);
  const text = cleanText(String(t.text ?? ''));
  ok(text.length > 0, `"${t.title}" is empty`);
  ok(text === String(t.text).replace(/\s+$/, ''), `"${t.title}" contains a character the lab reserves (${SYMBOLS.join('')}${LINE_BREAK})`);
  ok(/^[\x20-\x7e\n]*$/.test(text), `"${t.title}" has a character outside plain ASCII, which real computers store in more than 1 byte`);
}

// 5. Lossless: every text comes back exactly, for many random dictionaries.
let seed = 7;
const rand = n => { seed = (seed * 16807) % 2147483647; return seed % n; };
let trials = 0;
for (const t of data.texts) {
  const original = cleanText(String(t.text));
  for (let k = 0; k < 150; k++) {
    const entries = [];
    let working = original;
    const n = 1 + rand(8);
    for (let j = 0; j < n; j++) {
      const sym = SYMBOLS[j];
      const chars = [...working];
      const start = rand(chars.length);
      let piece = chars.slice(start, start + 1 + rand(12)).join('');
      if (rand(5) === 0) piece = piece.toUpperCase();
      const text = piece.split('\n').join(LINE_BREAK);
      entries.push({ sym, text });
      working = compress(original, entries).compressed;
    }
    const out = compress(original, entries);
    eq(decompress(out.compressed, entries), original, `lossless "${t.title}" with ${JSON.stringify(entries.map(e => e.text))}`);
    eq(out.textBytes + out.dictBytes, out.totalBytes, 'total adds up');
    trials++;
  }
}

const counts = data.texts.map(t => `${String(cleanText(String(t.text)).length).padStart(4)}  ${t.title}`).join('\n');
console.log(`Texts and their sizes in bytes:\n${counts}\n`);
console.log(failures ? `${failures} problem(s) found.` : `All checks passed (${trials} random round trips).`);
process.exit(failures ? 1 : 0);
