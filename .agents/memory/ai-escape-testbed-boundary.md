---
name: AI escape testbed evidence boundary
description: Why local simulation results cannot prove a historical vendor breach was prevented or mutate a running security guard.
---

The OpenAI/Hugging Face-style defense case is a bounded, synthetic application-layer simulation. It must not be described as a reproduced vendor breach, proof of physical air-gap enforcement, or a universal “would have stopped the attack” claim. A historical run requires durable recorded evidence; a catalogue entry is not a tested gate.

**Why:** Local input checks do not establish what occurred on another organization's infrastructure, and an in-process egress-guard test can disable the real process-global guard when it uninstalls its test hooks.

**How to apply:** Execute guard-mutation checks in an isolated child without application credentials, store the actual report and seal outcome, and label unexecuted controls separately. When sharing a result, distinguish the specific tested path and date from deployment-wide or third-party conclusions.

Keep GitHub source, server-reported source fingerprints, and retained production executions as three separate evidence states.

**Why:** A matching declared-file digest is self-reported source metadata, not independent runtime attestation or proof that the deployed harness ran. A local or CI PASS cannot substitute for authenticated production execution.

**How to apply:** Requalify changed test inputs, compare the published fingerprint, then separately inspect the explicitly approved retained run. Unconfigured webhook policy must remain WARN; local qualification may use an explicitly labeled reserved test-only allowlist without changing production policy.