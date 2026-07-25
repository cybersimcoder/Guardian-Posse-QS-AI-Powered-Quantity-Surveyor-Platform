---
name: FAM-KEV Hot Relay Chain
description: GP-#1125–#1134 CISA KEV ingest, control mapping, scorecard permalink, attestation badge, nuclear threat feed — routes, tables, pages.
---

## Chain
GP-#1125–#1134 · PCM-CLVIII–CLXVII · next free GP-#1135

## Patents minted (stage: "preparing")
PATENT_1125 KEVIC · PATENT_1126 KEVCM · PATENT_1127 KEVSS · PATENT_1128 KEVAB
PATENT_1129 KEVNF · PATENT_1130 KEVPD · PATENT_1131 KEVVR · PATENT_1132 KEVSC
PATENT_1133 KEVCR · PATENT_1134 KEVSD-CR

## Backend (api-server)
- `src/services/kevService.ts` — ingestCisaKev(), mapControls(), draftPoam(), getNuclearThreatFeed(), seal helpers
- `src/routes/kev.ts` — GET /api/kev/stats|catalog|catalog/:cveId/controls|threats/feed; POST /api/kev/ingest|poam/draft; GET /api/kev/poam/:projectId
- `src/routes/scorecard.ts` — POST /api/scorecard/generate; GET /api/scorecard/:token; PATCH /api/scorecard/:token/snapshot
- `src/routes/attestation.ts` — POST /api/attestation/generate; GET /api/attestation/verify/:receiptId; POST /api/attestation/revoke/:receiptId
- All 3 routers registered in routes/index.ts (public, before protectedRouter) — inline import style already used by other routes in this file
- DB tables: kev_catalog, kev_control_map, kev_poam_drafts, scorecard_tokens, attestation_receipts — all confirmed [DB] table ready on boot
- Startup: fire-and-forget ingestCisaKev() in runStartupTasks() in index.ts (after createIndexes)

## Frontend (guardian-qs)
- `src/components/KevAlertBanner.tsx` — compact dashboard banner → /kev-catalog
- `src/pages/KevCatalog.tsx` — full catalog page: stats row, search, expandable rows with ControlRow, nuclear threat feed, POA&M callout
- `src/pages/ScoreCard.tsx` — public permalink /score/:token + /score/demo; ScoreGauge SVG component
- `src/pages/AttestationPage.tsx` — public cert /attest/:receiptId + /attest/demo; embed badge HTML
- Routes added to App.tsx: /kev-catalog, /score/:token, /attest/:receiptId
- KevAlertBanner imported in dashboard.tsx (after NucleusStatus)
- Sidebar.tsx Cybersecurity section: "CISA KEV Catalog" → /kev-catalog added as first item

**Why:** Next free patent is GP-#1135; next PCM is CLXVIII.
