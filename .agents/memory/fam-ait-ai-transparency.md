---
name: FAM-AIT AI Transparency & Explainability Chain
description: GP-#1513–#1522 — 10-invention chain; NIST AI RMF 2.0, EU AI Act 2024/1689, ISO/IEC 42001, IEEE 7001/7003; next free GP-#1533
---

## FAM-AIT — AI Transparency & Explainability Chain (GP-#1513–#1522)

**Why:** User asked for logical next invention chains; AIT was chosen as the first of two (alongside FAM-GRD).

**Inventions:**
- AITMC-CR GP-#1513 Model Card Attestation Receipt
- AITXA-CR GP-#1514 Explainability Audit Trail (SHAP/LIME)
- AITIA-CR GP-#1515 Algorithmic Impact Assessment Receipt
- AITRM-CR GP-#1516 AI Risk Map Receipt (NIST AI RMF 2.0 — all 4 functions)
- AITEU-CR GP-#1517 EU AI Act Compliance Evidence Vault (Art. 9–15)
- AITDL-CR GP-#1518 Data & Training Lineage Chain
- AITHR-CR GP-#1519 Human Review Override Receipt (HITL gate)
- AITMP-CR GP-#1520 Model Performance Monitoring Receipt (drift detection)
- AITAF-CR GP-#1521 AI Fairness Gate (DP + EO + CF simultaneously)
- AITSD-CR GP-#1522 Suite Definition Compliance Receipt

**Pillars:** Model Governance (blue #3b82f6), Explainability (violet #a78bfa), Fairness (emerald #34d399), Regulatory (amber #f59e0b)

**Next free GP:** #1533 (FAM-GRD consumed #1523–#1532)

**Files:**
- Page: `artifacts/guardian-qs/src/pages/AiTransparency.tsx`
- Route: `/ai-transparency` in App.tsx
- Sidebar: "AI Transparency Chain" (Brain icon) in Kojie Command section
- API routes: `artifacts/api-server/src/routes/ait.ts` → mounted via `router.use(aitRouter)` in index.ts

**Key API endpoints:**
- GET /ait/model-card — AITMC-CR
- GET /ait/explainability — AITXA-CR
- GET /ait/impact-assessment — AITIA-CR
- GET /ait/risk-map — AITRM-CR
- GET /ait/eu-ai-act — AITEU-CR
- GET /ait/fairness-gate — AITAF-CR
- GET /ait/chain-declaration — AITSD-CR

**Live demo:** ExplainabilityDemo component — live SHAP feed simulating lending decisions every 2.4s
