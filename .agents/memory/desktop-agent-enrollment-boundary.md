---
name: Desktop agent enrollment boundary
description: How machine clients cross the browser-auth boundary without exposing a shared platform key.
---

Desktop machine-write routes may bypass browser session middleware only on an exact method-and-path allowlist. Every bypassed handler must independently require either a short-lived, single-use enrollment ticket or the enrolled node’s credential.

**Why:** Machine clients do not have browser sessions, but a generic bypass or reusable shared bootstrap secret would let any leaked installer impersonate every node. Browser middleware must not accidentally block valid node credentials before route-level validation either.

**How to apply:** Authenticate installer issuance with the browser identity, store only a hash of the expiring enrollment ticket, atomically consume and bind it to one node, then issue a separate random node credential whose hash alone is persisted. Never embed the platform bootstrap key in downloadable scripts or long-lived service definitions.

Accepted desktop telemetry must also advance a durable per-node chain head in the same database statement that stores the trusted record. Require the exact next sequence and persisted predecessor for live and offline payloads; replays and gaps are terminal, not integrity-verified records.

**Why:** A valid credential and HMAC prove who created a payload but do not prove freshness. Without persisted sequence/predecessor state, a captured valid message can be replayed to inflate or falsify posture.

**How to apply:** Persist the agent’s local sequence/head before sending, enforce the chain transition atomically on the server, and retain a per-node sequence uniqueness invariant. In offline recovery, process in order, drop terminal duplicates/integrity failures, and retain only retryable storage failures.