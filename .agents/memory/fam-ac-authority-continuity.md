---
name: FAM-AC Authority Continuity
description: GP-#214–#217 (PAC-CR/DSB-CR/EEB-CR/ACM-BR), PCM-XCVII–PCM-C; next free patent# is 218, next free PCM roman numeral is CI.
---

## Four innovations — patent.ts ceiling raised to #217

| Code | PCM | GP-# | What it seals |
|---|---|---|---|
| PAC-CR | PCM-XCVII | #214 | Active policy hash bound into every RTOS tick — silent policy drift diverges chain |
| DSB-CR | PCM-XCVIII | #215 | Delegation granted scope vs current scope — shrinkage detected and chained |
| EEB-CR | PCM-XCIX | #216 | Evidence expiry window — VALID/EXPIRING_SOON/EXPIRED verdict chained at execution time |
| ACM-BR | PCM-C | #217 | bridgeHash = sha256(tick ∥ PAC ∥ DSB ∥ EEB) — external governance layer binds here |

## Files
- `src/lib/pcmAuthorityChain.ts` — all 4 WebCrypto HMAC receipt implementations
- `src/pages/AuthorityContinuity.tsx` — page at /pcm-authority-continuity
- `src/lib/patent.ts` — PATENT_214–217 appended
- `src/App.tsx` — route wired
- `src/components/Header.tsx` — nav entry in pcmbot group
- `src/pages/NeurPacHowItWorks.tsx` — FAM-AC entry in FAMILY_GROUPS after FAM-UW

## Integration seam
ACM-BR is the zero-protocol-change external governance handshake:
- PCMrtos side publishes: `{ bridgeHash, acmTag, issuedAt, bindingProtocol: "ACM-BR-v1" }`
- External layer does: `extChainEntry.prevHash = acmBridgeReceipt.bridgeHash`
- No changes on either side.

**Why:** Hardware execution integrity (PCMrtos tick) ≠ authority continuity — policy can drift, delegation can shrink, credentials can expire silently between authorization and execution.

**How to apply:** Next free patent# = 218, next free PCM roman = CI (101). Always check both patent.ts and pcmTestbed.ts before minting.
