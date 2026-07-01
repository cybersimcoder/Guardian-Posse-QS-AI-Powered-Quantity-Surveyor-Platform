# Atombeam Neurpac SDK Enablement — SOW deliverable package

Review-ready deliverables for the Neurpac SDK Enablement Statement of Work: (a)
review the SDK docs + example app from a first-time-integrator stance, and (b)
integrate Neurpac into **one** concrete RTOS use case (telemetry) to produce a
**runnable demonstrator**.

> **Scope boundary (on every deliverable).** This engagement is **enablement +
> single-use-case integration** — *not* certification, *not* production hardening,
> *not* paid-RTOS porting, and *not* integration of AtomBeam's proprietary Neurpac
> codec before it is supplied. The runnable demonstrator runs under the **FreeRTOS
> GCC/POSIX (Linux) simulator port on the build host** — never "runs on target" or
> "certified." It uses an in-repo **reference** codec (not Neurpac) and a **non-FIPS
> demo** CRTA key until the real SDK arrives.

| # | Deliverable | State | Where |
|---|-------------|-------|-------|
| D1 | Kickoff / access checklist | Ready to fill on kickoff | [`D1-kickoff-access-checklist.md`](./D1-kickoff-access-checklist.md) |
| D2 | SDK documentation-gap register | Template, keyed to onboarding | [`D2-doc-gap-register.md`](./D2-doc-gap-register.md) |
| D3 | Example-app findings register | Template, keyed to onboarding | [`D3-example-app-findings-register.md`](./D3-example-app-findings-register.md) |
| D4 | Telemetry integration plan | **Filled** (drives the demonstrator) | [`D4-telemetry-integration-plan.md`](./D4-telemetry-integration-plan.md) |
| D5 | Runnable demonstrator + build/run notes | **Built & runs** | [`../README.md`](../README.md) + [`../PORT_NOTES.md`](../PORT_NOTES.md) |
| D6 | Consolidated enablement / Q&A package | **Filled** | [`D6-enablement-qa-package.md`](./D6-enablement-qa-package.md) |

D2 and D3 are deliberately **empty registers** ready to fill the moment the real
SDK + example app arrive — the columns and severities are fixed so findings are
recorded consistently, not invented now against material we do not yet have.
