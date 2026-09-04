---
name: Geospatial governance integration boundary
description: Durable trust rules for external geospatial service clients, native framework sources, and governed codec receipts.
---

External geospatial platforms authenticate as tenant-bound service clients with explicit project allowlists, scopes, expiry, rotation, and revocation. Plaintext credentials exist only at issuance or rotation; stored credentials are one-way hashes. Every machine request binds the presented credential to the exact method, path, timestamp, nonce, and raw-body digest, with atomic replay prevention.

**Why:** A shared global key or a signature over reserialized JSON would weaken tenant isolation and allow ambiguous payload verification. CPWEAEO must remain a bounded governance authority rather than becoming a store for raw spatial assets.

**How to apply:** Accept only identifiers, markings, hashes, evidence references, and limitations. Keep point clouds, geometry, imagery, and binaries in the geospatial platform's object storage. Make events idempotent and append immutable hash-linked receipts under cross-process serialization.

Native framework availability and compliance posture are separate facts. A source with no operator-managed positive catalog denominator is connected but unscored: use a connected/no-evidence or evidence-only state with a null score, never zero percent. Do not relabel Rev. 2 content as Rev. 3 or reproduce licensed IEC requirement text without an authorized source.

**Why:** Connectivity proves that a source can be queried; it does not establish a defensible denominator, implementation status, certification, or approval.

**How to apply:** Generated documents, labels, empty hubs, posture records, and codec receipts remain evidence inputs only. A Nucleus round-trip receipt proves codec processing and byte equality, not spatial correctness, compliance, or human approval.

Guardian CRM customer software keys use the immutable CRM project ID as both the tenant and governed-project namespace (`crm-project:<id>`); Project Name is display identity only. Project owners and administrators may manage keys, while Raspberry Pi devices receive one-time-issued, per-device credentials rather than user or administrator credentials.

**Why:** Project names are mutable and may not be unique. Binding authorization to a name, shared fleet key, or administrator credential would allow identity drift and weaken revocation and attribution.

**How to apply:** Derive tenant and project bindings server-side after project access checks. Never accept those identifiers from the browser, never persist plaintext device tokens in browser storage, and return plaintext only on issuance or rotation.

SpiderClaw bridge deliveries are durable metadata-only claims derived from an authenticated event and its persisted receipt. They may reference a Nucleus integrity receipt by ID and digest, but never carry source or compressed bytes, geometry, imagery, point clouds, prompts, or commands.

**Why:** A durable bridge must survive restart and prevent duplicate effects without turning CPWEAEO into a CUI/content transport or treating codec success as a compliance result.

**How to apply:** Bind each delivery to tenant, project, client, event, receipt hash, and an idempotency key; append one governance action containing only hashes and receipt IDs. Exact retries replay the original record, while changed bytes conflict. SpiderClaw records the governed claim but does not invoke a local model or network egress. Nucleus round-trip endpoints return receipt metadata only.