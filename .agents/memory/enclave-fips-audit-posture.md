---
name: Enclave FIPS + hash-chain audit posture
description: Honesty rules for FIPS runtime attestation, hash-chained audit verification, and the FedRAMP-out scope decision in the Verification Enclave.
---

# Enclave FIPS attestation, hash-chained audit, compliance scope

## FIPS attestation must report STATE, never claim validation
- `cryptoAttest.ts`: `fipsModeActive` = `crypto.getFips() === 1` (wrapped in try/catch — some non-FIPS builds throw). `cmvpValidated` is hard-coded `false` and must stay so: software cannot self-assert CMVP validation; that is a host-OpenSSL/operator determination tied to a certificate number.
- `ENCLAVE_REQUIRE_FIPS` is fail-closed: `assertCryptoPolicy()` throws (called in `enclaveBootstrap` BEFORE installing the guard) so a FIPS claim can never run over non-FIPS crypto.
- **Why:** product ethos forbids labeling FIPS unless the running module is genuinely validated. Stock Replit/Node is non-FIPS, so `fipsModeActive=false` here is the correct honest answer, not a bug.

## Hash-chained audit (audit-chain.ts + verifyAuditChain in audit-integrity.ts)
- `prevMac` is bound into the MAC ONLY when present. This is the backward-compat seam: legacy/unchained rows produce the exact same canonical payload (and MAC) as before chaining existed. Never bind it unconditionally — it would silently invalidate every existing per-record MAC.
- `verifyAuditChain` detects content-alteration + reorder/splice/deletion/replay within the chained stream; an unchained (no-prevMac) row is reported as "not chained", never silently treated as part of the chain.
- **Truncation honesty (architect-caught):** `loadAndVerifyChain` MUST verify the whole stream (paginate to exhaustion). A bounded read that returns "intact end to end" is an overclaim. `applyTruncationHonesty` forces verdict not-valid when a safety cap is hit (`truncated:true`).
- **Tail-truncation limit:** a hash chain alone cannot detect removal of the MOST RECENT records without an external head anchor/checkpoint. State this (the endpoint exposes a `scope` field) — do not imply it.
- Chain is single-writer correct (in-process per-stream serialization); multi-writer needs a DB advisory lock — documented, not implemented (air-gap runs single-writer).
- `signAuditRecord(rec, explicitKey?, opts?)` — the 2nd arg is the KEY, not options; pass `undefined` then `{prevMac, nonce, signedAt}`.

## Compliance scope decision
- **FedRAMP is OUT** for this product: it authorizes multi-tenant CLOUD service offerings consumed by agencies. The enclave is on-prem/air-gapped single-tenant → not a CSO. Correct path = agency RMF ATO (800-53) or CMMC L2 (800-171r2); FIPS/HITRUST are cross-cutting overlays. Docs live in `docs/compliance/` (posture-roadmap.md, control-crosswalk-800-53-hitrust.md).
- Continuous monitor (`enclave:monitor`, validation step `enclave-monitor`) is LOG-BASED: exits non-zero on failure, reports unavailable checks as `skip` (never silent pass), and does NOT claim to alert — wiring exit/JSON into alerting is the operator's step.
