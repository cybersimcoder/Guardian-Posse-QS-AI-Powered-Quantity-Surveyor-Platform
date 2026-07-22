---
name: FAM-S2 SOC 2 Continuous Readiness
description: SOC 2 Type II readiness tool — 5 TSC, 35 CC controls, SpiderClaw auto-monitoring, ZeroClaw POAM bridge; GP-#601–#604.
---

## Family
FAM-S2 — SOC 2 Continuous Readiness

## Inventions
- GP-#601 / PCM-CCCCLXXXVIII: **SOC2-CR** — SOC 2 Continuous Readiness Receipt
- GP-#602 / PCM-CCCCLXXXIX: **SOC2-EV** — SOC 2 Evidence Vault Receipt
- GP-#603 / PCM-CCCCXC: **SOC2-GAP** — SOC 2 Gap → POAM Bridge Receipt
- GP-#604 / PCM-CCCCXCI: **SOC2-SD** — SOC 2 System Description Composition Receipt

## Page
`/soc2-readiness` in atombeam-grid → `src/pages/Soc2Readiness.tsx`

## Nav placement
Chains → ③ Compliance Output — first entry (above CMMC L2 Evidence Hub)

## Coverage
- 5 TSC: Security (CC1–CC9, mandatory) + Availability (A1) + Confidentiality (C1) + Processing Integrity (PI1) + Privacy (P1–P8)
- 35 Security controls (CC1–CC9) + optional TSC controls
- 20 of 35 Security controls marked `spiderAuto: true` — auto-monitored without manual evidence pulls
- Browser-local SOC2-CR receipt via SubtleCrypto HMAC-SHA256 (same pattern as other chain pages)
- Gap table → ZC-GAP-CR pipeline; ZC-PLAN-CR auto-POAM; SC-CLR-CR closure receipts

## Next free
GP-#605, PCM-CCCCXCII

**Why:** SOC 2 is the dominant commercial SaaS compliance framework (vs. CMMC which is defense-only). Positions the platform for enterprise/cloud buyer conversations, not just government.
