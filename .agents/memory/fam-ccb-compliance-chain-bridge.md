---
name: FAM-CCB Compliance Chain Bridge
description: 10-invention family GP-#1807–#1816 that invents around core patents; receipt services + routes + PentestHub wiring; GP-NP-89/90/91; TOTAL_INVENTIONS=815
---

## Family Summary

GP-#1807–#1816 — Compliance Chain Bridge (CCB)
Patent filing: GP-NP-89 (RTIR/CXCB), GP-NP-90 (CXCB spec), GP-NP-91 (PCBR spec)
Three spec files written: 89-rtir, 90-cxcb, 91-pcbr.

## Inventions

| GP-# | Code | Invents Around | Core Claim |
|------|------|----------------|------------|
| #1807 | RTIR-CR | GP-NP-01/55 | Per-inference HMAC receipt sealing modelVersionHash — substitution detectable |
| #1808 | VPCR-CR | All governance | Wraps any receipt with modelVersionHash binding |
| #1809 | CXCB-CR | GP-NP-01 | Bridges two chain heads + compositionRule; bridgeHash = SHA-256(headA ∥ headB) |
| #1810 | DCPR-CR | GP-NP-63 | Supply-chain delegation: principalId + delegateId + scope + expiry + delegateChainHead |
| #1811 | PCBR-CR | GP-NP-87 | Composes N FCPR verdicts; frameworksHash + verdictSummaryHash; FAIL chained not silenced |
| #1812 | XFCR-CR | GP-NP-28 | Maps one CRTA head to N frameworks; frameworkManifestHash = SHA-256(sort(ids)) |
| #1813 | MKRR-CR | GP-NP-85 | PQC key rotation chained; signed with K_old; suppression detectable |
| #1814 | TIER-CR | GP-NP-45 | Merkle tree of anchor checkpoints; O(log n) interval membership proof |
| #1815 | MCRT-CR | GP-NP-88 | Multi-core RTOS: coreId + affinityMask + migrationCount sealed |
| #1816 | ISRA-CR | GP-NP-88 | ISR: nestingDepth + preemptedTaskId — priority inversion detectable |

## Implementation

Service: `artifacts/api-server/src/services/ccbReceipts.ts` — 10 in-memory HMAC chain stores
Routes: `artifacts/api-server/src/routes/ccb.ts` — POST + GET /chain for each
Mount: `protectedRouter.use("/ccb", ccbRouter)` in routes/index.ts
PATENT_1743–1752 appended to `artifacts/atombeam-grid/src/lib/patent.ts`
PentestHub: FAM-CCB family (indigo badge), 10 entries in INVENTORY, footer updated

## Counters

- TOTAL_INVENTIONS = 815 (after this family)
- Next free GP-# = GP-#1817
- Next free GP-NP = GP-NP-92

**Why:** These 10 inventions surround the highest-value core patents (GP-NP-01/28/45/55/63/85/87/88) with specific novel mechanisms that are individually patentable while deepening the portfolio moat.
