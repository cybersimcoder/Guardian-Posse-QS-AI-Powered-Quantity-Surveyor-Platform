---
name: FAM-BOP Business Operations Parser
description: 10-receipt EVM-to-business-event translation layer; GP-#1944–#1953; GP-NP-103; billing triggers/scorecards/invoices/dispatches sealed from FPE schedule data
---

# FAM-BOP — Business Operations Parser

**GP-#1944–#1953 · PATENT_1880–PATENT_1889 · GP-NP-103 · § 119(e)**

**Next free GP-#: 1954 (consumed by FAM-SPI)**

## 10 Receipts

| Abbrev | GP-# | Title | Causal input |
|--------|------|-------|-------------|
| BOPM-CR | #1944 | Milestone Billing Trigger | EV crosses BAC% threshold |
| BOPS-CR | #1945 | Subcontractor Scorecard | EV/PV + RFID harvest + SPIR-CR |
| BOPD-CR | #1946 | Deliverable Certificate | Activity = 100% in parsed schedule |
| BOPV-CR | #1947 | Variance Action Trigger | CPI or SPI below threshold |
| BOPW-CR | #1948 | Workflow Dispatch | Float=0 or SPIS-CR or FGOV-CR AT_RISK |
| BOPI-CR | #1949 | Invoice Receipt | BOPM-CR + BOPD-CR chain |
| BOPA-CR | #1950 | Alert Routing | Any risk threshold crossing |
| BOPB-CR | #1951 | Budget Reforecast Trigger | EAC diverges from BAC > threshold |
| BOPR-CR | #1952 | Resource Reallocation | SPIF-CR + labor hours divergence |
| BOPH-CR | #1953 | Operations Head | Terminal weekly sealed summary |

## Key Design Decisions

- BOPM-CR is the causal seal — it must predate the invoice (BOPI-CR), not follow it
- BOPW-CR seals before notification is sent — "we dispatched the review" is proven by receipt timestamp
- BOPA-CR alert-to-action rate (alerts issued / BOPV-CR responses) is itself a governance metric in BOPH-CR
- BOPB-CR absence chain is as important as its presence — missing BOPB-CR during EAC divergence = governance failure

## Data Sources (FPE)

- XER / P6 / CSV → ParsedActivity (EV, AC, BAC, % complete, WBS, subproject)
- RFID / weather / current clamp sensor harvest → labor hours, weather delays
- FGOV-CR AI governor output → AT_RISK / NON_COMPLIANT verdicts
- SPIF-CR / SPIS-CR / SPIR-CR from FAM-SPI → float velocity, slip probability, risk realization

## UI

- Route: `/business-operations-parser`
- Page: `artifacts/atombeam-grid/src/pages/BusinessOperationsParser.tsx`
- Shows causal chain strip: XER/sensors → EVM → FAM-BOP → BOPH-CR → FGOV-CR

**Why:** The FPE already computes EVM. Without FAM-BOP, those outputs are for human review only. FAM-BOP seals the translation into business actions — every billing event, vendor score, and dispatch has a machine-sealed causal trail from the parsed schedule data.
