---
name: NeurPac→Nucleus rename resolution
description: Patterns needed to keep the NeurPac→Nucleus rename from breaking TypeScript and tests. Read before touching lib/neurpac-pcm or atombeam-grid page smoke tests.
---

## Backward-compat type aliases in types.ts
`lib/neurpac-pcm/src/types.ts` defines `NucleusSourceBlock`, `NucleusCodeword`, `NucleusSdkMinimal` as the primary names.
It also exports `NeurPacSourceBlock`, `NeurPacCodeword`, `NeurPacSdkMinimal` as type aliases so internal files (orchestrator.ts, innovations.ts, toben-adapter.ts, analogDigitalNormBridge.ts) that still reference the old names compile without changes.

**Why:** those internal files use AtomBeam-facing interface names; renaming them requires testing that the Toben adapter still compiles, which was deferred.

**How to apply:** when eventually updating those internal files, remove the aliases from types.ts. Until then, both sets of names are valid exports.

## index.ts orchestrator re-export
`lib/neurpac-pcm/src/index.ts` re-exports the orchestrator class as both names:
```
NeurPacPCMOrchestrator as NucleusPCMOrchestrator,
NeurPacPCMOrchestrator,   // backward-compat
```
The class in `orchestrator.ts` is still called `NeurPacPCMOrchestrator` internally.

## Page smoke test filenames must match page component filenames
When `src/pages/NeurPac*.tsx` was renamed to `Nucleus*.tsx`, the corresponding `src/pages/__tests__/NeurPac*.smoke.test.tsx` files must also be renamed.
The import inside each test also changed (`../NeurPacC2Demo` → `../NucleusC2Demo`).

## testbed directory rename
`testbed/neurpac-harness/` was renamed to `testbed/nucleus-harness/`.
`src/services/verigateTelemetryFixture.drift.test.ts` hardcodes the canonical path — it must match the directory name.
The README and memory file at `.agents/memory/neurpac-harness.md` were updated in lockstep.

## CRTA chain identifiers — do NOT rename
Strings like `"neurpac-c2-ref-v1"`, `"neurpac-c2-crta-bundle/v1"`, `"neurpac-gcq-field-v1"`, `sha256hex("neurpac:c2-ingest:...")` are AtomBeam protocol identifiers embedded in existing attestation chains. They must NOT be renamed — doing so breaks CRTA chain verification of existing records.

## Package names vs directory names
- `lib/neurpac-pcm/` directory kept (pnpm uses `name` in package.json, not dir name)
- `lib/neurpac-sdk/` directory kept
- `package.json` names: `@workspace/nucleus-pcm` and `@guardian-posse/nucleus-sdk`
