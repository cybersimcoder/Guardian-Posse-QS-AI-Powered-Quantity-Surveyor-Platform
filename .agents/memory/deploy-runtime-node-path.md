---
name: Deployment runtime Node path
description: Autoscale artifact service runners may not inherit the Nix build PATH even when the deployment image contains Node.
---

For artifact services whose autoscale runner has a minimal `PATH`, package Node's executable, dynamic loader, and shared libraries during the publish build. Invoke the packaged runtime through a committed absolute-path launcher; host Node and Nix lookups are fallback-only.

**Why:** The autoscale artifact supervisor may have no `pnpm`, no system `node`, and no build-image Nix target even when a symlink survives; probing store candidates can also consume the startup window. Any lookup failure prevents the port from opening, so repeated `/api` 500s are proxy fallback responses.

**How to apply:** Build the portable runtime into an ignored deployment-only directory, validate it with `--version`, launch through its copied loader and library path, and test from outside the workspace with an empty runtime `PATH`.