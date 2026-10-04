---
name: Mac Hub power observations
description: Why on-disk launch policy and live awake supervision must be verified separately
---

Changing a LaunchAgent plist on disk does not reload an already-running job.
Treat configured power supervision and effective power supervision as separate
observations. Neither proves Hub health or production acceptance.

**Why:** Maintenance must preserve the operator's working Hub. A correct plist
can coexist with an older running process, and another application's caffeinate
assertions do not show that the Hub itself is protected.

**How to apply:** Bind live observations to the existing user-owned Hub job,
its actual executable and its own power assertions. Reject stale or ambiguous
effects rather than declaring an idempotent success from configuration alone.
Keep FileVault recovery/unlock and whole-Hub health as separate acceptance steps.