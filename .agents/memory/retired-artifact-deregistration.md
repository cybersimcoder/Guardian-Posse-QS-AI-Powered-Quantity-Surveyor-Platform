---
name: Retired artifact deregistration
description: Removing a retired artifact directory can trigger platform registry and workflow cleanup when no unregister callback is available.
---

Retiring an artifact requires removing its complete artifact directory, including the protected `.replit-artifact/artifact.toml`; the platform then removes the registered artifact and managed workflow automatically.

**Why:** Leaving only protected metadata preserves a visible registry entry and stale preview even when source, package, and workflow references are gone.

**How to apply:** Use this only for an explicitly approved artifact retirement, verify `listArtifacts()` has no retired entry, and run a repository-wide identifier scan afterward. Preserve shared tooling, historical/legal records, user-uploaded source assets, and unrelated artifacts; remove generated outputs and stale Library pointers tied only to the retired app.