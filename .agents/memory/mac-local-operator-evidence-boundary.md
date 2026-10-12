---
name: Mac-local operator evidence boundary
description: Why platform-authenticated operational evidence must remain physically local and independent of Clerk ownership.
---

Global Nucleus field and SpiderClaw audit summaries can be viewed by a platform super-admin only on the physical Mac Hub, through loopback traffic while the local command runtime is enabled. A platform token alone must not open the same cross-owner evidence in a cloud-hosted API. Show bounded, sanitized observations and separately label signed-receipt verification, node-reported state, stale data, and absent audit records. Never use a platform account email to infer Clerk project ownership.

**Why:** The shared API and database may hold records for multiple owners, while local platform identities do not prove Clerk tenancy. Even an authorized local operator should not receive raw node identifiers, key material, fingerprints, receipt hashes, or inference text from this summary.

**How to apply:** When extending the local operator feed, retain a host-local gate in addition to the super-admin authorization, keep all reads bounded and non-mutating, and fail each optional source independently. A stored SpiderClaw inference entry is activity evidence, not proof of standalone activation or defense enforcement.

## Local account setup is not Pi custody transfer

Creating the first local administrator must not adopt historical Pi keys or receipts, re-enroll nodes, or grant cloud HCC workspace membership. Keep owner-scoped signed fleet evidence separate from the cross-owner local summaries described above.

**Why:** Successful Pi-to-Hub HTTP checks can coexist with missing local account setup and unavailable signed fleet evidence. An authentication repair does not establish the existing nodes’ ownership or authorize changing their custody.

**How to apply:** Preserve existing databases, keys and receipt continuity when repairing local sign-in. Report absent owner-scoped records honestly; any ownership reconciliation requires a separately reviewed, evidence-backed handoff.

## Cloud observation is not native Hub readiness

Keep hosted API health separate from physical Hub readiness. A hosted loopback probe observes the cloud host, not the operator's Mac. A denied local-only read is not evidence of a native outage; a successful empty owner-scoped read is not evidence of successful telemetry delivery.

**Why:** Misattributed cloud probes can make working native tools appear down while hiding a separate missing or rejected signed-data handoff. Changing failure colors or weakening ingestion checks does not repair that handoff.

**How to apply:** Preserve fail-closed native preflight checks. Hosted views should use API-scoped observations, require owner-bound signed data for field metrics, and distinguish source identity from current source availability. A failed refresh must not relabel a previously observed native host as a cloud host.

## Native collector locality

A native telemetry label must identify the actual collector host, not merely
the browser or API host. Remote codec placement is a distinct governed data
path, not an implicit substitute for Mac-local collection.

**Why:** Forwarding a native-capture request to a field service on another
machine can change which machine is observed. Loopback configuration reduces
that ambiguity but does not independently attest the listening process.

**How to apply:** Qualify collector identity, field-service signing authority
and retained receipt attribution separately. Treat URL checks as configuration
evidence only; do not promote them into hardware or PCM acceptance evidence.