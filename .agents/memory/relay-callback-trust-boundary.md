---
name: Relay callback trust boundary
description: Durable service-authentication rules for the public relay's project-data callbacks and reads.
---

External relay traffic that can read or change project data must use a
fail-closed HMAC envelope over the method, exact request path, raw-body digest,
timestamp, nonce, and key identifier. Key rotation uses an overlapping
server-side key ring. A successful signature alone is insufficient: the key
must have an explicit allowed tenant or project grant, and the request scope
must match the project derived locally from the job, photo, or measurement.

**Why:** A shared upstream credential or caller-supplied owner value can prove
who signed a request, but cannot authorize access to every customer project.
Timestamp validation alone also does not stop a captured request from being
replayed.

**How to apply:** Keep raw-body capture before JSON parsing for signed routes;
store consumed nonce hashes in the schema-provisioned ledger with retention
anchored to receipt time; use DML-only callback handling; and expose no
operational relay details anonymously beyond constant liveness. Any new
external relay mutation or project-data read must use the same envelope and
scope gate.