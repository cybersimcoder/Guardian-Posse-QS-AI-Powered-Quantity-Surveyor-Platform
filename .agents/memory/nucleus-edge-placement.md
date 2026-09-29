---
name: Nucleus codebook and Edge placement
description: Why GCQ governance stays with the Hub while C2 Edge codec deployment remains conditional.
---

Keep Nucleus codebook governance at the Hub/operator boundary. C2 Edge installs should not train, approve, or activate GCQ codebooks by default; only a separately qualified, pinned runtime may run at the Edge when a measured local transport workload warrants it.

**Why:** The C2 relay and local inference role is not itself a need for compression. Default-installing a codec would expand the trust boundary without proof of byte-exact recovery, accepted codebook identity, or an actual Edge workload. Compression cannot supply missing regulatory provenance.

**How to apply:** Before adding an Edge codec to provisioning, identify a concrete byte stream, independently approve and pin the release/codebook, prove decode-after-encode equality and offline recovery, and distinguish codec receipts from regulatory and relay receipts. Keep Hub governance and Edge execution separate.