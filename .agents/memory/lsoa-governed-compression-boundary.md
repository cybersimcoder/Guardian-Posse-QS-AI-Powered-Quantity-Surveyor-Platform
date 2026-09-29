---
name: LSOA governed compression boundary
description: Requirements for a truthful local data-compression workflow in LSOA.
---

LSOA may release compressed output only from a local loopback Hub, with cloud fallback disabled, an approved codec fingerprint, and a byte-for-byte decode-after-encode verification in the same operation. Evidence must retain hashes and governance metadata, not the source data.

Approved local corpus bytes may calibrate a deterministic PCM/GCQ codebook only when an explicit
approval ID and source digest are bound into the artifact. The codebook may retain centroids and
provenance metadata, never the source corpus. This calibration is not LLM fine-tuning and does not
replace the NC2 lossless transport.

Any configured codebook also requires an independently supplied approved artifact digest. A newly
built candidate must never approve itself: stop after generation, review the digest through a
separate approval step, then rerun installation with that digest as the trust anchor.

For an unapproved Mac Hub field startup, an absent installer-default codebook is
optional; a missing custom codebook or one with an approval pin must fail closed.
**Why:** The installer writes a default codebook path before a candidate exists,
but treating an explicitly approved missing artifact as optional would silently
weaken the governed boundary.
**How to apply:** Separate default no-artifact startup from configured or approved
artifact startup; neither default startup nor a healthy endpoint proves Full GCQ
qualification.

**Why:** The installed Nucleus Full codebook adapter did not restore a representative payload byte-for-byte during acceptance testing. Calling it lossless or silently substituting an alternate codec would make an unsupported governance claim.

**How to apply:** Keep the codebook-driven Full path unavailable until it has its own repeatable acceptance suite. The approved local Nucleus Embedded NC2 path is acceptable only when it passes the round-trip check for the submitted input; reject anything else explicitly, with no hosted or automatic fallback. Use the same strict artifact verifier in field and governed runtimes. Treat codebook calibration, retrieval grounding, and LoRA/model adaptation as three distinct governed lifecycles.