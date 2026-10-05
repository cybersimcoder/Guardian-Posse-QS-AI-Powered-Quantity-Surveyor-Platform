---
name: API date validation boundary
description: Raw PostgreSQL timestamp strings, generated Date validators, and ISO JSON need explicit boundary conversion.
---

Convert raw database timestamps and validated ISO request strings into Date objects before using generated response/body validators; serialize them to ISO JSON at the HTTP boundary.

**Why:** The API generator emits Date validators for date-time fields, while the project’s raw-query PostgreSQL parser retains timestamp text. Both a correct query result and a correct ISO request can otherwise fail schema validation. A successful storage test alone does not prove the HTTP contract.

**How to apply:** Validate incoming date syntax and business bounds first, adapt only date fields for generated validation, and test the serialized HTTP response against actual disposable PostgreSQL results rather than timestamp-only mocks.