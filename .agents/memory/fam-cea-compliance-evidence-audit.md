---
name: FAM-CEA Compliance Evidence & Audit Package Suite
description: 10-invention audit evidence layer; GP-#2070–#2079; patent GP-NP-118 (preparing). Maps CRTA receipts to controls, generates SSP remarks, validates chain, produces coverage matrix, assembles evidence packs, gap analysis, OSCAL, continuous monitoring, cross-walk, PQ seal.
---

## Inventions

| GP#    | ID      | Endpoint                           | Purpose |
|--------|---------|------------------------------------|---------|
| #2070  | CEAA-CR | POST /api/cea/evidence/map         | Maps CRTA receipts → NIST controls + auto-remarks |
| #2071  | CEAB-CR | POST /api/cea/remarks/generate     | SSP-ready human remarks per control family |
| #2072  | CEAC-CR | POST /api/cea/chain/validate       | CRTA chain integrity: sequence + HMAC structure |
| #2073  | CEAD-CR | POST /api/cea/coverage/matrix      | MET / PARTIAL / NOT_MET per control |
| #2074  | CEAE-CR | POST /api/cea/pack/assemble        | Per-family evidence bundle with package hash |
| #2075  | CEAF-CR | POST /api/cea/gaps/analyze         | Missing evidence + HIGH/MEDIUM severity + remediation |
| #2076  | CEAG-CR | POST /api/cea/oscal/generate       | OSCAL 1.1.2 implemented-requirements document |
| #2077  | CEAH-CR | POST /api/cea/monitor/report       | SP 800-137 freshness report + re-attest schedule |
| #2078  | CEAI-CR | POST /api/cea/crosswalk            | NIST ↔ CMMC ↔ IEC 62443 ↔ EO 14028 simultaneously |
| #2079  | CEAQ-CR | POST /api/cea/pack/quantum-seal    | ML-KEM-768/SHA-384 submission-ready PQ seal |
|  (status)| —    | GET  /api/cea/status               | Evidence store snapshot |

Patent: GP-NP-118 (preparing). TOTAL_INVENTIONS = 1079.
Next free GP-#: 2080. Next free patent: GP-NP-119.

## Regulatory Baseline
- NIST SP 800-53A (assessment procedures)
- NIST SP 800-171A (CMMC assessment)
- NIST SP 800-18 (SSP / CEAB remarks)
- NIST SP 800-137 (continuous monitoring / CEAH)
- CMMC L2 Assessment Guide
- OSCAL 1.1.2 (CEAG output format)
- IEC 62443-2-1 (CEAE pack + cross-walk)
- EO 14028 §4 (firmware SBOM / key management in cross-walk)
- CISA CNSA 2.0 · NIST SP 800-208 (ML-KEM-768 CEAQ seal)

## Control Catalogue
- 20 controls across families: AC, AU, CM, IA, IR, RA, SC, SI, CP
- Each entry: family, controlId, title, cmmcPractice, iec62443, remarkTemplate
- remarkTemplate uses `{mechanism}` and `{crtaTag}` interpolation at request time
- `MECHANISM_CONTROL_MAP`: 30+ GP mechanism IDs → control IDs array

## Key Architecture
- `evidenceStore[]` in-memory (production → DB)
- CEAA upserts receipts into store with `controlIds[]` field set
- CEAC validation: 32-hex HMAC structure check + REQUIRED_SEQUENCE check (MORA/MORB/MORD/MORQ)
- CEAD coverage: MET = evidenced ≥ satisfying; PARTIAL = some; NOT_MET = none
- CEAF gap severity: HIGH = zero evidence; MEDIUM = partial evidence
- CEAG OSCAL: OSCAL 1.1.2 `system-security-plan.control-implementation.implemented-requirements[]`
- CEAQ: `submissionReady: true` only when `gapCount === 0`

## Files
- `artifacts/api-server/src/routes/compliance-evidence-audit.ts` — 10 endpoints + status + control catalogue
- `artifacts/api-server/src/routes/compliance-evidence-audit.smoke.test.ts` — 1/1 PASS
- `artifacts/guardian-qs/src/pages/ComplianceEvidenceAuditPanel.tsx` — React UI; darkest panel (#04040c); coverage % chip live from matrix result; submission-ready badge from CEAQ result; coverage matrix preview rows inline
- Mounted: `/api/cea` in `routes/index.ts`
- Route: `/compliance-evidence-audit` in `App.tsx`
- Nav: both ECOSYSTEM_MENU (Hub-Local) + SPIDERCLAW_MENU (Pi Deployment) in GlobalNav.tsx

## Key Decisions
**Why:** Auditors need more than pass/fail — they need the exact remark text, the evidence reference, and the control citation in one place. Remarks are SSP-level prose embedded directly in the API response and UI.
**How to apply:** Always run CEAA (map) before CEAB (remarks) — the store is populated by CEAA; CEAB reads it for evidence status. CEAC validates chain using 32-hex HMAC pattern — mock receipts in tests must match this format. CEAQ is the terminal step — `submissionReady: true` requires `gapCount: 0`.
