---
name: Pi telemetry release boundary
description: Which Pi telemetry path can support customer-facing signed presence and which older path must stay outside production.
---

The signed Ed25519 enrollment and receipt path is the only production Pi fleet evidence path. Unsigned legacy ingest and generated installer scripts are development compatibility only, not a production fallback.

**Why:** An unauthenticated, ownerless payload can impersonate fleet activity and cannot establish cryptographic device provenance. Retaining an unsigned fallback in a production deployment would undercut every owner-scoped signed receipt claim.

**How to apply:** New customer onboarding must use an operator-reviewed, owner-bound enrollment and actual signed receipt. Treat a kit download or API uptime as preparation, not device connectivity. Before declaring end-to-end production readiness, validate physical Pi delivery, offline spool/retry and reboot, Hub/Edge receipts, stale detection, and owner-isolated reads on the target deployment. Migrating an existing unsigned agent is an explicit operational change, not a silent upgrade.

Stale-delivery incidents are evaluations of Hub-accepted signed receipts, not direct evidence that a Pi is powered off or a network link has failed. Recovery requires a newly issued and freshly received signed receipt; retiring a revoked key is not recovery.

**Why:** Queued old receipts can arrive after a reconnection, and key revocation ends the observation obligation without proving transport recovery.

**How to apply:** Keep incident status and fleet presence separate in customer-facing displays. Use database-coordinated evaluation so multiple API replicas do not create duplicate episodes; failed evaluation must surface as unknown rather than an empty healthy snapshot.

The customer incident view must distinguish the time the API answered from the time monitoring last successfully evaluated signed receipts. A fresh HTTP response with an old or missing evaluation watermark is unknown, not healthy.

**Why:** A stopped scheduler or a database outage can otherwise make an empty persisted incident list appear freshly evaluated.

**How to apply:** Advance the evaluation watermark atomically with incident transitions and check its freshness on every customer read. An autoscaled process that sleeps cannot provide continuous alerting without an independent always-on monitor.

The customer incident list, open-incident count, and evaluation watermark must come from one consistent database snapshot. Show the total number of open incidents even when the returned history is bounded; list open ones first.

**Why:** If the monitor commits between separate API queries, an empty list can be paired with a freshly advanced watermark. A large recovered history can otherwise hide an older open incident.

**How to apply:** Read together at repeatable-read isolation; don't infer fleet health from just the bounded list. Pi sender lock ownership must be atomic at creation and recoverable after a killed process; partial PID files or abandoned recovery markers can indefinitely stop delivery.