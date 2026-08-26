---
name: Host-affecting installer execution boundary
description: Safety rules for any control plane that launches installers against the shared hub host.
---

An authenticated planning scope is not enough authority to mutate the hub. Host-affecting execution must be restricted to administrators, bound to the actual local platform and architecture, globally serialized per host, and claimed with a conditional persistent state transition. Cancellation must persist first and terminate the whole process group with bounded escalation. References must use a strict vault/KMS/environment grammar and must not travel as command-line values.

**Why:** Owner-only locking allows different users to launch conflicting installers against the same services and ports. Non-atomic queued-to-running transitions can launch work after cancellation, and killing only the shell parent can leave installer descendants running.

**How to apply:** Use this boundary for package installers, provisioning jobs, and any future hub control plane that spawns host-mutating processes. Keep planning available more broadly if appropriate, but do not infer execution authority from plan ownership.