# Cloud release signing

## Scope and current result

This path builds the API and all ten selected cloud frontends, then stages a
separate production-only API dependency tree using the maintained production
staging checks. It does not replace native Mac/Pi release signing, runtime
governance signatures, or the existing delivered-file inventory.

The application candidate has a **verified publisher signature and listed file
hashes**, but is **not a production-qualified or authorized deployment**.
Its build observation records the actual source commit, dirty-worktree state and
builder platform. A dirty checkout is not an independently approved source pin.
The payload inventory is not a dependency-complete SBOM or signed SLSA provenance.

## Build

From the repository root, choose a new output directory:

```sh
node scripts/cloud/build-cloud-release.mjs generated-artifacts/gp-cloud-signing-candidate-20261114
```

The builder refuses to overwrite an existing candidate. It:

1. Retains each frontend's existing deployed asset base, including `/` for QS.
2. Builds the Nucleus SDK, AI Governance Evidence, remaining selected frontends,
   and API in order; missing package selectors fail.
3. Regenerates and checks the authoritative delivered-file integrity inventory.
4. Tests real text/scanned PDF extraction, stages production dependencies in an
   isolated directory, and rejects nonportable dependency links.
5. Archives all eleven selected payloads and hashes them with the runtime contract,
   build observation and package inventory in `release-manifest.json`.

The archives preserve approved relative links. Do not blindly extract untrusted
archives or run their contents. Independent manifest/file verification and safe,
reviewed extraction precede installation. Target runtime asset closure, native
dependency compatibility, route/proxy configuration and cold-install/recovery
acceptance remain required. Host PDF tools passing does not install them on GCP.

## Approved managed signing direction

The operator selected Google Cloud managed signing and approved **up to USD 3
monthly** for one active shared Cloud HSM elliptic-curve key version plus bounded
manual operations. This is not approval for dedicated/single-tenant HSM,
unrestricted signing, additional active versions, VM deployment, IAM changes,
or other cloud resources.

Planned dedicated release-key resource:

- Project: `creatorvault-467515`
- Location: `us-central1`
- Key ring: `gp-cloud-release-signing`
- Key: `gp-cloud-platform`
- Purpose: asymmetric signing
- Algorithm: `EC_SIGN_P256_SHA256`
- Protection: `HSM`
- One active version; do not create additional versions or automatic rotation
  under the single-version cost approval.

An initial successful sign-in handoff
allowed a read-only console observation of Guardian Posse Platform
(`creatorvault-467515`) and linked paid billing. The KMS page redirected to the
API library with an Enable button; no key inventory was accessible. The browser
session then reset before API activation, losing authentication. No API was
enabled, key created, or IAM changed. Linked paid billing does not independently
establish the billing account's open state or effective signing permissions.
The operator subsequently returned successful Cloud Shell setup output identifying
version `1` of the intended key, with public key and SPKI SHA-256 fingerprint
`cc4fcf1d85eb1eb27739f780389b280723e92b38418dfcf5ba8d67673474b7b5`.
The supplied PEM was independently parsed as P-256 and its fingerprint matched.
This is operator-supplied provider output, not a direct authenticated workspace
observation. The public trust entry is retained outside the candidate in
`deploy/google-cloud/publisher-trust.json`; retain an independent operator copy
as well. The operator then returned a genuine signature envelope from Cloud Shell.
Workspace verification against the pinned public key succeeded for the unchanged
manifest SHA-256
`2f429c2a97f4e36c5934f8ae5a4f927959db12590d9c8c9c7e403c9bd177919c`
and all fourteen listed files across eleven components. The detached envelope is
retained in the candidate as `release-signature.json`.
The verifier returned `PUBLISHER_SIGNATURE_AND_FILES_VERIFIED`,
`productionQualified: false`, and `deploymentAuthorized: false`.
This independently verifies the signature and bytes; provider HSM metadata and
signing execution remain operator-observed rather than a workspace cloud audit.
Fresh metadata and fingerprint checks must precede any future signing.
Do not substitute a locally generated key, an application secret, an Apple
identity, or a governance/evidence key.

Google currently lists approximately $2.50 per active HSM elliptic-curve version
per month plus operation charges. A billing budget alert is not a hard spending
cap. Keep operations manually bounded and review pricing before activation.
Key-ring/key metadata persist; destruction of a key version is not an undo action.

## Sign the exact manifest on the authorized signing host

Run the helper on a host authenticated to the approved Google identity, such as
the operator's Cloud Shell. The helper does **not** log in, create keys, export
private keys, set credentials, or change IAM.

Establish the exact KMS version and public-key fingerprint from authenticated
provider metadata and independently approve/store them outside the candidate.
Do not obtain the expected trust identity solely from files delivered with the
candidate. Transfer only the approved manifest and reviewed signing-helper
sources if using Cloud Shell; credentials stay there.

The signer takes five explicit arguments:

```text
node scripts/cloud/kms-sign-manifest.mjs \
  MANIFEST_FILE \
  FULL_APPROVED_KMS_KEY_VERSION_RESOURCE \
  EXPECTED_MANIFEST_SHA256 \
  INDEPENDENTLY_APPROVED_PUBLIC_KEY_SPKI_SHA256 \
  NEW_SIGNATURE_ENVELOPE_FILE
```

The uppercase argument names above are documentation, not runnable fabricated
identifiers. Use actual approved values; do not assume a version exists.

The signer checks the exact manifest digest, project/key identity, live enabled
state, algorithm, HSM protection and public-key pin before calling `gcloud kms
asymmetric-sign`. It signs a fixed snapshot and independently checks the returned
DER ECDSA signature before writing the existing `gp.release-signature-envelope.v1`
format. It never overwrites an existing envelope. This signs an explicitly
**unqualified candidate**, not a production authorization.

## Verify before any use

Return the public signature envelope to the unchanged candidate as
`release-signature.json`, retaining the external trust registry outside it.

The existing product verifier now supports both Ed25519 and P-256/SHA-256.
Cloud verification reuses that verifier and also rejects revoked/duplicate trust
entries, self-contained candidate trust, payload/metadata tampering, missing or
extra files and filesystem symlinks in the outer release.

```text
node scripts/cloud/verify-cloud-release.mjs \
  CANDIDATE_DIRECTORY \
  ABSOLUTE_EXTERNAL_TRUST_REGISTRY \
  FULL_APPROVED_KMS_KEY_VERSION_RESOURCE
```

External registry entries use the existing `{ "keys": [...] }` format, with the
exact `keyId`, approved `publicKeyPem` or absolute external `publicKeyPath`, and
recommended `spkiSha256`. A status, if supplied, must be `active`; declared
revocation is rejected. The registry and public key must not come from inside
the candidate.

Success means **publisher signature and listed bytes verified**, not a FedRAMP
authorization, source approval, safe extraction, installed pre-start enforcement,
complete dependency SBOM, target readiness or live-data admission. Installing an
independently trusted pre-start verifier and qualifying actual cloud deployment
are subsequent steps, not supplied by an unsigned bootstrap inside this package.

## Tests

```sh
node --test scripts/cloud/test-fresh-cloud-preflight.mjs \
  scripts/cloud/test-cloud-release.mjs scripts/cloud/test-kms-sign-manifest.mjs
```

Cryptographic test keys exist only in disposable test fixtures; no fixture
signature is a release authority. The KMS transport in unit tests is simulated.

References:

- https://cloud.google.com/kms/docs/algorithms
- https://cloud.google.com/kms/docs/create-key
- https://cloud.google.com/kms/pricing
