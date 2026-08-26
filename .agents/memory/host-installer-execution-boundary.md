---
name: Host-affecting installer execution boundary
description: Safety rules for any control plane that launches installers against the shared hub host.
---

An authenticated planning scope is not enough authority to mutate the hub. Host-affecting execution must be restricted to administrators, bound to the actual local platform and architecture, globally serialized per host, and claimed with a conditional persistent state transition. Cancellation must persist first and terminate the whole process group with bounded escalation. References must use a strict vault/KMS/environment grammar and must not travel as command-line values. Final activation must run across an out-of-process supervisor/cutover boundary when the control API is itself part of the runtime being replaced.

**Why:** Owner-only locking allows different users to launch conflicting installers against the same services and ports. Non-atomic queued-to-running transitions can launch work after cancellation, and killing only the shell parent can leave installer descendants running. A control process cannot safely start its replacement on its own occupied port, and a generic health probe can accidentally certify the old process.

**How to apply:** Use this boundary for package installers, provisioning jobs, and any future hub control plane that spawns host-mutating processes. Keep planning available more broadly if appropriate, but do not infer execution authority from plan ownership. Bind readiness evidence to the newly activated run/runtime identity rather than accepting an anonymous healthy port.