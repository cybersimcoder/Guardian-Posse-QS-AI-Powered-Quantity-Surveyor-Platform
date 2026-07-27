---
name: Medical Breakthroughs Hub — /medical-breakthroughs
description: Unified hub page for all 6 medical GP families; 3 tabs; wired in guardian-qs Clinical Intelligence sidebar (orange, Star icon).
---

## Rule
`MedicalBreakthroughs.tsx` at `/medical-breakthroughs` is the unified hub for all 6 medical innovation families:

| Family | Path | Color |
|---|---|---|
| FAM-CIED | /cied-chain | rose |
| FAM-CGM | /cgm-chain | emerald |
| FAM-BCI | /bci-chain | cyan |
| FAM-PSY | /psy-chain | violet |
| FAM-SFX | /sfx-chain | orange |
| FAM-RX | /rx-chain | teal |

**3 tabs:** All 6 Families (cards) / Cross-Family Gates (9 gates + matrix) / Standards Coverage

**Why:** Sensor fusion and pharmacy are cross-cutting — they depend on CIED/CGM/BCI receipts. The hub makes the cross-family gate dependencies visible and navigable.

**How to apply:** When new medical families are added, add a card to the FAMILIES array in MedicalBreakthroughs.tsx. Maintain the honest-scope disclaimer ("Not FDA-cleared, not a medical device, not a substitute for clinical judgment") on all medical pages including this hub.

## Wiring
- Uses `useLocation` from **wouter** (NOT `useNavigate` from `@solidjs/router` — guardian-qs uses wouter throughout)
- `[, navigate] = useLocation()` pattern for imperative navigation
- Sidebar: "Clinical Intelligence" section, pinned first entry, icon `Star`
- Route: `App.tsx` — `<Route path="/medical-breakthroughs" component={MedicalBreakthroughs} />`
