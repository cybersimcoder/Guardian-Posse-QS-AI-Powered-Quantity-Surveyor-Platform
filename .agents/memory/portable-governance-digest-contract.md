---
name: Portable governance digest contract
description: Defines the serialization and trust boundary for restart-verifiable governance evidence exports.
---

Governance evidence persisted through PostgreSQL JSONB must use recursively sorted-key
canonical JSON for every portable digest and must retain the exact input and output
preimages needed for independent recomputation.

**Why:** JSONB does not preserve JavaScript object insertion order. Hashing ordinary
`JSON.stringify` output before persistence and re-stringifying after restart can produce
a different digest without any evidence tampering. Finalization errors can also be
recorded after a receipt's output commitment, so mutable row fields are not always the
original output preimage.

**How to apply:** Use the same documented canonical serialization in the producer,
export digest, browser verifier, standalone verifier, and deterministic fixtures. Verify
the retained immutable preimages, keep later finalization facts separate, and continue
to label unsigned results as structural consistency rather than authenticated provenance.