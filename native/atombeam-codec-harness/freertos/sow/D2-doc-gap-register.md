# D2 — SDK documentation-gap register (ready to fill)

A first-time-integrator review of the **Neurpac SDK documentation**. This is an
**empty register**: the columns and severities are fixed so gaps are recorded
consistently once the real docs arrive. Do **not** invent findings against docs we
do not yet have.

> **Scope boundary.** Enablement review only — not a certification or security audit
> of the SDK or its documentation.

## How to use

For each documentation gap found while trying to integrate the SDK as a first-time
integrator, add one row. Severity uses the fixed scale below. Close the loop by
logging the AtomBeam answer in **D6** and setting *Status*.

### Severity scale (fixed)

| Severity | Meaning |
|----------|---------|
| blocker | Cannot integrate without this; work stops until answered. |
| concern | Can proceed with an assumption, but risk if the assumption is wrong. |
| note | Minor friction, clarity, or nice-to-have. |

### Topic checklist (prompts, not findings)

Review at least these areas and open rows where the docs fall short: build &
toolchain setup · API surface & error model · memory model (heap vs static) ·
threading/reentrancy & RTOS task usage · codebook provisioning/update · key custody
& integrity tag · versioning/compatibility · test vectors / known-answer data ·
porting to a target RTOS.

## Register

| ID | Area | Gap (what's missing/unclear) | Severity | Impact on integration | Proposed resolution | Status |
|----|------|------------------------------|----------|-----------------------|---------------------|--------|
| _(empty — fill on SDK-docs arrival)_ | | | | | | |

## Summary (fill after review)

- Blockers: **0** · Concerns: **0** · Notes: **0** _(update on completion)_
- Overall readiness of the docs for a first-time integrator: _(narrative)_
