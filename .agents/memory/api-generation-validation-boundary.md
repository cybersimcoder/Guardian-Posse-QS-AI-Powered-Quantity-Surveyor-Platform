---
name: API generation and parallel validation
description: Avoid misleading validation failures while shared generated API outputs are being replaced.
---

Do not regenerate the shared API outputs while other checks consume their live
directories. Treat missing generated modules during an incomplete generation as
an unavailable prerequisite, not proof that unrelated product imports broke.

**Why:** Orval cleans its output before rejecting an invalid external reference
or schema. Concurrent builds and tests can then fail across many products even
though the caller changed only one API contract. Rebuilding types before a
successful generation does not recover the missing source.

**How to apply:** Validate the complete contract before starting generation.
Require successful generation and library declaration rebuilding before dependent
checks. Prefer staged/atomic generation when hardening the pipeline.

After rebasing, installed workspace links and emitted library declarations are
separate prerequisites even when API regeneration produces no tracked changes.

**Why:** Correct generated source can coexist with stale declarations and
unlinked dependencies added on main. Missing-export or missing-module errors
therefore do not by themselves justify deleting an API or changing its contract.

**How to apply:** Restore lockfile-declared dependencies and rebuild library
declarations before interpreting dependent typecheck failures as source defects.
