---
name: VerigateIntegration.tsx copy reconciliation pattern
description: how the NeurPac Integration Testbed page's SDK/patent panels drift from source-of-truth files, and how to phrase mixed submitted/preparing patent lists
---

`VerigateIntegration.tsx` (VG-INTEG-001) hand-maintains two lists that silently drift from their source of truth:

- `SDK_FILES` describes `@workspace/neurpac-pcm/src/innovations.ts` by a hardcoded class count/name list ("All 8 PCM innovations..."). Check the file's own `// PCM-<roman>: <name>` header comments for the current count/names before trusting the page copy — it had drifted to 8 when the file actually had 10 (PCM-I through X).
- `GP_PATENTS` is a hand-picked subset of the full patent registry (`src/lib/patent.ts`) for "directly applicable to this page" — adding a new invention here means also fixing the section's prose (e.g. "the five inventions... filed 2026-07-07") when the new entry has a different `stage` (e.g. "preparing" vs "submitted"). Don't let the prose imply a uniform filing date across a stage-mixed list.

**Why:** these are copy-only mirrors of code (no shared import), so nothing breaks when they drift — it's a STRICT-HONESTY hazard, not a compile error. Same class of issue as `kojie-tools-category-counts.md`.

**How to apply:** whenever `innovations.ts` gains/removes a class, or a new invention becomes "directly applicable to VeriGate", grep this page's `SDK_FILES`/`GP_PATENTS` arrays and reconcile before considering the change done.

Same drift risk applies to internal `<Link href="...">` targets copy-pasted between these pages: `/rtos-gate` was typed twice (once in each spec page) when the real registered route is `/rtos` (see `App.tsx`). Always grep the target route in `App.tsx` before adding a cross-page link, not just assume a plausible slug.

`innovations.ts` docstrings also name real, citable cross-references worth mining for honest copy: e.g. PCM-I (Wear Oracle) and PCM-V (Evolution Engine) both explicitly "Extends US11422978B2" (the same patent VeriGate's codebook-auto-retraining language already cites); PCM-IV (PUF Key Manager) and PCM-VI (Geometric-Norm Chain Binding/NormBinder) both explicitly extend "CRTA Invention #01" in their header comments. These are genuine, grep-verifiable connections — but confirm with `grep -r NormBinder lib/verigate-edge` (or similar) whether the primitive is actually imported by the page's runtime package before calling it "built"; if not imported, it's "proposed" only.
