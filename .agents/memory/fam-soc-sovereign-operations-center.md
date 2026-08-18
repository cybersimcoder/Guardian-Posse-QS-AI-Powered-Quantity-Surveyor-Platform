---
name: FAM-SOC Sovereign Operations Center
description: Capstone SOC command layer aggregating all intelligence families into unified alert queue with analyst workflow, SLA, escalation, CRTA evidence.
---

# FAM-SOC — Sovereign Operations Center

**GP-#2445–#2454 · GP-NP-151 · Patent: preparing**

## Inventions
| ID | GP | Name |
|---|---|---|
| SOCA | GP-#2445 | Unified Alert Queue — aggregates OTW+HNL+BBW+STC every 2 min |
| SOCB | GP-#2446 | Analyst Workflow Engine — triage→investigate→remediate→close state machine |
| SOCC | GP-#2447 | SLA Tracker — MTTD/MTTR per severity; breach detection |
| SOCD | GP-#2448 | Shift Handoff Report — automated end-of-shift briefing |
| SOCE | GP-#2449 | False Positive Tuner — dismissal→soc_fp_signals feedback |
| SOCF | GP-#2450 | SOC Metrics Dashboard — volume, FP rate, source breakdown |
| SOCG | GP-#2451 | Escalation Chain Manager — auto-escalate (5 min) + manual |
| SOCH | GP-#2452 | SOC Evidence Assembler — per-alert CRTA evidence bundle |
| SOCI | GP-#2453 | Analyst Action Log — immutable CRTA-sealed analyst actions |
| SOCJ | GP-#2454 | SOC Report Generator — daily compliance report |

## Tables
- `soc_alerts` — unified alert record (source, severity, status, MTTD, MTTR, escalation)
- `soc_actions` — immutable analyst action log (CRTA-sealed per action)
- `soc_fp_signals` — false-positive pattern accumulator (source × pattern)

## Routes
- All inside `protectedRouter` via `socRouter`
- `GET /soc/alerts` — queue with status/source filter
- `POST /soc/alerts` — create manual alert
- `POST /soc/aggregate` — trigger source aggregation
- `POST /soc/alerts/:id/workflow` — state machine transition (triage/investigate/remediate/close)
- `POST /soc/alerts/:id/fp` — mark false positive
- `POST /soc/alerts/:id/escalate` — manual escalation
- `GET /soc/sla` — MTTD/MTTR + breach count
- `GET /soc/metrics` — by-status/source/severity + daily volume
- `GET /soc/handoff` — shift handoff report (8h window)
- `GET /soc/actions` — immutable action log
- `GET /soc/evidence/:alertId` — CRTA evidence bundle
- `GET /soc/report` — daily compliance report

## Dashboard
- `/soc-dashboard` in guardian-qs
- Tabs: queue / metrics / sla / actions / report
- AlertRow: expandable with note input, action buttons, evidence link
- Metrics: by-status bars, by-source color-coded, 7-day volume bar chart, FP rate

## Regulatory
NIST SP 800-61 Rev 2, NIST SP 800-53 IR-4/IR-5/IR-6/IR-8/AU-12, CMMC L2 IR.3.098/IR.3.099/IR.2.092/AU.3.045, ISO/IEC 27035

## Alert Sources
- OTW: `otw_threat_records` WHERE dismissed=FALSE and not already ingested
- HNL: `lsoa_hn_log_entries` WHERE threat_score >= 50
- BBW: `bbw_loot_vault` WHERE threat_level IN ('critical','high')
- STC: `stc_classifications` WHERE triage='ESCALATE'

**Why:** Aggregation runs every 2 min; each source ref_id stored to prevent duplicates.
**How to apply:** alert_id format = `SOC-{SOURCE}-{ref_id}`; action_id = `ACT-{type}-{timestamp}`.
