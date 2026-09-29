---
name: Mac Nucleus Keychain recovery
description: Physical Mac observation about existing field identities and a non-rotating recovery boundary.
---

On the user's physical Apple Silicon Mac, a read-only diagnostic reported MATCH
for both encoder and decoder: the existing Keychain values, interpreted as PEM
or strict hex-encoded PEM, derived the public keys in their respective enrollment
requests. This was user-reported local evidence, not a remote agent inspection.
It establishes key/request correspondence only; it does not prove the older
copied runtime has the decoding fix, either process is running, either identity
is enrolled, or the Hub has a fresh readiness receipt.

**Why:** The two processes previously failed with invalid private keys while
Keychain lookups succeeded. Regenerating identities would lose enrollment and
sequence continuity despite valid existing key material.

**How to apply:** Preserve both Keychain items and owner-only state. Transfer
and build the reviewed loader fix on the copied Mac repository with an exact
source guard, then verify processes and receipts separately. Never rerun
credential initialization, rotate keys, or print private bytes or identifiers.