---
name: VCG live admission boundary
description: Operating-mode and fail-closed rules for the Velocity Capital Growth governance bridge.
---

VCG must distinguish demo, paper, and live operation explicitly. Live signal admission requires a keyed receipt chain, symbol and strategy allowlists, quantity and notional limits, a confidence floor, and a signal-age limit. A durable admin-controlled emergency stop blocks admission in every mode.

**Why:** A permissive demonstration gate can be useful without being safe for live financial execution. Environment labels, synthetic receipts, or a successful pre-trade response must never be mistaken for broker-confirmed or reconciled activity.

**How to apply:** Any new VCG execution, dashboard, SDK, or broker connector must consume the shared control state, preserve the mode label, fail closed in live mode, and keep broker reconciliation and cash-source status visibly unavailable until real source-bound evidence exists.