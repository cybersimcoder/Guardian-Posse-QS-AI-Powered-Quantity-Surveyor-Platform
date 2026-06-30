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

**Portfolio scope:** 18 inventions (#01–#18). #01–#10 filed as provisionals
2026-06-22 (receipts not yet in hand); #11–#18 are NOT filed — stage `preparing`.
#14 (OT/ICS Safety-Floor Action Gate) and #15 (Record-Replay-Evaluate assurance
harness) are Guardian Posse Cybersecurity (gpcybersecurity.com) candidates.
#16/#17/#18 are **Velocity Capital Growth** trade-governance candidates (#16
self-calibrating veto + counterfactual shadow book; #17 closed-loop guard-quality
self-audit feeding #16; #18 capability-aware quorum + hysteresis vs phantom closes).
All inventor James Michael Collins, assignee Guardian Posse, LLC. Velocity Capital
Growth, like GP Cybersecurity, is NOT a built artifact here — only `/patent-filing/`
+ the diligence PDF need changes (no `patent.ts`). TRADE-SECRET exclusion pattern:
"Sovereign 144" (#14/#15) AND the #16–#18 bounded-calibration constants (step sizes,
precision band, sample gates, horizon, count K, dwell window) — symbolic roles only,
never transcribe concrete values. **Lockstep set when adding inventions:** (1)
STATUS.md table rows + intro narrative count (drifts silently from rows) + a per-set
note; (2) Energration diligence PDF `gen-diligence-pdf.mjs` PORTFOLIO array +
Q6/Q11/Q12/Q26 count text (now "18-invention") then regen+pdftotext-verify; (3) root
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
