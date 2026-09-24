---
name: Mac Hub UI build freshness
description: Why an installed Mac Hub must invalidate cached web bundles when their source changes.
---

The installed Hub's cached web bundle must be invalidated by the content of its build inputs, not just its base path or API port. When build-time generators can rewrite inputs, record the post-build fingerprint.

**Why:** An installer update can carry new Pi Fleet controls while an existing compiled bundle still looks valid under an unchanged path-and-port marker. Recording only the pre-build input state also causes redundant rebuilds when generators modify those inputs.

**How to apply:** When changing the installed Hub's frontend build flow, preserve a content-aware marker and recalculate it after any generators run. Verify that replacing a source file rebuilds the local bundle without forcing every unchanged reboot to rebuild it.