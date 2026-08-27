---
name: Deployment runtime Node path
description: Autoscale artifact service runners may not inherit the Nix build PATH even when the deployment image contains Node.
---

Do not rely on a bare `node` command in an artifact production runner. Resolve the active Node executable during the deployment build, create a stable workspace symlink, and configure the artifact runner to execute that link directly.

**Why:** The autoscale image can contain the Node Nix layer while the service runner still starts with a minimal PATH. In that state, the build succeeds but promotion fails with `exec: "node": executable file not found in $PATH`.

**How to apply:** Create or refresh the stable runtime link in the root deployment post-build hook, fail the build if the link is not executable, and point the API artifact's production command at the link. Validate with a clean-PATH startup probe.