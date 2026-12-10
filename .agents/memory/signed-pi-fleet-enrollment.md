---
name: Signed Pi fleet enrollment
description: Trust and operating boundary for adding Sovereign and Pentesting Pis to the cloud fleet dashboard.
---

Pi 1 Sovereign and Pi 2 Pentesting use stable node identities with node-generated Ed25519 keys. Enrollment consumes a short-lived, single-use ticket through protected stdin; only the public key is registered. Online status comes from fresh server-verified signed receipts.

**Why:** A Pi can be physically connected to a Mac Hub or Edge and still have no cloud identity or heartbeat record. Public installer curls and shared bearer keys do not prove which Pi is reporting.

**How to apply:** Keep private keys on each Pi, preserve receipt sequence/predecessor state, and retry exact spooled receipt bytes. Never place enrollment tickets in commands, URLs, environment files, service units, logs, or diagnostics. Treat authenticated kit delivery separately from platform-signed customer release media.

Wizard completion requires server-confirmed redemption of the specific ticket, the key bound to that redemption, and a fresh verified receipt from that same key after redemption. A browser-clock timestamp or an already-online Pi does not prove a newly issued ticket was used. A lost enrollment response may be acknowledged again only for the exact active node/key/public-key tuple.

**Why:** An existing Pi can send an unrelated heartbeat after a new ticket is issued, and a lost HTTP reply can leave the Pi pending even though the Hub already consumed its ticket.

**How to apply:** Keep the ticket's server-issued timestamps and key binding together; idempotent retries must never rotate or replace a key. The Pi agent appends `/api/telemetry/...` itself: give it the issuing API's upstream base (production origin, or preview origin plus `/api-server`), not a URL already ending in `/api`.

An active signing key or an old verified receipt can identify an enrolled Pi, but neither proves it is running now or assigned to a particular home. Home-network reports may hash API-returned receipt text locally, but must not label those hashes as server signatures or show a Pi as online until a fresh signed heartbeat is explicitly bound to that home.

**Why:** The home-network posture store and signed fleet registry are separate evidence sources; joining them by a guessed role or default node ID would manufacture home-specific liveness.

**How to apply:** Use enrolled IDs for suggested input only, preserve existing on-device IDs during reinstall, require an explicit home-to-node association and freshness policy before including live Pi status in HNS reporting.

Public node/key identifiers and internal owner-qualified enrollment identifiers are different namespaces. Evidence adapters must resolve the appropriate identifier for each source while retaining the verified owner binding.

**Why:** Scoped enrollment deliberately creates distinct internal identities. Fixtures that use identical public/internal IDs can pass while real enrollment and capability joins fail.

**How to apply:** Resolve aliases from trusted enrollment records, never through an unscoped identifier fallback. Test integrations with distinct public/internal node and key IDs and independently stored capability identifiers.

An offline Mac Hub can be installation-ready while neither Pi is observed. For fleet reporting, the Hub's active-key and fresh verified-receipt record is authoritative; a Pi's locally cached acknowledgment is diagnostic, while a LAN address alone is not identity. Installing offline without a ticket leaves enrollment pending rather than silently assigning a Pi identity on the Hub.

**Why:** Existing Pis may remain on the same network yet still report to another API, have no enrollment, or be unreachable from the Hub. Treating physical presence as fleet recognition would give the operator a false positive.

**How to apply:** Preserve existing identities and endpoint bindings, display unknown/pending/stale separately, and require each Pi to enroll and report to the same local Hub before describing it as reporting. Do not interrupt an already-running signed agent during installer updates; an in-flight receipt may have reached the Hub before the local chain state is committed.

Delayed signed receipts may be accepted after a long outage only when the active enrolled key and chain continuity still verify. Their late arrival is recovery evidence, not a fresh online heartbeat; current presence requires a recent signed issue time as well as a recent server receipt.

**Why:** A durable Pi spool can legitimately outlive a fixed receipt-age limit. Rejecting its first queued receipt forever prevents reconnect, while using only server receive time would briefly make an old queued heartbeat look live.

**How to apply:** Preserve exact queued bytes across reboots, reconcile duplicate acknowledgments, and distinguish accepted historical replay from newly issued presence. Never infer Mac Hub observation from a cloud receipt: the Hub must have its own owner-scoped, verified local record, and that record still does not prove LAN adjacency.

An enrollment command issued on a Mac must use that Mac Hub's LAN-reachable API address, not the browser's loopback address. Keep the LAN hint separate from identity and reject a loopback default in Pi-facing instructions.

**Why:** `localhost` in a Mac browser refers to the Mac, but the same text in a command executed on a Pi refers to the Pi. A ticket issued correctly on the Hub can therefore fail enrollment even though both machines are healthy.

**How to apply:** Publish the installer-selected LAN endpoint for the local wizard, verify it belongs to the issuing Hub, and allow an operator correction if DHCP changes. Continue to require the one-time ticket, node key, and fresh signed receipt; never promote the address itself to a verified identity.

Sovereign Pi 1 recovery must not adopt SpiderClaw's legacy assessment registry
as enrollment custody, even when entered through the same Cybersecurity menu.

**Why:** Assessment credentials, handler registration and assessment check-ins
are separate from the existing owner's signed Pi enrollment. Repairing the
bridge cannot establish that the physical Sovereign Pi has reconnected.

**How to apply:** Diagnose the assessment bridge separately; recover Pi 1 from
the existing Mac Hub's owner-scoped custody. Require separately approved,
witnessed service restart, reboot and outage reporting before declaring the
physical connection fixed.

Locate the actual configured receiver before treating an empty local fleet as
a Pi reconnection failure. A signature-valid legacy receipt can lack both owner
and deployment bindings.

**Why:** Operator-supplied Pi status can show recent acceptance at a hosted
destination while a separately opened Mac Hub has no local platform accounts.
Signature validity proves neither local custody nor which browser owner may
adopt that legacy record.

**How to apply:** Compare the exact retained public fingerprint and receipt at
the configured receiver, report missing authority bindings explicitly, and
preserve the original key and chain. Do not assign ownerless records to a new
local administrator or infer missing SSO accounts from local setup status.