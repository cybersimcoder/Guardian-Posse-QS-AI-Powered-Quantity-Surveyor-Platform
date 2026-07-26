---
name: FAM-CRM GP CRM Patent Chain
description: Guardian Posse CRM artifact — 10 invention GP patent family, dark aesthetic, Ω scoring, SHA256 audit chain, GOV^RND co-sig, CMMC L1 governance.
---

# FAM-CRM · Guardian Posse CRM Patent Chain

## Patent Range
GP-#1236–#1245 · 10 inventions · stage:preparing

## Chain Members
- CRMCD GP-#1236 — Cryptographic Contact Dossier
- CRMDA GP-#1237 — Deal Attestation Engine
- CRMAL GP-#1238 — Activity Ledger with GOV^RND Co-Signature
- CRMOM GP-#1239 — Omega Score Measurement Engine
- CRMPL GP-#1240 — Pipeline Sovereignty Layer
- CRMCC GP-#1241 — CMMC Compliance Posture Binding
- CRMAC GP-#1242 — Audit Chain State Machine
- CRMDV GP-#1243 — Deal Valuation with Weighted Ω
- CRMGI GP-#1244 — GOV^RND Identity Co-Signature Chain
- CRMSD-CR GP-#1245 — System Disclosure + Chain Receipt (apex)

## Next Free GP: #1246

## Architecture
- Artifact: `artifacts/guardian-crm` (port 24585, previewPath=/guardian-crm/)
- DB tables: crm_contacts, crm_deals, crm_activities, crm_audit_log
- API routes: `artifacts/api-server/src/routes/crm.ts` → registered at /api/crm/*
- GET routes are Clerk-bypassed via CRM_PUBLIC_READ_PREFIX_RE regex in app.ts
- Patent page: `/crm-patent-chain` in guardian-qs sidebar (yellow "FAM-CRM · GP CRM Chain" section)

## Truth Algorithm
Ω = N·(Φ_W·R·Ψ_B·δ_A) — computeOmegaScore() in crm.ts; GOV^RND co-sig on every receipt

**Why:** First CRM with mathematically provable pipeline — every action CRTA-receipted.
**How to apply:** Next free is GP-#1246. Any new CRM invention continues CRMSD-CR co-prerequisite chain.
