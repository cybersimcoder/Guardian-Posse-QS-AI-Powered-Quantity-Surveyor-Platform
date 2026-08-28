---
name: Deployment runtime Node path
description: Autoscale artifact service runners may not inherit the Nix build PATH even when the deployment image contains Node.
---

For artifact services whose autoscale runner has a minimal `PATH`, resolve Node during the publish build and create a stable, ignored runtime link. Invoke a committed launcher through an absolute system shell, derive the repository root from the launcher's own path, and execute the runtime link and entrypoint by absolute path.

**Why:** The autoscale artifact supervisor may be unable to resolve either `pnpm` or `node` even though both existed during the build, and its working directory is not a safe launch contract. Runtime scanning or cwd-relative lookup failures can prevent the port from opening; repeated `/api` 500s are then proxy fallback responses because no listener exists.

**How to apply:** Create the stable Node link in the build hook (not by runtime discovery), ignore it in source control, launch through `/bin/sh`, and test from outside the workspace with a stripped `PATH` on an isolated port. If the link is absent, fail immediately and log the cause rather than scanning `/nix/store`.