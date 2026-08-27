---
name: Operational convergence evidence boundary
description: Trust rules for tenant-scoped convergence, relay, HiveMind, and agent status surfaces.
---

Operational convergence must treat generic audit events, stored receipt references, and live process state as different evidence classes. A receipt-linked event is historical evidence, not proof that an agent is currently active or that a receipt was cryptographically verified.

**Why:** Generic events and process-wide relay telemetry can otherwise create false activity claims or disclose one global runtime's state to unrelated tenants.

**How to apply:** Require tenant ownership, a type-qualified event, an explicit recognized agent ID, and a receipt reference before showing agent-linked evidence. Keep global relay telemetry administrator-only until it has a persisted tenant scope. Use “receipt evidence” language unless a verifier actually validated the receipt.