---
name: AI Governance Evidence — standalone product artifact
description: New react-vite artifact at /ai-governance-evidence/; 4 pages; vertically-agnostic governance evidence package product; no backend.
---

## Rule
`artifacts/ai-governance-evidence` is a standalone product site for Guardian Posse® AI Governance Evidence. Frontend-only (no backend, no OpenAPI, no codegen). Uses wouter + framer-motion.

**Four pages:**
- `/` — Hero matching GP reference screenshot; "AI Governance / Evidence" headline; 7+ scroll sections
- `/verticals` — Six regulated domains (Medical, Defense/CMMC, Nuclear, Legal, Financial, Government); expandable evidence packages per vertical
- `/primitives` — Deep-dive on the four IP primitives with example receipt structures and standards crosswalk
- `/about` — Brand statement + honest scope disclaimer

**Four GP IP Primitives:**
- CRTA-CR — Cryptographic Runtime Telemetry Attestation
- MIA-CR — Model Identity Attestation
- IAR-CR — Inference Authorization Receipt
- ACL-CR — Access Control Log

**Why separate artifact:** Described as a "product" by the user; distinct branding and purpose from guardian-qs (evidence viewer) vs. guardian-qs (chain builder/tool hub). Vertically agnostic — works for any regulated domain.

**Known fix:** Design subagent used unescaped apostrophes in single-quoted JS strings (e.g. `'Proves the model's...'`) in Primitives.tsx and Home.tsx — fixed by switching to double-quoted strings. Watch for this pattern if content is updated.

## Theme
- Background: deep navy (#0A0F1A range)
- Primary accent: electric cyan (#00D4FF) for "Evidence" headline, CTAs, receipt code labels
- Monospace for receipt names (CRTA-CR, MIA-CR, etc.)
- GUARDIAN POSSE® WRAPPER-AGNOSTIC IP positioning
- Honest scope disclaimer on /verticals and /about: "Not FDA-cleared. Not a medical device. Not legal counsel."
