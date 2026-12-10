---
name: Merge configuration visibility
description: A merge helper's execution environment can retain obsolete conflict-marked configuration after the live TOML is valid.
---

Treat working-tree TOML validity and the managed merge helper's configuration
visibility as separate observations. Do not replace a valid resolved config with
different semantics merely because the helper still reports old conflict text.

**Why:** During merge resolution, schema replacement, independent TOML parsing
and manual conflict staging all confirmed a valid configuration, but the managed
helper still rejected an obsolete conflict-marked version. Refreshing an unchanged
validation entry through the supported configuration manager allowed it to advance.

**How to apply:** Verify actual contents and staged state first. If the helper
reports conflict text absent from both, try one semantics-preserving managed
configuration refresh and retry the official merge helper. Do not bypass the
merge protocol with manual rebase continuation or abortion; report a persistent
controller blocker instead.
