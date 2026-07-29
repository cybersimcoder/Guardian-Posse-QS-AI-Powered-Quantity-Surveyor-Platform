---
name: FAM-OIC OTComply Compliance Intelligence Hub
description: GP-#1438–#1447 (OICCP/OICCF/OICPM/OICVL/OICEV/OICCD/OICCR/OICIL/OICSV/OICSD-CR); CMMC L2 95.5% dashboard + 110-control registry in ai-governance-evidence; next free GP-#1448
---

## FAM-OIC — OTComply Compliance Intelligence Hub

**GP range:** #1438–#1447 (10 receipts; next free GP-#1448)

**Receipts:**
- OICCP-CR (#1438) — Compliance Posture Receipt
- OICCF-CR (#1439) — Control Family Receipt
- OICPM-CR (#1440) — POAM Management Receipt
- OICVL-CR (#1441) — Validation Lifecycle Receipt
- OICEV-CR (#1442) — Evidence Vault Link Receipt
- OICCD-CR (#1443) — CyberDocs Cross-Reference Receipt
- OICCR-CR (#1444) — Cross-Chain Compliance Receipt
- OICIL-CR (#1445) — Intelligence Layer Receipt
- OICSV-CR (#1446) — Score Validation Receipt
- OICSD-CR (#1447) — FAM-OIC Sovereign Deployment Receipt

## Posture

- CMMC Level 2 / NIST SP 800-171 Rev 2
- **105/110 controls met → 95.5%**
- 14 families: AC(22) AT(3) AU(9) CM(9) IA(11) IR(3) MA(6) MP(9) PS(2) PE(6) RA(3) CA(4) SC(16) SI(7) = 110 total
- 5 open POAMs: POAM-001 AC.L2-3.1.20 (Med), POAM-002 CM.L2-3.4.9 (Low), POAM-003 MA.L2-3.7.5 (Med), POAM-004 PE.L2-3.10.3 (Low), POAM-005 PE.L2-3.10.4 (Low)
- 5 closed POAMs (historical)

## API Endpoints

All three are **public** (no requireAuth). Mounted in `otcomply-intelligence.ts` which is mounted at `/otcomply/intelligence` in routes/index.ts (line 565). Because Express strips the mount prefix, routes inside use SHORT paths:

- `router.get("/posture", ...)` → full path: `GET /api/otcomply/intelligence/posture`
- `router.get("/poams", ...)` → full path: `GET /api/otcomply/intelligence/poams`
- `router.get("/control-registry", ...)` → full path: `GET /api/otcomply/intelligence/control-registry`

**Why:** Express `router.use("/otcomply/intelligence", subrouter)` strips the mount prefix before matching routes inside the subrouter. Existing routes in the file incorrectly use the full path (pre-existing bug) — only the new FAM-OIC routes use the correct short paths.

## Frontend Pages

- `artifacts/ai-governance-evidence/src/pages/Dashboard.tsx` — score ring, 4 KPI cards, OTComply sync status, GP chain hash, 14-family heatmap, open POAM table, FAM-OIC receipt strip (10 receipts), CyberDocs CTA
- `artifacts/ai-governance-evidence/src/pages/Registry.tsx` — search/filter, status chips (ALL/MET/PARTIAL/OPEN-POAM), 14 collapsible family accordions each with expand → per-control rows showing status badge + mechanism + GP receipt

## Navigation

`artifacts/ai-governance-evidence/src/components/Navigation.tsx` — 6 items: Evidence | Dashboard | Registry | Packages | Verticals | About (Primitives removed from top nav)

## Home Hero

Updated to: primary CTA → `/dashboard` ("Compliance Dashboard"), secondary CTA → `/registry` ("Evidence Registry"), tagline includes OTComply/FAM-OIC framing.

**Why important:** Routes in otcomply-intelligence.ts that predate FAM-OIC use full-path forms (e.g. `/otcomply/intelligence/parse`) and are unreachable — they fall through to protectedRouter (line 625 `router.use(protectedRouter)`) which returns 401. Only routes using short paths (relative to the mount point) actually work.
