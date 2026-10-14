---
name: Disposable governance stream key
description: How parallel test workers keep a shared disposable governance chain deterministic without weakening audit-key tests.
---

When parallel test workers append to one disposable governance stream, they must use one explicit test-only key for that stream. Do not solve this by exporting a suite-wide audit signing key.

**Why:** Worker scheduling can interleave governance rows signed under different per-worker audit environments, making an intact chain intermittently fail verification. A global suite key prevents that but invalidates tests that must prove audit signing is dormant when no key exists.

**How to apply:** Keep the production path on the normal audit-key authority. Only when the disposable-database test marker is active, pass the shared test key explicitly to both governance-stream append and verification operations.

Concurrent workspace validation must not share a disposable PostgreSQL TCP
listener. Use private per-invocation socket custody and verify the connected
database's actual data directory before schema writes.

**Why:** Broader completion checks can start alongside other test runners. A
fixed loopback port can block startup; falling back to an existing listener
could instead mutate the wrong database. A disposable name alone is not proof
of database custody.

**How to apply:** Keep startup failures visible, preserve the test exit status
through cleanup, and retain the temporary cluster if its server cannot be
stopped. Never repair a test startup failure by stopping an unrelated database.