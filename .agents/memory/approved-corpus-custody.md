---
name: Approved corpus custody boundary
description: Rules for any future use of retained customer corpus bytes in governed codebook work.
---

Retained corpus bytes are a separate controlled asset, never ordinary codebook input. A corpus may qualify a governed derivation only while its owner-scoped approval, expiry, retention window, encrypted bytes, manifest, and byte hash all validate.

**Why:** A profile label alone is not evidence that a customer approved retaining or using the underlying bytes. A stale, revoked, shared, or tampered corpus must fail closed rather than quietly falling back to profile-only behavior.

**How to apply:** Keep source bytes in the dedicated private custody store with authenticated encryption; return only safe provenance metadata and hashes; block generic object downloads; bind each derivation to its selected profile/version/manifest; use one-time upload grants; retain deletion tombstones and make uncertain deletions ineligible. Profile-only mode must remain visibly synthetic and must never be represented as an approved customer corpus.