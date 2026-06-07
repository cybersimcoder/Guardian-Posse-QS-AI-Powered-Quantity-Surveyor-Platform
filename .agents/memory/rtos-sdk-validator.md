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
