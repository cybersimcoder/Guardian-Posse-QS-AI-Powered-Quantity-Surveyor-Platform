---
name: FAM-NCA Nucleus Codec Attestation Suite
description: GP-#1673–#1682; NCASD-CR closes GP Codec Sovereignty Stack; USPTO apps #56+#57 filed 2026-08-01; next free GP-#1683
---

## FAM-NCA — Nucleus Codec Attestation Suite (GP-#1673–#1682)

**Filed:** 2026-08-01 | **Next free GP:** #1683

### Core concept
FAM-CBS gives a governed codebook (CBSSD-CR).
FAM-CWE encrypts every codeword (CWESD-CR).
FAM-NCA attests the Nucleus encoder and decoder sessions — closing the GP Codec Sovereignty Stack.

### Terminal receipt
```
NCASD-CR = SHA-256(NCAGF-CR ∥ CWESD-CR ∥ CBSSD-CR ∥ streamRoot ∥ sessionId)
```
**Why:** Proves in one hash: (1) corpus governed (CBSSD-CR), (2) codewords encrypted under codebook-sovereign key (CWESD-CR), (3) encoder/decoder operated under a governed receipt-chained session (NCAGF-CR).

### 10 inventions
| Receipt | GP# | Invention |
|---------|-----|-----------|
| NCAEI-CR | #1673 | Encoder Initialization — bound to CBSSD-CR + CWESD-CR before first bit |
| NCAEO-CR | #1674 | Encoder Output Commitment — Merkle root of stream; segment-level verification |
| NCACR-CR | #1675 | Compression Rate Receipt — ratioInt = round(raw/encoded × 1000) |
| NCADR-CR | #1676 | Decoder Readiness — CWESD-CR verified from header before symbol 0 |
| NCAVR-CR | #1677 | Verification Receipt — decode(encode(x))=x per session, independently reproducible |
| NCAPT-CR | #1678 | Performance Telemetry — encode latency, decode latency, throughput sealed |
| NCACC-CR | #1679 | Cross-Codec Compatibility — encoder×decoder version matrix sealed |
| NCAAK-CR | #1680 | Key Rotation Receipt — old key hash bound to new; chain preserved |
| NCAGF-CR | #1681 | Nucleus Codec Governance Fusion — 8-head HMAC under K_nca = HMAC(CWESD-CR, nonce) |
| NCASD-CR | #1682 | Sovereignty Declaration — terminal receipt; closes stack |

### Full GP Codec Sovereignty Stack (closed)
```
Raw corpus → [FAM-CBS: CBSDI→CBSSD-CR] → 4-10 bit Ω codewords → [FAM-CWE: CWEGK→CWESD-CR] → [FAM-NCA: NCAEI→NCASD-CR] → Sovereign Stream
```

### USPTO patent applications
- **#56** (FAM-CBS): `patent-filing/applications/56-sovereign-codebook-sifting-chain.md` — full non-provisional, 20 claims, 5 figures described, IDS references, ADS data. Filing-ready.
- **#57** (FAM-CWE): `patent-filing/applications/57-codeword-encryption-session-suite.md` — full non-provisional, 20 claims, 5 figures described, IDS references, ADS data. Filing-ready.
- **#58** (FAM-NCA): Not yet drafted — logical next patent application.
- STATUS.md updated: #56 and #57 added to table (stage: preparing, 2026-08-01).

### Files
- `artifacts/guardian-qs/src/pages/SovereignNucleusCodecAttestation.tsx` — full page
- `artifacts/api-server/src/routes/nca.ts` — POST /nca/attest-session, GET /nca/sessions
- Route at `/nca` in index.ts; page at `/nucleus-codec-attestation` in App.tsx
- Sidebar entry (Cpu icon) under Network section after CWE
- Hub: pipeline model updated to show full stack through NCASD-CR
- Patents PATENT_1673–1682 in patent.ts (stage: "submitted", filingDate: "2026-08-01")

### wlg.ts merge artifact (for future reference)
Route handler GET /wlg/change-order-status had `export default router;` stranded inside its try block — missing `res.json + catch + });`. Fixed by completing the handler closure.
