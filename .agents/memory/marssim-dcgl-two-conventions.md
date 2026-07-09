---
name: MARSSIM page internal DCGL_W self-consistency
description: marssim.tsx mixes an Elk Creek site-specific DCGL_W (18,000/350,000, EMC=1.8×) with a generic Smith-East-Lab backend convention (5,000/15,000, EMC=3×); several spots drifted to the wrong one.
---
marssim.tsx has TWO legitimately different DCGL_W conventions in play:
1. Site-specific (Elk Creek Aux Building, used almost everywhere on the page incl. Classification Panel, hot zone, saveSmear elevated flag): C-14=18,000, H-3=350,000, DCGL_EMC=1.8×.
2. Generic backend convention (api-server parse-universal.ts "Smith-East Lab, KUMC"): C-14=5,000, H-3=15,000, DCGL_EMC=3×. Only valid for the Atom Feed tab's server-derived fraction/status fields (summary.maxC14Fraction etc., fractionBand threshold 3.0) — those numbers come from the backend so displaying 5,000/15,000 there is self-consistent, not a bug.

**Why:** three real bugs were found and fixed from constants drifting to the wrong convention: Regulation Map class cards showed dcglW 5000/15000 instead of 18000/32400; the inline Sign Test's `DCGL_W` was hardcoded to 5000 instead of 18000, silently testing pass/fail against the wrong threshold; the hot-zone drill-down EMC breach bars used `frac >= 3.0` + labels "(15,000)"/"(45,000)" instead of the correct 1.8× multiplier + "(32,400)"/"(630,000)".

**How to apply:** when auditing any DCGL_W/DCGL_EMC number in marssim.tsx, check which convention the surrounding block already uses (search for "site-specific" wording or look at whether it renders 18,000/350,000 elsewhere in the same block) before assuming a value is wrong — the Atom Feed tab's 5,000/15,000 is correct in place, everything else should be 18,000/350,000/32,400/630,000 (1.8×).
