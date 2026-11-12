---
name: Pi telemetry release boundary
description: Which Pi telemetry path can support customer-facing signed presence and which older path must stay outside production.
---

The signed Ed25519 enrollment and receipt path is the only basis for production **verified** Pi fleet claims. Shared-bearer compatibility heartbeats may establish reported operational presence, but remain legacy, unsigned evidence; they are not a fallback for owner-bound signed receipts.

## Offline operational priority

Pi Cubed telemetry is an operationally critical page for the installed offline
Pi/Hub deployment, not merely an online dashboard.

**Why:** On 2026-11-03 the operator explicitly stated that this page is
"critical for our offline pi, too" and requested a live feed for the existing Pis.

**How to apply:** Preserve local owner identity and local verified-receipt
custody without a cloud or Clerk dependency. Keep Pi 1 and pentesting Pi 2
distinct. Qualifying the source implementation does not establish reporting
from physical equipment; require target observations before claiming the
installed feed is live.

Pi 1 governance observation should begin as soon as it reaches a network, or as
early as practical, with an operator SOP that measures and validates this on the
actual equipment.

**Why:** The operator reported Pi 1 joining a live network without telemetry and
explicitly requested early governance plus SOP validation, not connectivity-only
success claims.

**How to apply:** Separate early passive local observation from Hub reachability,
owner-bound receipt admission and active-action authorization. Retain evidence
through outages, measure actual transition latency, and require independent
physical acceptance before claiming the installed system is governed.

Restore visibility of historical unassigned signed devices through an explicitly super-admin global inventory, not by assigning their history to the currently signed-in account.

**Why:** An administrator's login establishes read authority, not historical device ownership. The user approved restoring operator visibility without changing enrollment, keys, or custody.

**How to apply:** Keep global operator observations separate from owner-scoped customer evidence. Any custody change needs separately approved owner-bound enrollment and must preserve prior receipts.

**Why:** Neither an unauthenticated payload nor possession of a shared transport credential establishes cryptographic device provenance. Confusing compatibility presence with verified fleet evidence undercuts owner-scoped signed receipt claims.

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