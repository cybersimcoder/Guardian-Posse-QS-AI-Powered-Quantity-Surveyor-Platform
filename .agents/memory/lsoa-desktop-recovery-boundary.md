---
name: Jacob desktop recovery boundary
description: Preserve evidence and destination authority when recovering desktop receipts or switching Hubs.
---

Receipt recovery must not rerun inference, invent historical outcomes, expand raw
chat retention, or rewrite authenticated history to make verification pass.
Recover only what independently verifiable retained evidence supports; disclose
older gaps that cannot be reconstructed.

**Why:** The desktop has both a Governor completion history and a separate
relayable receipt history. An interruption between them is a custody gap, not
permission to repeat a completed action. The operator approved a conservative
hardening approach after this distinction was explained.

**How to apply:** Keep incomplete or damaged original evidence available for
review. Distinguish a verifiable completion from successful receipt delivery.
Synthetic adapters establish source behavior, not native keychain or hardware
qualification.

A Hub credential belongs to its exact destination. An unbound legacy credential
or lost first-issued credential must not be silently adopted, rotated, or replaced
to restore an apparently connected state.

**Why:** A session can register successfully while its receipt credential remains
unusable. Switching endpoints must not silently change credential authority.

**How to apply:** Preserve scoped credentials and stop new sends on opt-out;
cancellation does not undo requests already accepted by the receiver. Credential
recovery requires verified retained state or an explicitly authorized Hub process.

Legacy reader provenance cannot be established by a matching key hash or a Hub
that currently answers at an address. A null historical binding must stay null
until a separately authorized original-Hub operator attests the original address,
Hub identity and matching reader against independent installed records.

**Why:** Reader possession, discovery and installation-local access are not
independent recovery authority. Silently adopting a legacy reader could move
trust to a different Hub.

**How to apply:** Keep recovery approval outside the network reader API and
preserve historical evidence. Stage replacement custody before exchange so
interrupted acknowledgements can be retried without issuing another secret.
An expired historical acknowledgement restores custody, never renewed access.

A lost first keyless-pairing response leaves no desktop reader to authenticate.
Only independently retained original-Hub issuance evidence plus explicit operator
approval may authorize its replacement, including for a different desktop
account. Never infer the original account or successful delivery from issuance.

**Why:** The initial plaintext reply can be lost before any local journal or key
exists; inventing a fingerprint or clearing the current row would destroy the
distinction between an orphaned issuance and an unrelated reader.

**How to apply:** Retain issuance evidence before returning the first secret.
Keep missing historical issuance provenance missing; do not backfill it from a
current row. Stage the new account's replacement before redemption, bind approval
to the exact issuance and current preimage, and preserve both after replacement.
