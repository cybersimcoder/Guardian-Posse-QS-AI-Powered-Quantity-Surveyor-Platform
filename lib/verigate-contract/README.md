# @workspace/verigate-contract

The shared, versioned schema package for **verigate** — the edge verification
gate for NeurPac-decoded autonomy data. Both tiers (the edge verifier in
`@workspace/verigate-edge` and the core consensus in `@workspace/api-server`)
depend on this package, so a receipt produced at the edge is exactly the receipt
the core verifies.

It is intentionally **pure**: zod schemas + inferred types, deterministic
canonicalization, and SHA-256 hash / digest / verify helpers, with **no Node-only
dependencies**, so the edge tier can run in a browser or an embedded runtime.

## Contents

- `CONTRACT_VERSION` — the schema version stamped into every receipt.
- Schemas/types: `PayloadEnvelope`, `CheckResult`, `Verdict`, `Severity`,
  `AttestationReceipt`, `UplinkMessage`, `UplinkReason`, `AgentVerdict`,
  `DeepCheckResult`, `CodebookRef`.
- `canonicalize(value)` — stable, key-sorted serialization for hashing.
- `sha256hex(str)` — pure SHA-256 (verified against NIST test vectors).
- `hashInput(envelope)` — SHA-256 over the canonicalized payload envelope.
- `digestReceipt(body)` / `verifyReceiptDigest(receipt)` — a **non-keyed**
  integrity checksum over the unsigned receipt body. Tamper-evidence, **not**
  authentication: it is forgeable by anyone who can recompute it. Authenticity
  (per-node Ed25519 signing) is future work; the core's real guarantee comes
  from re-deriving the verdict from the payload, not from this digest.

See `lib/verigate-edge/README.md` for the full architecture and honesty notes.
