# D3 — Example-app findings register (ready to fill)

A first-time-integrator review of the **Neurpac SDK example / reference
application**. This is an **empty register** keyed to the same onboarding steps as
D2; fill it once the real example app arrives. Do **not** invent findings now.

> **Scope boundary.** Enablement review only — not a certification, security audit,
> or performance benchmark of the example application.

## How to use

Try to **build, run, and understand** the example app as a first-time integrator.
For each obstacle or observation, add one row. Severity uses the fixed scale below.
Log AtomBeam answers in **D6**.

### Severity scale (fixed)

| Severity | Meaning |
|----------|---------|
| blocker | Example does not build/run, or is impossible to follow without help. |
| concern | Builds/runs, but a real integrator would likely trip on this. |
| note | Minor friction or improvement opportunity. |

### Review dimensions (prompts, not findings)

Build reproducibility · dependency/toolchain assumptions · clarity of the
encode/decode call flow · error handling shown vs. real-world needs · memory &
threading patterns demonstrated · how the codebook + key are wired · how closely the
example maps to a telemetry use case · what a first integrator must change to reuse
it.

## Register

| ID | Step (build/run/understand/reuse) | Finding | Severity | Why it matters | Suggested fix / question | Status |
|----|-----------------------------------|---------|----------|----------------|--------------------------|--------|
| _(empty — fill on example-app arrival)_ | | | | | | |

## Reusability assessment (fill after review)

- Can the example's call flow drop behind our `neurpac_codec.h` seam as-is? _(y/n + why)_
- What must change to drive it from a FreeRTOS task/queue? _(narrative)_
- Blockers: **0** · Concerns: **0** · Notes: **0** _(update on completion)_
