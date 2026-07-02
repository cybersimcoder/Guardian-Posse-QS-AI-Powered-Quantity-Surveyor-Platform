---
name: Patent marker honesty + filing-record location
description: How "Patent Pending" must be gated on a real filing, and where the patent paperwork lives.
---

"Patent Pending" is a LEGAL status, not marketing copy. Under 35 U.S.C. § 292
(false marking) it may only be shown AFTER a patent application (provisional or
non-provisional) is actually filed with the USPTO. Before filing, the only honest
public marker is "Patent application in preparation".

**How it's wired here:** each relevant web artifact has `src/lib/patent.ts`
(status enum `preparing | pending | granted`, default `preparing`) + a
`PatentBadge` component that renders the honest label from that status. Flipping
to "Patent Pending" is a ONE-field change (`stage: "pending"` + appNumber) — but
only lawful once `/patent-filing/STATUS.md` shows that invention as `filed` with a
real application number. Never set `pending` pre-filing.

**Why:** repo posture is STRICT-HONESTY; slapping "Patent Pending" on unfiled
work is false marking and contradicts the whole project's stance.

**Portfolio scope:** 22 inventions (#01–#22). #01–#10 filed as provisionals
2026-06-22 (receipts not yet in hand); #11–#22 are NOT filed — stage `preparing`.
#14 (OT/ICS Safety-Floor Action Gate) and #15 (Record-Replay-Evaluate assurance
harness) are Guardian Posse Cybersecurity (gpcybersecurity.com) candidates.
#16/#17/#18 are **Velocity Capital Growth** trade-governance candidates (#16
self-calibrating veto + counterfactual shadow book; #17 closed-loop guard-quality
self-audit feeding #16; #18 capability-aware quorum + hysteresis vs phantom closes).
#19/#20/#21/#22 are **Code Witness Academy** Biblical-Hebrew ELS candidates (#19
3-D cylindrical ELS visualization; #20 full-spectrum skip-distance resonance
analysis; #21 multi-term convergence-zone detector; #22 cascading multi-provider
AI Hebrew transliteration). Honesty for #19–#22: neutral instrument framing — NEVER
claim an ELS pattern proves intent/authorship or anything theological/supernatural;
claim only the applied combination, never the classical primitives (local-maxima,
sliding window, k-NN retrieval, AI API calls, deterministic phoneme map, UTF-16).
All inventor James "Kojie" Collins (= James Michael Collins, kojie@kojie.works),
assignee Guardian Posse, LLC. Velocity Capital Growth, GP Cybersecurity, and Code
Witness Academy are NOT built artifacts here — only `/patent-filing/` + the
diligence PDF need changes (no `patent.ts`). TRADE-SECRET exclusion pattern:
"Sovereign 144"/"Sovereign Constants" significant skip-distance VALUES (114/144/216/288/432
& multiples — hits #20 hardest) AND the #16–#18 bounded-calibration constants (step sizes,
precision band, sample gates, horizon, count K, dwell window) — symbolic roles only,
never transcribe concrete values. NOTE: "Sovereign144" is a PUBLIC product/brand name
(diligence software-list, GP hub) so the brand token is not itself secret — but in
patent-DISCLOSURE files prefer "Sovereign Constants (withheld)" so 144 is never
associated with a "significant skip distance"; a naive `\b144\b` scan also matches the
REAL legal citations "Alice, 573 U.S. at 216" and "NYC Local Law 144" (both must stay).
**Drawing PDFs:** specs in `patent-filing/drawings/specs/NN-*.mjs` → `pnpm --filter
@workspace/atombeam-grid run gen:patent-drawings [slug]` → `applications/NN-*-drawings.pdf`;
figure count MUST equal the packet's "Total drawing sheets". **Diligence PDF** has NO
package script — run `node scripts/gen-diligence-pdf.mjs` from the atombeam-grid root.
**Lockstep set when adding inventions:** (1)
STATUS.md table rows + intro narrative count (drifts silently from rows) + a per-set
note; (2) Energration diligence PDF `gen-diligence-pdf.mjs` PORTFOLIO array +
Q6/Q11/Q12/Q26 count text (now "22-invention") then regen+pdftotext-verify; (3) root
ARCHITECTURE.md §8 (derived view — table 8.2, §8.3 detail, stage line, §119(e) scope,
closing note). ARCHITECTURE.md silently drifted (stale at #11–#13) through the #14/#15
task — always reconcile it too.

**How to apply:**
- Patent paperwork lives in top-level `/patent-filing/` (NOT under any artifact's
  served dir). Per-invention disclosures cite REAL code/formulas; inventor names,
  conception dates, prior-art results, app numbers stay `TODO` — never fabricate.
- Place the public marker only where the patentable math is shown, and do NOT let
  it contradict in-page honesty disavowals: e.g. the atombeam VeriGate page itself
  states the VTS log-geometric-mean combiner is "classical … not claimed", so the
  marker sits on the CRTA section (the genuinely novel keyed binding), not VTS.
- Candidate strength (engineering opinion, not legal): CRTA strongest; VeriGate
  system moderate (combiner is prior art); Verified-Legal replay-identity+verdict
  moderate; Talent Scout BEM matching weakest (all components prior art, only the
  combination). Final patentability is the attorney's call.

**2026-07-02 business decision — public "filed" markers removed from atombeam-grid:**
user asked to remove all "patent filed/application in preparation" claims about
the OWN unfiled CRTA/VeriGate invention from the live site (worried customers
would feel misled once they learn nothing is granted yet). Removed: `PatentBadge`
component + `lib/patent.ts` (deleted, no longer used anywhere), the VeriGate page
badge, and every "Patent #NN" / "Patent Appl. Filed" chip on the LivePipeline demo.
**Distinct from and does NOT touch:** the separate real ~70-issued-patent
`PatentPortfolio.tsx` section (third-party AtomBeam compaction patents, already
granted) — user explicitly chose to keep that. If patent UI is re-added later for
CRTA/VeriGate, confirm with the user first; the underlying `/patent-filing/`
paperwork and STATUS.md record are untouched, only the public-facing marker was
pulled from the site.
