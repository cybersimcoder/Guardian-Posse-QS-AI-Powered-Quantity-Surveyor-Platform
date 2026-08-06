---
name: FAM-CIB Contract Intelligence Brief
description: GP-#1993–#1997; CIB-CR/RI/MP/OE/HR; AI contract review with clause risk taxonomy, missing provision detection, obligation extraction, history chain; patent GP-NP-109
---

## FAM-CIB — Contract Intelligence Brief

**Invention range:** GP-#1993 – GP-#1997
**Patent:** GP-NP-109 (provisional — preparing)
**TOTAL_INVENTIONS after this family:** 997

| Ref | Code | Description |
|-----|------|-------------|
| GP-#1993 | CIB-CR | Contract Intelligence Brief Core Receipt — full analysis pipeline |
| GP-#1994 | CIB-RI | Risk Index — weighted clause-severity computation (0–100 score) |
| GP-#1995 | CIB-MP | Missing Provision Detection — comparison against standard agreement templates |
| GP-#1996 | CIB-OE | Obligation Extraction — party + deadline attribution from contract text |
| GP-#1997 | CIB-HR | History Receipt chain — per-user tamper-evident audit log of every brief |

## Implementation

- **API:** `artifacts/api-server/src/routes/legal-verify.ts`
  - `POST /api/legal-verify/contract-review` — upload/paste → AI analysis → persist (CIB-CR + CIB-HR)
  - `GET  /api/legal-verify/contract-reviews` — list user's history (CIB-HR read)
  - `GET  /api/legal-verify/contract-reviews/:id` — restore full brief (CIB-HR read)
- **DB:** `contract_reviews` table in `artifacts/api-server/src/lib/createIndexes.ts`
  - Columns: `id, clerk_user_id, filename, mime_type, char_count, contract_type, overall_risk, risk_score, good_count, risk_count, missing_count, brief (JSONB), analysis_model, created_at`
  - Index: `idx_contract_reviews_user` on `(clerk_user_id, created_at DESC)`
- **Frontend:** `artifacts/verified-legal-ai/src/pages/ContractReview.tsx`
  - Three tabs: Upload file · Paste text · History
  - Brief output: risk card, good/risk/missing/obligations/recommendations sections
  - "Download PDF" button → `downloadBrief()` → `window.open` print window
  - History tab auto-loads on open; invalidates after new analysis
- **Route:** `/contract-review` in `artifacts/verified-legal-ai/src/App.tsx`
- **Nav:** "Contract Review" link in `artifacts/verified-legal-ai/src/components/Header.tsx`

## AI call

- Uses `AI_INTEGRATIONS_OPENAI_BASE_URL` + `AI_INTEGRATIONS_OPENAI_API_KEY`
- Model: `gpt-4o-mini`, `response_format: { type: "json_object" }`
- Prompt produces structured JSON with 7 fields (summary, contractType, overallRisk, riskScore, goodClauses, riskClauses, missingProvisions, keyObligations, recommendations)

## Document formats

- PDF → `pdf-parse` (lazy import, pinned v1.1.1)
- DOCX → `mammoth.extractRawText({ buffer })` (already in package.json)
- TXT → raw UTF-8 decode
- Max 60,000 chars after extraction; max upload 10 MB

## Next free after FAM-CIB

GP-#1998 (next family)
GP-NP-110 (next patent)
