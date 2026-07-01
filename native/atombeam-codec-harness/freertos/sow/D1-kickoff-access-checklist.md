# D1 — Kickoff / access checklist

Everything Energration needs from AtomBeam to start the enablement engagement, and
what Energration commits to in return. Check items off at kickoff; unchecked items
are honest blockers, not assumptions.

> **Scope boundary.** Enablement + single-use-case integration only — not
> certification, production hardening, or paid-RTOS porting. The demonstrator runs
> under the FreeRTOS POSIX simulator on the build host.

## From AtomBeam — SDK & materials

- [ ] Neurpac SDK package (encode/decode libraries + headers) and its license terms.
- [ ] SDK documentation: API reference, integration guide, memory/threading model.
- [ ] Example / reference application that exercises the SDK.
- [ ] Test vectors or known-answer data (input → expected encoded/decoded output).
- [ ] Codebook artifact(s) and how they are provisioned/updated on a device.
- [ ] Key-custody guidance for any authentication/integrity tag (the demo uses a
      non-FIPS placeholder key; the real key must be delivered out-of-band).

## From AtomBeam — target & constraints

- [ ] Confirmed target RTOS + MCU/SoC family for the first integration (or explicit
      "simulator only for now").
- [ ] Toolchain expectations (compiler, C/C++ standard, freestanding vs hosted).
- [ ] Memory budget (RAM/flash) and any no-heap-after-init requirement.
- [ ] Any timing expectation and how it is to be measured (out of scope to *prove*
      here; needed to scope the next phase).

## From AtomBeam — access & contacts

- [ ] Named engineering point of contact + escalation path.
- [ ] Repository / artifact access (read for SDK, write path for integration branch).
- [ ] Cadence for questions (the D6 Q&A log is the running record).

## From Energration — commitments

- [ ] Reference integration seam (`neurpac_codec.h`) kept as the single swap point.
- [ ] First-integrator review of SDK docs → **D2**; of the example app → **D3**.
- [ ] Telemetry use-case integration per **D4**, demonstrated via **D5**.
- [ ] All findings and copy kept to the strict-honesty boundary above.

## Definition of "kickoff complete"

Kickoff is complete when the SDK package, its docs, the example app, and a confirmed
target (or explicit "simulator only") are in hand. Until then, D2/D3 stay empty
templates and D5 runs the reference backend behind the seam.
