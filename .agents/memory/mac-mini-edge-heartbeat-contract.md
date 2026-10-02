---
name: Mac Mini Edge heartbeat contract
description: Trust and routing boundary for showing a Mac Mini Edge AI Server as connected in Hub telemetry.
---

An Edge AI Server may be shown online in an owner's Hub only after a fresh, signed heartbeat from an explicitly owner-paired Mac mini identity. Shared-key legacy beacons are unpaired and must not be attributed to an owner by matching a node ID. A physical Ethernet link or successful API self-test is not node-presence evidence.

**Why:** The original installer emitted an `x-api-key` heartbeat to a route that did not exist, while the pre-route machine-auth gate recognized only Bearer tokens. Later, accepted shared-key beacons had no owner binding, so an owner-scoped Hub could not safely display them even with a working cable.

**How to apply:** Keep installer URL, one-time owner pairing, pinned node key, signed heartbeat verification, node role, cadence, stale threshold, and dashboard refresh behavior as one end-to-end contract. Require authenticated transport before sending a pairing credential over the LAN. Label a fresh beacon as “heartbeat received”; do not infer codec or relay health unless those checks are separately reported.

Do not merge owner-scoped signed Pi presence with Nucleus field receipts by matching a node ID. Until field enrollment has an independently verified customer-owner binding, field-wide summaries belong only to global operators; ordinary customer views can show only their signed Pi fleet.

**Why:** Two separately enrolled telemetry systems can report the same identifier without proving they are the same device or tenant. A shared global field ledger would reveal other customers' activity if exposed through a normal admin dashboard.

**How to apply:** Keep both sources and their provenance labels separate. Expose customer-specific field chains or compression only after explicit durable owner assignment at enrollment and an owner-scoped read gate. A signed field receipt authenticates node assertions and Hub chaining, not independently measured transmitted-byte savings or decoder output.

An unassigned field node with any historical telemetry, including a heartbeat without a receipt, must not be assigned directly to a customer. **Why:** Its old uptime, activity counters, and timestamps would immediately appear as that customer's history, regardless of who actually operated it. **How to apply:** Only bind pristine unassigned field nodes; legacy-used nodes require an independent, reviewed migration that quarantines prior observations.

For hosted visibility of the existing demonstration Mac mini, preserve the working local relay and add an isolated presence-only companion with a new cloud-paired identity. Never repoint or rerun the full Edge installer just to make hosted presence appear.

**Why:** The user chose hosted-dashboard visibility first while retaining the functioning local Hub relay. Local and hosted ownership are distinct; attributing legacy rows or rewriting the existing service would disturb the installed fleet.

**How to apply:** Keep companion keys, sequence, state and service independent. Preserve the dedicated static Ethernet layout and both existing Pi roles. Send no documents or commands. Presence, launchd registration, component health and signed/qualified release acceptance remain separate claims.
