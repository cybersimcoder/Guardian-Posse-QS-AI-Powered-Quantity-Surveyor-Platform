---
name: LSOA governed compression boundary
description: Requirements for a truthful local data-compression workflow in LSOA.
---

LSOA may release compressed output only from a local loopback Hub, with cloud fallback disabled, an approved codec fingerprint, and a byte-for-byte decode-after-encode verification in the same operation. Evidence must retain hashes and governance metadata, not the source data.

**Why:** The installed Nucleus Full codebook adapter did not restore a representative payload byte-for-byte during acceptance testing. Calling it lossless or silently substituting an alternate codec would make an unsupported governance claim.

**How to apply:** Keep the codebook-driven Full path unavailable until it has its own repeatable acceptance suite. The approved local Nucleus Embedded NC2 path is acceptable only when it passes the round-trip check for the submitted input; reject anything else explicitly, with no hosted or automatic fallback.