# Sovereign customer-ready dogfooding gate

**Hard rule:** an install plan, an unsigned receipt, or a successful install by
itself is never customer-ready. A customer-ready evidence export is permitted
only when the server evaluates the release `READY`.

`READY` means: no drift marker; lessons have progressed in order through
`OBSERVED → REPRODUCED → VALIDATED → TRAINING_APPROVED`; a signed internal
installation run exists; the exact training pack id/version/content SHA-256,
model identity, and adapter identity are approved; and all six roles
(`BUILDER`, `INSTALLER`, `ADVERSARIAL`, `EVIDENCE`, `PRODUCT_BOUNDARY`,
`PLATFORM`) have a distinct non-owner actor's approved, unexpired,
cryptographically valid review. Every other condition is `BLOCKED`.

Operators first register an Ed25519 public key and a bounded future `expiresAt`
at `POST /sovereign-dogfooding/reviewer-keys` (or
`POST /sovereign-dogfooding/installer-keys`). Registration returns the retained
key expiry. Payload expiry may never outlive key expiry. Revoked or expired
keys immediately block dependent releases and invalidate retained bundles.
A review must contain a canonical
JSON payload signed by that registered key. The payload binds release id,
actor, role, boolean verdict, expiry, artifact/manifest digests, the current
training content digest, and signed-run receipt digests. The API verifies this
before persistence; it never accepts a caller-provided validity flag. Replacing
an artifact, manifest, or pack binding must be recorded as drift and requires
fresh evidence/reviews.

Release creation accepts only package/component/version selectors. The server
hashes the canonical manifest and actual declared immutable files. A manifest
`signature.status` assertion is not evidence: an artifact marked `signed` may
declare only `algorithm: "Ed25519"`, a `keyId`, and `detachedSignature` or
`detachedSignaturePath`. Trust keys come exclusively from the independent
`SOVEREIGN_ARTIFACT_TRUSTED_KEYS_JSON` runtime registry (PEM or an absolute
operator-controlled key path, optionally pinned by SPKI SHA-256 fingerprint);
manifest-provided key material is rejected. The canonical manifest itself must
have an external detached signature configured by
`SOVEREIGN_MANIFEST_SIGNING_KEY_ID` plus `SOVEREIGN_MANIFEST_SIGNATURE` or
`SOVEREIGN_MANIFEST_SIGNATURE_PATH`. The exact
manifest and artifact bytes are verified before their verified flags are set. Unsigned,
missing, malformed, wrong-key, or failed signatures keep the gate blocked.
`SOVEREIGN_CANONICAL_WORKSPACE_ROOT` must identify the one absolute,
operator-approved package root. Manifest artifact and detached-signature paths
are relative to that root and realpath-contained; absolute paths, traversal,
sibling-prefix tricks, and symlink escapes are rejected.

The independent training approver and six required role reviewers must be seven
distinct non-owner actors. Database locking and triggers enforce this invariant
for sequential, concurrent, and direct persistence paths.

Evidence exports are Ed25519 signatures over canonical JSON. Export fails if
`SOVEREIGN_DOGFOOD_SIGNING_PRIVATE_KEY` and
`SOVEREIGN_DOGFOOD_SIGNING_KEY_ID` are not configured. Verify an exported
download offline with:

`node scripts/verify-sovereign-dogfood-evidence.mjs bundle.json --trust-registry /operator/trusted/dogfood-keys.json --expected-key-id expected-key-id`

The offline verifier never treats `bundle.publicKey` as authority. The operator
registry is mandatory, uses the same Ed25519 PEM/path and optional pinned SPKI
fingerprint shape as runtime artifact trust, and must be supplied separately
from the downloaded bundle.

The bundle deliberately contains references/digests only: no credentials,
private keys, customer payloads, CUI, or raw prompts. Training records are
rejected when such material or sensitive field names are supplied.