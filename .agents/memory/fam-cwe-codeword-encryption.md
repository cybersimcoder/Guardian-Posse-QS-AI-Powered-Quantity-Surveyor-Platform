---
name: FAM-CWE Codeword Encryption & Verification Suite
description: GP-#1663–#1672; 4-10 bit GP codewords encrypted, position-bound, chained; CWESD-CR embeds CBSSD-CR; Nucleus encoder carries CWESD-CR in stream header; next free GP-#1673
---

## FAM-CWE — Codeword Encryption & Verification Suite (GP-#1663–#1672)

**Filed:** 2026-08-01 | **Next free GP:** #1673

### Core concept
The codebook (CBSSD-CR) produces 4-10 bit variable-length codewords.
FAM-CWE encrypts and verifies every single one — zero trust on the compressed stream.

### Terminal receipt
```
CWESD-CR = SHA-256(CWEGF-CR ∥ CBSSD-CR ∥ session_id ∥ total_codewords)
```
**Why CBSSD-CR is embedded:** codeword encryption is architecturally inseparable from codebook sovereignty. A key not traceable to CBSSD-CR cannot encrypt GP codewords.

### 10 inventions
| Receipt | GP# | Invention |
|---------|-----|-----------|
| CWEGK-CR | #1663 | Genesis Key — K_codeword = HMAC(CBSSD-CR, domainId ∥ nonce) |
| CWESC-CR | #1664 | Symbol Cipher — AES-256-GCM(K, symbol_id ∥ **bit_length** ∥ stratum ∥ pos) — bit_length sealed |
| CWESP-CR | #1665 | Substitution Prevention — HMAC(K_pos, position ∥ E(symbol) ∥ session_id) |
| CWECV-CR | #1666 | Coverage Verification — 100% symbol space coverage gate + Merkle proof |
| CWERT-CR | #1667 | Round-Trip Receipt — decode(encode(x)) = x sealed as receipt |
| CWECC-CR | #1668 | Chain Continuity — HMAC-linked sequential chain; reorder breaks it |
| CWEVL-CR | #1669 | Volume Lock — count sealed; injection impossible |
| CWEAK-CR | #1670 | Key Agility — CNSA 2.0 / ML-KEM-768 key rotation, chain preserved |
| CWEGF-CR | #1671 | Fusion — 8-head HMAC under K_cwe = HMAC(CBSSD-CR, nonce) |
| CWESD-CR | #1672 | Declaration — CBSSD-CR embedded, Nucleus stream header |

### Key inventive claims
- **4-10 bit invariant:** CWESC-CR refuses issuance if bit_length ∉ [4,10]
- **Bidirectional integrity:** CWECC-CR prevents remove/reorder; CWEVL-CR prevents injection
- **Nucleus integration:** Nucleus encoder embeds CWESD-CR in every stream header; decoder verifies on open

### Zero AtomBeam policy (established this session)
All `/guardianposse-grid/atombeam-testbed` links were changed to `/guardianposse-grid/nucleus-testbed` across:
- guardian-qs: DroneSwarmModal, DataCenterModal, PiGovernanceModal
- atombeam-grid: DroneSwarmModal, PiGovernanceModal
Zero user-visible AtomBeam references remain in any GP artifact pages/components.

### Files
- `artifacts/guardian-qs/src/pages/SovereignCodewordEncryption.tsx` — full page
- `artifacts/api-server/src/routes/cwe.ts` — POST /cwe/encrypt-session, GET /cwe/sessions
- Route at `/cwe` in index.ts; page at `/codeword-encryption` in App.tsx
- Sidebar entry (Key icon) under Network section
- Hub: 4-column grid VGS+SPN+CBS+CWE; pipeline model section below grid
- Patents PATENT_1663–1672 in patent.ts

### wlg.ts merge artifact fixed
GET /wlg/change-order-status handler was missing closing braces — `export default router;` stranded inside the try block. Fixed by adding res.json + catch + }); before export.
