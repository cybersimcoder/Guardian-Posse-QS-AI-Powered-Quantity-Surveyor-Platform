---
name: Hash-Agile CRTA (HACR, PCM-XL, Invention #60)
description: CNSA 2.0 SHA-384/512 migration path for CRTA/audit HMAC tags — additive tag-format primitive, not a completed migration.
---

Format: `algId:hex` (0=SHA-256, 1=SHA-384, 2=SHA-512) via Web Crypto `crypto.subtle` (browser-safe, unlike LCSS/#59 which needs node:crypto). A bare/unprefixed hex tag still verifies exactly as legacy HMAC-SHA256 — purely additive, no existing chain breaks.

**Why:** QuantumReadiness's PQC-SYM item was stuck at rung 1 ("Scoped") because CNSA 2.0 recommends SHA-384/512 over the SHA-256 every real CRTA/audit chain uses today, but nothing existed to move off SHA-256 without breaking verifiers mid-flight. HACR's algId prefix lets a verifier support both formats simultaneously during any future migration window.

**How to apply:** Lives in `lib/neurpac-pcm/src/hashAgileCrta.ts`, barrel-exported (browser-safe). Wired into `pcmTestbed.ts` as `runPcmXL()`. No production call site has switched over yet — every real chain still emits bare HMAC-SHA256. If a future task migrates an actual CRTA/audit call site to HACR tags, that's when PQC-SYM should move from rung 2 ("Implemented") to rung 3 ("Evidenced"), and this note should be updated to say which call sites switched.

Digest is bound to its algId — relabeling a SHA-512 hex payload as `0:` does not make it verify as SHA-256 (HACR.2, no downgrade-by-relabeling). Tamper detection (HACR.3) holds identically at every strength including the legacy bare form.
