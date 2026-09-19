---
name: PCM4 Nucleus Edge boundary
description: Product and trust boundary for governed Nucleus Codebook operation in PCM4.
---

PCM4 Nucleus Edge treats NC2 as the available production lossless profile. Nucleus Codebook Full mode remains a separate evaluation profile until workload-specific, byte-exact corpus acceptance is independently recorded. A Codebook is a controlled codec artifact, not an encryption key or a substitute for authenticated encryption.

Evaluation activation requires a strict v2 artifact, detached Ed25519 signature, pinned signer trust root, and named super-admin action. Decode must bind to the exact artifact digest used by encode. AI may explain state and evidence, but cannot approve, activate, revoke, or promote an artifact.

Acceptance runs execute the actual Full codec in memory and retain only workload manifests, input/output hashes, byte counts, and exactness verdicts. Promotion eligibility requires every case to restore byte-for-byte plus a detached Ed25519 attestation from a reviewer distinct from the runner and Codebook lifecycle actors. Representative JSON telemetry can fail this gate even when centroid-aligned fixtures pass; a fixture pass is not representative production evidence.

**Why:** The Codebook-driven Full path does not yet have evidence supporting an unconditional production-lossless claim. Requiring exact artifact identity and independent lifecycle authority prevents silent decoder drift and unsupported security or readiness claims.

**How to apply:** Keep production promotion fail-closed. Preserve explicit candidate, approved-evaluation, active-evaluation, retired, and revoked states. Treat acceptance signatures as a separate authority from artifact signatures. Never describe Codebooks as encryption keys, independently certified, or production-ready without representative, independently attested acceptance evidence.