---
name: Pi-to-calculator data boundary
description: Evidence and measurement quality must remain separate when Pi telemetry supplies calculator inputs.
---

Signed Pi telemetry can supply operational calculations from observed counters, but a receipt establishes packet origin and integrity only. Nuclear survey calculators require a separate explicitly typed, unit-qualified instrument payload, and any prefill remains subject to human review rather than automatic clearance.

**Why:** The deployed Pi host collector measures hardware and interface diagnostics, not calibrated radiation values. Reusing a signed temperature or byte counter as a survey measurement—or presenting a signed reading as calibrated—would manufacture evidence the source does not provide.

**How to apply:** New adapters must specify measurement kind, exact units, time and instrument provenance before connection to a calculator. Reject unknown conversions (particularly CPM to dpm/100cm²); keep review criteria and regulatory authorization distinct from cryptographic receipt verification. For cumulative network counters, calculate rates only across the same node, boot and interface with monotonic counters.

An operator-imported survey dataset must not replace a prior import while its signed receipt is awaiting acknowledgement. Serialize import against signing/replay and reject a second submission until the first is acknowledged.

**Why:** A single protected local dataset slot can otherwise be overwritten between import and the next heartbeat, silently losing an operator's measurements while claiming they were queued.

**How to apply:** If extending survey import beyond one slot, use a durable per-import queue whose entries remain immutable until verified acknowledgement; never rely on the most recent filename alone as delivery evidence.

A regulatory calculation record may bind an operator's citation, site-basis reference, selection rationale, typed inputs, and server-recomputed result without certifying any of those source assertions. An immutable digest proves record consistency, not source approval or release authority.

**Why:** A DCGL screening comparison can be mathematically reproducible while the actual site-specific DCGL document, its approval, and the measurement quality remain unverified. Treating the receipt as a regulatory decision would re-create the missing regulation-to-calculator link as a false claim.

**How to apply:** Keep operator-declared source context visibly pending independent document custody and human review; preserve law-versus-guidance distinctions and never promote a single-point comparison to survey-unit status, dose determination, or release.