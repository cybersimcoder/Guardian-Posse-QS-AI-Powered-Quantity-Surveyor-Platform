---
name: JSON calendar-date validation
description: Generated Zod calendar dates require explicit normalization at JSON request boundaries.
---

Check the generated validator's actual input behavior for OpenAPI calendar-date fields. It can require JavaScript Date instances even though JSON requests necessarily contain strings.

**Why:** Real HTTP approval testing exposed valid YYYY-MM-DD requests being rejected before the human-approval checks. Object-only tests and passing typechecks did not detect the wire-format mismatch.

**How to apply:** Normalize a strict YYYY-MM-DD string before generated validation when required, reject impossible dates by comparing the normalized UTC calendar date with the original, and test actual HTTP JSON requests. Do not silently accept rolled dates or change historical document timestamps.
