# D6 — Consolidated enablement / Q&A package

The single hand-off document that ties the engagement together: what was delivered,
how to reproduce it, the running Q&A log with AtomBeam, and the honest open
questions that gate the next phase.

> **Scope boundary.** Enablement + single-use-case integration only — not
> certification, production hardening, or paid-RTOS porting. The demonstrator runs
> under the **FreeRTOS GCC/POSIX (Linux) simulator port on the build host**, uses a
> **reference** codec (not AtomBeam Neurpac), and a **non-FIPS demo** CRTA key.

## What was delivered

| Item | Status | Evidence |
|------|--------|----------|
| First-integrator SDK-doc review | Register ready to fill on SDK arrival | [D2](./D2-doc-gap-register.md) |
| First-integrator example-app review | Register ready to fill on app arrival | [D3](./D3-example-app-findings-register.md) |
| Telemetry integration plan | Filled | [D4](./D4-telemetry-integration-plan.md) |
| Runnable FreeRTOS telemetry demonstrator | **Builds & runs (PASS)** | [../README.md](../README.md), `make gate` → `freertos_sim` gate |
| Portability constraint notes | Filled | [../PORT_NOTES.md](../PORT_NOTES.md) |

## Reproduce everything

```bash
# host boundary gate + the FreeRTOS demonstrator, one command:
cd native/atombeam-codec-harness && make gate
# demonstrator alone:
cd native/atombeam-codec-harness/freertos && make run
```

Requires `make`, `gcc`/`g++`, and pthreads (present on this host). `make gate`
publishes the report to the web app (`/rtos`), so the page cannot drift from the run.

## "Set up for success" — what drops in on SDK arrival

1. Implement `neurpac_codec.h` against the real SDK (`neurpac_codec_sdk.c`), relink.
   The FreeRTOS tasks/queue/demonstrator do not change.
2. Replace the demo codebook + non-FIPS key with the real, out-of-band-delivered
   artifacts (held in the backend/integration layer, never in the codec core).
3. Fill D2 and D3 during the first-integrator review; log answers in the Q&A below.

## Q&A log (running)

| # | Date | Question to AtomBeam | Source | Answer | Status |
|---|------|----------------------|--------|--------|--------|
| _(empty — populate during engagement; link back to D2/D3 rows)_ | | | | | |

## Honest open questions (gate the next phase)

- Confirmed **target RTOS + MCU** for the first on-target integration?
- Memory budget and any **no-heap-after-init** requirement for the target build?
- Real **CRTA key custody** mechanism (the demo key is non-FIPS placeholder)?
- **Codebook** provisioning/update model on a device?
- If timing matters: how is it to be **measured on hardware** (not provable here)?

## Boundary restatement (for the record)

Nothing in this package is represented as running on target hardware, as a timing or
footprint proof, or as certified/safety-qualified for any vertical. The next phase —
on-target compile, scheduler execution, conformance, and WCET/footprint measurement
— proceeds under separate written validation per deployment.
