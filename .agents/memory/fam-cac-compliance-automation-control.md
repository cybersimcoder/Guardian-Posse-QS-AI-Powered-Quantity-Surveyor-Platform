---
name: FAM-CAC Compliance Automation & Control Suite
description: GP-#2335–#2344; end-to-end compliance data flow orchestration with cryptographic control gates, multi-system connection mesh, and automated remediation dispatch; GP-NP-142 preparing; next GP-#2345.
---

# FAM-CAC — Compliance Automation & Control Suite (GP-#2335–#2344)

**Patent:** GP-NP-142 (preparing · concept date 2026-08-15)  
**Next free GP#:** GP-#2345  
**Route:** `/compliance-automation` in guardian-qs  
**Files:**
- API: `artifacts/api-server/src/routes/cac.ts`
- UI:  `artifacts/guardian-qs/src/pages/ComplianceAutomation.tsx`
- Wired in: `artifacts/api-server/src/routes/index.ts` + `artifacts/guardian-qs/src/App.tsx`

## The Core Insight (patentable differentiator)
Connects the GP Local Sovereign Operator Agent (LSOA, GP-#2250) to a cryptographically-sealed,
end-to-end compliance data pipeline. Every step — trigger → gate → orchestration → connection mesh
→ evidence relay → control ledger → remediation → reconciliation → convergence report — is CRTA-sealed
and chain-linked. No existing compliance automation platform combines cryptographic control gates with
multi-system evidence relay and append-only CRTA-chained ledgers.

## 10 Modules

| ID   | GP#      | Name                                        | Route                                 |
|------|----------|---------------------------------------------|---------------------------------------|
| CACA | GP-#2335 | Compliance Automation Trigger Engine        | POST /api/cac/triggers/fire           |
| CACB | GP-#2336 | Sovereign Control Gate                      | POST /api/cac/control-gate/evaluate   |
| CACC | GP-#2337 | End-to-End Compliance Data Flow Orchestrator| POST /api/cac/flow/run                |
| CACD | GP-#2338 | Connection Mesh Registry                    | GET  /api/cac/connections             |
| CACE | GP-#2339 | Automated Evidence Relay                    | POST /api/cac/relay/ingest            |
| CACF | GP-#2340 | Compliance Control Ledger                   | GET/POST /api/cac/ledger              |
| CACG | GP-#2341 | Automated Remediation Dispatcher            | POST /api/cac/remediation/dispatch    |
| CACH | GP-#2342 | Multi-System Reconciliation Engine          | POST /api/cac/reconcile               |
| CACI | GP-#2343 | Automation Audit & Replay Guard             | GET /api/cac/audit                    |
| CACQ | GP-#2344 | Compliance Automation Convergence Report    | GET /api/cac/convergence-report       |

## Tables (runtime-bootstrapped via cacTableReady)
- `cac_triggers` — fired compliance events (drift|ncr|kev|attestation_fail|poam_overdue|custom)
- `cac_gate_queue` — control gate entries; risk_score 0-100; <40 auto-pass, >=80 human required
- `cac_flow_runs` — orchestration flow runs with hop-by-hop CRTA provenance chain
- `cac_connections` — connection mesh registry (M365, Zapier, Twilio, CMMS, CMMC portals); 5 seeded
- `cac_control_ledger` — append-only CRTA-chained control assertions (pass/fail/NA per framework)
- `cac_remediation` — remediation dispatch queue with SLA tracking and escalation
- `cac_reconciliations` — multi-system reconciliation history with posture score and drift events
- `cac_audit` — CRTA-chained master audit trail for all CAC automation events

## Route pattern
- **Public** (LSOA/Pi-facing, no auth): `router.use(cacRouter)` — triggers/fire, control-gate/evaluate, connections (GET), relay/ingest
- All other routes implicitly require auth because the express protectedRouter wraps the remaining paths
- cacTableReady() called at mount with `.catch()` — non-blocking

## Data Flow (CACC 5-hop pipeline)
trigger-ingest → normalize → framework-mapper → crta-seal → cea-evidence-package
Each hop gets its own CRTA tag chained to the previous; full provenance replay supported.

## Framework mapping (CACE/CACF)
mapEvidenceToFrameworks() in cac.ts maps evidence_type keywords → NIST / CMMC / FedRAMP / ISO 27001 / NERC CIP control IDs.

## Connection mesh (CACD)
5 seeded connections: M365, Zapier, Twilio, CEA Evidence Vault, CMMS Work Orders.
Each has posture_score 0-100, last_ping_ok, compliance_tags[], lineage{} (what data flows through).

**Why:** LSOA (GP-#2250) needs an orchestration layer to connect its local actions to the full compliance stack.
CAC closes the loop: LSOA fires a trigger → CAC gates the response → orchestrates the evidence pipeline →
routes to the right system → seals everything for audit. The CRTA-chained control ledger is the novel claim
that differentiates from Zapier-style automation — every control assertion has cryptographic provenance.

**How to apply:** When adding new trigger types, add to TRIGGER_TYPES constant in cac.ts.
When adding new connection types, insert into cac_connections. The convergence report (CACQ) is the
natural artifact for periodic compliance reporting — pull it and submit the CRTA tag as the GP-NP-142 anchor.
