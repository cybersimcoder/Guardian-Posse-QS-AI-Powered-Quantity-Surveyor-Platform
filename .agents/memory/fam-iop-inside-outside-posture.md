---
name: FAM-IOP Inside/Outside Posture Convergence Suite
description: GP-#2345–#2354; cryptographically-provable divergence detection between internal posture (LSOA/LNA telemetry) and externally-reported posture (regulatory submissions, stakeholder broadcasts); GP-NP-143 preparing; next GP-#2355.
---

# FAM-IOP — Inside/Outside Posture Convergence Suite (GP-#2345–#2354)

**Patent:** GP-NP-143 (preparing · concept date 2026-08-15)  
**Next free GP#:** GP-#2355  
**Route:** `/inside-outside-posture` in guardian-qs  
**Files:**
- API: `artifacts/api-server/src/routes/iop.ts`
- UI:  `artifacts/guardian-qs/src/pages/InsideOutsidePosture.tsx`
- Wired in: `artifacts/api-server/src/routes/index.ts` + `artifacts/guardian-qs/src/App.tsx`
- LSOA page module card added to `artifacts/lsoa-desktop-agent/src/pages/home.tsx`
- Sidebar entry: `artifacts/guardian-qs/src/components/layout/Sidebar.tsx`

## The Core Patent Claim
Cryptographically-provable divergence detection between what an organisation's network
actually looks like internally (LSOA/LNA telemetry) and what it has reported externally
(regulatory submissions, stakeholder broadcasts). No existing compliance platform:
1. Chain-links an inside posture snapshot to an outside broadcast with the same CRTA chain
2. Auto-detects when the gap exceeds a threshold and seals the divergence event
3. Supports per-stakeholder visibility gates that restrict which fields each party can see
4. Provides a legally-replayable reconciliation audit trail (IOPI)

## 10 Modules

| ID   | GP#      | Name                            | Key endpoint                          |
|------|----------|---------------------------------|---------------------------------------|
| IOPA | GP-#2345 | Inside Posture Aggregator       | POST /api/iop/inside/ingest           |
| IOPB | GP-#2346 | Outside Posture Broadcaster     | GET  /api/iop/outside/:broadcastId    |
| IOPC | GP-#2347 | Perimeter Evidence Relay        | POST /api/iop/evidence-relay/create   |
| IOPD | GP-#2348 | Divergence Detector             | GET  /api/iop/divergence              |
| IOPE | GP-#2349 | Stakeholder Visibility Gate     | GET/POST /api/iop/visibility-gates    |
| IOPF | GP-#2350 | Regulatory Submission Bridge    | POST /api/iop/regulatory/submit       |
| IOPG | GP-#2351 | Cross-Domain Trust Negotiator   | POST /api/iop/trust/negotiate         |
| IOPH | GP-#2352 | Sovereign View Compositor       | POST /api/iop/outside/broadcast       |
| IOPI | GP-#2353 | Convergence Audit Seal          | GET  /api/iop/audit                   |
| IOPQ | GP-#2354 | Dual-View Convergence Report    | GET  /api/iop/convergence-report      |

## Tables (runtime-bootstrapped via iopTableReady)
- `iop_inside_snapshots` — LSOA/LNA telemetry snapshots; CRTA-chained
- `iop_outside_broadcasts` — CRTA-sealed stakeholder-facing posture reports
- `iop_evidence_relays` — perimeter boundary evidence handoff records
- `iop_divergence_alerts` — auto-detected inside≠outside gaps; status: open|reconciled|suppressed
- `iop_visibility_gates` — per-stakeholder field visibility rules (5 seeded: NRC/CMMC/Executive/DOE/CISO)
- `iop_regulatory_submissions` — IOPF submission records with GP-IOP-{FW}-{UUID} reference numbers
- `iop_audit` — CRTA-chained master event log for all IOP operations

## Divergence detection algorithm
- IOPH/broadcast pulls latest inside snapshot, applies -3pt conservative projection per framework
- Frameworks with delta > 15 pts trigger IOPD alert; delta > 20 = high; delta > 25 = critical
- Convergence score = 100 - (sum of framework deltas / framework count)
- Posture: CONVERGED ≥90, DRIFTING 70–89, DIVERGED <70

## Route pattern
- **Public** (LSOA/Pi-facing): POST /api/iop/inside/ingest, GET /api/iop/outside/:id, GET /api/iop/spec
- All other routes protected by express auth middleware (router.use(iopRouter) before protectedRouter)
- iopTableReady() called at mount with .catch() — non-blocking

## Stack position in the sovereignty chain
LSOA (desktop agent, inside) → LNA (LAN scan, inside) → IOPA (aggregates inside)
→ IOPH (composes outside) → IOPD (detects divergence) → IOPC (seals boundary relay)
→ IOPF (regulatory submission) → IOPI (CRTA audit seal) → IOPQ (convergence report)

**Why:** The FAM-CAC suite orchestrates compliance flows; FAM-IOP proves those flows resulted
in accurate external disclosure. Together they close the accountability loop: automate → control →
prove inside = outside.

**How to apply:** When adding new stakeholder types to visibility gates, add to the seed array
in iopTableReady(). When adding new framework IDs, add to the FRAMEWORKS const array.
The convergence score is the headline metric for regulatory presentation.
