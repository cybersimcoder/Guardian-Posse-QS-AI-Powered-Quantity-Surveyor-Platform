---
name: FAM-ACA Attestation Composition Algebra Extensions
description: 10-invention family (GP-#1693–#1702) extending GP-NP-28 Trust Monoid; patent GP-NP-59 filed 2026-08-01; next free GP-#1703.
---

## FAM-ACA — Attestation Composition Algebra Extensions

**GP range:** #1693–#1702  
**Patent application:** GP-NP-59 (non-provisional, filed 2026-08-01)  
**TOTAL_INVENTIONS after:** 666 (was 656)  
**Next free GP-#:** 1703

### Ten Inventions

| Receipt     | GP-#  | Title                                |
|-------------|-------|--------------------------------------|
| ACATD-CR    | #1693 | Temporal Decay Composition           |
| ACAXN-CR    | #1694 | Cross-Domain Normalization           |
| ACADG-CR    | #1695 | DAG Dependency Contamination         |
| ACAFI-CR    | #1696 | Forward-Integrity with Revocation    |
| ACASP-CR    | #1697 | Selective Partial Accumulator Proof  |
| ACAMJ-CR    | #1698 | Mutual Joint Attestation             |
| ACAPX-CR    | #1699 | Policy-Indexed Sub-Composites        |
| ACACC-CR    | #1700 | Receipt Chain Compression            |
| ACARM-CR    | #1701 | Regulatory Mapping Sub-Composites    |
| ACASD-CR    | #1702 | Sovereignty Declaration (terminal)   |

### Relationship to GP-NP-28
All 9 extension systems are pre-processors, post-processors, or parallel projections over
the GP-NP-28 ⊕ operator / Merkle carrier / no-laundering floor — they do NOT modify GP-NP-28
fundamental properties. This is a continuation-in-part, not a new independent algebra.

### Files
- `patent-filing/applications/59-aca-extensions.md` — full non-provisional spec + 17 claims
- `patent-filing/drawings/specs/59-aca-extensions.mjs` — 6-figure drawing spec
- `artifacts/atombeam-grid/src/lib/patent.ts` — PATENT_1693–PATENT_1702 added; TOTAL_INVENTIONS = 666
- `artifacts/guardian-qs/src/pages/AcaExtensions.tsx` — guardian-qs page
- `artifacts/guardian-qs/src/App.tsx` — route `/aca-extensions`
- `artifacts/guardian-qs/src/components/layout/GlobalNav.tsx` — entry in SOVEREIGNTY_MENU → Infrastructure group

**Why:** GP-NP-28 deliberately left all 9 extension dimensions open (temporal, federation,
provenance, disclosure, compliance). This family closes those dimensions with non-obvious
combinations — e.g. decay-with-floor-preservation is non-obvious without the floor constraint,
DAG contamination is non-obvious with flat-multiset independence assumption, selective partial
proof requires both accumulator and Merkle path simultaneously.
