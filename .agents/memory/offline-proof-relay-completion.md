---
name: Offline proof versus relay completion
description: Distinguishes locally verified governance proof from completion of queued external relay work.
---

A governance run is a verified local proof when all local receipts are audit-finalized, the terminal CRTA seal passes, and the run-scoped chain verifies, even if unavailable external relay work remains queued and the overall status is degraded.

**Why:** Offline operation intentionally queues replayable relay work. Treating that honest degradation as “not proven” concealed a valid 11-receipt local chain and made offline proof impossible by definition.

**How to apply:** Present “local CRTA proven; relay queued” for degraded runs with no failed/skipped local steps and a valid terminal seal. Reserve full completion for runs where relay-dependent work also completes.