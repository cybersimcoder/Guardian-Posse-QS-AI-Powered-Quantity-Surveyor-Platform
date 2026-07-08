---
name: Guardian Posse patent portfolio lockstep (#23–#28)
description: Honesty boundary + lockstep surface for portfolio groups added to the Guardian Posse patent filing (Arkansas Ducks & Trails #23–#26, Talent Scout #27, Attestation Composition Algebra #28).
---

# Guardian Posse portfolio additions (#23–#26 Arkansas Ducks & Trails, #27 Talent Scout, #28 Attestation Composition)

Outdoor-recreation inventions added to the Guardian Posse patent portfolio, publicly
implemented at **arkansastrails.org** ("Powered by Guardian Posse AI"). Then #27 added for the
Guardian Posse business-development & talent platform ("Talent Scout"). Then #28 added as the
synthesis capstone invention — "Attestation Composition Algebra / Trust Monoid" — composing and
generalizing #01–#27. **Portfolio is now 28** (grew 22 → 26 → 27 → 28). Inventor: James (Kojie) Collins, assignee Guardian Posse, LLC, stage `preparing` (never "Patent Pending" pre-receipt).

- #23 regulation-aware multimodal outdoor-area image analysis
- #24 provenance-gated multi-agent outdoor-intelligence system
- #25 offline-first outdoor regulation-intelligence (PWA)
- #26 environmental context-weighted AI outdoor trip planning
- #27 input-bound, protocol-versioned cryptographic receipts for AI-assisted records (Talent Scout)
- #28 Attestation Composition Algebra / Trust Monoid — deterministic, order-independent composition of content-addressed attestation receipts into a re-derivable composite trust score with a no-laundering severity floor (synthesis of #01–#27)

## #27 honesty boundary (non-negotiable)
**Why:** receipt-layer claims are easy to overstate into "tamper-proof" / "proves the AI is right".
**How to apply** when editing any #27 file:
- Receipt proves **integrity + binding** (output↔model/source↔inputs↔protocol), **NOT semantic
  correctness** of the AI output.
- Receipts are **UNKEYED SHA-256** → assume a **trusted store**; **tamper-EVIDENT, not
  tamper-PROOF** (a party that can rewrite both stored payload AND stored receipt forges a
  self-consistent record). Keyed/HMAC/signed = a strengthening *option*; HMAC-SHA-256 is used in
  the platform only for **opt-out tokens**, not receipts.
- The **deterministic fallback** computes a **LOCAL equivalent**; it does **NOT** reproduce or
  prove the remote model's output. Envelope source/model field records which path ran.
- **"S144 / Sovereign 144"** = protocol-version token only (sovereign144.com); **no trade-secret
  "Sovereign Constant" numeric values** anywhere.
- Overlap caution vs **#01** (CRTA round-trip attestation) and **#11** (compliance bundle) — claim
  only the record-management **receipt-LAYER** combination.
- Keep **"CPWE AI" OUT of filing-facing text** — and the literal string was also dropped from the
  STATUS.md #27 note block (architect flagged it even in the internal "deliberately kept out"
  guardrail; safest to not name it).

## #23–#26 honesty boundary (non-negotiable)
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
  "N-invention" string (×3: header + two more), the Q11 narrative **spelled-out count + range**
  (was "Sixteen more (#11–#26)" → "Seventeen more (#11–#27)") plus a per-invention Q11 sentence —
  then `node scripts/gen-diligence-pdf.mjs` from the atombeam-grid root and verify via pdftotext.
  Note: ranges appear as Unicode en-dash `\u2013` in the source strings; grep with `.` between
  numbers, not a literal hyphen.
- `patent.ts` files: adding new `PATENT_NN` consts at `stage: "preparing"` for a new group IS
  expected (mirrors #44–#46 precedent) — the "don't touch" rule only means never set
  `stage: "pending"` / live "Patent Pending" pre-receipt (see `patent-marker-honesty.md`).
- `artifacts/atombeam-grid/src/pages/Home.tsx`: the portfolio-count prose paragraph near the
  patent badge grid (e.g. "38 filed ... #29–#33 and #44–#46 in preparation ... 41 inventions
  total") is a **separate hardcoded surface** from STATUS.md/patent.ts and silently drifts too.
- `lib/neurpac-pcm/src/index.ts` barrel exports are a lockstep surface too and can silently miss a
  group (found PCM-XXVI PKPI #48 and PCM-XXVII TRWCG #50 missing on a later pass) — after adding a
  PCM-* module, grep the barrel for its export block, don't assume it was wired when the invention
  docs were written.
- Portfolio now 49 (#01–#28, #34–#54). #51 ADNB, #52 GPBTA, #53 PEGKA, #54 GGEV all follow the
  "unpaired primitive" gap pattern also seen in #48/#50: find a PCM-* primitive with a field or
  index scheme that another PCM-* primitive never reads/validates (e.g. PCM-VII AnalogCodec had no
  CRTA binding; PCM-VIII GeodesicTileNetwork had no port-split awareness; PCM-IV's `minEntropy` was
  computed but never gated before HMAC use; PCM-V EvolutionEngine's flat `patternIndex` was never
  validated against PCM-VIII tile ownership) and add a thin, provably-bounded bridge/gate between
  them — cheap to find more of this family by auditing PCM-I..PCM-XXXI pairwise for "never
  referenced together"; 3-way ownership/classification gates (GPBTA, GGEV) reuse the same
  Isabelle datatype-case-split proof shape.
