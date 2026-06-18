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
