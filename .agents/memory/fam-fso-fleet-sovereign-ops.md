---
name: FAM-FSO Fleet Sovereign Operations
description: 10-invention sovereign fleet command pipeline built after FAM-HPA; GP-#2040–#2049; patent GP-NP-115 (preparing).
---

## Inventions

| GP#    | ID      | Mechanism                   | Endpoint                       |
|--------|---------|-----------------------------|--------------------------------|
| #2040  | FSOA-CR | Fleet Health Attestation     | POST /api/fleet-ops/health-attest     |
| #2041  | FSOD-CR | Sovereign Delta-Deploy       | POST /api/fleet-ops/delta-deploy      |
| #2042  | FSOM-CR | Fleet Mission Broadcast      | POST /api/fleet-ops/mission-broadcast |
| #2043  | FSOC-CR | Fleet Compliance Quorum      | POST /api/fleet-ops/compliance-quorum |
| #2044  | FSOR-CR | Fleet Rollback Receipt       | POST /api/fleet-ops/rollback          |
| #2045  | FSOK-CR | Fleet PQ Key Rotation        | POST /api/fleet-ops/pq-key-rotate     |
| #2046  | FSOF-CR | Fleet Firmware Attestation   | POST /api/fleet-ops/firmware-attest   |
| #2047  | FSOG-CR | Fleet Governance Gate        | POST /api/fleet-ops/governance-gate   |
| #2048  | FSOE-CR | Fleet Egress Control         | POST /api/fleet-ops/egress-control    |
| #2049  | FSOQ-CR | Fleet Quantum Seal           | POST /api/fleet-ops/quantum-seal      |
| (status)| —      | Fleet inventory              | GET  /api/fleet-ops/status            |

Patent: GP-NP-115 (preparing). TOTAL_INVENTIONS = 1049.
Next free GP-#: 2050. Next free patent: GP-NP-116.

## Regulatory Baseline (all 10 inventions)
- NIST SP 800-53: CM-2/6/7, IA-3/9, SC-5/7/8/10/12/13, SI-3/7, AU-10, CP-9/10, SA-10
- CMMC L2: CM.L2-3.4.x, IA.L2-3.5.3, SC.L2-3.13.x, MA.L2-3.7.5, SI.L2-3.14.2
- IEC 62443-2-1 §4.3.3.6, §4.3.4.3
- CISA CNSA 2.0 (ML-KEM-768 fleet key rotation + quantum seal)
- NIST SP 800-208 (PQ KEM)
- EO 14028 §4(e) SBOM (firmware attestation)
- NIST SP 800-137 (health attestation / continuous monitoring)

## Architecture
- CRTA sealing: every op sealed with HMAC-SHA256 over SESSION_SECRET
- Merkle aggregation: health receipts (FSOA), key rotation (FSOK), firmware hashes (FSOF)
- ML-KEM-768 / SHA-384 PQ quantum seal (FSOQ) over fleet state snapshot
- In-memory fleetRegistry (Map) — production would use DB
- Middleware: requireAuth (GET status) + requireAdmin (all mutations) from ../middleware/security.js

## Files
- `artifacts/api-server/src/routes/fleet-ops.ts` — 10 endpoints + status
- `artifacts/api-server/src/routes/fleet-ops.smoke.test.ts` — 1/1 PASS
- `artifacts/guardian-qs/src/pages/FleetOpsPanel.tsx` — React UI, sequential auto-sequence, result pane per op
- Mounted: `/api/fleet-ops` in `routes/index.ts`
- Route: `/fleet-ops-panel` in `App.tsx`
- Nav: ECOSYSTEM_MENU (Hub-Local) + SPIDERCLAW_MENU (Pi Deployment) in GlobalNav.tsx

## Key Decisions
**Why:** FAM-HPA provisioned the Pi fleet; FAM-FSO commands and governs it post-provisioning.
**How to apply:** Fleet ops follow AFTER hub-provision; UI auto-sequence runs all 10 in order with live CRTA display.
- Middleware import: always `../middleware/security.js` (not `./middleware/auth.js`) — same as hub-provision.ts
- FSOG governance gate: server derives canonical policy hash from `gp-policy:${policyVersion}`; client must send that string, not a computed hash
