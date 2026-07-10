---
name: Energration/AtomBeam legal-risk rebrand
description: How the Guardian Posse monorepo removed partner branding from front-facing marketing pages while keeping internal identifiers.
---

Legal-risk rebrand: removed all Energration and AtomBeam brand references from front-facing marketing pages across every artifact (atombeam-grid, kojie-tools, kojie-talent-scout, guardian-qs), leaving internal code identifiers alone.

**Why:** legal directive to eliminate any implication of partnership/endorsement with Energration; internal identifiers (e.g. `AtomBeamStatus` type, `ATOMBEAM_STATUS_META`, `atomBeamStatus` field, `abcodec`/`atombeamAdapter` internals, patent-filing/native/formal/docs/ARCHITECTURE.md/replit.md/customers.md/darpa/testbed) were explicitly out of scope and left untouched.

**How to apply:**
- Use word-boundary regex (`\bAtomBeam\b`, `\bEnergration\b`) to separate human-facing prose/wordmarks from camelCase/internal identifiers — camelCase matches are code, not copy.
- Brand references leak into more places than page copy: check comment headers/docstrings referencing "AtomBeam team page", cross-artifact sibling-product cards (kojie-tools/kojie-talent-scout/guardian-qs all linked to the atombeam-grid sibling with partner framing), footer "in partnership with" links, and **downloadable asset filenames** (e.g. `AtomBeam_SSP_DRAFT.docx` packet files served from `public/packets/` — rename the actual files on disk AND every href referencing them, or you get 404s).
- A dedicated partner wordmark component (`EnergrationWordmark.tsx`) existed in both atombeam-grid and kojie-tools — grep for importers before deleting, since duplicates can exist per-artifact.
