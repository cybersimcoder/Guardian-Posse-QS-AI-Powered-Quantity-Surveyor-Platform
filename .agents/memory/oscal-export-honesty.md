---
name: OSCAL readiness export (atombeam-grid)
description: How the NIST OSCAL component-definition export is generated, what it honestly claims, and the drift trap.
---

# OSCAL readiness export — atombeam-grid

`gen:oscal` (scripts/gen-oscal.ts) imports `src/data/readiness.ts` (the single
source of truth) and emits a NIST OSCAL **component-definition** (v1.1.2) to
`public/oscal/atombeam-cmmc-oscal.json` plus a summary to
`src/data/oscalExport.generated.json`. It maps the 14 CMMC families to 800-171
rev2 numbers and uses deterministic SHA-256-derived UUIDs.

**Honesty boundary (must hold):** the export is SELF-ASSERTED, FAMILY-LEVEL —
NOT an SSP, NOT per-practice, NOT validated by NIST oscal-cli in this env, NOT a
C3PAO assessment, and no control is exported at L4. Any UI/generator copy must
say so at the point of claim.

**Drift trap (this bit us once):** the export is a manual generation step, so it
is NOT auto-derived at render time. After ANY change to `readiness.ts`
(evidencedBy, notes, rungs, artifacts) the committed JSON would silently drift
from the on-screen posture.
**Why:** review caught the JSON still showing the old CA evidence set after
readiness.ts was edited but gen:oscal not re-run.

**Self-maintaining now:** `gen:oscal` runs automatically as a build prestep (the
atombeam-grid `build` script runs `gen:exports` = `gen:oscal && gen:whitepaper-pdf`
before `vite build`) AND in `scripts/post-merge.sh`, so the committed export
refreshes without a manual step. No byte-equality drift test exists because the
output is NOT byte-identical run to run (timestamps) — the auto-refresh is the
guard. Still re-run + commit manually if you want the fresh export before a build.

**Do not overclaim determinism:** UUIDs/structure are stable across runs, but
`published`/`last-modified`/`generatedAt` timestamps update every run, so output
is NOT byte-identical run to run. Do not write "byte-identical" or "cannot
drift" — use conditional wording ("mirrors the posture as of its last
generation; regenerate after any model change").

Wiring note: `machine-oscal-export` is a published machine artifact added to
`cmmc-ca.evidencedBy` but it does **not** promote CA's rung (stays L2) — drafts
and representations never promote a rung ("no artifact, no rung").
