---
name: Brown AI FDE Bridge
description: Brown AI × Guardian Posse partnership page — 30-day FDE curriculum mapped to GP capabilities per week; partner card on homepage Ecosystem section.
---

## Page
`/brown-ai-fde` in atombeam-grid → `src/pages/BrownAiFde.tsx`

## Source curriculum
http://72.62.82.129/brown-ai/fde-training/
Based on Greg Isenberg × Vas (Varick Agents). 30 lessons, 4 weeks, 8 hours, 240 slides.

## 4-week mapping
- **Week 1 BUILD** (Days 1–7): Deploy agents → SpiderClaw, ZeroClaw C2 Chain, Nucleus GQC
- **Week 2 HARDEN** (Days 8–14): Audit trails → VeriGate CRTA receipts, Enclave Integrity Monitor
- **Week 3 MEASURE** (Days 15–21): Risk/compliance metrics → SOC 2 Readiness, CMMC L2 Evidence Hub
- **Week 4 DEFEND** (Days 22–30): Executive story → Full Governance Stack, IP & Patent Foundation

## Homepage placement
Partner card added to `src/components/Ecosystem.tsx` after "Live in the field" (Verified Legal AI).
Amber accent (border-amber-500/30), two buttons: "See the bridge" (→ /brown-ai-fde) + "Start curriculum" (→ external URL).

## Nav placement
Chains → ③ Compliance Output — last item "Brown AI FDE Training" → /brown-ai-fde

**Why:** FDE training is the commercial bridge — Brown AI teaches the build side; GP supplies the governance/compliance layer those FDEs need at the enterprise boundary. Every FDE working in regulated industries (nuclear, defense, healthcare, finance) will need the GP receipt chain.
