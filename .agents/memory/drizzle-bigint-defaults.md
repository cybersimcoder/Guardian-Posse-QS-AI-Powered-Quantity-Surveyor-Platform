---
name: Drizzle BigInt defaults
description: Avoid a schema-push serialization failure that TypeScript does not catch.
---

Use a SQL literal for PostgreSQL bigint defaults rather than a JavaScript BigInt default when the schema is managed by Drizzle Kit.

**Why:** Drizzle Kit 0.31.9 attempts to JSON-serialize snapshot defaults. A raw BigInt compiles successfully but breaks schema diffing; the command can print the exception without returning a failing exit status.

**How to apply:** Keep the column's intended bigint runtime mode, express its database default as SQL, and verify that disposable database bootstrap actually created required tables before treating tests as qualified.
