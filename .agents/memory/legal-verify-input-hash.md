---
name: Legal verify input-hash identity
description: Why the replay-identity input hash must be derived from a run's stored effective config, not module-level defaults.
---

# Reproducibility input-hash identity (legal verify engine)

Any hash used as a *replay/reproducibility identity* must be computed from the
effective config of the specific run, and recomputed on replay from that run's
STORED config — never from current module-level default constants.

**Why:** Hashing module defaults broke auditability two ways: (1) a run recorded
under a per-call override stored an identity that did not reflect the override;
(2) replay recomputed identity against current defaults, so any later drift in a
default (model id, prompt version, temperature, engine version) would falsely
mark previously-recorded runs as non-reproducible. A reproducibility claim that
silently changes when unrelated defaults move is not honest.

**How to apply:** `computeInputHash(question, jurisdiction, cfg)` takes an
explicit `InputHashConfig` (engineVersion, modelId, draftPromptVersion,
verifyPromptVersion, draftTemperature, verifyTemperature). Recording passes the
run's effective config (live: per-call overrides; curated: curated identity +
null temps). Replay and batch-stability paths recompute from the original run's
stored columns. Keep the config arg REQUIRED so no call site can silently fall
back to module defaults. When adding a new reproducibility-relevant config field,
add it to `InputHashConfig` and extend the identity-contract test matrix.
Temperature columns are `doublePrecision` (drizzle returns `number | null`), so
no string coercion is needed.
