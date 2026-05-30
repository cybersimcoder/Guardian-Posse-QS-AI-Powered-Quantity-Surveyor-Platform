---
name: Verigate trust model
description: How the verigate core tier establishes verdict integrity; why the receipt is never trusted.
---

# Verigate two-tier trust model

The edge tier (`lib/verigate-edge`) emits an `AttestationReceipt`. The core tier
(`artifacts/api-server/src/services/verigateCore.ts`) runs the deferred
multi-agent consensus deep-check.

## Rule
The core NEVER trusts the uplinked receipt's self-reported `verdict`/`checksRun`
for its own verdict. It RE-DERIVES ground truth by re-running the edge verifier
(`verifyPayload`) on the payload. A payload is REQUIRED for every deep-check;
without it the core fails closed to `rejected` (it returns
`{checks:[], verdict:"rejected", reDerived:false}` and never reads receipt fields
for the verdict). The receipt is only cross-checked against the re-derivation as a
tamper/forgery signal — it can never elevate the verdict.

**Why:** the receipt `digest` is a non-keyed SHA-256 (tamper-EVIDENCE, not
authentication) — anyone can recompute it, so a forged receipt with a valid
recomputed digest is trivial. Two architect reviews failed the prototype until
the core stopped trusting any receipt field for the verdict, including the
sampled-without-payload path.

**How to apply:** any future change that lets the core read
`receipt.verdict`/`receipt.checksRun`/`receipt.inputHash` as authoritative
(instead of as a consistency check against re-derived truth) reintroduces the
forged-receipt bypass. Keep the smoke test's forged-receipt and no-payload cases
(`lib/verigate-edge/smoke.ts`) as the regression guard. Authenticity (per-node
Ed25519 signing) is documented as future work, not implemented.

## Honesty naming
The field is `digest` (not `signature`); helpers are `digestReceipt` /
`verifyReceiptDigest`. Docs/UI must say "digest"/"non-keyed integrity checksum
(tamper-evidence, not authentication)", never "signed"/"signature".
