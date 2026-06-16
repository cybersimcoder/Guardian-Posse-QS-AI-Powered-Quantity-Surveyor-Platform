---
name: VeriGate Bridge whitepaper PDF export
description: How the professionally-formatted whitepaper PDF is generated and the drift/honesty caveats around it.
---

The Bridge page (`atombeam-grid` `BridgeDemo.tsx`) downloads a print-ready PDF of the
VeriGate Bridge white paper. The PDF is a **committed artifact** at
`public/bridge/VeriGate-Bridge-Integration-Whitepaper.pdf`, generated from the source
markdown in the same dir by `scripts/gen-bridge-whitepaper-pdf.mjs`
(`pnpm --filter @workspace/atombeam-grid run gen:whitepaper-pdf`).

The generator is a **hand-written markdown-subset renderer** on top of `pdfkit`
(mirrors the light/ink print style of `gen-team-pdf.mjs`). It handles the constructs the
doc actually uses: h1/h2/h3, paragraphs, **bold** + `inline code`, bullet/numbered/
checkbox lists, pipe tables, fenced code blocks, blockquotes, `---` rules, and the
`**Key:** value` metadata block under the title.

**Why / caveats:**
- It is a MANUAL step (same as `gen:oscal`): re-run + commit after ANY edit to the
  markdown or the committed PDF goes stale and misrepresents the (honest) source text.
- Because it's a custom subset parser, markdown features outside the subset can silently
  diverge — keep the markdown within the supported constructs, or extend the renderer.
- `pdfkit` continued-inline text: render runs with `doc.text(run, x, y, {width, continued:!last})`
  for the FIRST run then `doc.text(run, {width, continued:!last})` for the rest, where
  `width` is the column width measured from `x` (= `R - x`). A wrong width expr causes
  runs to overlap/interleave.

**Honesty:** this is presentation only — the PDF must reproduce the markdown's honesty
boundaries verbatim; never let the renderer add/drop claims. The download tile keeps the
PDF primary + a secondary markdown-source link; the two `<a>` are siblings (no nested
anchors — nesting triggers a React hydration error).
