---
name: Generated API date-time transport validation
description: Generated Zod Date validators may differ from HTTP ISO-string representations.
---

Check the generated validator's actual date-time representation before applying
it to query parameters or provider JSON. A valid OpenAPI date-time string can
still fail a generated validator that expects a JavaScript Date object.

**Why:** The workspace generator emitted Date validators for date-time fields
while requests and JSON responses correctly used ISO strings. Typechecking
alone did not catch the transport mismatch.

**How to apply:** Retain the OpenAPI contract and regenerate normally. Adapt
only the relevant validation boundary to validated ISO strings or explicit
Date coercion, preserving the generated non-date fields. Test actual wire
values; never hand-edit generated output or change all endpoints' date rules
to fix one integration.
