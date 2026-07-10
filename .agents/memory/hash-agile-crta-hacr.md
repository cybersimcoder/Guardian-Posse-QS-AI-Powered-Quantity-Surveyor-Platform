---
name: Hash-Agile CRTA (HACR, PCM-XL, Invention #60)
description: CNSA 2.0 SHA-384/512 migration path for CRTA/audit HMAC tags — additive tag-format primitive, not a completed migration.
---

Format: `algId:hex` (0=SHA-256, 1=SHA-384, 2=SHA-512) via Web Crypto `crypto.subtle` (browser-safe, unlike LCSS/#59 which needs node:crypto). A bare/unprefixed hex tag still verifies exactly as legacy HMAC-SHA256 — purely additive, no existing chain breaks.

**Why:** QuantumReadiness's PQC-SYM item was stuck at rung 1 ("Scoped") because CNSA 2.0 recommends SHA-384/512 over the SHA-256 every real CRTA/audit chain uses today, but nothing existed to move off SHA-256 without breaking verifiers mid-flight. HACR's algId prefix lets a verifier support both formats simultaneously during any future migration window.

**How to apply:** Lives in `lib/neurpac-pcm/src/hashAgileCrta.ts`, barrel-exported (browser-safe). Wired into `pcmTestbed.ts` as `runPcmXL()`. As of 2026-07-10, `artifacts/api-server/src/lib/auditKeyAuthority.ts` (AU-3.3 audit-record signing, consumed by `audit-integrity.ts`) is the first real production call site: opt-in `AUDIT_HMAC_ALG` env var (sha256/sha384/sha512, default sha256 = zero behavior change), same `algId:hex` tag convention, `signPayload`/`verifyPayload` auto-detect algorithm per-record so mixed-algorithm chains verify with no migration step. The aws-kms audit authority path was deliberately left SHA-256-only in that pass (scoped out to limit blast radius) — treat it as still-open if asked to widen rollout further. Other real HMAC call sites (command-log.ts, neurpac-c2.ts, streamToken.ts, guardianPosseRelay.ts, cryptoAttest.ts, emailFooter.ts, resumeJobMatcher.ts) are still unwired.

Digest is bound to its algId — relabeling a SHA-512 hex payload as `0:` does not make it verify as SHA-256 (HACR.2, no downgrade-by-relabeling). Tamper detection (HACR.3) holds identically at every strength including the legacy bare form.
