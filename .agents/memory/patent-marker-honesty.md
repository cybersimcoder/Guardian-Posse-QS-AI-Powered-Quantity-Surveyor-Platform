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

**Portfolio scope:** 15 inventions (#01–#15). #01–#10 filed as provisionals
2026-06-22 (receipts not yet in hand); #11–#15 are NOT filed — stage `preparing`.
#14 (OT/ICS Safety-Floor Action Gate) and #15 (Record-Replay-Evaluate assurance
harness for nondeterministic AI agents) are Guardian Posse Cybersecurity
(gpcybersecurity.com) candidates, inventor James Michael Collins. "Sovereign 144"
constants/equations are TRADE SECRET — deliberately excluded from all disclosures
and packets; never transcribe or file them. The Energration diligence PDF
(`artifacts/atombeam-grid/scripts/gen-diligence-pdf.mjs`) mirrors this portfolio:
the PORTFOLIO array + Q6/Q11/Q12/Q26 count text (now "15-invention") must stay in
lockstep with STATUS.md, and STATUS.md's intro narrative count drifts silently from
its table rows — reconcile both when adding inventions.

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
