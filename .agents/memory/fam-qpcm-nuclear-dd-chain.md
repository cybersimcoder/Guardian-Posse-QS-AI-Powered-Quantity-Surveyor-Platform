---
name: FAM-QPCM Guardian QS PCM^RTOS Nuclear D&D Chain
description: Patent chain GP-#1141–#1150 for nuclear D&D governance in Guardian QS; AI Governor hub page; sidebar sections; academic CSS.
---

## Patent Chain GP-#1141–#1150 (FAM-QPCM)

| Patent | Code | Title |
|--------|------|-------|
| GP-#1141 | QPCM1 | Governed D&D Project Control Matrix |
| GP-#1142 | QPCM2 | ALARA PCM Real-Time Monitor |
| GP-#1143 | QPCM3 | MARSSIM Survey Verification Chain |
| GP-#1144 | QPCM4 | NRC License Termination PCM Gate |
| GP-#1145 | QPCM5 | Decom Schedule RTOS Spine |
| GP-#1146 | QPCM6 | Waste Classification Proof Chain |
| GP-#1147 | QPCM7 | AI Governor Nuclear Safety Monitor |
| GP-#1148 | QPCM8 | SpiderClaw-PCM Intelligence Bridge |
| GP-#1149 | QPCM9 | Site Intelligence PCM Seal |
| GP-#1150 | QPCMSD-CR | FAM-QPCM Chain Receipt |

All appended to `artifacts/atombeam-grid/src/lib/patent.ts`. Next free: GP-#1151.

## Files changed

- `artifacts/atombeam-grid/src/lib/patent.ts` — PATENT_1141–PATENT_1150 appended.
- `artifacts/guardian-qs/src/pages/AIGoverner.tsx` — new hub page at route `/ai-governer`. 8 nuclear D&D agents, 4 posture gauges, patent chain display, quick-access links.
- `artifacts/guardian-qs/src/components/layout/Sidebar.tsx` — two new globalNavGroups:
  - "AI Governer" (sky): AI Governor Hub `/ai-governer`, AI Risk Register, AI Console
  - "Nuclear Cyberstack" (amber): ZeroClaw, CMMC L2 Evidence, CMMC Monitor, SIEM, KEV Catalog, Chain Builder, Cyber Doc Upload
- `artifacts/guardian-qs/src/App.tsx` — import AIGoverner + `/ai-governer` Route.
- `artifacts/guardian-qs/src/index.css` — academic label typography overrides (unlayered CSS pattern) + text-contrast upgrades for slate-400/500/gray-400/500.

## Design decisions

**Why unlayered CSS for labels:** Tailwind utilities are layered (@layer utilities), so a plain CSS rule at file scope wins without `!important`. This avoids touching every individual page.

**Why "preparing" stage for all patents:** Pre-filing disclosure stage is honest; none submitted yet.

**AI Governor page approach:** Static hub page (no live API calls) — agents link to their respective existing tool pages. Posture scores are hardcoded honest estimates consistent with CMMC/NRC/NIST positioning elsewhere in the platform.
