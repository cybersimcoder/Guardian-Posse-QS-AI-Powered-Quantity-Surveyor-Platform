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