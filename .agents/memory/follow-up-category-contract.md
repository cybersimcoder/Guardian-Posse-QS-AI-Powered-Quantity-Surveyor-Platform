---
name: Follow-up category contract
description: Follow-up task category validation can differ from examples in the installed skill
---

Use the callback's validated category contract, not older examples that use
`feature`. Supported categories are `incomplete_scope`, `next_steps`,
`tech_debt`, `test_gaps`, `new_artifact` and `custom_analytics`.

**Why:** An installed skill example used a category rejected by the runtime
validator. The validation failure occurred before a suggestion was created.

**How to apply:** Prefer `next_steps` for deferred product work and `test_gaps`
for verification work. If validation rejects a future category, reconcile with
the returned contract rather than retrying the same input.