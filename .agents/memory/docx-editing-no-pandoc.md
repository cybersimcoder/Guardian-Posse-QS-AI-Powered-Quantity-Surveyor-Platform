---
name: Editing .docx without pandoc/python-docx
description: How to surgically edit the DARPA abstract .docx in this repo when pandoc and python-docx are not installed.
---

# Editing .docx by direct XML surgery

pandoc and python-docx are NOT installed in this environment. Edit `.docx` files by
manipulating `word/document.xml` as a string, then rezip.

**How to apply:**
- Read `word/document.xml` from the zip, do exact-string `replace`/insert, rewrite the
  zip replacing only that one entry (keep all other entries, use `ZIP_DEFLATED`).
- Validate after: `zipfile.testzip()` is None, and re-extract text (strip tags) to confirm
  insertions are present and section order is correct.
- Keep the `.md` source and the `.docx` in lockstep — make the same edit in both.

**Style map for `darpa/DARPA-DSO-NeurPak-Abstract.docx`:**
- `## N.` top sections → `pStyle="Heading2"`; `### N.N` → `Heading3`; body → `BodyText`.
- Bullets → `pStyle="Compact"` + `numPr ilvl 0`; numId varies per list (e.g. 1003 generic,
  1004 Section 7 list, 1005 Section 8 list). Reuse the nearby list's numId for bullets.
- Bold run: `<w:rPr><w:b /><w:bCs /></w:rPr>`; italic: `<w:i /><w:iCs />`. XML-escape & < >.
- Section 11 "gaps" sub-items are INLINE dash-separated runs inside ONE BodyText paragraph
  (space, "-", space, italic label, text) — NOT separate list paragraphs. Append runs before `</w:p>`.
- Doc uses curly apostrophe U+2019 and en/em dashes.

**Why:** Re-deriving this each time is slow; the inline-gaps quirk in Section 11 is easy to
get wrong (it looks like a bullet list but is one paragraph).

## Gotcha: string-surgery zips can be "corrupt" in Word even when all checks pass

Hand-building the .docx zip (reusing source ZipInfo objects) can yield a package
**Microsoft Word rejects as corrupt** even though `zipfile.testzip()` is None, every
XML part parses, tags are balanced, and all styles/numIds are defined. python-docx
(lxml) will also open it fine — so those checks are NOT sufficient to prove Word will.

**Fix (reliable):** load the file with python-docx and immediately re-save it — the
re-serialization produces a Word-canonical package that opens cleanly. Verify the
re-saved copy still contains your insertions + correct section order, then swap it in.

**Install note:** the managed `installLanguagePackages({language:"python",...})` failed
for python-docx here; `python3 -m pip install --target /tmp/pylibs python-docx` then
`PYTHONPATH=/tmp/pylibs python3 ...` works as a throwaway.

**How to apply:** after ANY direct document.xml string surgery, always finish by
round-tripping through python-docx before presenting the file to the user.
