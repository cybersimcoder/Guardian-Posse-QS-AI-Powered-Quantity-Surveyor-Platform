---
name: FAM-ZKP Zero-Knowledge Proof Attestation Suite
description: GP-#1703–#1712; 10 inventions; patent GP-NP-60 filed 2026-08-01; 9 ZK proof systems over GP-NP-28/59 composition algebra; /zkp-attestation-suite in guardian-qs; next free GP-#1713.
---

## Key facts

- **GP range:** #1703–#1712 (10 inventions)
- **Patent application:** GP-NP-60 (non-provisional, filed 2026-08-01)
- **Extends:** GP-NP-28 (Trust Monoid), GP-NP-59 (FAM-ACA Extensions)
- **TOTAL_INVENTIONS:** 676 (patent.ts updated)
- **Submitted filings:** 43 (#01–#28, #34–#43, #56–#60)
- **Next free GP-#:** 1713
- **Next patent application #:** 61

## Receipt codes

| Code | GP-# | Pillar | Description |
|---|---|---|---|
| ZKPGA-CR | #1703 | Proof | ZK Global Accumulator Score Proof (SNARK, exp(S/W) ≥ τ) |
| ZKPPL-CR | #1704 | Privacy | ZK Policy Predicate Proof (matching receipts hidden) |
| ZKPRC-CR | #1705 | Proof | ZK Score Range Proof (Bulletproofs, [τ_low, τ_high]) |
| ZKPFT-CR | #1706 | Privacy | ZK Floor Threshold Proof (no hard failures, control scope hidden) |
| ZKPXD-CR | #1707 | Federation | ZK Cross-Domain Federation Proof (domain identities hidden) |
| ZKPTD-CR | #1708 | Proof | ZK Temporal Decay Validity Proof (timestamps hidden) |
| ZKPDG-CR | #1709 | Privacy | ZK DAG Integrity Proof (topology hidden) |
| ZKPMJ-CR | #1710 | Federation | ZK Multi-Party Joint Proof (2PC-ZK, no sub-composite disclosure) |
| ZKPRM-CR | #1711 | Compliance | ZK Regulatory Control Proof (per-control, no receipt disclosure) |
| ZKPSD-CR | #1712 | Proof | Terminal — SHA-256 of all 9 receipts + proving_key_hash + vk_hash + circuit_id |

## Files

- `patent-filing/applications/60-zkp-attestation-suite.md` — full spec, 13 claims, abstract 138 words
- `patent-filing/drawings/specs/60-zkp-attestation-suite.mjs` — 6-figure drawing spec (FIG. 1–6)
- `artifacts/atombeam-grid/src/lib/patent.ts` — PATENT_1703–1712 + TOTAL_INVENTIONS=676
- `artifacts/guardian-qs/src/pages/ZkpAttestationSuite.tsx` — new page with animated ZK circuit model
- `artifacts/guardian-qs/src/App.tsx` — route `/zkp-attestation-suite` added
- `artifacts/guardian-qs/src/components/layout/GlobalNav.tsx` — "ZK Proof Attestation" in Infrastructure group; also "SpiderClaw Compliance" + "SpiderClaw Platforms" (ZeroClaw → SpiderClaw display rename)
- `patent-filing/STATUS.md` — row #60 added; submitted count = 43

## ZK Circuit model

The page includes an animated SVG "ZK Proof Circuit" (ZkCircuitModel component):
- Left: 7 locked receipt nodes (R₁–R₇) — private witnesses
- Center: 3 ⊕ accumulate gates → 2 ZK gates → π gate
- Right: output node showing "score ≥ τ PROVEN"
- Animated particles flow receipt → gate → ZK → proof; periodic proof-ready flash

## Why

**Why:** Closes the "disclosure dilemma" left open by GP-NP-28 and GP-NP-59 — all prior disclosure
modalities require sharing some receipts. ZKP systems allow boolean compliance claims without
revealing any receipt, timestamp, control scope, or domain identity.

**How to apply:** When adding future proof systems that wrap GP-NP-28, use ZKPSD-CR as the prior
terminal receipt in the chain (like FAM-ACA used GP-NP-28's accumulator as foundation). All 9
ZKP systems take Merkle root R and threshold τ as public inputs; witnesses are always private.
