---
name: FAM-TAX Tax Intelligence Chain
description: 10-invention tax documentation engine GP-#2230–#2239; multi-model AI brief (GPT-5+Claude+Gemini); Arkansas/agri focus
---

# FAM-TAX — Tax Intelligence Chain

**GP range:** GP-#2230–GP-#2239  
**Patent:** GP-NP-134 (preparing)  
**Next free GP:** GP-#2240

## Inventions
| GP | ID | Name |
|---|---|---|
| GP-#2230 | TAXCP | Cost Proof Receipt (Section 179/hardware) |
| GP-#2231 | TAXRD | R&D Credit Chain (Form 6765 trail) |
| GP-#2232 | TAXQBI | QBI Posture Receipt |
| GP-#2233 | TAXAG | Agri-Deduction Receipt (farming equipment) |
| GP-#2234 | TAXSOL | Solar/ITC Receipt |
| GP-#2235 | TAXOZ | Opportunity Zone Chain (Arkansas OZ) |
| GP-#2236 | TAXHSA | Benefits Deduction Receipt |
| GP-#2237 | TAXAI | AI Agent Tax Brief (multi-model consensus) |
| GP-#2238 | TAXAUDIT | Audit Defense Bundle |
| GP-#2239 | TAXQ | FAM-TAX Sovereign Deployment Seal |

## Route file
`artifacts/api-server/src/routes/tax-intelligence.ts`  
Mounted at `/api/tax` via `router.use("/tax", taxRouter)` in `routes/index.ts`.

## DB tables
- `tax_deductions` — any logged deduction (type, amount, irc_section, crta_tag)
- `tax_briefs` — sealed AI consensus brief records
- `tax_agri_assets` — farming equipment (tractor/drone/soil-sensor/utv/grain-bin/etc.)
- `tax_oz_investments` — OZ fund investments with 180-day window + step-up dates

## API endpoints
- `GET  /api/tax/inventions` — GP inventory (public)
- `GET  /api/tax/health` — status check
- `POST /api/tax/deductions` — log deduction (admin)
- `GET  /api/tax/deductions?year=&type=` — list deductions (admin)
- `POST /api/tax/agri-assets` — log farming equipment (admin)
- `GET  /api/tax/agri-assets` — list with total Sec 179 estimate (admin)
- `POST /api/tax/oz-investments` — log OZ investment, computes 180-day/5yr/10yr dates (admin)
- `GET  /api/tax/oz-investments` — list (admin)
- `GET  /api/tax/posture` — FY posture summary TAXQ-CR (admin)
- `POST /api/tax/brief/generate` — runs GPT-5+Claude+Gemini consensus brief TAXAI-CR (admin)
- `GET  /api/tax/brief/latest` — most recent FY brief (admin)
- `GET  /api/tax/audit-bundle?year=` — TAXAUDIT-CR full JSON bundle (admin)

## Multi-model brief (TAXAI-CR)
Runs 3 agents in parallel: GPT-4o lead, Claude Opus adversarial, Gemini citation.  
Reconciliation: median savings, majority verdict, merged flags/opportunities.  
**Why:** The existing TaxIntelligence.tsx page already calls `/api/legal-verify/tax-intelligence` for a single-model pass. The new `/api/tax/brief/generate` provides the sealed 3-way consensus variant.

## Smoke test
`artifacts/api-server/src/routes/__tests__/taxIntelligence.smoke.test.ts`  
Auto-picked up by `test:ci`.

## Context
Scoped for Arkansas-based AI Software Programming Agency operators who also run farming operations. Tax breaks: Sec 179, R&D credit, QBI, agri equipment, OZ investments, solar ITC, HSA.
