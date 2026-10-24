---
name: Native staging capacity tests
description: Temporary-directory capacity can differ from workspace capacity during native source-staging verification
---

Source-staging capacity checks measure the filesystem containing the staging target, not the overall workspace.

**Why:** In this environment the system temporary directory is a separately limited filesystem. Capacity checks there can fail even when the workspace has ample room, preventing unrelated source-access tests from reaching their intended assertions.

**How to apply:** Distinguish temporary-filesystem exhaustion from workspace exhaustion. Use a workspace-backed temporary directory for staging tests that need realistic capacity, or explicit capacity fixtures where supported. Never disable the real installation free-space preflight to make tests pass.
