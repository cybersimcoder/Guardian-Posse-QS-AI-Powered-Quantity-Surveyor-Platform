---
name: Tax Intelligence Feature
description: Verified Legal AI tax reduction engine for S-Corp + LLC holding company in Arkansas — page, API route, auth gate, nav link.
---

## What was built
POST `/api/legal-verify/tax-intelligence` in `artifacts/api-server/src/routes/legal-verify.ts` (appended before `export default router`).
Auth-gated page at `/tax-intelligence` → `TaxIntelligenceGate` in `App.tsx` → `TaxIntelligence.tsx`.
Nav link added to Header.tsx "Tools" group.

## Key design decisions
- Uses `gpt-4o` (not `gpt-4o-mini`) — tax analysis is complex, needs the bigger model.
- Accepts base64 file upload (PDF/DOCX/CSV/TXT) OR pasted text OR plain context fields (grossRevenue, netIncome, ownerSalary).
- Context pre-wired for Arkansas S-Corp + LLC holding structure.
- AI prompt cites real IRC sections (§ 179, § 199A, § 280A, § 162(l), § 168, etc.) and Ark. Code Ann. citations.
- Response shape: executiveSummary, potentialAnnualSavings, entityAnalysis, federalStrategies, arkansasStrategies, assetBreakdown, taxBreakPurchases, retirementStrategies, immediateActions, regulatoryBasis, disclaimer.
- No DB persistence (stateless — each run is independent).
- Print/export via `downloadBrief()` opens a formatted print window.

**Why:** Owner has S-Corp + new LLC holding company, Arkansas-based, wants to reduce year-end IRS and state tax liability.
