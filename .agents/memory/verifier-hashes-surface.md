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
channel, and signing the list is the stronger (separate) follow-up.
