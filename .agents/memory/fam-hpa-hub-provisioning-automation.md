---
name: FAM-HPA Hub Provisioning Automation Suite
description: 10-invention automated Pi provisioning pipeline — auto-scan, DHCP-less IP, SSE bundle deploy, config chain, end-to-end CRTA, PQ key bootstrap, manifest lock, policy push, idempotent re-provision, cross-cert exchange.
---

# FAM-HPA — Hub Provisioning Automation Suite

**GP numbers:** GP-#2030–#2039  
**Patent:** GP-NP-114 (preparing)  
**TOTAL_INVENTIONS after:** 1039  
**Next free:** GP-#2040

## Inventions

| GP#    | ID       | Name                              | Route                                         |
|--------|----------|-----------------------------------|-----------------------------------------------|
| #2030  | HPAS-CR  | Hub Provisioning Auto-Scan        | POST /api/hub-provision/scan                  |
| #2031  | HPAD-CR  | DHCP-less Static Address Receipt  | POST /api/hub-provision/assign-ip             |
| #2032  | HPAB-CR  | Bundle Stream Deploy (SSE)        | POST /api/hub-provision/bundle-launch + GET /bundle-stream/:id |
| #2033  | HPAC-CR  | Config Chain Receipt              | POST /api/hub-provision/config-chain          |
| #2034  | HPAV-CR  | Verified Provisioning Receipt     | POST /api/hub-provision/verified-receipt      |
| #2035  | HPAQ-CR  | PQ Key Bootstrap (ML-KEM-768)     | POST /api/hub-provision/pq-key-bootstrap      |
| #2036  | HPAM-CR  | Manifest Lock (SBOM Seal)         | POST /api/hub-provision/manifest-lock         |
| #2037  | HPAP-CR  | Policy Baseline Push (CM-7)       | POST /api/hub-provision/policy-push           |
| #2038  | HPAR-CR  | Replay-Safe Idempotent Re-Provision | POST /api/hub-provision/reprovision-check   |
| #2039  | HPAX-CR  | Cross-Certification Exchange      | POST /api/hub-provision/cross-cert            |

## Files

- `artifacts/api-server/src/routes/hub-provision.ts` — all 10 routes
- `artifacts/api-server/src/routes/hub-provision.smoke.test.ts` — smoke test (1/1 PASS)
- `artifacts/guardian-qs/src/pages/HubProvisionPanel.tsx` — UI panel with SSE stream + auto-sequence runner
- Route: `/hub-provision-panel` in guardian-qs
- Mounted at: `/api/hub-provision/*` in routes/index.ts

## Key design decisions

**Why:** Crossover provisioning wizard (PiCrossoverProvision.tsx) required the user to trigger each step manually and call individual endpoints. FAM-HPA automates the entire 10-step pipeline in sequence, with CRTA receipts at each step and a single end-to-end verified receipt sealing the whole flow.

**How to apply:** Every new Pi connected via crossover Ethernet runs through this pipeline. The `HubProvisionPanel.tsx` "Run Auto-Sequence" button fires all 10 steps in order, subscribing to the HPAB SSE stream for real-time install progress.

**SSRF guard:** All outbound probes (scan, assign-ip, pq-key-bootstrap, cross-cert) reject non-private IPs with 403 ssrf_blocked citing NIST SC-5.

## Regulatory baseline

- NIST SP 800-53: CM-2, CM-6, CM-7, IA-3, IA-9, SC-5, SC-8, SI-7, AU-10
- CMMC L2: CM.L2-3.4.1, CM.L2-3.4.2, CM.L2-3.4.6, CM.L2-3.4.8, IA.L2-3.5.3, SC.L2-3.13.10, SC.L2-3.13.15
- IEC 62443-2-1 §4.3.3.6
- NIST SP 800-208 (PQ key encapsulation)
- CISA CNSA 2.0 (ML-KEM-768)
- EO 14028 §4(e) SBOM
