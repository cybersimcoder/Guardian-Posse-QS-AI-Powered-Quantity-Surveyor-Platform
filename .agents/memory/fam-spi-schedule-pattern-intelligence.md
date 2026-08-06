---
name: FAM-SPI Schedule Pattern Intelligence
description: 10-receipt leading-indicator analytics engine; GP-#1954–#1963; GP-NP-104; SPIH-CR feeds FPE AI Governor (FGOV-CR); TOTAL_INVENTIONS=962
---

# FAM-SPI — Schedule Pattern Intelligence

**GP-#1954–#1963 · PATENT_1890–PATENT_1899 · GP-NP-104 · § 119(e)**

**TOTAL_INVENTIONS after this family: 962**  
**Next free GP-#: 1964**  
**Next free GP-NP: 105**

## 10 Receipts

| Abbrev | GP-# | Title | Leading indicator |
|--------|------|-------|------------------|
| SPIF-CR | #1954 | Float Erosion Velocity | float loss / SPI delta / data date → exhaustion date |
| SPIP-CR | #1955 | Productivity Decay Index | RFID hours / EV per period → decay coefficient |
| SPID-CR | #1956 | Duration Accuracy Index | actual / planned duration on completed activities |
| SPIB-CR | #1957 | Bottleneck Predecessor | downstream critical days at risk per predecessor |
| SPIS-CR | #1958 | Slip Predictor | SPIF+SPIP+SPID+weather → slip probability % |
| SPIC-CR | #1959 | Critical Path Shift | prev vs new critical path hash; causal activity |
| SPIW-CR | #1960 | Weather Sensitivity Index | correlation weather delays ↔ SPI by subproject |
| SPIR-CR | #1961 | Risk Realization Rate | HIGH-risk flagged → actual slips % |
| SPIV-CR | #1962 | Variance Trend | SPI/CPI trend coefficient per period |
| SPIH-CR | #1963 | Pattern Intelligence Head | all SPI receipts under one HMAC → FGOV-CR |

## Critical Design: Prediction Before Outcome

Every SPIS-CR (slip predictor) is sealed with a timestamp BEFORE the slip appears in the schedule.
If the slip materializes, the receipt proves the system warned first — not a retrospective observation.
This is the core IP claim: sealed pre-outcome predictions, independently auditable.

## Chain Connections

- SPIF-CR → BOPR-CR (resource reallocation trigger in FAM-BOP)
- SPIP-CR → BOPS-CR (subcontractor scorecard input)
- SPIS-CR → BOPW-CR (workflow dispatch trigger)
- SPIR-CR → BOPS-CR (risk realization input)
- SPIV-CR → BOPV-CR / BOPB-CR (variance action / reforecast triggers)
- SPIH-CR → FGOV-CR (AI Governor structured context payload — closes the sensor-to-governance chain)

## Data Sources (FPE)

- fpe_activities table: totalFloat, isCritical, percentComplete, BAC/EV/AC, PERT O/ML/P, risk, predecessors/successors
- fpe_simulations table: P10/P50/P80/P90 finish dates
- fpe_pi_nodes harvest: laborHours (RFID), weatherEvent/delayHours, powerKw/runtimeHours (current clamp), vibration

## UI

- Route: `/schedule-pattern-intelligence`
- Page: `artifacts/atombeam-grid/src/pages/SchedulePatternIntelligence.tsx`
- Shows intelligence chain: RFID/Sensors → Activity Register → SPI receipts → SPIH-CR → FGOV-CR

**Why:** The FPE AI Governor (FGOV-CR) currently generates narrative from raw EVM metrics. SPIH-CR gives it sealed, pre-computed leading indicators — the governor's assessment quality is only as good as its structured context input. Without FAM-SPI, the governor is working from lagging indicators only.
