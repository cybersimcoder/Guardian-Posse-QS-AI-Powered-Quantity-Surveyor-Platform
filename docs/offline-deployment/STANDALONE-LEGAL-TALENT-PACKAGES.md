# Verified Legal AI and Kojie Talent Scout standalone packages

These are local loopback web applications, not static-file-only production
claims. Build deterministic release media from the repository root:

```bash
SOURCE_DATE_EPOCH=1735689600 GP_PRODUCT_VERSION=1.0.0 \
  node scripts/product-packages/build-product-package.mjs verified-legal-ai
SOURCE_DATE_EPOCH=1735689600 GP_PRODUCT_VERSION=1.0.0 \
  node scripts/product-packages/build-product-package.mjs kojie-talent-scout
```

The builder emits Linux x86_64/aarch64 and macOS aarch64 tarballs plus a
Windows x86_64 ZIP, with hash sidecars. Every release contains Vite assets,
product metadata, immutable file manifest (path/SHA-256/size/mode), SPDX 2.3
SBOM, runtime, and readiness contract. The manifest intentionally inventories
payload files; it does not recursively hash itself or the SBOM.

## Install and status

On Linux, copy the archive and its `.sha256` to the same release-media layout,
then run as an administrator:

```bash
sudo bash scripts/product-packages/install-product-linux.sh verified-legal-ai
sudo bash scripts/product-packages/install-product-linux.sh kojie-talent-scout
systemctl status verified-legal-ai kojie-talent-scout
```

Use `--rollback` or `--deactivate` as the optional second argument. Releases
remain immutable under `/opt/<product>/releases`; `current` and `previous` are
atomic symlinks. On Windows, run
`install-product-windows.ps1 -Product verified-legal-ai`; on Apple Silicon
macOS, run `install-product-macos.sh verified-legal-ai`. Both use the same
actions (`Rollback`, `Deactivate`, `Verify` on Windows; `rollback`,
`deactivate` on macOS). Windows uses a Scheduled Task and creates no firewall
rule because the runtime binds `127.0.0.1`. macOS uses a per-user launchd
agent. Native Windows/macOS supervisors cannot be exercised on a Linux host;
their syntax and release gates must be exercised on those native CI runners.

Put public configuration only in the protected runtime environment file:

```ini
GP_SHARED_API_URL=https://customer-api.example
GP_SHARED_API_PROXY=true
GP_SHARED_API_READINESS_TOKEN_FILE=/etc/guardian-posse/product-readiness.token
GP_BIND_HOST=127.0.0.1
GP_PORT=8788
```

Never place API credentials, tokens, private keys, PFX files, Apple
certificates, or customer data in the release or environment file. Configure a
customer-approved secret resolver separately; the product release only names
secret *references* in the Sovereign manifest.

The readiness token file is a dedicated machine credential accepted only by
the four product readiness routes, never by normal API routes and never by an
admin endpoint. Its SHA-256 digest is configured on the shared API as
`GP_PRODUCT_READINESS_TOKEN_SHA256`; the runtime reads the token only from the
absolute `GP_SHARED_API_READINESS_TOKEN_FILE` with owner-only mode `0600`.
It is sent only for same-origin configured readiness probes and is never
returned or logged.

`/__gp/health` proves static assets and build identity only. `/__gp/readiness`
returns `STAGED` when no shared API is configured, `NOT_READY` when configured
API/auth/integration probes fail, and `READY` only when all product-specific
live probes pass. Legal AI's offline verifier can operate on included public
assets, but its live legal corpus/replay/governance/audit persistence cannot.
Talent Scout is never a fully offline claim.

## Signing and dogfooding release boundary

Linux production media requires an externally pinned Guardian Posse
Ed25519/OpenPGP detached signature. Configure the independent external trust
root using the dogfooding gate names
`SOVEREIGN_ARTIFACT_TRUSTED_KEYS_JSON`,
`SOVEREIGN_MANIFEST_SIGNING_KEY_ID`, and
`SOVEREIGN_MANIFEST_SIGNATURE_PATH`; do not put authority keys in a manifest.
Customer evidence is signed by a distinct organizational Ed25519 authority.
Maintain public key ID/fingerprint registry, rotation and revocation records,
and an HSM/KMS/offline signing ceremony. Private keys are never bundled.

Windows production mode rejects an invalid or unsigned Authenticode package.
Use a Microsoft-recognized CA certificate with `signtool` or `WIN_SIGN_CMD`;
the command must timestamp signatures. Sectigo is optional and EV is
recommended, not mandatory. `-DevelopmentFixture` is explicit test-only mode.

macOS production material must use Apple Developer ID Application and
Developer ID Installer identities, hardened runtime, notarization, and
stapling; a normal CA certificate is not a substitute. The macOS installer
fails closed without those checks (except explicit `GP_DEVELOPMENT_FIXTURE=1`
test fixtures). A production `.pkg`/DMG wrapper must be built and signed on a
macOS arm64 release host before customer delivery.

All customer-ready evidence remains **BLOCKED** until genuine platform signing,
notarization, and externally anchored trust roots are supplied and the existing
dogfooding gate has accepted signed reviews.

## Internal demonstration/training templates

Record one structured lesson per product and scenario: `install`, `upgrade`,
`rollback`, `api-unavailable`, `tamper`, `signature-failure`, and
`notarization-failure`. Each record contains `product`, `scenario`,
`releaseDigest`, `actor`, `observedAt`, `expectedState`, `actualState`,
`commands`, `redactedEvidenceDigest`, `reviewerKeyId`, and `verdict`.
Required outcomes are: install/upgrade static health succeeds; rollback
restores `previous`; API unavailable is `STAGED` or `NOT_READY`; byte tamper,
bad signature, and missing notarization fail before activation. These are
internal demonstrations only and do not override the dogfooding gate.