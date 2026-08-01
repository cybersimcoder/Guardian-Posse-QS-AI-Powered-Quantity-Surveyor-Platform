---
name: FAM-DAB Distributed Architecture Bridge
description: GP-#1749–1753 — Project Hub + 5-tab post-creation command center; DARN/WLPM/PCDI/ZCOA/PQMT inventions; next free GP-#1754.
---

# FAM-DAB — Distributed Architecture Bridge

**GP Numbers:** GP-#1749–#1753  
**Filed:** 2026-08-01  
**Next free:** GP-#1754

## Inventions

| GP# | Code | Title |
|-----|------|--------|
| GP-#1749 | DARN-CR | Distributed Architecture Resilience Network — project hub + mesh topology |
| GP-#1750 | WLPM-CR | White-Label Patch Manager — node fleet + WUP-CR receipts; extends WUP GP-#1683–1692 |
| GP-#1751 | PCDI-CR | Pentest→Compliance Doc Intelligence Feed — findings → DocDetective → CI-CA register |
| GP-#1752 | ZCOA-CR | Zapier Compliance Orchestration Automator — 6 triggers, offline-ops hook |
| GP-#1753 | PQMT-CR | PQC Mesh Tunnel Overlay — ML-KEM-768 on all hops; FIPS 203 / NIST PQC |

## Pages
- `artifacts/guardian-crm/src/pages/ProjectHub.tsx` → `/projects`
- `artifacts/guardian-crm/src/pages/ProjectDetail.tsx` → `/projects/:id`
- Both added to App.tsx routes and Layout.tsx nav ("Projects")

## ProjectDetail 5-tab structure
1. **Distributed Arch** — VPN bridge config, protocol picker, ML-KEM-768 toggle, node count slider, topology diagram (CRM Hub → GP Relay → SpiderClaw → gpcybersecurity.com)
2. **Pentest** — bridge status (GET /api/pentest/status), submit job (POST /api/pentest/submit-job), pull findings, feed to DocDetective
3. **Patch Manager** — mock node fleet, version selector, bulk push → WLPM-CR receipts
4. **Governance Chain** — SpiderClaw NIST CSF posture gauges, regulation connections table, 6 Zapier triggers (POST /api/offline-ops/zapier/trigger)
5. **Doc Intelligence** — project-scoped DocDetective (POST /api/contractor-forensics/detect), pentest feed, CM register routing

## Project creation flow
- `POST /api/projects` body: `{ name, clientName, address, status }`
- Extra metadata (projectType, framework, architecture) stored in `sessionStorage` under `proj_meta_${id}`
- 2-step modal: Identity → Architecture

## Snowflake
- No real connector wired — UI shows the 4 target tables (GP_COMPLIANCE_POSTURE etc.) and account field
- Wire via Replit Integrations when SNOWFLAKE_ACCOUNT secret is added

**Why:** Projects are sovereign operations containers. The 5-tab model puts distributed arch, pentest, patches, governance, and doc intelligence in one scoped place per client — prevents cross-project data leakage and gives each engagement a complete audit trail.

**How to apply:** Next invention = GP-#1754. The Snowflake connector and the Zapier "governance-drift" + "ato-expiry-60d" triggers are marked "pending" — wire when SNOWFLAKE_ACCOUNT and SLACK_BOT_TOKEN secrets are added.
