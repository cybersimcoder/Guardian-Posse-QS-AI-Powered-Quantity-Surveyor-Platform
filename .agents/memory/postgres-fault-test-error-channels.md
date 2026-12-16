---
name: PostgreSQL fault-test error channels
description: Account for independent asynchronous driver errors in deliberate connection-loss fixtures.
---

Deliberate PostgreSQL session termination can reject the active query and later
emit a separate client error. A checked-out client's error is not necessarily
observable through the pool's idle-error event.

**Why:** A fault fixture can pass every data-integrity assertion while the test
runner correctly fails on an unhandled asynchronous disconnect. Awaiting only
the pool error can instead hang even though the transaction has already failed.

**How to apply:** In disposable connection-loss qualification, observe the
affected client's lifecycle as well as the transaction and applicable pool
events. Assert expected transport failures, settle asynchronous work before
cleanup, and keep zero unhandled errors as an acceptance criterion. Never
silence process-wide errors to make a fault test pass.
