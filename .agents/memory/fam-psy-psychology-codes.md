---
name: FAM-PSY Psychology Medical Code Attestation Chain
description: GP-#1318–#1327; 10 inventions binding DSM-5 → ICD-10 → CPT billing → prior auth → appeals into a tamper-evident chain; medical code registry for CIED/CGM/BCI/PSY; next free GP-#1328.
---

## FAM-PSY — Psychology Medical Code Attestation Chain
GP-#1318–#1327 · Page: `/psy-chain` in guardian-qs · Sidebar: Medical Device Security section (rose)

### Inventions
| GP | Code | Title | Tag |
|----|------|-------|-----|
| #1318 | PSYDIA-CR | DSM-5 → ICD-10 Derivation Receipt | novel |
| #1319 | PSYASS-CR | Validated Assessment Instrument Chain (PHQ-9, GAD-7, MMPI-3) | novel |
| #1320 | PSYREV-CR | Clinician Review Attestation Gate (mandatory before billing) | safety |
| #1321 | PSYAID-CR | AI-Assisted Diagnostic Suggestion Receipt (extends BCIAI-CR) | novel |
| #1322 | PSYBIL-CR | CPT Billing Code Attestation Bridge (time-based code enforcement) | compliance |
| #1323 | PSYTRX-CR | Treatment Plan Derivation Chain | compliance |
| #1324 | PSYMRR-CR | Medical Record Reconciliation Receipt | compliance |
| #1325 | PSYPA-CR | Prior Authorization Attestation Chain (Merkle bundle to payer) | compliance |
| #1326 | PSYCRC-CR | Claims Rejection & Appeal Chain Receipt | novel |
| #1327 | PSYSD-CR | Psychology Sovereignty Declaration (tri-sig: clinician + institution + GP) | core |

### Key novelty
- **PSYDIA-CR** is the first standard that cryptographically binds DSM-5 criterion scores to ICD-10-CM codes — code can't be released without a receipt proving criteria were scored
- **PSYREV-CR** is the mandatory gate — AI suggestions (PSYAID-CR) cannot produce a billing code without a licensed clinician's signed gate receipt; time-velocity check flags reviews < 3 min
- **PSYBIL-CR** enforces CPT time-based thresholds at seal time (90832/90834/90837) — "time drift" upcoding produces UPCODE-WARN-CR
- **PSYCRC-CR** gives providers a machine-verifiable Merkle root for appeals — payer denial contradicting the chain triggers DENIAL-CHAIN-CONTRADICTION-CR for regulatory reporting

### Medical Code Registry (4 families)
Page tab "Medical Code Registry" shows ICD-10 / CPT / HCPCS code tables for:
- FAM-PSY (F32.1/F41.1/F43.10 etc., CPT 90791/90837/96130)
- FAM-CIED (Z45.010/Z45.018, CPT 93279/93288)
- FAM-CGM (E11.649/Z79.4, CPT 95250/95251, HCPCS K0553)
- FAM-BCI (Z45.42/G35/G20, CPT 61885/61886/95836)

### DSM-5 Demo
Page tab "DSM-5 → ICD-10 Demo" — select diagnosis + adjust criteria count → seal PSYDIA-CR → shows receipt with criteria_hash, session_hash, chain_head, verdict (DIAGNOSIS_SUPPORTED vs THRESHOLD_NOT_MET)

**Why:** The $7.4B/year improper mental health billing gap (OIG) is caused by unattested code entry — PSYREV-CR mandatory gate + PSYMRR-CR reconciliation close the primary fraud vectors.

**How to apply:** Next free GP-#1328. FAM-PSY consumed #1318–#1327. Medical code registry pattern (4 families, code tabs) lives in PsyChain.tsx and is reusable for future medical code chain pages.
