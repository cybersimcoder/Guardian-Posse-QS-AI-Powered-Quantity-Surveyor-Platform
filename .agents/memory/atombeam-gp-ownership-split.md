---
name: AtomBeam vs GP ownership + brand boundaries
description: Corrected ownership: guardianposse-grid is GP's own PCM^RTOS product. NeurPac is AtomBeam's codec brand (third-party integration). Brand guard rules and directory legacy.
---

## Core ownership facts (corrected 2026-08-08)

- **`artifacts/atombeam-grid`** is **GP's own** PCM^RTOS grid product.
  - The directory name `atombeam-grid` is a legacy artefact from the original AtomBeam codec demo.
  - The live artifact now serves at `/guardianposse-grid/` (confirmed in artifact.toml).
  - "AtomBeam" must NOT appear as user-visible rendered text in this artifact or any GP artifact.
  - The grid integrates NeurPac as a third-party codec partner — NeurPac pages there are legitimate.

- **NeurPac** is AtomBeam's codec brand. GP integrates it as a vendor, not a GP product.
  - `@workspace/neurpac-pcm` import paths are fine anywhere.
  - "NeurPac" as a user-visible label must not appear in pure GP artifacts (guardian-qs, guardian-crm, verified-legal-ai, kojie-tools, kojie-talent-scout, ai-governance-evidence, forward-plan-engine).
  - "NeurPac" in the grid (guardianposse-grid) is OK as it's the codec integration context.

- **VeriGate / relay / audit / KISS / ARCS / Nucleus** — GP's own IP.

## Brand guard rules

Check script: `scripts/check-atombeam-brand.sh`
Test script: `scripts/test-atombeam-brand-guard.sh`
Workflows: `atombeam-brand-guard`, `atombeam-brand-guard-test`

Four checks:
1. `AtomBeam` (exact case) in rendered content of any GP artifact → FAIL unless `atombeam-brand-ok`
2. `atombeam` (lowercase) in CSS className attrs or CSS selectors → FAIL unless `atombeam-brand-ok`
3. `NeurPac` in rendered content of pure GP artifacts (not the grid) → FAIL unless `neurpac-brand-ok`
4. `Sovereign Composer™` (with ™) in any GP artifact → FAIL unless `sovereign-composer-tm-ok`

## Directory alias
- `_BRAND_GUARD_ATOMBEAM_GRID_SRC` overrides `artifacts/atombeam-grid/src` in test runs
- `_BRAND_GUARD_FPE_SRC` overrides `artifacts/forward-plan-engine/src` (added 2026-08-08)

## What was cleaned up (2026-08-08)
- `hub.tsx` tagline "AtomBeam codec" removed → "sovereign hardware governance platform"
- `hub.tsx` + `ProjectChainModel.tsx` href `/atombeam-grid/` → `/guardianposse-grid/`
- `DocIntelligenceBridge.tsx` SOP scope text updated to `guardianposse-grid`
- `LeadPipeline.tsx` CRM source key `atombeam:` renamed to `gp-grid:`
- `App.tsx` PostHog identifier `"atombeam-grid"` → `"guardianposse-grid"`
