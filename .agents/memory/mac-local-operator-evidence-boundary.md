---
name: Mac-local operator evidence boundary
description: Why platform-authenticated operational evidence must remain physically local and independent of Clerk ownership.
---

Global Nucleus field and SpiderClaw audit summaries can be viewed by a platform super-admin only on the physical Mac Hub, through loopback traffic while the local command runtime is enabled. A platform token alone must not open the same cross-owner evidence in a cloud-hosted API. Show bounded, sanitized observations and separately label signed-receipt verification, node-reported state, stale data, and absent audit records. Never use a platform account email to infer Clerk project ownership.

**Why:** The shared API and database may hold records for multiple owners, while local platform identities do not prove Clerk tenancy. Even an authorized local operator should not receive raw node identifiers, key material, fingerprints, receipt hashes, or inference text from this summary.

**How to apply:** When extending the local operator feed, retain a host-local gate in addition to the super-admin authorization, keep all reads bounded and non-mutating, and fail each optional source independently. A stored SpiderClaw inference entry is activity evidence, not proof of standalone activation or defense enforcement.