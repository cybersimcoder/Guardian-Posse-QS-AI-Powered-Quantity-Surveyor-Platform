---
name: Drizzle raw disjunction boundary
description: SQL grouping and real-database acceptance for project-scoped lifecycle updates.
---

Explicitly parenthesize raw SQL `OR` fragments used inside Drizzle `and()`,
or construct the disjunction with typed expression builders.

**Why:** The outer conjunction does not individually parenthesize a raw SQL
fragment. SQL precedence can let its second branch bypass project and pending
state restrictions, overwrite terminal records, and affect other projects.
An in-memory predicate interpreter can miss this even when its concurrency
and receipt tests pass.

**How to apply:** Test scoped bulk transitions against actual PostgreSQL with
different-project rows, preserved terminal results, and same-policy pending
rows. For lock acceptance, observe actual waiting PostgreSQL sessions rather
than relying on a fake transaction serializer or timing alone.

Disposable database acceptance must verify private local cluster custody and
the connected server's data directory before writes.

**Why:** A copied environment flag or a test-like database name cannot prove
that an inherited connection string points to a disposable server.

**How to apply:** Bind the runner marker, private filesystem root, connection
target, database name, and actual server metadata. Refuse mismatches before
schema setup, test fixtures, or cleanup writes.