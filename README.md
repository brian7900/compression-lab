# Compression Lab: Teacher Guide

A lossless text compression lab for AP Computer Science Principles (Unit 1, Digital Information). Students pick a text, find patterns that repeat, and type them into a dictionary. Each entry gets a symbol that replaces the pattern everywhere in the text, and the score shows how many bytes they saved. It's a plain website (HTML, CSS and JavaScript) hosted free on GitHub Pages.

**Live page:** https://brian7900.github.io/compression-lab/

**You never need to touch the code.** The texts students compress live in one file, `content/texts.yml`. Change it, commit, and the page updates within a couple of minutes.

**Privacy:** each student's dictionaries and best scores are saved only in their own browser. There are no logins or accounts, nothing is sent anywhere, and the page makes no requests to other websites (its fonts and libraries are stored in this repo). Students can wipe their work with **Reset my progress** at the bottom of the page.

---

## How students use it

1. Pick a text from the **Text** menu, or click **Write your own**.
2. Type a repeated pattern into the dictionary. Its symbol replaces every match in the text right away.
3. Press **Enter** for the next entry. Click any symbol to put it inside the entry they're typing (an entry can use earlier symbols). The **↵ Line break** button adds a line break to an entry, so a pattern can run across two lines.
4. Watch the score. Next to each entry they see how many times it was found and how many bytes it saves after paying for its own space in the dictionary, plus a hint when an entry isn't found.
5. Try to beat their **personal best** for that text. It's saved per text, as is each dictionary.

### How bytes are counted

The rules match Code.org's Text Compression widget:

- Every character in the text (letter, space, punctuation, line break) is 1 byte. So is every symbol.
- Every dictionary entry costs its length + 1 byte (the break between entries). Unused entries still cost.
- Total = compressed text + dictionary. Compression = (original − total) ÷ original, so it can be negative.
- Entries are applied from top to bottom, so order matters.

Two deliberate differences from Code.org's widget:

- **Capital letters matter.** Code.org's widget treats `The` and `the` as the same pattern, which means the original can't be rebuilt exactly. Here they're different, so the compression is truly lossless. On texts with mixed capitals, students may score a little lower here than on Code.org.
- **Texts keep their line breaks**, and each line break is 1 byte. Code.org's texts are one long line.

---

## Change the texts

Open `content/texts.yml`. Each text looks like this:

```yaml
  - title: Pease Porridge
    source: Traditional nursery rhyme
    text: |
      Pease porridge hot,
      Pease porridge cold,
```

- `title` is the name in the menu, and `source` is the small note above the text.
- The words go under `text: |`, each line indented with 6 spaces, exactly like the texts around it. Use spaces, never tabs.
- **Add a text:** copy a whole block from `- title:` to the end of its text, paste it where you want it in the list, and change it. The menu shows texts in the same order as the file.
- **Remove a text:** delete its whole block.
- Use only texts that are in the public domain or that you wrote, because the page is public. Avoid song lyrics.
- Stick to plain keyboard characters. Curly quotes from Word or Google Docs are stored in more than 1 byte by real computers, which muddies the "1 character = 1 byte" idea.
- Don't use the lab's symbols (`★♥☀♠▲` and the rest) or `↵` in a text. If one sneaks in, the page swaps it for `?`.

If the file has a typo, the page shows a red box at the top naming the line. Fix that line and commit again.

Renaming a text's `title` starts students' saved work for it over, because work is saved under the title.

## Publish a change on github.com

1. Open the file on github.com (for example `content/texts.yml`) and click the **pencil** (Edit this file).
2. Make the change.
3. Click **Commit changes…**, then **Commit changes** again.
4. Wait a minute or two, then open the live page. If you don't see the change, hard-refresh: **Ctrl+Shift+R** (Windows or Chromebook) or **Cmd+Shift+R** (Mac).

---

## Files

```
index.html               the page
content/texts.yml        the texts students compress  ← edit this one
assets/css/site.css      colors, fonts, layout, light and dark mode
assets/js/compress.js    the compression and scoring rules
assets/js/app.js         the dictionary, the score and the menu
assets/js/store.js       saving work in the student's browser (one localStorage key)
assets/fonts/            fonts and their licenses
assets/vendor/           js-yaml (reads texts.yml) and its license
tools/check.mjs          checks the rules and texts.yml: run `node tools/check.mjs`
```

`tools/check.mjs` confirms the byte counts match Code.org's widget, checks every text in `texts.yml`, and compresses each text with thousands of random dictionaries to prove the original always comes back exactly.

## Credits

- Fonts: [Atkinson Hyperlegible](https://www.brailleinstitute.org/freefont/) (Braille Institute), [JetBrains Mono](https://www.jetbrains.com/lp/mono/), and the symbols from [Noto Sans Symbols 2](https://github.com/notofonts/symbols) and Noto Sans Math (small subsets). All under the SIL Open Font License; the licenses are in `assets/fonts/`.
- [js-yaml](https://github.com/nodeca/js-yaml) 4.1.0, MIT License, in `assets/vendor/`.
- Texts: traditional rhymes, songs and tongue twisters; poems by Jane Taylor (1806) and Carolyn Wells (1902); and texts written for this page.
- The activity follows the idea of Code.org's Text Compression widget (CS Principles, Unit 1). No Code.org code, text or media is used.
