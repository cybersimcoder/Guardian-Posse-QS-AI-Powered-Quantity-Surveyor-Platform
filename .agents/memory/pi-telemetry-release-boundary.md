---
name: Pi telemetry release boundary
description: Which Pi telemetry path can support customer-facing signed presence and which older path must stay outside production.
---

The signed Ed25519 enrollment and receipt path is the only production Pi fleet evidence path. Unsigned legacy ingest and generated installer scripts are development compatibility only, not a production fallback.

**Why:** An unauthenticated, ownerless payload can impersonate fleet activity and cannot establish cryptographic device provenance. Retaining an unsigned fallback in a production deployment would undercut every owner-scoped signed receipt claim.

**How to apply:** New customer onboarding must use an operator-reviewed, owner-bound enrollment and actual signed receipt. Treat a kit download or API uptime as preparation, not device connectivity. Before declaring end-to-end production readiness, validate physical Pi delivery, offline spool/retry and reboot, Hub/Edge receipts, stale detection, and owner-isolated reads on the target deployment. Migrating an existing unsigned agent is an explicit operational change, not a silent upgrade.