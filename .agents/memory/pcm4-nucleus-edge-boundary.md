---
name: PCM4 Nucleus Edge boundary
description: Product and trust boundary for governed Nucleus Codebook operation in PCM4.
---

PCM4 Nucleus Edge treats NC2 as the baseline production lossless profile. Nucleus Codebook Full v2 is intrinsically byte-exact through versioned corrections and an integrity digest, but an individual Codebook remains evaluation-only until workload-specific acceptance is independently recorded and explicitly promoted. A Codebook is a controlled codec artifact, not an encryption key or a substitute for authenticated encryption.

Evaluation activation requires a strict v2 artifact, detached Ed25519 signature, pinned signer trust root, and named super-admin action. Decode must bind to the exact artifact digest used by encode. AI may explain state and evidence, but cannot approve, activate, revoke, or promote an artifact.

Acceptance runs execute the actual Full codec in memory and retain only workload manifests, input/output hashes, byte counts, and exactness verdicts. Promotion eligibility requires every case to restore byte-for-byte plus a detached Ed25519 attestation from a reviewer distinct from the runner and Codebook lifecycle actors. Production promotion is a separate named action, and revoking its acceptance evidence automatically removes production status.

**Why:** Codec-level losslessness does not prove a specific Codebook is operationally suitable for an approved workload. Exact artifact identity, representative acceptance, independent authority, and revocation coupling prevent silent decoder drift and unsupported readiness claims.

**How to apply:** Keep production promotion fail-closed. Preserve candidate, approved-evaluation, active-evaluation, production, retired, and revoked states. Treat acceptance signatures as a separate authority from artifact signatures. Never describe Codebooks as encryption keys or independently certified; production-ready means exact-artifact, representative, independently attested acceptance plus explicit promotion.

Production private keys stay on separate offline authority machines and are encrypted at rest. The application receives only public trust roots and detached signatures; it must never generate, store, or request authority private keys or passphrases.

Codebook receiver verification must remain versioned separately from NC2 and
the synthetic codeword demonstration. A local evaluation allowlist is not
automatic synchronization with the central registry or production promotion.
Retained metadata re-verifies signed receiver testimony, not raw bytes that are
no longer retained.

**Why:** The operator approved connecting the actual codec to VeriGate without
waiting for an outdated Mac to be updated. Reusing demo attestation or NC2-only
receipts would misrepresent which bytes and codebook the receiver checked.

**How to apply:** Bind exact approved input, workload, codebook and executable
runtime identities to the transfer; recheck current local authority before
receipt issuance and on readback. Keep four signer roles separate, and state
local revocation, evaluation status and physical acceptance limits explicitly.

PCM4 lifecycle storage must transition to a single shared transactional authority as a whole, including Codebook activation, acceptance attestation, promotion, and revocation. A database adapter that only replaces individual file writes is not enough: promotion must lock and revalidate current reviewer evidence and trust inside its transaction; revocation must atomically remove production status. Import of existing JSON evidence must be explicit and validated, never silently ignored. Release signing is a third, independent offline authority; the release manifest must bind payload, archive, and companion metadata before an independent verifier accepts media.

**Why:** A partial PostgreSQL conversion was rejected after review: separate commits permitted revocation/promotion races and stale production state, and silently abandoned existing JSON history. An unsigned release manifest or unbound SBOM/provenance cannot prove customer media integrity.

**How to apply:** Require the entire shared transactional authority, explicit migration and concurrency tests before production promotion; verify the current implementation rather than assuming that transition is still absent. These source gates do not replace workload-specific acceptance, installed-target qualification or independent promotion authority. Build media without production keys; sign exact manifest bytes on the offline release machine and verify against an independently pinned release public key.