---
name: Managed Path C service promotion
description: Rules for turning the accepted Pi 1 encoder and Mac 7342 receiver into persistent managed services.
---

Promotion tooling prepares and verifies host changes. Passing off-target tests and
a merged runbook do not establish that either host was promoted. Only
operator-returned apply, restart-check, rollback and re-apply receipts from the
exact approved targets support that claim.

**Why:** The task environment cannot reach Pi 1 or the Mac. Promotion requires
exact-target approval, and the original Pi unit hash, service account and Mac
listener PIDs have to be checked on the live hosts.

**How to apply:** Never stop the isolated 7342 process for the operator. Never
add automatic rollback. Keep activeAdmissionHashes empty at promotion. On the
Mac, listener PIDs owned by another account may be invisible to `lsof` when it
runs as the user, so pair PID observations with a loopback connect probe.
Pi rollback restores a known-failing launcher baseline, not a working encoder.
