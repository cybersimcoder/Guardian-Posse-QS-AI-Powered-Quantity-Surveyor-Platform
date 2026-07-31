---
name: FAM-WSM Workstation Sovereign Mesh
description: GP-#1533–#1542 — Pi mesh for workstations; OS-agnostic hub + node; hospital/SMB; HIPAA+SOC2+CMMC L2+NIST SP 800-207; next free GP-#1543
---

## FAM-WSM — Workstation Sovereign Mesh (GP-#1533–#1542)

**Origin:** User asked "what if we built the same [Pi mesh] for computers?" — hospital 100+ terminals, SMB receptionist-to-floor. Same chain, same receipts, OS-agnostic.

**Inventions:**
- WSMHI-CR GP-#1533 Hub Image Bootstrap Receipt (.ISO/.OVA/.WIM/.PKG — any OS, 4GB RAM min)
- WSMNR-CR GP-#1534 Node Role Registration Receipt (role → data class cryptographic binding)
- WSMDB-CR GP-#1535 Data Boundary Enforcement Receipt (enforced at data layer not UI — includes denial receipts)
- WSMDC-CR GP-#1536 Data Chain Intelligence Receipt (Nucleus-hashed inter-node flows, same as Pi mesh)
- WSMOF-CR GP-#1537 Offline Node Sovereignty Receipt (queue + chronological replay on reconnect)
- WSMAU-CR GP-#1538 Sovereign Audit Trail Receipt (every access/denial < 100ms, append-only chain)
- WSMWL-CR GP-#1539 White-Label Image Integrity Receipt (branding layer, zero code fork, GP chain unchanged)
- WSMAI-CR GP-#1540 Adaptive Intelligence Receipt (per-terminal baseline, anomaly score + receipt)
- WSMZT-CR GP-#1541 Zero-Trust Node Handshake Receipt (hardware fingerprint + role receipt + time-bound token)
- WSMSD-CR GP-#1542 Suite Definition Compliance Receipt

**Pillars:** Hub Architecture (blue #3b82f6), Node Identity (violet #a78bfa), Data Sovereignty (emerald #34d399), Intelligence (amber #f59e0b)

**Scale range:** 2 nodes (SMB min) → 1000+ (hospital campus)

**Node roles:** RECEPTION, BILLING, LAB_RESULTS, RADIOLOGY, PHARMACY, NURSING, MANAGER, WAREHOUSE, KIOSK, ADMIN

**Next free GP:** #1543 (consumed by FAM-EMG #1543–#1552, FAM-FIN #1553–#1562; actual next free = #1563)

**Files:**
- Page: `artifacts/guardian-qs/src/pages/WorkstationMesh.tsx`
- Route: `/workstation-mesh` in App.tsx
- Sidebar: "Workstation Mesh" (Monitor icon) in Kojie Command section
- API: `artifacts/api-server/src/routes/wsm.ts` → mounted in routes/index.ts

**Key API endpoints:**
- POST /wsm/hub/bootstrap — WSMHI-CR (hubName, os, whiteLabel)
- POST /wsm/node/register — WSMNR-CR (terminalId, role, hardwareFingerprint)
- POST /wsm/data/request — WSMDB-CR or WSMDC-CR (allowed → chain receipt; denied → boundary receipt)
- POST /wsm/node/offline-queue — WSMOF-CR
- GET  /wsm/audit — WSMAU-CR (filter by terminalId, role, dataClass)
- POST /wsm/node/handshake — WSMZT-CR
- GET  /wsm/chain-declaration — WSMSD-CR

**Why:** Pi mesh pattern (offline queue, Nucleus hash chain, role gating) extends naturally to full workstations. Hospital HIPAA audit trail and SMB SOC2 evidence are both solved by the same system.
