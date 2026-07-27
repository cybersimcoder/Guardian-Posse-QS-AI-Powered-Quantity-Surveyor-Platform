---
name: FAM-SLI Secure Law Infrastructure
description: Nucleus codec + PCM^RTOS governance applied to the full legal data path — 8 inventions filed 2026-07-27.
---

## FAM-SLI — Secure Law Infrastructure

**GP numbers:** GP-#1280–#1287  
**Filed:** 2026-07-27  
**Artifact:** `artifacts/verified-legal-ai`  
**Route:** `/secure-law-infrastructure`  
**Patent constants:** `PATENT_SLI_1` through `PATENT_SLI_7` + `PATENT_SLI_SD` in `artifacts/verified-legal-ai/src/lib/patent.ts`  
**Next free GP number:** GP-#1288

## The 8 Inventions

| Receipt   | GP      | Title                            | Layer     |
|-----------|---------|----------------------------------|-----------|
| SLNB-CR   | #1280   | Secure Law Nucleus Boundary      | data      |
| SLRK-CR   | #1281   | Secure Law RTOS Inference Kernel | kernel    |
| SLVC-CR   | #1282   | Secure Law Vault Compression     | data      |
| SLSI-CR   | #1283   | Secure Law Session Isolation     | kernel    |
| SLAR-CR   | #1284   | Secure Law Audit Receipt         | chain     |
| SLPQ-CR   | #1285   | Secure Law Post-Quantum Channel  | transport |
| SLCC-CR   | #1286   | Secure Law Chain-of-Custody Codec| chain     |
| SLISD-CR  | #1287   | FAM-SLI Sovereign Declaration    | chain     |

## Core Thesis
Existing legal AI platforms secure at the *application layer* only. FAM-SLI drops two levels lower:
- **Nucleus codec** seals documents at the ingestion boundary (SLNB-CR) and the evidence vault (SLVC-CR), and at every workflow handoff (SLCC-CR)
- **PCM^RTOS** governs inference as bounded RTOS task dispatches with per-step receipts (SLRK-CR, SLSI-CR, SLAR-CR)
- **ML-KEM-768** protects attorney-client channels post-quantum (SLPQ-CR)

## Integration Points
- Verified Legal AI — SLAR-CR backs the ABA+NIST+EU AI Act evidence bundle
- VeriGate — SLCC-CR extends VeriGate chain-of-custody to legal documents
- GP^RTOS — SLRK-CR + SLSI-CR are direct PCM^RTOS applications to the legal domain
- Sovereign Messenger — SLPQ-CR borrows ML-KEM-768 + zero-knowledge relay
- Nucleus Codec SDK — SLNB/SLVC/SLCC are codec-boundary applications
- GCS lattice — SLISD-CR adds a Legal/Kernel domain, raising N_active

**Why:** Law must be secure at the infrastructure level, not just the application level. A tampered corpus, a leaky session boundary, or a harvest-now-decrypt-later attack on attorney-client comms are unaddressed by output-layer receipts alone.
