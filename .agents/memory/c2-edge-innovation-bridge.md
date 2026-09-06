---
name: C2 Edge innovation bridge
description: Trust and status boundaries for connecting C2 Edge nodes to modern Guardian Posse capabilities.
---

C2 Edge uses the existing Hub. An outer shared API key is not node identity: project-bound, single-use enrollment tickets admit canonical Ed25519 public identities, and signed fresh nonces prove possession.

**Why:** Legacy registration and capability labels cannot prove a live node, current key authority, active transport, delegated command authority, or actual evidence reporting.

**How to apply:** Derive project, tenant, source, and key scope from enrollment. Before every heartbeat or ledger projection, require the exact source to be active, unrevoked, unexpired, and key/fingerprint matched. Keep registered, fresh, signature-verified, ledger-source-active, actually reporting, delegated, and capability-specific active states separate.

Capability declarations make a node eligible only. Guardian Fabric, Pi command relay, Nucleus local inference, and WireGuard become active solely from their own verified receipts or mappings.

Pi nodes are C2-ineligible until a global super-admin assigns an immutable project scope. Relay authorization re-locks and rechecks binding, delegation, expiry, operation, TTL, heartbeat, ledger source, and Pi scope in the same transaction that queues the existing Pi command lifecycle.

SpiderClaw and POA&M findings are advisory observations only. They cannot assign scope, create delegation, queue remediation, or activate a component status.

Field keys require root-owned, non-symlink, regular paths with restrictive modes and post-open custody checks. WireGuard may be reported as a signed attested session, never as independently transport-verified without separate evidence.