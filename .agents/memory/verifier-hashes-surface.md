---
name: Verifier hashes public surface
description: The single-source rule for publishing offline-verifier sha256 hashes so auditors can detect a doctored verifier
---
# Offline-verifier integrity surface

To let an auditor trust the audit-pack's bundled verifiers without trusting them,
their canonical sha256 hashes are published at a PUBLIC no-auth surface; the
audit-pack README and a human page both point auditors there to cross-check.

**Rule:** every surface that states a verifier hash (the public endpoint, the
audit-pack README, the marketing/verify page) MUST read it from the generated
`VERIFY_BUNDLE_*_SHA256` constants — never re-hash independently.

**Why:** the auditor's whole purpose is comparing the bundled verifier against an
independent live value. If any surface computed its own hash, drift would produce
a false alarm or mask a real tamper. The generated constants are the one place a
drift test pins byte-identity to the verifier source.

**How to apply:** keep the README a builder that takes the absolute hashes URL
(derived from the request), not a static constant. Honesty boundary: publishing
hashes only *detects* a doctored verifier — it is not a trusted-distribution
channel.

**Signing (now implemented):** the hash list is also covered by a DETACHED
ed25519 signature. Layout:
- `legalVerifyVerifierSigning.ts` = pure canonical-message builder + verify
  helper (no key material); the message is a fixed `domain/formatVersion/
  algorithm/<file>=<sha256>`(sorted) newline-terminated string — endpoint,
  README, drift test all build it the same way so they can't drift.
- `legalVerifyVerifierSignature.generated.ts` = committed PUBLIC key + keyId
  (sha256 of SPKI DER) + base64 signature, written by `gen:verifier-signature`.
- Private key `VERIFIER_HASHES_SIGNING_KEY` (PKCS8 PEM) lives ONLY in the
  **development** env (never production runtime) so a popped prod server can't
  re-sign. Signing is deterministic (ed25519) → no git churn; runs as a build
  prestep (build.ts) + post-merge, mirroring gen:verifier-assets.
- Public key also published statically at
  `verified-legal-ai/public/verifier-signing-key.pub.pem` (fixed URL).
- Drift test (legalVerifyVerifierAssets.drift.test.ts) FAILS if the committed
  signature stops verifying the current hashes → editing verify-bundle.* now
  requires re-running gen:verifier-signature (key must be in dev env).
**Why the boundary still holds:** guarantee rests on the auditor trusting the
*version-controlled* public key, not the one echoed in the live response.
