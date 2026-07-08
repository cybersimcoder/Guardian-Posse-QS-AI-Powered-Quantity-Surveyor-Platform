# Invention Disclosure #51 — Analog-Digital Norm Bridge (ADNB, PCM-XXVIII): Binding a Continuous Interpolation Coordinate's Discrete Rung Into an Existing Digital Norm-Binding Chain

> Source-of-truth disclosure. Filing packet in `applications/51-adnb-analog-digital-norm-bridge.md`.
> Honesty rules: claim the specific optional, non-invasive extension of one existing digital
> norm-binding material builder with a deterministic discrete-rung derivation from one existing
> analog interpolation coordinate — not analog-to-digital conversion, or norm binding, in the
> abstract.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC
- Conception: 2026-07-08; reduction to practice: live in `lib/neurpac-pcm/src/analogDigitalNormBridge.ts`
- Status: preparing (not yet filed)

## Field
PCM (phase-change-memory) codec attestation: composing an existing digital norm-binding CRTA
material builder with an existing analog interpolation-coordinate codec.

## The problem — the analog path commits nothing to any chain
Two PCM innovations in this portfolio already exist and never talk to each other:
- **PCM-VI NormBinder** binds a discrete source block's Hamming weight into CRTA chain material,
  so drift in a digitally-encoded block's norm is caught by chain verification.
- **PCM-VII AnalogCodec** interpolates a source block into a continuous resistance-state
  coordinate — a bracket pair plus an `alpha` value quantized to one of `mlcLevels` discrete
  rungs (`AnalogCodeword.quantizedAlpha`) — but that coordinate is never passed to any HMAC/CRTA
  builder anywhere in the codebase. `AnalogCodeword` has no `crtaTag` field.

A verifier who checks only the digital NormBinder chain has zero visibility into whether the
`quantizedAlpha` an encoder reports for a block is the value that was actually used to
interpolate it — the one piece of state that determines what `analogDecode` reconstructs commits
nothing.

## The construction
### Deterministic bounded rung derivation
    levelIndex = round(quantizedAlpha * (mlcLevels - 1)), clamped to [0, mlcLevels - 1]

### Optional, non-invasive material extension
    buildAdnbMaterial(codeword, normBinding, prevTag)          == NormBinder.buildCRTAMaterial(...)
    buildAdnbMaterial(codeword, normBinding, prevTag, analog)  == above + {analogLevel, analogLevels, analogBracket}

When no `AnalogCodeword` accompanies a block, the material is byte-identical to
`NormBinder.buildCRTAMaterial`'s own output — this is a pure additive extension, not a
modification, the same non-invasive-composition pattern as WRCG (#44) and PKPI (#48).

### Formal properties (proved, Isabelle/HOL, no sorrys)
**ADNB.1 (level boundedness):** for any `quantizedAlpha` ∈ [0,1] and `mlcLevels` ≥ 1, the
un-clamped `round(quantizedAlpha * (mlcLevels - 1))` already lies in `[0, mlcLevels - 1]` — a real
analytic fact, not merely an artifact of the implementation's defensive clamp.

**ADNB.2 (quantization step bound):** for `mlcLevels` ≥ 2, the standard round-to-nearest error
bound gives `|alpha - quantizedAlpha| ≤ 1 / (2·(mlcLevels - 1))` — a verifier who independently
recomputes `alpha` from a decoded block can bound how far a committed rung is permitted to sit
from the true coordinate.

**ADNB.3 (non-invasive extension):** stated as a direct structural consequence of the material
builder's key set/order (see Honesty note below), not given a separate Isabelle theorem.

## Embodiments
- **Analog-optional chains.** A CRTA chain can mix blocks that do and do not carry an analog
  companion; only blocks with a companion gain the extra bound.
- **Verifier-side quantization audit.** A verifier holding an independently measured `alpha` uses
  `withinQuantizationBound` to flag an implausible `quantizedAlpha` before it is ever chained.
- **Extension to N-ary interpolation.** The same rung-derivation generalizes to any fixed
  `mlcLevels` resolution, though this disclosure claims the single-coordinate (bracket, alpha)
  construction as reduced to practice.

## What is claimed
(1) A deterministic, provably bounded discrete-rung derivation from a continuous quantized
interpolation coordinate and its resolution parameter. (2) An optional, structurally additive
extension of an existing digital norm-binding CRTA material builder that is byte-identical to the
unmodified builder's output when no analog companion is supplied. (3) ADNB.1/2 formal properties
(proved). Not claimed: analog-to-digital PCM interpolation itself, or Hamming-weight norm binding
in the abstract — only this specific rung-derivation-and-optional-binding composition of PCM-VI
and PCM-VII.

## Honesty / scope note
ADNB.1/2 proved in `formal/LeapB/AnalogDigitalNormBridge_Properties.thy` (Isabelle/HOL, no
sorrys); ADNB.3 (non-invasive extension) is stated as a direct structural consequence of the
material builder's definition and is documented in the TypeScript source rather than given a
separate Isabelle theorem, the same convention used for PKPI.3. Isabelle absent from the
deployment image; source-audited via `proofs:check` (see `formal-proofs-honesty-gate`
convention), pending kernel confirmation. Live in
`lib/neurpac-pcm/src/analogDigitalNormBridge.ts`. This composes two existing primitives; it does
not claim new hardware access, on-target execution, or RTOS certification. "Analog resistance
state" means whatever `PCMGeometricCard.analogEncode()` returns from the caller's enrolled or
surrogate PCM card. This module is browser-safe (no node:crypto).
