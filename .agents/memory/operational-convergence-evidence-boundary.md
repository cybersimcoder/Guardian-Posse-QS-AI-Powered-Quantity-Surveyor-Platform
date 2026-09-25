---
name: Operational convergence evidence boundary
description: Trust rules for tenant-scoped convergence, relay, HiveMind, and agent status surfaces.
---

Operational convergence must treat generic audit events, stored receipt references, and live process state as different evidence classes. A receipt-linked event is historical evidence, not proof that an agent is currently active or that a receipt was cryptographically verified.

**Why:** Generic events and process-wide relay telemetry can otherwise create false activity claims or disclose one global runtime's state to unrelated tenants.

**How to apply:** Require tenant ownership, a type-qualified event, an explicit recognized agent ID, and a receipt reference before showing agent-linked evidence. Keep global relay telemetry administrator-only until it has a persisted tenant scope. Use “receipt evidence” language unless a verifier actually validated the receipt.

Session-authenticated Hub custody, local hash-linked proof, HTTP relay acceptance, and device-signed execution are four different claims. A stored metadata receipt or shared-bearer result cannot be promoted to device-origin proof by adding a chain hash.

**Why:** A security review found that a bearer-only receipt intake could accept forged hash-shaped metadata, while a Hub command-result row could be mistaken for physical execution. Even after session binding and durable sequencing, those transports still do not independently attest the device.

**How to apply:** Verify local chain state before relay; require exact, identity-bound acknowledgement before labeling delivery; label shared-bearer outcomes unverified; reserve device-execution claims for per-device signed outcomes checked at the executor. Keep offline local proof valid but explicitly mark relay work queued.