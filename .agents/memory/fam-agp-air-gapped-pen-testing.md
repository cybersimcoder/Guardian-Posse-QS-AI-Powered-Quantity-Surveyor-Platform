---
name: FAM-AGP Air-Gapped Pen Testing
description: 10-invention family GP-#1817–#1826 for fully disconnected SpiderClaw pen testing with CRTA evidence chain; GP-NP-92; TOTAL_INVENTIONS=825
---

## Family Summary

GP-#1817–#1826 — Air-Gapped Pen Testing (AGP)
Patent filing: GP-NP-92 (bundled 10-claim spec, 4 drawing sheets)
Spec file: `patent-filing/applications/92-agp-air-gapped-pen-testing-bundle.md`

## Inventions

| GP-# | Code | What It Seals | Key Field |
|------|------|---------------|-----------|
| #1817 | AGVR-CR | Pre-scan network isolation verification | isolationVerdict=ISOLATED|BREACH_DETECTED |
| #1818 | SCAG-CR | SpiderClaw scan session (offline) | linkedAgvrTag chains scan to isolation proof |
| #1819 | OLCV-CR | CVE bundle version at scan start | ageCompliance=COMPLIANT|STALE, no NVD API |
| #1820 | PXAR-CR | Physical access (badge/key entry) | accessCredential hashed; escortStatus |
| #1821 | OQER-CR | Offline evidence queue | queueHead seals accumulated items |
| #1822 | RMED-CR | USB/SD exfiltration event | mediaSerialHash + dumpHash; post-exfil verifiable |
| #1823 | AGCA-CR | Local anchor (relay=false) | localCounter prevents chain replay; hardcoded "false" |
| #1824 | SCDC-CR | Per-host/port discovery | portList + serviceHash + bannerHash; scope gap detectable |
| #1825 | IZNS-CR | Continuous isolation sentinel | egressEventCount sealed at each checkpoint |
| #1826 | AGRE-CR | Offline report export | reportHash at generation; offline-verifiable |

## Implementation

Service: `artifacts/api-server/src/services/agpReceipts.ts` — 10 in-memory HMAC chain stores
Routes: `artifacts/api-server/src/routes/agp.ts` — POST + GET /chain for each
Mount: `protectedRouter.use("/agp", agpRouter)` in routes/index.ts
PATENT_1753–1762 appended to `artifacts/atombeam-grid/src/lib/patent.ts`
PentestHub: FAM-AGP family (cyan badge), 10 entries in INVENTORY, footer updated

## Key design decisions

- AGVR BREACH_DETECTED is sealed but does NOT auto-block (caller enforces)
- AGCA uses hardcoded "false" for relayUsed — makes relay-independence machine-verifiable
- PXAR hashes accessCredential before sealing (privacy-preserving)
- RMED hashes mediaSerial before sealing (avoids leaking device serial in receipt)
- SCDC portList = sorted ports joined by comma — deterministic for scope gap computation

## Counters

- TOTAL_INVENTIONS = 825 (after this family)
- Next free GP-# = GP-#1827
- Next free GP-NP = GP-NP-93

**Why:** Air-gapped environments (nuclear, classified gov, OT/ICS) cannot use cloud-connected pen testing tools. These 10 receipts close the evidence integrity gap for fully disconnected SpiderClaw deployments.
