---
name: Deployment runtime Node path
description: Autoscale artifact service runners may not inherit the Nix build PATH even when the deployment image contains Node.
---

For artifact services whose autoscale runner has a minimal `PATH`, a build-created Node symlink is only a preferred hint: validate it by execution because its Nix target may be absent in the runtime image. Invoke a committed launcher through an absolute system shell, derive the repository root from the launcher's own path, and keep a bounded `/nix/store/*-nodejs-*/bin/node` fallback.

**Why:** The autoscale artifact supervisor may have no `pnpm`, no system `node`, and no build-image Nix target even when the symlink survives; its working directory is also not a safe contract. Any lookup failure prevents the port from opening, so repeated `/api` 500s are proxy fallback responses.

**How to apply:** Launch through `/bin/sh`; validate each Node candidate with `--version`; use only a targeted Node-package glob rather than a full-store scan; and test from outside the workspace with a stripped `PATH`, including a deliberately dangling build-time link.