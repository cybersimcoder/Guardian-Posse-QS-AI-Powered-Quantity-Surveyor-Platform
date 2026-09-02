# GATED — blocked on Nucleus runtime integration

This harness runs end-to-end **today** on **synthetic** data with a **surrogate
codec** (a zstd trained dictionary standing in for a learned codebook). That is
enough to exercise and validate every measurement stage and the report/telemetry
format — but the items below cannot be truthfully measured for **Nucleus** until
runtime integration provides access or confirmation. Until then, anything depending on them
is labeled *designed/illustrative, not proven*.

## Hard dependencies on runtime integration

| # | Gated item | Why it's blocked | What unblocks it |
|---|------------|------------------|------------------|
| 1 | **Nucleus encode/decode/codebook integration** | The codec here is a zstd surrogate. | Nucleus runtime implementing the `SurrogateCodec` interface in `harness/codec.py`. |
| 2 | **Codebook reproducibility / determinism** | Whether identical data + starting frame regenerate an identical codebook is runtime-specific. | Confirmation that codebook generation is deterministic, plus the starting-frame input. |
| 3 | **Codebook convergence semantics** | "First usable codebook", refresh triggers, and rollback require runtime behavior. | Per-iteration codebook state and refresh/rollback hooks. |
| 4 | **Silent wrong-decode (false-accept) risk** | The surrogate rejects a codebook mismatch outright; runtime behavior under wrong context is unknown. | Decoder introspection: does a wrong context fail obviously, or produce plausible-but-wrong output? |
| 5 | **Control-context experiment** | Whether authorized external context affects codebook selection / starting-frame / decode requires runtime behavior. | A context-control surface. |
| 6 | **Adversarial knowledge-reduction coefficients** | The per-fluency-tier coefficients in `harness/adversarial.py` are assumptions. | A measured known-plaintext / chosen-payload campaign against the real codec. |

## Environment / program gating

- **Real corpora** (Link-16/JREAP captures, real MAVLink) — currently synthetic surrogate frames.
- **Target edge/MCU hardware** for any fielded "~1 ms" claim — current timing is measured-on-host.
- **Controlled data handling (CUI/classified)** if required by DARPA/partner — separate enclave, access control, keyed audit (HMAC) instead of unkeyed hash-chain.

## Honesty rule

Every figure this harness emits on synthetic/surrogate inputs is **illustrative of
the harness**, not a Nucleus performance or security claim. The report carries this
banner on its first page and the adversarial section. Do not strip those labels.
