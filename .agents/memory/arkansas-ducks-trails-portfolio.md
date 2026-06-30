---
name: Arkansas Ducks & Trails portfolio (#23–#26)
description: Honesty boundary + lockstep surface for the outdoor-recreation patent group added to the Guardian Posse portfolio.
---

# Arkansas Ducks & Trails inventions (#23–#26)

Four outdoor-recreation inventions added to the Guardian Posse patent portfolio, publicly
implemented at **arkansastrails.org** ("Powered by Guardian Posse AI"). Portfolio grew 22 → 26.
Inventor James Michael Collins ("Kojie"), assignee Guardian Posse, LLC, stage `preparing`.

- #23 regulation-aware multimodal outdoor-area image analysis
- #24 provenance-gated multi-agent outdoor-intelligence system
- #25 offline-first outdoor regulation-intelligence (PWA)
- #26 environmental context-weighted AI outdoor trip planning

## Honesty boundary (non-negotiable)
**Why:** the originating disclosure overclaimed; a lawyer-grade filing posture must not repeat it.
**How to apply:** when editing any #23–#26 file (or marketing that cites them):
- Keep the product/holding brand **"CPWE.AI" OUT** of filing-facing text. Name arkansastrails.org
  only as the factual, public implementation.
- #24's multi-agent **relay is an accountable dispatch/record layer — it does NOT re-derive or
  algebraically prove coordinates.** A VERIFIED coordinate is only as strong as its bound
  authoritative source. (Same family as `verification-claims-honesty.md`.)
- The Ω integrity score **shares its algebraic form with invention #10** and is **not** separately
  claimed — the expression alone is abstract under 35 U.S.C. §101; only its concrete delivery-gate
  use is claimed. (See `truth-sequence-cohort-fitness.md` for the #10 Ω.)
- No fabricated accuracy stats (the disclosure's "eliminate 96.3%" was dropped); no
  "Sovereign Constant" skip-distance values anywhere.
- Claim only the **applied combination**; disclaim classical primitives (multimodal inference,
  schema-constrained decoding, service-worker caching, RAG retrieval, weighted scoring).
- Outputs are **assistive, not legal determinations**.

## Lockstep surface (what moves together when a portfolio group is added)
**Why:** the portfolio count and ranges live in several places that silently drift.
**How to apply:** adding a group (model: #19–#22 pattern) requires, in lockstep:
- `patent-filing/inventions/NN-*.md` + `applications/NN-*.md` (docket GP-NP-NN; PART B figure list
  must match the drawing spec; "Total sheets: N").
- `patent-filing/drawings/specs/NN-*.mjs` → `gen:patent-drawings <slug>` (renderer takes **one**
  slug per run via argv[2]; run once per slug or no-arg to regenerate all). Verify each PDF page
  count == "Total sheets".
- `patent-filing/STATUS.md`: portfolio count, every `#11–#NN` range, table rows, a per-group note
  block.
- `ARCHITECTURE.md` §8.1 (two range mentions), §8.2 table rows, §8.3 detail entries, §9 closing
  range note.
- `artifacts/atombeam-grid/scripts/gen-diligence-pdf.mjs`: `PORTFOLIO[]` rows, every
  "N-invention" string, the Q11 narrative count ("Sixteen more (#11–#26)") — then
  `node scripts/gen-diligence-pdf.mjs` from the atombeam-grid root and verify via pdftotext.
- `patent.ts` files are **NOT** touched — live "Patent Pending" badges only on USPTO receipt
  (see `patent-marker-honesty.md`).
