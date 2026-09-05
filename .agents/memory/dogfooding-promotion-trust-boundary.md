---
name: Dogfooding promotion trust boundary
description: Trust and independence requirements for promoting internally tested Sovereign packages to customer-ready releases.
---

A customer-ready package may be promoted only from server-derived immutable package and training sources, a real cryptographically attested installation run, independently signed reviews, and a freshly revalidated release state. Cryptographic self-assertion is not trust: package manifests, artifacts, and exported evidence must resolve signer keys through an operator-controlled trust registry outside the signed material. The training approver and six required review roles must be seven distinct, non-owner identities.

**Why:** Independent review found that valid signatures can still be meaningless when the signed object supplies its own public key, and that nominally separate approvals can collapse when one actor fills multiple promotion roles. Persisted READY labels and stored signature-valid flags also become stale after source, key, or training changes.

**How to apply:** Recompute package and full training-content bindings at evaluation and export; reverify signatures, key revocation, and expiry; lock mutations against export; invalidate retained bundles immediately on drift; require pinned offline verification; never let UI state, caller booleans, checksums, or prior validation substitute for current evidence.