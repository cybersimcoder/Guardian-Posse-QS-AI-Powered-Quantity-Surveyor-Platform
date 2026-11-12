---
name: Offline proof versus relay completion
description: Distinguishes locally verified governance proof from completion of queued external relay work.
---

A governance run is a verified local proof when all local receipts are audit-finalized, the terminal CRTA seal passes, and the run-scoped chain verifies, even if unavailable external relay work remains queued and the overall status is degraded.

**Why:** Offline operation intentionally queues replayable relay work. Treating that honest degradation as “not proven” concealed a valid 11-receipt local chain and made offline proof impossible by definition.

**How to apply:** Present “local CRTA proven; relay queued” for degraded runs with no failed/skipped local steps and a valid terminal seal. Reserve full completion for runs where relay-dependent work also completes.

An HTTP or transport failure without a backend receipt does not establish which governance step executed or failed. Stop automatic mutation retries after such a failure; let the operator decide whether to retry.

**Why:** The request may have failed before execution or lost its response after a server-side commit. Inventing a failed INPUT-CR misstates the available evidence, and automatically resubmitting can duplicate effects.

**How to apply:** Show the request error and an unconfirmed/no-receipt state, distinguish authentication rejection from backend unavailability, and retain receipt-based failure states only when the backend actually returned them.