---
name: USPTO patent drawings toolkit
description: How patent drawing PDFs are produced and the 37 CFR 1.84 constraints that bit us.
---

Drawing PDFs for the 12 patents are produced by a declarative pdfkit renderer
(`artifacts/atombeam-grid/scripts/gen-patent-drawings.mjs`, npm `gen:patent-drawings`)
that consumes one spec per patent in `patent-filing/drawings/specs/NN-slug.mjs` and
writes `patent-filing/applications/NN-slug-drawings.pdf`. Specs use normalized 0..100
coords; nodes/edges for block diagrams + flowcharts, freeform `draw` ops for trees/
curves/tables. An optional argv slug (exact filename match) regenerates one packet in
isolation so parallel authoring doesn't race on every PDF.

**37 CFR 1.84 text-size rule (the one that bit us):** numbers, letters, and reference
characters must be ≥ 1/8 inch = **9 pt**. The first pass let the renderer defaults
(8 pt header, 8.5 pt edge labels / diamonds) and many spec `size` values (down to 7)
emit sub-9 text — an examiner-objection. Fix = a single render-time floor `clampPt`
applied to **every** text path (node/diamond/rect text, edge labels, freeform text,
header), not per-spec sizing.
**Why:** trusting per-spec sizes is unenforceable across 12 hand/subagent-authored
files; one choke point guarantees compliance regardless of input.
**How to apply:** never add a new text path without routing its size through `clampPt`;
size boxes for 9 pt (sub-9 values are silently raised and may overflow).

Other invariants: figure count MUST equal the packet's "Total drawing sheets" and FIG
numbers/contents must match the packet's Brief Description + PART B. Embed a Unicode TTF
(DejaVu Sans) or math/Greek glyphs (→ ≠ ≤ Φ Ω Ψ ‖) render as boxes. STRICT-HONESTY:
conceptual line art only, math verbatim from the spec, no built/tested/certified/
deployed claims; keep honest captions (e.g. "tamper-evident (non-keyed)", "not a
conformance certification").
