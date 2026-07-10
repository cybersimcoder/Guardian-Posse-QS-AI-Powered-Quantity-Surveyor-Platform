---
name: Verified Legal AI demo — curated-example-only chips
description: How the /demo page guarantees a "Verified" outcome without faking or hiding caveats.
---

# Demo page: curated examples instead of open-ended input

The user rejected any fix that hides/relabels caveated verdicts. `deriveVerdict` (legalVerifyContract.ts)
is real: verdict="verified" only when confidence ≥85 AND every agent status="pass" AND no bad-law
citation. The original 3 seed fixtures (non-compete/fair-use/at-will) all had at least one flagged
agent by design (to demo the audit catching something) — so they could NEVER show "verified", which
read as a bug to the user.

**Fix shape:** kept the honest logic untouched. Instead:
- Added 3 new curated fixtures with genuinely clean facts (statute-of-frauds, miranda, copyright-duration)
  where every agent legitimately passes — they compute "verified" through the real pipeline, not by
  overriding the verdict.
- Added a `forceCurated` flag (client → POST body → route) that skips the live Gemini call entirely for
  prepared-example chips, so outcomes are deterministic/reproducible instead of depending on live-model
  variance run to run.
- Removed the free-text question textarea from Demo.tsx entirely — the demo is now curated-examples-only,
  so every path a visitor can click is guaranteed to hit a fixture with a known, honest verdict.
- The old non-compete/fair-use/at-will fixtures are left in the CURATED map (still reachable if someone
  POSTs matching text directly) but are no longer in SEED_QUESTIONS or the chip UI.

**Why:** "verified" must stay earned by the real rubric; the fix is curating which examples are shown,
never bypassing what the rubric computes.

**How to apply:** if asked again to make a demo/marketing surface "show a better result," check first
whether the underlying scoring is real and correct — if so, the fix is example curation + determinism,
not touching the verdict logic.
