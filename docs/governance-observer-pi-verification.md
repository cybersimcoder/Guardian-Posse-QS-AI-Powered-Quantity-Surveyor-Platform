# Pi observer verification: data and trust contract

## Authorized stage

Implement and qualify an **offline, read-only** verifier for the existing
GP-PI-RECEIPT-v1 format. No network adapter, daemon, Zo connection, new cloud
payload export, live credential issuance, source enrollment, or host change is
authorized by this implementation.

The metadata-only delegation API remains unchanged. Its capability cannot fetch
the material described below. The fixture-only observer continues to reject
production-format inputs. Actual source material and trust manifests require a
separate operator-reviewed acquisition and custody decision.

## Required material and minimization

The existing owner-authenticated receipt-proof shape contains `receipt`,
`canonicalPayload`, `receiptHash`, and advisory `publicKeyPem` / `verification`
fields. A local batch wraps one to 100 such proofs:

```
schema: gp-observer-pi-verification-batch-v1
ownerId: the explicitly selected cloud owner
sourceNodeId: the public signed node ID
receipts: proof objects in producer chain order
```

The verifier must reconstruct the exact sorted-key signing preimage from the
receipt, compare it to `canonicalPayload`, verify the canonical-base64 Ed25519
signature, and check the domain-separated receipt hash.

**The full payload is required by this existing signature format.** A payload
hash, metadata snapshot, redacted receipt, or unsigned export checksum cannot
replace it. This verifier does not introduce a disclosure endpoint. Approved
operators may provide an already approved local input on standard input.
Nothing automatically downloads, copies, persists, trains on, or sends it.

Reports exclude payloads, original preimages, PEMs, signature bytes, arbitrary
input strings and exception details. Input and trust-file byte limits, nesting
and element limits apply before cryptographic processing.

## Independently pinned trust

A local trust manifest uses `gp-observer-pi-trust-v1` and includes:

- `ownerId`, `sourceNodeId`, `policyVersion`;
- `approvedAt`, `expiresAt` in canonical UTC ISO format; maximum validity 30 days;
- `maxAgeSeconds` (1–86400) and `maxFutureSkewSeconds` (0–300);
- `checkpoint: {epochSequence, receiptHash}`: either null + `GENESIS`, or a
  positive safe-integer sequence and its approved lowercase SHA-256 head;
- `keys`: 1–32 unique key IDs, each with `publicKeyPem`, lowercase `spkiSha256`,
  `validFrom`, `validUntil`, and `revokedAt` (UTC ISO timestamp or null).

The operator separately supplies the SHA-256 digest of the **exact manifest
file bytes** and the expected owner to the command. That digest must come from
the approved independent channel, not a blind hash of newly downloaded content.
The manifest itself contains no signing secrets.

Each public key must be Ed25519; its DER SPKI digest must match its pinned
fingerprint. A proof's returned key and verification label are never trust
authorities. The owner, signed public node ID and signed key ID must agree with
the selected manifest. Key IDs and key fingerprints cannot be duplicated.

Rotation preserves all non-revoked historical keys with their exact issuance
windows; receipt issuance must lie in `[validFrom, validUntil)`. Expiry does not
invalidate an otherwise in-window historical signature. A manifest-revoked key
is rejected, including for receipts predating revocation. Any weaker historical
revocation policy needs a separately approved compromise model.

This proves consistency with **operator-pinned** ownership. Receipt v1 does
not sign the owner. A local manifest/digest is not an enrollment receipt, an
authenticated owner attestation, or proof of live key/revocation freshness.
Changing the manifest, baseline, policy or key history changes its digest and
requires renewed review. No automatic enrollment or trust-on-first-use exists.

## Crypto and producer-chain semantics

- Signature preimage: the production format's eight signed fields, recursively
  sorted object keys, JavaScript JSON finite-number semantics, UTF-8 bytes.
- Receipt hash: SHA-256 of `GP-PI-RECEIPT-v1\0` followed by those exact bytes.
  The signature bytes themselves are not part of that production receipt hash.
- After a pinned non-genesis checkpoint, sequence must be exactly prior + 1 and
  the predecessor hash must match. Current-head exact body replay is idempotent.
  Older replay, forks, skipped predecessors, format changes and unsafe sequences
  are rejected.
- Production admission permits the first genesis receipt to start at a positive
  sequence other than 1. The verifier preserves that behavior. A genesis marker
  does not prove there was no earlier device activity.
- Producer sequence and hash continuity are not database export cursor order.
  A late source-row commit may require collecting and ordering a complete local
  batch before verification; the verifier does not manufacture missing receipts.

## Freshness, output and checkpoints

The CLI uses its actual evaluation clock. Future timestamps beyond policy are
rejected. Accepted historical receipts may advance the proposed chain head while
the latest verified evidence remains explicitly `STALE`; a mixed old/new backlog
is evaluated using the final verified chain head's signed issuance time.

No receipts means `NO_EVIDENCE`, never healthy. Failed admission produces
`REJECTED` and **no proposed next checkpoint**, even if an earlier receipt in
the batch passed. A successful batch produces `CRYPTO_AND_CHAIN_VERIFIED`,
freshness `FRESH` or `STALE`, and a proposed next checkpoint.

Reports always retain `operationalStatus: NOT_QUALIFIED`, the trust digest and
evaluation time, and explicitly disclaim signed ownership, receiver acceptance,
physical effects, live source/key state, complete-history coverage, external
anchoring and compliance. The CLI exits 0 only for a fresh successfully verified
batch, 2 for stale/no/rejected evidence, and 1 for invalid input/trust/configuration.

This stage writes no checkpoint automatically. Future supervised collection
must atomically retain approved evidence, policy/trust identity and checkpoint;
it cannot adopt an unsigned report as authenticated prior state.

## Run and qualify

```sh
node --test scripts/governance-observer/pi-verifier.test.mjs

# OWNER and APPROVED_DIGEST are operator-reviewed identifiers, not credentials.
# The input file must already be approved for local use; this performs no fetch.
node scripts/governance-observer/pi-verify.mjs \
  --trust /approved/local/trust.json \
  --trust-sha256 APPROVED_DIGEST --owner OWNER < /approved/local/proofs.json
```

Tests generate ephemeral synthetic signing keys and compare against the actual
production receipt implementation through a separate process. Production-format
test vectors do not constitute live Pi, cloud ownership or hardware acceptance.
