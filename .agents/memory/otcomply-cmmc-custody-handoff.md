---
name: OTComply CMMC custody handoff
description: Trust and evidence boundaries for sending Guardian Posse CMMC artifacts to OTComply.
---

Outbound CMMC evidence delivery to OTComply must be server-mediated from an already-finalized local artifact. Reverify immutable storage generation, byte length, and SHA-256 before transfer; bind retries to the local artifact and hash; persist only provider identifiers, hashes, status, and review metadata.

**Why:** Browser-side uploads would expose provider credentials and could break the local custody chain. A provider receipt is traceability metadata, not proof that a CMMC practice is implemented.

**How to apply:** Never accept arbitrary browser bytes for the OTComply handoff. Never let an upload, provider status, mapping, or generated document change a practice score. Documents generated from SANS Institute examples are review-required drafts and remain documentation-only until independently reviewed.

Provider-issued upload locations remain untrusted until constrained to approved HTTPS storage hosts, with redirects disabled. A provider `draft` state can represent a stored document and must be idempotently reusable.

**Why:** A provider response can otherwise redirect evidence to an internal or attacker-controlled host, while excluding stored draft states from reuse can create duplicate provider records.

**How to apply:** Validate the exact upload host before sending bytes, reject redirects, bind the intended provider tenant explicitly, and reuse matching stored drafts.

Each CMMC project must have its own admin-approved OTComply client binding. An outbound request carries the administrator's confirmed client ID only as a compare-and-fail precondition; the server selects the destination from the durable binding. Claim the binding atomically after local integrity checks and before provider interaction, and prevent remapping after that claim even if the network result is uncertain.

**Why:** A global client ID or a remap between confirmation and upload could disclose one project's evidence to another client. Once provider interaction begins, a failed response does not prove the provider received nothing.

**How to apply:** Unbound and projectless artifacts fail closed. Never infer the destination of historical receipts without a recorded client ID, even from old environment configuration; require separate verified reconciliation. A local validation failure should not lock a binding, while a provider-attempted send may require human review before correction.

The initial CMMC documentation set must include a distinct review-required worksheet for every baseline practice in addition to reusable domain and cross-control policies. Starter worksheets identify scope, responsibility, evidence expectations, implementation notes, and review state, but begin as drafts.

**Why:** Broad policies can cover every practice on paper while still leaving assessors and customers without a control-specific place to document the actual boundary, implementation, and evidence.

**How to apply:** Generate the control worksheets idempotently for each account or project scope. Never approve them automatically, count them as implementation evidence, or let their creation change compliance posture.

Inbound VeriGate evidence follows the same authority boundary: the browser may identify a stored run and an exact target practice, but every verdict, engine version, bundle root, and receipt anchor must be re-derived from VeriGate's persisted ledger on the server.

**Why:** Caller-supplied verification facts would let a browser forge or substitute integrity metadata. VeriGate proves the legal-AI run; the CMMC registry separately governs whether that run is relevant evidence for a practice.

**How to apply:** Tenant-scope and idempotently project the stored run into a review-required evidence artifact. Reject missing or bundle-less runs and non-canonical practice IDs. Never let projection modify the practice's completion state.

Cross-platform projections must enforce idempotency in PostgreSQL on the tuple `(tenant owner, source type, source record identity)`, not only in application code. The source identity should bind the authoritative record and exact target mapping.

**Why:** Read-before-write checks race, while global source uniqueness incorrectly makes one tenant's projection visible or reusable by another. A partial tenant-scoped unique index lets retries converge without collapsing independent reviews.

**How to apply:** Give each governed source its own partial unique index, use `ON CONFLICT DO NOTHING`, then resolve the existing row with the identical tenant/source/record tuple. Ensure the index is ready before exercising concurrency-sensitive integration tests.