---
name: NeurPac C2 demo verifyPayload API drift
description: verifyPayload()/VerifierConfig/PayloadEnvelope real signatures vs. a stale ad-hoc call shape that only type-checked as `any`-ish inline object literals.
---

`@workspace/verigate-edge`'s `verifyPayload(envelope: PayloadEnvelope, cfg?: VerifierConfig): VerifyResult`
takes exactly two positional args and returns `{ receipt, timing }` — the verdict is
`result.receipt.verdict` (lowercase `"verified"|"caveated"|"rejected"` per `VerdictSchema`
in `@workspace/verigate-contract`), not `result.verdict` and not uppercase.

`PayloadEnvelope` (verigate-contract schemas.ts) shape: `{ payloadId, codebook: {id,
version, sourceNode}, schemaId, decodedAt, data, decodedBytes?, codeword?: {keyId, bits,
sequence, tag, prevTag} }`. It does NOT have flat fields like `codebookId`/`bits`/
`crtaTag`/`decodedPayload`/`payloadSchema` at the top level — that flat shape was a
stale/never-real API a demo page had drifted onto (only discoverable because someone
finally added real TS types and `tsc` caught the mismatch as 4 distinct errors: unknown
prop, missing `.verdict`, missing `codebookId/version/sequence` on a server-response type,
and a noImplicitReturns violation in the same file).

`VerifierConfig` needs `codebooks: Record<id,{versions}>`, `schemas: Record<id,SchemaSpec>`,
`codewordKeys?: Record<keyId,hexKey>`, `vts: VtsPolicy` (use `DEFAULT_VTS` export), and
`fastPathBudgetMicros`. A demo using a codebookId/schemaId not in the shared
`DEFAULT_CONFIG` registry (registry.ts) must build its own scoped `VerifierConfig`.

**Why:** ad-hoc envelope/config object literals silently became `any` once the call was
untyped, so the demo "worked" while forging a verdict client-side that never actually
exercised the real edge-verifier checks (codebook/schema/range/codeword-roundtrip). Fixing
the types wasn't just cosmetic — it fixed a real evidence gap in a STRICT-HONESTY project.

**How to apply:** if you see a `verifyPayload(...)` call with a `{envelope, config,
prevCrtaTag}` wrapper object or reads of `.verdict` in uppercase, it's using the stale API —
rebuild the call against the real `PayloadEnvelope`/`VerifierConfig` types in
`@workspace/verigate-contract`/`@workspace/verigate-edge`, don't just cast to make `tsc`
quiet. Reference-correct usage: `artifacts/atombeam-grid/src/data/atombeamAdapter.ts`
(`buildPayloadEnvelope`) and the fixed `NeurPacC2Demo.tsx` `encodeFrame()`.
