---
name: PQCB v2 trust boundary
description: Durable assurance rules for PQCB signatures, legacy transitions, chain verification, and external anchors.
---

PQCB cryptographic validity and authoritative signer identity are separate. A
signature may be internally consistent with an embedded or caller-supplied key,
but it is authoritative only when that key is pinned by operator trust
configuration. Historical verification keys need governed rotation and
revocation; a bare embedded key is not an identity.

**Why:** An attacker can create a fresh keypair and self-sign arbitrary content.
Public-key-only verification proves mathematical consistency, not that Guardian
Posse or another approved operator signed the receipt.

**How to apply:** Public verifier results must expose trust level separately from
signature validity. Production signing requires persistent matched key material,
and authoritative verification must use the configured current key or a
verification-only trusted key ring.

Legacy PQCB v1 tags do not bind the signature bytes or signed payload. A signed
v2 transition may bind an exact snapshot of the legacy rows, but it cannot
retroactively prove that the legacy PQC signatures were authentic before that
checkpoint.

**Why:** A database writer could alter unbound v1 signature evidence before the
first v2 transition and then have the altered snapshot honestly checkpointed.

**How to apply:** Report the first v2 assurance serial, count legacy rows, and
mark legacy signatures unverified. Never describe a v1-to-v2 transition as
end-to-end historical PQC verification. Create or compare external anchors only
from the same fully verified history snapshot.

Treat cryptographic validity, current signer authority, anchor integrity and
operational freshness as separate conclusions. A fresh test run is not a fresh
production receipt, and an intact historical anchor is not a recent observation.
Do not refresh demonstration dates to satisfy an operational evidence request.

**Why:** Requalification can establish that software still behaves correctly
without witnessing an installed signing identity, current production history or
external checkpoint. Conversely, an old signature is not invalid merely because
it is old.

**How to apply:** Bind freshness conclusions to the actual evidence store and
observation time, applicable age policy, source/build identity and trusted signer
status. Keep missing operational evidence explicit and preserve historical bytes.

Do not invent a compliance freshness window when none has been adopted. An
operator-selected observation window can answer a read-only age question, but
does not adopt policy, certify readiness or authorize writing a newer anchor.

**Why:** The source correction was authorized without an approved operational
maximum age or permission to create production evidence. An arbitrary default
could silently turn a diagnostic check into an unsupported compliance approval.

**How to apply:** Keep an unconfigured window explicit. Label user-selected
windows as observation criteria and require separate authority for policy
adoption, key changes, live qualification and new production receipts.