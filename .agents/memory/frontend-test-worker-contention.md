---
name: Frontend test worker contention
description: Import-smoke timeout diagnosis in the multi-artifact workspace.
---

Bound frontend test worker parallelism when many managed application workflows are running.

**Why:** Default suite fan-out exhausted shared resources and caused otherwise passing module-import smoke tests to exceed their timeout. The identical affected files passed with two workers, without changing assertions or application code.

**How to apply:** Inspect failures before changing code. For import-time resource contention, use a bounded worker count such as `--maxWorkers=2` and a realistic import timeout. Preserve assertion failures and separately disclose any unresolved hanging suite; a successful narrower run is not an all-tests pass.
