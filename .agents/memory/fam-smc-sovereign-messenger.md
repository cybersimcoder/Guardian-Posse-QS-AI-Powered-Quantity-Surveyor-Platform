---
name: FAM-SMC Sovereign Messenger C2 Chain
description: GP-#1161–#1170 — Sovereign Messenger as a Service (Brown Federal × GP co-brand), VeriGate+relay+air-gap, 12th family in SecureCommsHub
---

## Chain: FAM-SMC · Sovereign Messenger C2 Chain · GP-#1161–#1170

**Location:**
- Page: `artifacts/atombeam-grid/src/pages/SovereignMessengerService.tsx` at `/sovereign-messenger-service`
- Hub: `artifacts/atombeam-grid/src/pages/SecureCommsHub.tsx` as 12th family
- Patent: `artifacts/atombeam-grid/src/lib/patent.ts` (appended GP-#1161–#1170)
- PqMessenger.tsx: managed service callout card at CTA section

**Inventions:**
- GP-#1161 SMVG-CR — VeriGate Thread Seal Receipt (every thread rooted in VeriGate CRTA)
- GP-#1162 SMRR-CR — Relay Store-and-Forward Sovereignty Receipt (GP zero-knowledge relay)
- GP-#1163 SMAG-CR — Air-Gap Comms Bridge Receipt (air-gap crossing sealed)
- GP-#1164 SMSA-CR — Service Agreement Comms Receipt (BFS/GP SLA sealed per contract period)
- GP-#1165 SMC2-CR — C2 Link Messenger Bridge Receipt (VeriGate C2 priority command sealed)
- GP-#1166 SMCC-CR — Compliance-Continuous Messenger Receipt (CMMC L2/FedRAMP/NERC CIP-005)
- GP-#1167 SMKO-CR — Key Orchestration Messenger Receipt (ML-KEM-768 rotation + FISA escrow)
- GP-#1168 SMID-CR — Identity Continuity Messenger Receipt (cross-device + relay-hop + air-gap)
- GP-#1169 SMAU-CR — Audit Trail Messenger Receipt (NIST AU-10, content-free evidence)
- GP-#1170 SMSD-CR — Sovereign Messenger Service Declaration (dual BFS+GP ML-DSA-65 co-signature)

**Hub updates:**
- Hero: 12 Families · GP-#769–#1170 · 111 Inventions
- Family nav: FAM-SMC #1161–1170, #818CF8 indigo
- FamilySection at `id="fam-smc"` after FAM-FS section
- FamilySection title: "Sovereign Messenger C2 Chain — Brown Federal × GP"

**Service Page design (SovereignMessengerService.tsx):**
- Dark #050A14 background, pcm-grid-bg
- Brown Federal × GP co-brand badges
- 3 service tiers: Essential (CUI), Professional (CMMC L2+NERC CIP), Enterprise (Air-Gap+Nuclear+FedRAMP)
- 4 technical differentiators: VeriGate Thread Seal / GP Relay / Air-Gap / C2 Command Priority
- Compliance posture: CMMC L2, FedRAMP Moderate, NERC CIP-005, NRC 10 CFR 73.54
- 10 FAM-SMC patent cards
- Connected platform link grid (VeriGate / PQ Messenger / Secure Comms / Messenger Bridge / Offline Gov / BFS)
- CTA: brownfederalservices.com

**Color:** #818CF8 (indigo) — distinct from FAM-FS orange

**Tagline:** "Brown Federal Services deploys. Guardian Posse governs."

**Next free:** GP-#1171

**Why:** User asked to make the secure messenger a service offering connecting Brown Federal Services and GP, wiring VeriGate receipts, GP relay, and air-gap capability into a managed comms product with full invention chain.

## Services.tsx expansion (guardian-qs)

5 new service cards added after "bfs":
- sovereign-comms (indigo #818cf8) — Sovereign Messenger Service
- nucleus-codec (violet) — Nucleus Encoder/Decoder
- drone-isr (amber) — Drone/UAS & ISR Governance
- critical-infra (crimson) — Critical Infra & Data Center
- doe-readiness (emerald) — DOE Readiness Assessment Package

New color constants added to Services.tsx: indigo, amber, crimson, emerald
New imports added: Radio, WifiOff, Atom, Shield
Stats strip updated: 6 → 11 services
Hero: DOE PSA callout banner added above h1
ServiceId type extended with 5 new IDs

## hub.tsx PSA showcase section (guardian-qs)

Inserted BEFORE `{/* ── Hero ── */}`:
- Full-width dark section (#020d08) with PCM grid backdrop
- "LIVE · DOE Deployment In Motion" pulsing red badge
- Brown Federal Services × Guardian Posse badges  
- Headline: "PCM^RTOS Nuclear Governance Arrives at the Department of Energy"
- DoeDeploymentPipeline() component: 5 animated nodes (PCM^RTOS → Nucleus → Comms → Drone → DOE) with animated ArrowRight connectors
- DoeTicker() component: scrolling marquee of 12 capability phrases
- 6-column capability pillar grid
- 3 CTA buttons: Full Capability (/services) · Brown Federal (external) · Secure Comms Hub

New helper components defined before Hub():
- DOE_PIPELINE_NODES (const array)
- DOE_TICKER_ITEMS (const array)
- DoeDeploymentPipeline() function
- DoeTicker() function

New icons added to hub.tsx lucide import: Building2, WifiOff, Satellite, Navigation
