---
name: FAM-RX Prescription & Medication Administration Integrity Chain
description: GP-#1338–#1347; cross-family DDI gate; PBM adjudication integrity; next free GP-#1348.
---

## Rule
FAM-RX covers 10 inventions (GP-#1338–#1347) for prescription safety and dispensing integrity in the guardian-qs "Clinical Intelligence" sidebar section (orange).

**Key inventions:**
- RXDDI-CR — cross-family DDI gate (mandatory hard block, not a warning; checks CIED/CGM/BCI/PSY medication interactions)
- RXPBM-CR — PBM adjudication integrity (pharmacy benefit manager audit chain)
- RXDG-CR — dosing governor (weight/renal/hepatic adjustment attestation)
- RXSC-CR — supply chain provenance (serialized drug traceability)

**Why:** DDI and PBM are hard gates — AI-suggested dispensing that triggers a contraindication is cryptographically blocked, not flagged. This is consistent with PSYREV-CR (mandatory clinician gate in FAM-PSY) and BCISC-CR (hardware interlock in FAM-BCI).

**How to apply:** When extending FAM-RX or adding new pharmacy/dispensing inventions, maintain the hard-block pattern for DDI. New inventions start at GP-#1348.

## Status
- Page: `/rx-chain` in guardian-qs (React, framer-motion, wouter)
- Sidebar: "Clinical Intelligence" section (orange), icon `Pill`
- Route wired: `App.tsx` — `<Route path="/rx-chain" component={RxChain} />`
- Next free GP: **#1348**

## Task Agent Conflict Note
Task agent #307 also built FAM-RX (GP-#1338+); main-branch RxChain.tsx was written directly in the prior session. After task agents #305/#306/#307 merge, verify no GP number collision with FAM-EHR (task #306 also used GP-#1338+). If collision found, renumber the task-agent version to start at #1348.
