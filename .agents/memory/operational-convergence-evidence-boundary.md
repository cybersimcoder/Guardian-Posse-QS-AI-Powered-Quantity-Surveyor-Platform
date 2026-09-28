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

Command denial, campaign stop, device quarantine, and sandbox execution are separate dispositions. A blocked action does not enter quarantine or a sandbox merely because it failed a gate; a campaign stop only cancels pending work and does not prove that in-flight commands stopped.

**Why:** A combined cybersecurity view could otherwise turn ordinary policy rejection into a false containment claim or treat an unrelated training sandbox as proof of Pi execution isolation.

**How to apply:** Keep each bucket tied to its own owner-authorized source and exact action/device identity. Show a gap where the quarantine source lacks owner-bound physical identity or the sandbox has no action-specific execution proof. Distinguish historical stop records from current containment.