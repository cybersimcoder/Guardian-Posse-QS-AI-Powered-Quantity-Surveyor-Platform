---
name: Package-manager runtime selection
description: Distinguish the Node runtime executing pnpm itself from runtimes selected for its child commands.
---

Verify both the package manager's interpreter and the actual build/qualification
process runtime. Selecting Node on PATH does not necessarily change the
interpreter embedded in an installed pnpm launcher.

**Why:** The workspace's pnpm executable used a fixed Node 20 shebang even when
Node 22 was first on PATH. Its engine warning described pnpm's interpreter,
not necessarily the runtime of child build commands.

**How to apply:** Use an explicitly verified Node executable for release
builders and qualification entrypoints, record the observed runtime, and inspect
launcher behavior before assuming PATH selected every process. In isolated
canonical checkouts, invoke test tooling through the package that actually
declares it; existing scripts alone do not prove that its binary is available
to a sibling package.

Replacing the managed workspace Node module can replace both the PATH runtime
and pnpm's fixed-shebang launcher; inspect both again after the environment
settles rather than keeping an ad hoc second pnpm installation.

**Why:** In this workspace, selecting the Node 22 module replaced the Node 20
pnpm launcher as well. A lifecycle check then rejected the old manager even
with a supported child Node, confirming the two observations are distinct.

**How to apply:** Observe the manager's lifecycle interpreter and the child
process separately. Retain a stale-manager negative control when changing
runtime selection; a supported child alone is not qualification.
