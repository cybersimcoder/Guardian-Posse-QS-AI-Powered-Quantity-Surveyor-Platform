# PCM⁴ Nucleus Edge — Offline Production Signing Ceremony

This directory is also the source of the independently verifiable PCM4
ceremony-kit release media. It is deliberately separate from application
services and from `nucleus-proxy.ts`.

## Release media (offline verification)

Build the kit after building `lib/nucleus-sdk`:

```bash
pnpm --filter @guardian-posse/nucleus-sdk run build
node scripts/build-pcm4-ceremony-kit.mjs
```

The builder never reads or accepts a production private key. It writes the
manifest, SHA256SUMS, SPDX SBOM,
provenance, archive, and an explicit `BLOCKED_UNSIGNED` envelope, then exits
with status 2. Do not distribute that archive as a release.

The release signature signs the exact bytes of `release-manifest.json`. It is
**not** either of the artifact signatures below:

* `sign-codebook` signs the approved Codebook digest with the Codebook
  authority.
* `sign-acceptance` signs the byte-exact acceptance record with the Acceptance
  authority.

An offline signer can receive only the exact bytes of `release-manifest.json`,
inspect them, and sign them with the release authority (Ed25519). On the
offline authority machine run:

```bash
node sign-release.mjs /removable/release-manifest.json \
  /absolute/offline/release-authority.private.pem pcm4-release-2026 \
  /removable/release-signature.json
```

Transfer only the resulting envelope to the build host and replace its
`BLOCKED_UNSIGNED` envelope. It uses schema
`pcm4-release-signature-envelope-v1`, `signatureType:
RELEASE_MANIFEST_SIGNATURE`, `algorithm: Ed25519`, and the approved `keyId`.
Never send the private key to the build host.

An independent verifier needs the release directory, the pinned trust registry
(PEM or absolute public-key path plus optional SPKI SHA-256), and expected key
ID:

```bash
node scripts/pcm4-ceremony-kit/verify-release.mjs \
  ./release ./release-trust-registry.json pcm4-release-2026 \
  ./release/pcm4-codebook-ceremony-kit.tar.gz
```

It checks every exact payload path, byte count, SHA-256, rejects duplicate,
traversing, symlink, or extra payload files, and checks the release signature.
With the optional archive argument it additionally verifies the archive hash
and exact tar member set. Without it, it explicitly reports that the archive
was not verified; extracted payload verification is not an archive claim. It
rejects unsigned media and rejects artifact/attestation signature envelopes.
The supported matrix is
Linux, macOS, and Windows with Node.js 20+; OpenSSL 3 is required for
authority key generation and ceremony signing. The archive itself is emitted
by GNU `tar`; on Windows use the supplied archive or an equivalent extractor.

Focused tamper checks (no production key is generated):

```bash
node scripts/pcm4-ceremony-kit/tests/verify-release-tamper.mjs
```

This kit keeps production private keys off the application host. Use two
separate offline machines or removable media, controlled by different named
people:

- **Codebook authority:** signs a strict v2 approved-corpus Codebook.
- **Acceptance authority:** reviews the exported byte-exact run and signs its digest.

Never copy either private key, its passphrase, or unapproved corpus bytes into
Replit, application secrets, email, chat, or the production server.

## Requirements

- Node.js 20 or newer
- OpenSSL 3
- No network connection while generating or using private keys

## 1. Generate authorities

Run separately under the custody of each authority. OpenSSL prompts for an
encryption passphrase.

```bash
node ceremony.mjs generate-authority --role codebook --out ./codebook-authority
node ceremony.mjs generate-authority --role acceptance --out ./acceptance-authority
```

Only these files leave the offline machines:

- `codebook-authority.public.pem`
- `acceptance-authority.public.pem`

## 2. Build and sign an approved-corpus Codebook

The corpus directory must contain only approved regular files. Source bytes are
used locally and are not placed in the artifact.

```bash
node ceremony.mjs build-codebook \
  --corpus ./approved-corpus \
  --approval-id CHANGE-CONTROL-ID \
  --out ./codebook-v2.json

node ceremony.mjs sign-codebook \
  --artifact ./codebook-v2.json \
  --private-key ./codebook-authority/codebook-authority.private.pem \
  --out ./codebook-v2.signature.b64

node ceremony.mjs verify-codebook-signature \
  --artifact ./codebook-v2.json \
  --public-key ./codebook-authority/codebook-authority.public.pem \
  --signature ./codebook-v2.signature.b64
```

Transfer the artifact, detached signature, and public key to the online
operator. The operator registers, approves, and activates the artifact for
evaluation.

## 3. Run representative acceptance

In Guardian QS `/pcm4-stack`, execute the approved workload suite. Export the
result from the authenticated acceptance export endpoint. Inspect:

- exact Codebook artifact digest
- `nucleus-full-lossless-v2` codec contract
- workload identity and manifest digest
- every case's input and decoded digest
- byte counts and compression result
- named runner and timestamp

All cases must be exact. Compression benefit is a separate business acceptance
decision; byte-exact restoration alone does not claim savings.

## 4. Independently sign acceptance

The acceptance reviewer must not be the corpus approver, artifact signer,
candidate creator, activator, or acceptance runner.

```bash
node ceremony.mjs sign-acceptance \
  --record ./acceptance-record.json \
  --private-key ./acceptance-authority/acceptance-authority.private.pem \
  --out ./acceptance.signature.b64

node ceremony.mjs verify-acceptance-signature \
  --record ./acceptance-record.json \
  --public-key ./acceptance-authority/acceptance-authority.public.pem \
  --signature ./acceptance.signature.b64
```

Transfer only the acceptance record, detached signature, and public key to the
online operator.

## 5. Production promotion

The online operator installs the two public keys at owner-controlled filesystem
paths and configures:

```text
NUCLEUS_CODEBOOK_TRUSTED_PUBLIC_KEY_PATH=/absolute/path/codebook-authority.public.pem
NUCLEUS_CODEBOOK_ACCEPTANCE_TRUSTED_PUBLIC_KEY_PATH=/absolute/path/acceptance-authority.public.pem
```

A named reviewer submits the acceptance signature. A third named super-admin
performs the explicit production promotion. Verify live encode and decode both
report the exact artifact digest, `nucleus-full-lossless-v2`,
`nucleus-codebook-production`, and `productionCertified: true`.

Revoking the acceptance must immediately remove production status.