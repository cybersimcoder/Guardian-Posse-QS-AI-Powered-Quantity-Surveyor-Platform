---
name: OPM + CRTA Chain + Formal Compliance Propagation
description: Three novel constructions added to verigate-edge; key design decisions and honesty constraints.
---

## Adversarial-Verifier Duality (Invention #06) — added in subsequent session

Three new Isabelle/HOL theorems added to `VTS_Properties.thy` §6, all sorry-free:
1. `vts_lift_factor` — repairing a hard-failed check multiplies T by ε^(−w_j/Σw)
2. `vts_adversarial_optimal` — adversary minimises VTS by failing the highest-weight check
3. `vts_dual_symmetry` — the adversary's optimal target = the verifier's highest-value fix

Runtime: `computeVtsSensitivity` in `opm.ts` — produces per-check gradient (passing checks)
or counterfactual lift factor (failing checks). Sorted by sensitivityValue desc; first
failing entry is the adversarial dual by theorem. Wired into every AttestationReceipt
under `checkSensitivity` (optional, part of SHA-256 digest).

Schema: `CheckSensitivitySchema` in `schemas.ts` BEFORE `AttestationReceiptSchema` (ordering
matters — forward references will fail). `checkSensitivity?: CheckSensitivity[]` on receipt.

Compliance manifest: `vts_lift_factor`, `vts_adversarial_optimal`, `vts_dual_symmetry` added
to `formal/compliance-manifest.json` with `runtimeAssertedProperties` updated.

---

## What was built

### 1. Outvoting-Prevention Monitor (OPM) — `lib/verigate-edge/src/opm.ts`
- Asserts Isabelle P3 theorem (`VTS_Properties.vts_severity_gate`) after every VTS computation
- For each hard-failed check j: asserts `confidence ≤ round(100 · ε_hard^(w_j/Σw)) + 1`
- +1 tolerance is conservative but principled: accounts for IEEE-754 double rounding on both sides
- Violation = security event (runtime diverged from formal spec), not a business-logic error
- Results go in `formalAssertions` field of every `AttestationReceipt` — part of the SHA-256 digest
- Patent disclosure: `patent-filing/inventions/05-opm-formal-monitor.md`

### 2. CRTA Chain Binding — `lib/verigate-contract/src/crta.ts`
- Optional `prevTag?: string` field on `CodewordTagInput` and `CodewordAttestation` schema
- When present: `tag_N = HMAC(key, {codebookId, version, bits, sequence, prevTag: tag_{N-1}})`
- Fully backward-compatible: existing calls without prevTag produce identical HMAC output
- Returns distinct checkId: `codeword.chain` (with prevTag) vs `codeword.roundtrip` (base only)
- Intelligence layer can distinguish base check from chain-bound check in the receipt

### 3. Formal Compliance Manifest — `formal/compliance-manifest.json`
- Maps DARPA metric IDs → Isabelle theorem IDs → runtime check families → receipt field names
- `receiptProvedProperties`: list of 3 always-applicable theorem IDs in every receipt
- `runtimeAssertedProperties`: P3 severity gate (the one that runs as OPM)
- Every receipt now carries `provedProperties: string[]` (3 theorem IDs, always)

## Schema changes (verigate-contract)
- `FormalAssertionResultSchema` added to `schemas.ts` (BEFORE AttestationReceipt — ordering matters)
- `AttestationReceipt` gains two optional fields: `provedProperties`, `formalAssertions`
- `CodewordAttestationSchema` gains optional `prevTag` field
- `CodewordTagInput` interface gains optional `prevTag` field
- All changes are backward-compatible (all optional); 292/292 tests pass

## Honesty constraints
- VTS formula is NOT claimed as novel (explicitly documented as classical in verifier.ts comment)
- P3 severity-gating property NOT claimed as novel (follows from convexity of log)
- OPM novelty claim: asserting a machine-proved theorem at runtime AND recording in a cryptographic receipt — the specific combination
- CRTA chain novelty: the iterative chain construction applied to codeword-layer attestation in a learned-codebook system
- No "Patent Pending" marker — inventions are disclosure-ready, not filed

## Weight function must stay consistent
`weightOf` in `verifier.ts` and `familyWeight` in `opm.ts` use the same logic:
`family = checkId.split(".")[0]; weight = p.weights[family] ?? p.defaultWeight`
If VtsPolicy weight structure changes, BOTH must be updated.
