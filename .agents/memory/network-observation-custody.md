---
name: Network observation custody and Mac witness
description: Why immutable observation evidence retains private historical custody material and needs local Mac acceptance.
---

Preserve historical owner-scoped decryption material when the Hub session
signing secret changes. Do not re-encrypt old observation artifacts or re-sign
old manifests merely to make rotation appear successful.

**Why:** The operator selected custody-key rotation preservation and a real
installed-Mac Network → Nucleus witness. Deriving every historical read from
the current session secret would lose access to previously retained bytes.

**How to apply:** Bind new manifests to retained key generations. Archive legacy
material only after full verification with an available original key. A key
already lost before archival cannot be reconstructed; use approved protected
backups rather than replacements. Treat local historical key storage as
sensitive decryption material, not public evidence or Keychain protection.

The installed-Mac observation path uses API-host NC2 compression, not proof that
native field services accepted a payload. Cloud tests and injected witness
dependencies remain synthetic.

**Why:** Exact payload restoration, native telemetry signature, encrypted local
custody and PCM approval are different evidence claims.

**How to apply:** Require a real local Mac run, owner-bound retained readback,
independent payload decoding and exact local encrypted-artifact hash readback
before calling that observation path witnessed. Keep absent source signatures,
unknown network observations and unestablished PCM acceptance explicit.

For Jacob reporting, approve only an owner-scoped retained observation through
the existing recipient exchange. Do not adopt a legacy unscoped lace file or a
networking-skills document-integrity result as operational network evidence.

**Why:** A networking label does not identify the collection source or establish
owner custody. The broader summary must not inherit Pi enrollment guarantees.

**How to apply:** Keep the original evidence in Hub custody, require a separately
approved bounded summary, and preserve unsigned-source and hardware-witness gaps.
