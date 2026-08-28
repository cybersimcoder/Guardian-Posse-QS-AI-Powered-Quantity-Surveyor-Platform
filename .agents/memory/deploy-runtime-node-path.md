---
name: Deployment runtime Node path
description: Autoscale artifact service runners may not inherit the Nix build PATH even when the deployment image contains Node.
---

For artifact services, prefer a validated production command that runs the package's `start` script through the configured package manager. Do not insert a custom shell/Nix-discovery launcher between the artifact runner and Node unless production logs prove that boundary is reached.

**Why:** The autoscale runner can start with a minimal PATH, while files created only by the post-build hook may not be present in the final Repl layer. A custom launcher can also fail before emitting its first diagnostic even though the build succeeds; repeated `/api` 500s are then proxy fallback responses because no listener exists.

**How to apply:** Give the package a production `start` script for its built entrypoint, put the package-manager invocation in the artifact's validated production run configuration, and test that exact command on an isolated port. If a legacy launcher is unavoidable, keep it committed and probe Nix package majors in separate ordered loops; a broad `/nix/store/*nodejs*` expansion can stall before execution.