---
name: RTOS SDK validator honesty + wiring
description: The atombeam-grid SDK→RTOS compatibility validator — two-layer honesty model and the two non-obvious wiring gotchas it hit.
---

# SDK → RTOS Compatibility Validator (atombeam-grid)

Two-layer feature, STRICT-HONESTY: layer 1 = deterministic static signal scan
(`rtosScan.ts`, ground truth, same input→same output, no AI); layer 2 = advisory
Gemini remediation plan built ONLY from layer-1 findings, gracefully `null` when AI
is unconfigured or errors.

**Honesty rule (do not weaken):** the scan reports SIGNALS, never a certification;
zero findings ≠ portable; AI guidance is advisory only. Real proof is the on-target
validation ladder (target-toolchain compile → RTOS conformance suite e.g. Zephyr
ztest/twister or ARM CMSIS-RTOS2 validation → hardware timing/footprint). A skipped
AI step is reported as "no plan", never as a pass.

## Two wiring gotchas (non-obvious, cost real debug time)

- **Gemini model name:** the Replit AI-integrations Gemini proxy rejects
  `gemini-2.0-flash` with `{"error":{"code":"UNSUPPORTED_MODEL"}}`. Use
  `gemini-2.5-flash` (what the rest of api-server uses). The graceful fallback hid
  this as a silent `guidance:null` — check server logs for the guidance error.
- **New public AI endpoints must be added to the `aiLimiter` path list in
  `app.ts`** (both `/api/...` and `/api-server/api/...` forms). Otherwise they fall
  back to the broad 200/min general limiter instead of the 20/min AI cap, leaving an
  LLM-token-drain abuse surface. **Why:** the general limiter does not bound LLM cost.

**How to apply:** any time you add a route that calls a model, register it in the
`aiLimiter` array and confirm the model string against an already-working endpoint.

## Requirements / regulations / path-forward layer (deterministic, third leg)

`rtosRequirements.ts` is a SINGLE SOURCE OF TRUTH separate from the scan: SOW
deliverables, governing regulations grouped by family, and a grade-6 path-forward.
`buildRequirementsReport(scan)` is a PURE join — it sums `scan.byCategory` counts
over each item's category list into a `flagged` count and NOTHING ELSE. The static
`coverage` enum (none|signal|partial) is honesty posture and must NEVER be promoted
by findings. The route returns this independently of the Gemini layer so the
client-side Markdown export is always complete.

**Honesty (do not weaken):** heavy deliverables stay `coverage:"none"`; regulations
are a *governance map*, not a compliance assessment ("which apply depends on
target/customer; tool checks no compliance, only flags patterns several restrict").
**Why:** flag counts are signals, not completion state; conflating them re-introduces
the overclaim the whole feature exists to avoid.

**Category drift trap:** every `relatedCategories`/`coversCategories` entry must be a
REAL scanner category id. `rtosScan.ts` does NOT export its RULES list, so the test
derives the category universe by scanning a source string that trips one rule per
category, then asserts membership — keep that trigger source in sync if rules change.
