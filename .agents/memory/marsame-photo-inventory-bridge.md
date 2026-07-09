---
name: MARSAME photo-to-inventory AI bridge
description: How the guardian-qs MarsameEquipmentPlanner ingests AI-detected equipment/materials from project photos
---

The Equipment Planner (MarsameEquipmentPlanner.tsx) can generate a staged, editable inventory list from a project
photo via a single-model vision call (extractInventoryFromPhoto in visionAnalysis.ts), not the 4-agent numeric
consensus (analyzeImageWithTriad) — a variable-length item list has no meaningful cross-provider median, so
consensus math doesn't apply here the way it does for a single scalar measurement.

**Why:** the existing 4-agent triad pattern is built for one converging number; forcing a list of items through
that same "median across 4 agents" logic would silently drop or merge items with no honest way to reconcile
mismatched counts across providers. A single best-available provider (Grok vision fallback to GPT-5 vision) is
used instead, exactly like the extractPanoOcr pattern already in the codebase.

**How to apply:** AI-detected items are never written directly into the survey plan (`cart`). They land in a
separate `stagedItems` staging list requiring per-item human confirmation (and MARSSIM/MARSAME categorization
choice, since categorization needs RSO/HP judgment) before `confirmStagedItem` promotes them into the cart. If
you add another photo-derived feature to this codebase, follow the same staging-before-commit convention rather
than auto-populating a compliance-relevant data structure from unverified AI output.
