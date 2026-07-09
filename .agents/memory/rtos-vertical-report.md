---
name: RTOS Compliance vertical report
description: Consolidated /rtos-compliance page re-projects rtosTargets.ts by vertical; keep target ids and status badges in lockstep with the single source of truth.
---

`artifacts/atombeam-grid/src/data/rtosVerticalReport.ts` + `src/pages/RtosCompliance.tsx`
(nav: "RTOS Compliance" under VeriGate, route `/rtos-compliance`) is a **re-projection**
layer over `rtosTargets.ts` (`RTOS_TARGETS`, `atomBeamStatus`), grouped by vertical
(Maritime → DoD/Federal → FreeRTOS commercial, in that priority order) with regulation
and patent citations attached to each target recommendation.

**Why:** the house STRICT-HONESTY convention requires every capability claim to map to a
real regulation or patent, and requires status badges to never drift into a second,
independently-maintained ledger. This file is deliberately *not* a new source of truth —
it only cites target ids that already exist in `rtosTargets.ts` and reuses
`ATOMBEAM_STATUS_META`/`TARGET_CERT_META` for rendering. It intentionally does not
duplicate the full gate report (`/rtos`) or the SDK validator (`/rtos-sdk`) — it links to
them as annexes.

**How to apply:** whenever `rtosTargets.ts` changes a target's `atomBeamStatus`, or a new
target/harness lands (e.g. a new native/*-harness), re-check
`rtosVerticalReport.ts`'s `recommended[].targetId` list and each vertical's `rationale`/
`honestGap` text for drift before shipping. Grep both files for target ids to catch typos.
