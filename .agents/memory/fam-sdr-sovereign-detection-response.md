---
name: FAM-SDR Sovereign Detection & Response
description: 10-receipt threat detection + response chain closing the FAM-LAG loop; GP-#1884–#1893; GP-NP-97
---

# FAM-SDR — Sovereign Detection & Response Suite

**GP-#1884–#1893 · PATENT_1820–PATENT_1829 · GP-NP-97 · § 119(e)**

**TOTAL_INVENTIONS after this family: 892**  
**Next free GP-#: 1894**  
**Next free GP-NP: 98**

## 10 Receipts

| Abbrev | GP-# | PATENT | Title |
|--------|------|--------|-------|
| SDRA-CR | #1884 | 1820 | Detection Root Anchor |
| SDRB-CR | #1885 | 1821 | Behavioral Baseline Engine |
| SDRC-CR | #1886 | 1822 | Correlation Engine |
| SDRS-CR | #1887 | 1823 | Sovereign Signature Store |
| SDRP-CR | #1888 | 1824 | Playbook Dispatch |
| SDRI-CR | #1889 | 1825 | Incident Record |
| SDRQ-CR | #1890 | 1826 | Sovereign Quarantine |
| SDRE-CR | #1891 | 1827 | Evidence Package |
| SDRF-CR | #1892 | 1828 | Fleet Threat Broadcast |
| SDRD-CR | #1893 | 1829 | Executive Detection Dashboard |

## Architecture

SDRA-CR is the detection root — every anomaly sealed before response dispatched.
SDRB-CR provides the behavioral baseline (z-score from FAM-LAG LGVS streams).
SDRC-CR correlates cross-node events (LGSR + LGES + LGNE) on a time window.
SDRS-CR maintains offline threat signature store synced via LGSP-CR.
SDRP-CR dispatches playbooks; each step is a child receipt.
SDRI-CR seals the full incident lifecycle; CMMC IR.2 72h reporting provable.
SDRQ-CR quarantines nodes via iptables; rollback also sealed.
SDRE-CR packages evidence ZIP before transmission — court-admissible.
SDRF-CR broadcasts threat updates fleet-wide; acked-node list sealed.
SDRD-CR is the terminal executive dashboard receipt (MTTD, MTTR, CMMC IR posture).

## Chain Flow

LGCA-CR (FAM-LAG) → SDRA-CR → SDRB-CR → SDRC-CR → SDRP-CR → SDRQ-CR → SDRI-CR → SDRE-CR

## UI

- Route: `/sovereign-detection-response`
- Page: `artifacts/atombeam-grid/src/pages/SovereignDetectionResponse.tsx`
- Registered in `App.tsx` + PatentWall KEY_FAMILIES

**Why:** FAM-LAG aggregates and tamper-proves logs. FAM-SDR acts on them — without SDR, the log chain has no response loop. These two families are designed to be deployed together on the SovereignPi fleet.
