---
name: FAM-CVS Civic Visibility Sovereignty Chain
description: GP-#1503–#1512 — cryptographic inverse of surveillance state cameras; three pillars: semantic coherence, shared character, secure comms; Gov^rnd channel; POAM xlsx
---

## FAM-CVS — Civic Visibility Sovereignty (GP-#1503–#1512)

**Why:** User asked for inventions around "the opposite of a surveillance state camera system" — semantic coherence (understand scenes, not people), shared character (CTF values gate), secure comms (Gov^rnd channel, bots/bad actors rejected).

**Inventions:**
- CVSCC-CR GP-#1503 Consent-Quorum Camera Controller
- CVSSC-CR GP-#1504 Semantic Coherence Vision Engine (no PII)
- CVSCH-CR GP-#1505 Shared Character Attestation (CTF values on every event)
- CVSPK-CR GP-#1506 Privacy-Keystone Design (zero-PII at capture layer)
- CVSBF-CR GP-#1507 Bot & Bad Actor Semantic Filter
- CVSGC-CR GP-#1508 Gov^rnd Communication Channel (CTF-gated, no bots)
- CVSAM-CR GP-#1509 Anti-Manipulation Evidence Seal (deepfake detection)
- CVSDC-CR GP-#1510 Distributed Custody Chain (3-of-5 community keys)
- CVSCAR-CR GP-#1511 Community Audit Right
- CVSSD-CR GP-#1512 Suite Definition Compliance Receipt

**Next free GP:** #1513

**Files:**
- Page: `artifacts/guardian-qs/src/pages/SovereignVisibility.tsx`
- Route: `/sovereign-visibility` in App.tsx
- Sidebar: "Sovereign Visibility" (EyeOff icon) under AI Governance section
- Gov^rnd channel: interactive demo in-page with semantic coherence scoring + bot rejection simulation

## Hub card: CTF → Evidence Collection

**What changed in hub.tsx:**
- `DOE_PIPELINE_NODES` ctf entry → evidence entry (Zap icon, emerald, FAM-EVC)
- 6-card grid "Char. Friendship" (Heart) → "Evidence Collection" (Zap, #34D399)
- FAM-CTF callout panel → FAM-EVC callout panel linking to `/ai-governance-evidence/collect`
- CTF ticker items kept (CTF chain still exists — only the hub card swapped)

**Why:** User wants the hub to show evidence collection (no confidential data), not values-chain marketing.

## POAM Excel (.xlsx) export

**Where:** `CmmcEvidence.tsx` — `handlePoamDownload()` function
**Library:** `xlsx` (SheetJS ^0.18.5) already in root package.json; imported as `import * as XLSXLib from "xlsx"`
**Logic:** Filters `CMMC_L2_PRACTICES` where `poamMilestone` is set → extracts day count from milestone text → computes scheduled completion date → generates 12-column xlsx with auto-width columns
**Button:** Green-tinted "POA&M (.xlsx)" button next to existing "Evidence Pack" button in the posture tab filters row

**How to apply:** Any future POAM export should follow the same pattern. The `xlsx` package is available workspace-wide; import as `XLSXLib` to avoid naming collisions with the `XLSX` type used elsewhere.
