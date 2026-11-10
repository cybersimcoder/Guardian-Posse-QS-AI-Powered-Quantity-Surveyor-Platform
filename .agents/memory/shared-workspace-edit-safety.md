---
name: Shared-workspace edit safety
description: Avoid repository-wide state changes while parallel helpers edit the shared workspace.
---

Do not use repository-wide stash, checkout, or reset to isolate a helper's changes while other work is active in the same workspace.

**Why:** A frontend helper's global stash temporarily hid concurrent backend edits, producing misleading missing-export diagnostics. Restoring the stash recovered the changes, but intermediate validation no longer described the settled tree.

**How to apply:** Scope edits and diffs to explicitly owned files. If a helper changes repository-wide state, wait for restoration and validate the settled tree before relying on intermediate results or preparing a scoped PR.
