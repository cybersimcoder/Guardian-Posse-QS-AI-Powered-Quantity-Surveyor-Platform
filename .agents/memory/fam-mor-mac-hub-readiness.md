---
name: FAM-MOR Mac Hub Operational Readiness
description: 10-stage pipeline taking a MacBook Pro / Mac Mini Hub from cold boot to cleared-for-ops; GP-#2050–#2059; patent GP-NP-116 (preparing).
---

## Inventions

| GP#    | ID      | Stage                             | Endpoint                                        |
|--------|---------|-----------------------------------|-------------------------------------------------|
| #2050  | MORA-CR | Mac Hub Boot Attestation          | POST /api/mac-hub-readiness/boot-attest         |
| #2051  | MORB-CR | Hub Network Sovereignty Lock      | POST /api/mac-hub-readiness/network-lock        |
| #2052  | MORC-CR | Pi Fleet Discovery Beacon         | POST /api/mac-hub-readiness/fleet-beacon        |
| #2053  | MORD-CR | Hub Key Provisioning Ceremony     | POST /api/mac-hub-readiness/key-ceremony        |
| #2054  | MORE-CR | Operational Health Dashboard      | GET  /api/mac-hub-readiness/health              |
| #2055  | MORF-CR | Hub Firmware & Patch Gate         | POST /api/mac-hub-readiness/firmware-gate       |
| #2056  | MORG-CR | Governance Baseline Lock          | POST /api/mac-hub-readiness/governance-lock     |
| #2057  | MORH-CR | Hub Offline Readiness Proof       | POST /api/mac-hub-readiness/offline-proof       |
| #2058  | MORI-CR | Mission Authorisation Terminal    | POST /api/mac-hub-readiness/mission-auth        |
| #2059  | MORQ-CR | Hub Quantum Seal — Cleared for Ops| POST /api/mac-hub-readiness/quantum-seal        |
| (status)| —      | Hub state snapshot                | GET  /api/mac-hub-readiness/status              |

Patent: GP-NP-116 (preparing). TOTAL_INVENTIONS = 1059.
Next free GP-#: 2060. Next free patent: GP-NP-117.

## Regulatory Baseline
- NIST SP 800-53: SI-2/7, CM-6/7, IA-2/5/9, SC-5/7/8/12/13, AU-2/10, CP-9/10, SA-10
- CMMC L2: CM/IA/SC/SI/AU domains
- CISA CNSA 2.0 · NIST SP 800-208 (ML-KEM-768 key ceremony + quantum seal)
- Apple Platform Security (Secure Boot chain — Boot ROM → iBoot → kernel)
- EO 14028 §4 SBOM (firmware gate)
- NIST SP 800-137 (health dashboard / continuous monitoring)

## Architecture
- `hubState` (in-memory singleton, production → DB): tracks all 10 stage flags
- `updateHub()` auto-recalculates `clearedForOps` (true only when 9 required stages pass)
- MORA-CR rejects Secure Boot policy "No Security" with 422 + remediation hint
- MORB-CR rejects if firewallEnabled=false or wireguardActive=false
- MORC-CR SSRF filter: RFC-1918 only (10.x, 192.168.x, 172.16–31.x); public IPs rejected
- MORF-CR: patch age > 30 days → 422 blocker
- MORQ-CR gated — returns 422 + `incomplete[]` list if any of 6 critical stages not done
- MFA methods: TOTP | Hardware-Key | Biometric

## Files
- `artifacts/api-server/src/routes/mac-hub-readiness.ts` — 10 endpoints + status
- `artifacts/api-server/src/routes/mac-hub-readiness.smoke.test.ts` — 1/1 PASS
- `artifacts/guardian-qs/src/pages/MacHubReadinessPanel.tsx` — React UI; dark Mac terminal aesthetic; vertical pipeline; menubar strip
- Mounted: `/api/mac-hub-readiness` in `routes/index.ts`
- Route: `/mac-hub-readiness` in `App.tsx`
- Nav: ECOSYSTEM_MENU (Hub-Local) + SPIDERCLAW_MENU (Pi Deployment) in GlobalNav.tsx

## Key Decisions
**Why:** MacBook Pro / Mac Mini is the sovereign command station; after Pi fleet is provisioned (FAM-HPA) and commanded (FAM-FSO), the Hub itself must prove its own operational readiness before it can issue fleet commands.
**How to apply:** MORQ-CR quantum seal is the final gate — only issuable once MORA/MORB/MORD/MORF/MORG/MORI all pass. UI shows "HUB CLEARED FOR OPERATIONS" banner on success.
- UI aesthetic: dark `#0a0a0f` background, Mac menubar traffic-light dots at top, vertical pipeline with connector line — matches "command station" feel.
- Middleware: `../middleware/security.js` (requireAuth + requireAdmin) — same pattern as all other routes.
