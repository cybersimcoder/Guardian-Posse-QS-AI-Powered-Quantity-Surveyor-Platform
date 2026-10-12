---
name: Retained build recovery boundary
description: Why automated cache-preserving recovery stops at the dependency-install boundary.
---

Keep automated retained-stage recovery limited to a failed frozen dependency
installation. Recovery after compilation has begun needs a separately designed
and reviewed phase-evidence protocol, not an expansion of the install retry.

**Why:** Compilers and generators can change approved generated inputs and
produce declarations consumed by later targets. Step labels alone cannot prove
that retained outputs and source preimages form a coherent build. The earlier
manual field recovery does not establish a general automatic skip/restart rule.

**How to apply:** Preserve historical failure and completion evidence. If asked
to resume later compiler phases, scope exact per-phase input/output bindings and
explicit disposition of occupied outputs before implementing it. Do not delete
outputs, reinterpret historical success, or use a retry as installation authority.
