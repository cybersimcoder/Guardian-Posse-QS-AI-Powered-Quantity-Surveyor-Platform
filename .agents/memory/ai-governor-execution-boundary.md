---
name: AI Governor execution boundary
description: Durable enforcement and evidence rules for the unified Guardian Posse AI Governor control plane.
---

AI Governor authorization binds the project, agent, tool/action, canonical payload hash, active policy version/digest, approval when required, and a server-issued expiring lease. Activation, revocation, approval, and execution use the same project transaction lock. Replaced or revoked authority permanently invalidates pending proposals.

**Why:** Separate checks or unrelated locks allow revocation, policy replacement, expiry, or payload mutation to race execution. A successful state change without an atomic receipt also creates an evidence gap.

**How to apply:** Write each successful state transition and its project-scoped hash-chain receipt in one database transaction. Receipt denied/replayed attempts where identity is known. Keep v1 execution limited to deterministic no-side-effect adapters; any external adapter needs its own allowlist, limits, failure model, and receipt-backed contract.

Primary Governor receipts are authoritative; a secondary shared-feed projection
failure must not relabel a committed action as failed or invite a retry.

**Why:** Post-commit projection exceptions can otherwise return an error after
the authoritative state already changed, confusing callers about whether an
action took place.

**How to apply:** Return the committed primary outcome and log the projection
gap explicitly. Keep admission, bounded deterministic validation, and its
terminal receipt under the project transaction lock. Do not extend this
short-transaction model to network or host-effect adapters; they require a
separate revocable execution and crash-reconciliation protocol.