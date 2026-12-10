---
name: Portable governance digest contract
description: Defines the serialization and trust boundary for restart-verifiable governance evidence exports.
---

New governance evidence persisted through PostgreSQL JSONB must use recursively sorted-key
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

Keep receipt timestamps as exact ISO-8601 strings through generated schema validation.

**Why:** OpenAPI `date-time` can generate coercing Zod `Date` fields. Coercion changes
the in-memory preimage domain and can make the value hashed before JSONB persistence
differ from the value independently read afterward.

**How to apply:** Preserve the serialized timestamp domain explicitly and qualify it
with a real JSONB round trip and keyed verifier, not only object-based mocks.

New receipt paths need at least one disposable PostgreSQL round trip through the real
keyed verifier, not only mocked database fixtures.

**Why:** Mocked JSON rows can preserve JavaScript insertion order and let an
order-dependent digest pass; actual JSONB readback exposed this despite passing unit tests.

**How to apply:** Check retained-field binding and keyed readback after persistence,
plus a recomputed-checksum attack. Never change a shared legacy digest function's
serialization merely to repair a new receipt format.

A valid receipt chain and recomputed bundle digest do not automatically verify
the mutable projection beside that chain. Bind displayed result data to its
exact primary outcome, including project, action, payload, and policy identity.

**Why:** A table result can be changed while its receipt remains internally
consistent; an unsigned whole-bundle checksum can also be recomputed. Verifying
only the chain leaves a gap between the validated receipt and the result shown.

**How to apply:** Compare retained output projections to canonical receipt
output preimages. Reject missing or mismatched outputs and foreign receipt
references, without rewriting historical receipts to match mutable rows.

Preserve legacy byte-order-sensitive signed contracts during storage migration.
Do not change their serialization, identifiers or signatures to accommodate JSONB.
Retain exact serialized preimages beside queryable projections and check their
semantic agreement before trusting the projection; retain historical preimages too.

**Why:** Some existing Codebook signatures commit to entry property order.
Sorted JSONB objects can no longer reconstruct those signed bytes even when
the data is semantically unchanged.

**How to apply:** Keep legacy signed-preimage verification separate from
new sorted-key snapshot checksums. Force SQL parameters to text before casting
the projection to JSONB, so parameter inference cannot normalize the retained text.

Cross-language canonicalization requires a shared numeric and string domain,
not just sorted keys.

**Why:** Python can serialize a floating value as `1.0` where JavaScript emits
`1`; large integers can also lose precision in JavaScript. The same logical
object can otherwise acquire different signed preimages across runtimes.

**How to apply:** For new bounded fixture protocols, restrict signed numbers
to safe integers and identity strings to an explicit supported character set.
For broader production contracts, qualify one full canonicalization standard
with cross-runtime vectors; do not silently change existing signed formats.