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

A follow-up audit refusal is not, by itself, permission to alter an admitted
candidate. Compare the audit's assumptions with the original qualification
contract before prescribing a repair to retained files.

**Why:** A completed Mac compilation was followed by a diagnostic refusal, and
inspection found that the diagnostic's policy was stricter than the builder's.
Changing the candidate merely to satisfy that mismatch could destroy valid
retained evidence without identifying the actual failed path.

**How to apply:** Repair and test the diagnostic separately; preserve the stage,
receipts and source pin. Keep compiled-output and source-entry admission policies
distinct, and report a precise failing path instead of declaring the build corrupt.

## Package-manager preflight refusals

A version-check refusal is not a failed dependency installation. Preserve that
receipt and use a separately recorded fresh attempt rather than forcing the
install-only resume protocol.

**Why:** The PATH-selected manager can be incompatible while the required version
already exists in the operator's cache. Changing global tools or Node would
broaden scope without establishing the cached manager's compatibility.

**How to apply:** Treat cached package metadata as a candidate only. Select its
explicit CLI using the existing Node, retain the normal runtime version gate,
and keep nested product scripts on that same manager. Never rewrite historical
phase evidence or silently replace the global package manager.
