---
name: Deployment runtime Node path
description: Autoscale artifact service runners may not inherit the Nix build PATH even when the deployment image contains Node.
---

Do not rely on a bare `node` command or a launcher generated during `deployment.postBuild`. Use a committed executable launcher that discovers the versioned Node executable in the deployment image's Nix store and then starts the server.

**Why:** The autoscale runner can start with a minimal PATH, while files created only by the post-build hook may not be present in the final Repl layer. Both cases let the build and image push succeed but make promotion fail when the artifact process is launched.

**How to apply:** Keep the launcher in the committed tree, fail explicitly when no compatible Node executable exists, and point the artifact production command at the launcher. Validate executable mode plus startup under a minimal PATH.